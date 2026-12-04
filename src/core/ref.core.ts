/** Holds a mutable value and emits an `updated` event when it changes. */
export class RefState<T> extends EventTarget {
  constructor(private current: T, private readonly onExternalWrite?: (value: T) => void) {
    super();
  }

  get value(): T {
    return this.current;
  }

  get clone(): T {
    if (typeof Element !== "undefined" && this.current instanceof Element) {
      return this.current;
    }
    return structuredClone(this.current);
  }

  set value(value: T) {
    if (Object.is(this.current, value)) return;
    this.current = value;
    this.onExternalWrite?.(value);
    this.dispatchEvent(new CustomEvent("updated", { detail: value }));
  }

  /** Update from a renderer claim without treating it as a user assignment. */
  assignFrameworkValue(value: T) {
    if (Object.is(this.current, value)) return;
    this.current = value;
    this.dispatchEvent(new CustomEvent("updated", { detail: value }));
  }
}

export class Ref<T extends Element = HTMLElement> {
  private externalRevision = 0;
  private externalValue: T | undefined;
  private readonly claims: { element: T; revision: number }[] = [];
  readonly state = new RefState<T | undefined>(undefined, value => {
    this.externalRevision++;
    this.externalValue = value;
  });

  get element(): T | undefined {
    return this.state.value;
  }

  set element(element: T | undefined) {
    this.state.value = element;
  }

  /** Claim the rendered element until its exact renderer registration retires. */
  claim(element: T) {
    const claim = { element, revision: this.externalRevision };
    this.claims.push(claim);
    this.refreshClaim();
    let active = true;
    return () => {
      if (!active) return;
      active = false;
      const index = this.claims.indexOf(claim);
      if (index >= 0) this.claims.splice(index, 1);
      this.refreshClaim();
    };
  }

  private refreshClaim() {
    const currentClaim = [...this.claims].reverse().find(claim => claim.revision === this.externalRevision);
    this.state.assignFrameworkValue(currentClaim?.element ?? this.externalValue);
  }

  get $(): T | undefined {
    return this.state.value;
  }
}

export const useRef = <T extends Element = HTMLElement>() => new Ref<T>();
