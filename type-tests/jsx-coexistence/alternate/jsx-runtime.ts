/**
 * A deliberately small automatic JSX runtime used only by coexistence type
 * fixtures. Its `button` contract is intentionally incompatible with Yvee's
 * `disabled` value contract.
 */
export function jsx(_type: unknown, _props: unknown): unknown {
  return undefined;
}

export function jsxs(_type: unknown, _props: unknown): unknown {
  return undefined;
}

export function Fragment(_props: { children?: unknown }): unknown {
  return undefined;
}

export namespace JSX {
  export type Element = unknown;

  export interface IntrinsicElements {
    button: {
      disabled?: { reason: string };
      alternateAction: string;
      children?: unknown;
    };
  }

  export interface ElementChildrenAttribute {
    children: unknown;
  }
}
