/// <reference path="../assets.d.ts" />
type Cleanup = () => void;
type Disposable = {
    dispose(): void;
} | {
    close(): void;
};
/** Synchronous resource ownership. Disposal is idempotent and attempts every cleanup. */
declare class DisposalScope {
    private readonly controller;
    private readonly cleanups;
    get signal(): AbortSignal;
    get disposed(): boolean;
    defer(cleanup: Cleanup): Cleanup;
    own<T extends Disposable>(resource: T): T;
    listen(target: EventTarget, type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions): Cleanup;
    timeout(callback: () => void, ms: number): Cleanup;
    dispose(): void;
}

type Equality<T> = (previous: T, next: T) => boolean;
/** Compares own enumerable keys of records/arrays, using Object.is for values. */
declare function shallowEqual<T>(previous: T, next: T): boolean;

type V = string | number | boolean;
type maybePromise<T> = T | Promise<T>;
declare class Mapper<K, V> extends Map<K, V> {
    obj(value?: object | null): this;
    init(key: K, value: V): V;
}

type hookFN<T extends unknown[]> = (...args: statefulValue<T>) => maybePromise<void>;
interface StateHookOptions {
    id?: string;
    init?: boolean;
    signal?: AbortSignal;
    scope?: DisposalScope;
}
declare function StateHook<T extends unknown[]>(callback: hookFN<T>, statefuls: [...{
    [K in keyof T]: IStateful<T[K]>;
}], { id, init, signal, scope }?: StateHookOptions): Promise<() => void>;
declare function StateLoaded<T extends unknown[]>(callback: hookFN<T>, statefuls: [...{
    [K in keyof T]: IStateful<T[K]>;
}], { id, init, signal, scope }?: StateHookOptions): Promise<() => void>;
declare function hook<T extends unknown[]>(callback: hookFN<T>, statefuls: [...{
    [K in keyof T]: IStateful<T[K]>;
}], init?: boolean): [hookFN<T>, [...{
    [K in keyof T]: IStateful<T[K]>;
}], boolean, boolean];
declare function loaded<T extends unknown[]>(callback: hookFN<T>, statefuls: [...{
    [K in keyof T]: IStateful<T[K]>;
}], init?: boolean): [hookFN<T>, [...{
    [K in keyof T]: IStateful<T[K]>;
}], boolean, boolean];
/** Cooperative async effects: a newer update or disposal aborts the previous context. */
declare function StateEffect<T extends unknown[]>(callback: (update: StateUpdate, ...values: statefulValue<T>) => maybePromise<void>, states: [...{
    [K in keyof T]: IStateful<T[K]>;
}], options?: StateHookOptions): Promise<() => void>;

type Elements = HTMLElementTagNameMap[keyof HTMLElementTagNameMap] | SVGElementTagNameMap[keyof SVGElementTagNameMap];
type TagNames = keyof HTMLElementTagNameMap | keyof SVGElementTagNameMap;
interface RootedElementLookupOptions {
    /** Treat absence as a bind failure. Defaults to true. */
    readonly required?: boolean;
    /** Exclude stable nested mount roots and their descendants from parent lookup. */
    readonly excludeRoots?: readonly Element[];
}
/** Resolve an ID or Yvee scoped-node marker only inside a captured tree root. */
declare function resolveElementInRoot(root: ParentNode & {
    readonly nodeType: number;
}, key: string, options?: RootedElementLookupOptions): Elements | undefined;
declare function registerScopedElement(key: string, element: Elements): () => void;
declare function reserveScopedElement(key: string): void;
declare function clearScopedElement(key: string): void;
declare function unregisterScopedElement(key: string): void;
declare const getElementById: (key: string) => Elements | undefined;
declare function IDNotConnected(): string[];

/** A subscription instance identified by the handle itself. */
interface RendererStateBinding {
    pause(): void;
    resume(): void;
    retire(): void;
}
/** Internal registration inputs for a binding on a captured node. */
interface RendererStateBindingOptions<T> {
    readonly element: Elements;
    readonly callback: (this: Elements, value: T, update: StateUpdate) => unknown;
    readonly phase: "update" | "loaded";
    readonly paused?: boolean;
}

interface StateOptions<T> extends AddEventListenerOptions {
    /** false emits on every assignment; otherwise true means unchanged. */
    equals?: Equality<T> | false;
    /** Errors are also retained until flush() observes them. */
    onError?: (error: unknown) => void;
    /** Maximum subscriber notifications in one active update drain. Omitted means unlimited. */
    feedbackLimit?: number;
}
/** Reported when a state's opt-in feedback limit suppresses further notifications. */
declare class StateFeedbackError extends Error {
    readonly feedbackLimit: number;
    constructor(feedbackLimit: number);
}

type statefulValue<T extends unknown[]> = {
    [K in keyof T]: T[K] extends IStateful<infer U> ? U : T[K];
};
interface StateUpdate {
    readonly signal: AbortSignal;
    isCurrent(): boolean;
}
declare class Stateful<T> extends EventTarget {
    private options;
    private hooks;
    private loads;
    private states;
    private scopedStates;
    private rendererStates;
    protected _value: T;
    private listening;
    private controller;
    private readonly pending;
    private readonly failures;
    private feedbackNotifications;
    private feedbackSuppressed;
    private emitting;
    private revision;
    private readonly skipByRevision;
    private readonly emissionMetadata;
    private readonly emit;
    private end?;
    constructor(value: T, options?: StateOptions<T>);
    get value(): T;
    get clone(): T;
    set value(newValue: T);
    /** Wait for current framework hooks, DOM bindings and loaded hooks; reject observed errors once. */
    flush(): Promise<void>;
    private report;
    private update;
    listen(): () => void;
    private resetFeedbackIfQuiescent;
    private stopListeningWhenUnused;
    private runRendererBinding;
    /** Register a renderer-owned callback against this exact node and registration handle. */
    private registerRendererState;
    call<Q>(callback: (this: Elements, arg: T, update: StateUpdate) => Q, entry: string): (id: string) => Promise<() => void>;
    /** Subscribe a binding to a captured element and owner token, without ID lookup. */
    callScoped<Q>(element: Elements, owner: object, callback: (this: Elements, value: T, update: StateUpdate) => Q): () => void;
    hook(callback: (update: StateUpdate) => unknown): (id: string) => Promise<() => void>;
    loaded<T extends unknown[]>(callback: hookFN<T>): (id: string) => () => void;
    protected dispatch(): void;
}
/** @internal Register one exact renderer-owned state subscription. */
declare function registerRendererState<T>(state: Stateful<T>, options: RendererStateBindingOptions<T>): RendererStateBinding;
/**
 * Assign a route candidate without notifying observers yet. The returned handoff
 * schedules the ordinary state notification after the caller has published all
 * related commit fields and receipts.
 *
 * @internal
 */
declare function assignStateForRouteCommit<T>(state: Stateful<T>, value: T, preinstalled?: readonly RendererStateBinding[]): () => void;
declare class SetStateful<T extends unknown> extends Stateful<Set<T>> {
    constructor(vals: T[], options?: AddEventListenerOptions);
    add(val: T): void;
    delete(val: T): void;
    has(val: T): boolean;
    clear(): void;
}
declare class RecStateful<T extends {}> extends Stateful<T> {
    constructor(val: T, options?: AddEventListenerOptions);
    set<X extends keyof T>(t: X, value: T[X]): void;
    delete(t: keyof T): void;
    entries(): [string, unknown][];
}
type IRecStateful<T extends {}> = IStateful<T> & {
    set: RecStateful<T>["set"];
    delete: RecStateful<T>["delete"];
    entries: RecStateful<T>["entries"];
};
type ISetStateful<T extends unknown> = IStateful<Set<T>> & {
    add: SetStateful<T>["add"];
    delete: SetStateful<T>["delete"];
    has: SetStateful<T>["has"];
    clear: SetStateful<T>["clear"];
};
type IStateful<T> = {
    value: Stateful<T>["value"];
    clone: Stateful<T>["clone"];
    flush: Stateful<T>["flush"];
};
declare function State<T>(value: T, options?: StateOptions<T>): IStateful<T>;
declare function SetState<T extends unknown>(value: T[], options?: AddEventListenerOptions): ISetStateful<T>;
declare function RecState<T extends {}>(value: T, options?: AddEventListenerOptions): IRecStateful<T>;
/**
 * @deprecated Prefer State(value, { equals: false }).
 * Legacy convenience: by default emit on every assignment. Prefer State with equals: false.
 */
declare function QState<T>(value: T, verify?: boolean): IStateful<T>;

interface YveeURL {
    path: string;
    search: string;
    hash: string;
    params: URLSearchParams;
}
declare const normalizePath: (input: string) => string;
declare const toURL: (input: string | URL) => YveeURL;

/** Holds a mutable value and emits an `updated` event when it changes. */
declare class RefState<T> extends EventTarget {
    private current;
    private readonly onExternalWrite?;
    constructor(current: T, onExternalWrite?: ((value: T) => void) | undefined);
    get value(): T;
    get clone(): T;
    set value(value: T);
    /** Update from a renderer claim without treating it as a user assignment. */
    assignFrameworkValue(value: T): void;
}
declare class Ref<T extends Element = HTMLElement> {
    private externalRevision;
    private externalValue;
    private readonly claims;
    readonly state: RefState<T | undefined>;
    get element(): T | undefined;
    set element(element: T | undefined);
    /** Claim the rendered element until its exact renderer registration retires. */
    claim(element: T): () => void;
    private refreshClaim;
    get $(): T | undefined;
}
declare const useRef: <T extends Element = HTMLElement>() => Ref<T>;

type DerivedValue<T> = Readonly<IStateful<T>> & {
    dispose(): void;
};
interface DerivedOptions<T> extends StateOptions<T> {
    scope?: DisposalScope;
}
/** Explicit dependencies; await installation before changing inputs. Calculations are synchronous. */
declare function Derived<T extends unknown[], R>(states: [...{
    [K in keyof T]: IStateful<T[K]>;
}], compute: (...values: T) => R extends PromiseLike<unknown> ? never : R, options?: DerivedOptions<R>): Promise<DerivedValue<R>>;

type DVal<T = V | V[]> = T | IStateful<T> | undefined;

type CSSStyleProperty = {
    [P in keyof CSSStyleDeclaration]: CSSStyleDeclaration[P] extends (...args: any[]) => any ? never : P;
}[keyof CSSStyleDeclaration];
type CSSStyle = {
    [P in CSSStyleProperty]?: DVal;
} & {
    [key: `--${string}`]: DVal;
};

interface c_events<T extends Elements = HTMLElement> {
    state?: ((this: T, e: T) => maybePromise<[
        (...args: any[]) => void,
        IStateful<any>[],
        boolean?,
        boolean?
    ]>) | undefined;
    states?: ((this: T, e: T) => maybePromise<[
        (...args: any[]) => void,
        IStateful<any>[],
        boolean?,
        boolean?
    ]>[]) | undefined;
    ready?: ((this: T, e: Event) => maybePromise<void | (() => void)>) | undefined;
    resize?: ((this: T, e: UIEvent) => void) | undefined;
    beforeunload?: ((this: T, e: BeforeUnloadEvent) => void) | undefined;
    popstate?: ((this: T, e: PopStateEvent) => void) | undefined;
    DOMContentLoaded?: ((this: T, e: Event) => void) | undefined;
    winscroll?: ((this: T, e: Event) => void) | undefined;
    winload?: ((this: T, e: Event) => void) | undefined;
    winfocus?: ((this: T, e: Event) => void) | undefined;
    winblur?: ((this: T, e: Event) => void) | undefined;
    winkeydown?: ((this: T, e: KeyboardEvent) => void) | undefined;
    winkeypress?: ((this: T, e: KeyboardEvent) => void) | undefined;
    winkeyup?: ((this: T, e: KeyboardEvent) => void) | undefined;
}
/**
 * Event handler map accepted by `on`. Every handler is optional and may be
 * explicitly `undefined`; the renderer skips absent handlers.
 */
type DOMEvents<T extends Elements = HTMLElement> = {
    [P in keyof GlobalEventHandlersEventMap]?: ((this: T, event: GlobalEventHandlersEventMap[P]) => void) | undefined;
} & c_events<T>;

/**
 * Shared attributes accepted by Yvee function components. Unlike intrinsic
 * element attributes, this shape has no open string index signature, so a
 * component's declared props remain typo-checked.
 */
interface DOMComponentAttr<T = DVal> {
    [key: `data-${string}`]: T;
    [key: `aria-${string}`]: T;
    accesskey?: T | undefined;
    autocapitalize?: T | undefined;
    class?: T | T[] | undefined;
    key?: unknown;
    on?: DOMEvents<any> | undefined;
    ref?: Ref<any> | undefined;
    contenteditable?: T | undefined;
    dir?: T | undefined;
    disabled?: T | undefined;
    draggable?: T | undefined;
    hidden?: T | undefined;
    id?: T | undefined;
    itemprop?: T | undefined;
    lang?: T | undefined;
    role?: T | undefined;
    slot?: T | undefined;
    spellcheck?: T | undefined;
    style?: CSSStyle | string | undefined;
    tabindex?: T | undefined;
    title?: T | undefined;
    translate?: T | undefined;
}
/**
 * Attributes accepted by intrinsic Yvee elements. Optional attributes are
 * declared as `?: T | undefined` so conditionally-present values type-check
 * under `exactOptionalPropertyTypes`; an explicitly undefined attribute is
 * dropped during render. Data and ARIA attributes stay open by name through
 * the corresponding template-literal properties on `DOMComponentAttr`.
 */
interface IntrinsicAttr<T = DVal> extends DOMComponentAttr<T> {
}
/** Open attributes for generic renderer APIs and custom elements. */
interface EAttr<T = DVal> extends DOMComponentAttr<T> {
    [key: string]: any;
}

/** A stable key accepted by a keyed list. Map's SameValueZero equality applies. */
type KeyedListKey = string | number;
interface KeyedRow<T> {
    readonly item: Readonly<IStateful<T>>;
    readonly index: Readonly<IStateful<number>>;
}
interface KeyedListOptions<T> {
    key(item: T): KeyedListKey;
    render(row: KeyedRow<T>): maybePromise<DOM>;
}
type KeyedListSource<T> = Readonly<IStateful<readonly T[]>>;
declare const keyedListBrand: unique symbol;
/** Opaque child descriptor created by {@link keyed}. */
interface KeyedList {
    readonly [keyedListBrand]: true;
}
interface KeyedListDescriptor<T> extends KeyedList {
    readonly source: KeyedListSource<T>;
    readonly options: KeyedListOptions<T>;
}
/**
 * Describe a list whose row identity follows stable keys. Factories run once
 * per row lifetime; initial rendering waits for every asynchronous factory.
 */
declare function keyed<T>(source: KeyedListSource<T>, options: KeyedListOptions<T>): KeyedList;
/** Internal renderer guard; structural lookalikes are intentionally rejected. */
declare function isKeyedList(value: unknown): value is KeyedList;
/** Internal renderer access to the descriptor's typed inputs. */
declare function getKeyedListDescriptor<T>(value: KeyedList): KeyedListDescriptor<T>;
/**
 * Encode a key as a deterministic, type-tagged, HTML-safe marker value.
 * Strings encode UTF-16 code units (including unpaired surrogates) as four
 * lowercase hexadecimal digits. Numbers use canonical finite Number spelling.
 */
declare function encodeKeyedListKey(key: KeyedListKey): string;
declare function validateKeyedListKeys(keys: readonly unknown[]): asserts keys is readonly KeyedListKey[];

/**
 * Attribute/event shape accepted by renderer nodes and JSX intrinsics.
 *
 * Optional attributes accept an explicitly `undefined` value
 * (`disabled?: T | undefined`) and are omitted from the rendered markup.
 */
type DOMAttr = EAttr;
type DOMValue<T = V | V[]> = DVal<T>;
type DOMRenderable = string | number | boolean | null | undefined | DOM | KeyedList | DOMRenderable[] | IStateful<unknown> | object | (() => maybePromise<DOMRenderable>);
type DOMContext = maybePromise<DOMRenderable>;
/**
 * Attributes passed to a Yvee function component: {@link DOMAttr} plus the
 * component's own props.
 *
 * JSX children are **not** part of this object. `dom` forwards them as rest
 * arguments, so `props.children` is always `undefined`; declare components as
 * `(props: P, ...children: DOMContext[])` and render `{children}`.
 */
type DOMComponentProps<T extends object = {}> = DOMComponentAttr & T;
/**
 * Type of a Yvee function component.
 *
 * The first parameter carries attributes/props; JSX children arrive as the
 * remaining rest parameters (they are never placed on the props object).
 *
 * ```tsx
 * function Card(props: { title: string }, ...children: DOMContext[]) {
 *   return <section><h2>{props.title}</h2>{children}</section>;
 * }
 * ```
 */
type DOMComponent<T extends object = {}> = (attributes: DOMComponentProps<T>, ...children: DOMContext[]) => maybePromise<DOM>;
type DOMNode = DOM;

interface aAttr<T = DVal> extends IntrinsicAttr<T> {
    download?: T | undefined;
    href?: T | undefined;
    hreflang?: T | undefined;
    media?: T | undefined;
    ping?: T | undefined;
    referrerpolicy?: T | undefined;
    rel?: T | undefined;
    shape?: T | undefined;
    target?: T | undefined;
}
interface areaAttr<T = DVal> extends IntrinsicAttr<T> {
    alt?: T | undefined;
    coords?: T | undefined;
    download?: T | undefined;
    href?: T | undefined;
    media?: T | undefined;
    ping?: T | undefined;
    referrerpolicy?: T | undefined;
    rel?: T | undefined;
    shape?: T | undefined;
    target?: T | undefined;
}
interface audioAttr<T = DVal> extends IntrinsicAttr<T> {
    autoplay?: T | undefined;
    controls?: T | undefined;
    crossorigin?: T | undefined;
    loop?: T | undefined;
    muted?: T | undefined;
    preload?: T | undefined;
    src?: T | undefined;
}
interface baseAttr<T = DVal> extends IntrinsicAttr<T> {
    href?: T | undefined;
    target?: T | undefined;
}
interface blockquoteAttr<T = DVal> extends IntrinsicAttr<T> {
    cite?: T | undefined;
}
interface buttonAttr<T = DVal> extends IntrinsicAttr<T> {
    disabled?: T | undefined;
    form?: T | undefined;
    formaction?: T | undefined;
    formenctype?: T | undefined;
    formmethod?: T | undefined;
    formnovalidate?: T | undefined;
    formtarget?: T | undefined;
    name?: T | undefined;
    type?: T | undefined;
    value?: T | undefined;
}
interface canvasAttr<T = DVal> extends IntrinsicAttr<T> {
    height?: T | undefined;
    width?: T | undefined;
}
interface colAttr<T = DVal> extends IntrinsicAttr<T> {
    span?: T | undefined;
}
interface colgroupAttr<T = DVal> extends IntrinsicAttr<T> {
    span?: T | undefined;
}
interface dataAttr<T = DVal> extends IntrinsicAttr<T> {
    value?: T | undefined;
}
interface delAttr<T = DVal> extends IntrinsicAttr<T> {
    cite?: T | undefined;
    datetime?: T | undefined;
}
interface detailsAttr<T = DVal> extends IntrinsicAttr<T> {
    open?: T | undefined;
}
interface dialogAttr<T = DVal> extends IntrinsicAttr<T> {
    open?: T | undefined;
}
interface embedAttr<T = DVal> extends IntrinsicAttr<T> {
    height?: T | undefined;
    src?: T | undefined;
    type?: T | undefined;
    width?: T | undefined;
}
interface fieldsetAttr<T = DVal> extends IntrinsicAttr<T> {
    disabled?: T | undefined;
    form?: T | undefined;
    name?: T | undefined;
}
interface formAttr<T = DVal> extends IntrinsicAttr<T> {
    accept?: T | undefined;
    "accept-charset"?: T | undefined;
    action?: T | undefined;
    autocomplete?: T | undefined;
    enctype?: T | undefined;
    method?: T | undefined;
    name?: T | undefined;
    novalidate?: T | undefined;
    target?: T | undefined;
}
interface iframeAttr<T = DVal> extends IntrinsicAttr<T> {
    allow?: T | undefined;
    csp?: T | undefined;
    loading?: T | undefined;
    name?: T | undefined;
    height?: T | undefined;
    referrerpolicy?: T | undefined;
    sandbox?: T | undefined;
    src?: T | undefined;
    srcdoc?: T | undefined;
    width?: T | undefined;
}
interface imgAttr<T = DVal> extends IntrinsicAttr<T> {
    alt?: T | undefined;
    crossorigin?: T | undefined;
    decoding?: T | undefined;
    ismap?: T | undefined;
    loading?: T | undefined;
    height?: T | undefined;
    referrerpolicy?: T | undefined;
    sizes?: T | undefined;
    src?: T | undefined;
    srcset?: T | undefined;
    usemap?: T | undefined;
    width?: T | undefined;
}
interface inputAttr<T = DVal> extends IntrinsicAttr<T> {
    accept?: T | undefined;
    alt?: T | undefined;
    autocomplete?: T | undefined;
    capture?: T | undefined;
    checked?: T | undefined;
    dirname?: T | undefined;
    disabled?: T | undefined;
    form?: T | undefined;
    formaction?: T | undefined;
    formenctype?: T | undefined;
    formmethod?: T | undefined;
    formnovalidate?: T | undefined;
    formtarget?: T | undefined;
    list?: T | undefined;
    max?: T | undefined;
    maxlength?: T | undefined;
    minlength?: T | undefined;
    min?: T | undefined;
    multiple?: T | undefined;
    name?: T | undefined;
    pattern?: T | undefined;
    placeholder?: T | undefined;
    height?: T | undefined;
    readonly?: T | undefined;
    required?: T | undefined;
    size?: T | undefined;
    src?: T | undefined;
    step?: T | undefined;
    type?: T | undefined;
    usemap?: T | undefined;
    value?: T | undefined;
    width?: T | undefined;
}
interface insAttr<T = DVal> extends IntrinsicAttr<T> {
    cite?: T | undefined;
    datetime?: T | undefined;
}
interface labelAttr<T = DVal> extends IntrinsicAttr<T> {
    for?: T | undefined;
    form?: T | undefined;
}
interface liAttr<T = DVal> extends IntrinsicAttr<T> {
    value?: T | undefined;
}
interface linkAttr<T = DVal> extends IntrinsicAttr<T> {
    as?: T | undefined;
    crossorigin?: T | undefined;
    href?: T | undefined;
    hreflang?: T | undefined;
    integrity?: T | undefined;
    media?: T | undefined;
    referrerpolicy?: T | undefined;
    rel?: T | undefined;
    sizes?: T | undefined;
    type?: T | undefined;
}
interface mapAttr<T = DVal> extends IntrinsicAttr<T> {
    name?: T | undefined;
}
interface menuAttr<T = DVal> extends IntrinsicAttr<T> {
    type?: T | undefined;
}
interface metaAttr<T = DVal> extends IntrinsicAttr<T> {
    charset?: T | undefined;
    content?: T | undefined;
    "http-equiv"?: T | undefined;
    name?: T | undefined;
    property?: T | undefined;
}
interface meterAttr<T = DVal> extends IntrinsicAttr<T> {
    form?: T | undefined;
    high?: T | undefined;
    low?: T | undefined;
    max?: T | undefined;
    min?: T | undefined;
    optimum?: T | undefined;
    value?: T | undefined;
}
interface objectAttr<T = DVal> extends IntrinsicAttr<T> {
    data?: T | undefined;
    form?: T | undefined;
    name?: T | undefined;
    height?: T | undefined;
    type?: T | undefined;
    usemap?: T | undefined;
    width?: T | undefined;
}
interface olAttr<T = DVal> extends IntrinsicAttr<T> {
    reversed?: T | undefined;
    start?: T | undefined;
    type?: T | undefined;
}
interface optgroupAttr<T = DVal> extends IntrinsicAttr<T> {
    disabled?: T | undefined;
    label?: T | undefined;
}
interface optionAttr<T = DVal> extends IntrinsicAttr<T> {
    disabled?: T | undefined;
    label?: T | undefined;
    selected?: T | undefined;
    value?: T | undefined;
}
interface outputAttr<T = DVal> extends IntrinsicAttr<T> {
    for?: T | undefined;
    form?: T | undefined;
    name?: T | undefined;
}
interface paramAttr<T = DVal> extends IntrinsicAttr<T> {
    name?: T | undefined;
    value?: T | undefined;
}
interface progressAttr<T = DVal> extends IntrinsicAttr<T> {
    form?: T | undefined;
    max?: T | undefined;
    value?: T | undefined;
}
interface qAttr<T = DVal> extends IntrinsicAttr<T> {
    cite?: T | undefined;
}
interface scriptAttr<T = DVal> extends IntrinsicAttr<T> {
    async?: T | undefined;
    crossorigin?: T | undefined;
    defer?: T | undefined;
    integrity?: T | undefined;
    referrerpolicy?: T | undefined;
    src?: T | undefined;
    type?: T | undefined;
}
interface selectAttr<T = DVal> extends IntrinsicAttr<T> {
    autocomplete?: T | undefined;
    disabled?: T | undefined;
    form?: T | undefined;
    multiple?: T | undefined;
    name?: T | undefined;
    required?: T | undefined;
    size?: T | undefined;
}
interface sourceAttr<T = DVal> extends IntrinsicAttr<T> {
    media?: T | undefined;
    sizes?: T | undefined;
    src?: T | undefined;
    srcset?: T | undefined;
    type?: T | undefined;
}
interface styleAttr<T = DVal> extends IntrinsicAttr<T> {
    media?: T | undefined;
    type?: T | undefined;
}
interface tdAttr<T = DVal> extends IntrinsicAttr<T> {
    colspan?: T | undefined;
    headers?: T | undefined;
    rowspan?: T | undefined;
}
interface textareaAttr<T = DVal> extends IntrinsicAttr<T> {
    autocomplete?: T | undefined;
    cols?: T | undefined;
    dirname?: T | undefined;
    disabled?: T | undefined;
    enterkeyhint?: T | undefined;
    form?: T | undefined;
    inputmode?: T | undefined;
    maxlength?: T | undefined;
    minlength?: T | undefined;
    name?: T | undefined;
    placeholder?: T | undefined;
    readonly?: T | undefined;
    required?: T | undefined;
    rows?: T | undefined;
    wrap?: T | undefined;
}
interface thAttr<T = DVal> extends IntrinsicAttr<T> {
    colspan?: T | undefined;
    headers?: T | undefined;
    rowspan?: T | undefined;
    scope?: T | undefined;
}
interface timeAttr<T = DVal> extends IntrinsicAttr<T> {
    datetime?: T | undefined;
}
interface trackAttr<T = DVal> extends IntrinsicAttr<T> {
    default?: T | undefined;
    kind?: T | undefined;
    label?: T | undefined;
    src?: T | undefined;
    srclang?: T | undefined;
}
interface videoAttr<T = DVal> extends IntrinsicAttr<T> {
    autoplay?: T | undefined;
    controls?: T | undefined;
    crossorigin?: T | undefined;
    loop?: T | undefined;
    muted?: T | undefined;
    playsinline?: T | undefined;
    height?: T | undefined;
    poster?: T | undefined;
    preload?: T | undefined;
    src?: T | undefined;
    width?: T | undefined;
}
interface contenteditableAttr<T = DVal> extends IntrinsicAttr<T> {
    enterkeyhint?: T | undefined;
    inputmode?: T | undefined;
}

interface ElementAttributes {
    link: linkAttr;
    base: baseAttr;
    meta: metaAttr;
    p: IntrinsicAttr;
    br: IntrinsicAttr;
    hr: IntrinsicAttr;
    h: IntrinsicAttr;
    cmnt: IntrinsicAttr;
    root: IntrinsicAttr;
    div: IntrinsicAttr;
    span: IntrinsicAttr;
    header: IntrinsicAttr;
    hgroup: IntrinsicAttr;
    footer: IntrinsicAttr;
    main: IntrinsicAttr;
    section: IntrinsicAttr;
    search: IntrinsicAttr;
    article: IntrinsicAttr;
    aside: IntrinsicAttr;
    details: detailsAttr;
    dialog: dialogAttr;
    summary: IntrinsicAttr;
    data: dataAttr;
    noscript: IntrinsicAttr;
    object: objectAttr;
    param: paramAttr;
    script: scriptAttr;
    output: outputAttr;
    a: aAttr;
    nav: IntrinsicAttr;
    style: styleAttr;
    audio: audioAttr;
    video: videoAttr;
    source: sourceAttr;
    track: trackAttr;
    img: imgAttr;
    map: mapAttr;
    area: areaAttr;
    canvas: canvasAttr;
    figcaption: IntrinsicAttr;
    figure: IntrinsicAttr;
    picture: IntrinsicAttr;
    iframe: iframeAttr;
    form: formAttr;
    input: inputAttr;
    textarea: textareaAttr;
    button: buttonAttr;
    select: selectAttr;
    optgroup: optgroupAttr;
    option: optionAttr;
    label: labelAttr;
    fieldset: fieldsetAttr;
    legend: IntrinsicAttr;
    datalist: IntrinsicAttr;
    table: IntrinsicAttr;
    caption: IntrinsicAttr;
    th: thAttr;
    tr: IntrinsicAttr;
    td: tdAttr;
    thead: IntrinsicAttr;
    tbody: IntrinsicAttr;
    tfoot: IntrinsicAttr;
    col: colAttr;
    colgroup: colgroupAttr;
    b: IntrinsicAttr;
    i: IntrinsicAttr;
    q: qAttr;
    s: IntrinsicAttr;
    u: IntrinsicAttr;
    em: IntrinsicAttr;
    rp: IntrinsicAttr;
    del: delAttr;
    dfn: IntrinsicAttr;
    ins: insAttr;
    kbd: IntrinsicAttr;
    pre: IntrinsicAttr;
    sub: IntrinsicAttr;
    sup: IntrinsicAttr;
    var: IntrinsicAttr;
    wbr: IntrinsicAttr;
    cite: IntrinsicAttr;
    time: timeAttr;
    abbr: IntrinsicAttr;
    code: IntrinsicAttr;
    mark: IntrinsicAttr;
    samp: IntrinsicAttr;
    meter: meterAttr;
    small: IntrinsicAttr;
    strong: IntrinsicAttr;
    address: IntrinsicAttr;
    progress: progressAttr;
    template: IntrinsicAttr;
    blockquote: blockquoteAttr;
    menu: menuAttr;
    ul: IntrinsicAttr;
    ol: olAttr;
    li: liAttr;
    dl: IntrinsicAttr;
    dt: IntrinsicAttr;
    dd: IntrinsicAttr;
    h1: IntrinsicAttr;
    h2: IntrinsicAttr;
    h3: IntrinsicAttr;
    h4: IntrinsicAttr;
    h5: IntrinsicAttr;
    h6: IntrinsicAttr;
}

interface SVGAttributes {
    svg: svgAttr & {
        viewBox?: DVal | undefined;
    };
    path: svgIntrinsicAttr;
    circle: svgIntrinsicAttr;
    animate: svgIntrinsicAttr;
    animateMotion: svgIntrinsicAttr;
    animateTransform: svgIntrinsicAttr;
    clipPath: svgIntrinsicAttr;
    defs: svgIntrinsicAttr;
    desc: svgIntrinsicAttr;
    ellipse: svgIntrinsicAttr;
    feBlend: svgIntrinsicAttr;
    feColorMatrix: svgIntrinsicAttr;
    feComponentTransfer: svgIntrinsicAttr;
    feComposite: svgIntrinsicAttr;
    feConvolveMatrix: svgIntrinsicAttr;
    feDiffuseLighting: svgIntrinsicAttr;
    feDisplacementMap: svgIntrinsicAttr;
    feDistantLight: svgIntrinsicAttr;
    feDropShadow: svgIntrinsicAttr;
    feFlood: svgIntrinsicAttr;
    feFuncA: svgIntrinsicAttr;
    feFuncB: svgIntrinsicAttr;
    feFuncG: svgIntrinsicAttr;
    feFuncR: svgIntrinsicAttr;
    feGaussianBlur: svgIntrinsicAttr;
    feImage: svgIntrinsicAttr;
    feMerge: svgIntrinsicAttr;
    feMergeNode: svgIntrinsicAttr;
    feMorphology: svgIntrinsicAttr;
    feOffset: svgIntrinsicAttr;
    fePointLight: svgIntrinsicAttr;
    feSpecularLighting: svgIntrinsicAttr;
    feSpotLight: svgIntrinsicAttr;
    feTile: svgIntrinsicAttr;
    feTurbulence: svgIntrinsicAttr;
    filter: svgIntrinsicAttr;
    foreignObject: svgIntrinsicAttr;
    g: svgIntrinsicAttr;
    image: svgIntrinsicAttr;
    line: svgIntrinsicAttr;
    linearGradient: svgIntrinsicAttr;
    marker: svgIntrinsicAttr;
    mask: svgIntrinsicAttr;
    metadata: svgIntrinsicAttr;
    mpath: svgIntrinsicAttr;
    pattern: svgIntrinsicAttr;
    polygon: svgIntrinsicAttr;
    polyline: svgIntrinsicAttr;
    radialGradient: svgIntrinsicAttr;
    rect: svgIntrinsicAttr;
    set: svgIntrinsicAttr;
    stop: svgIntrinsicAttr;
    symbol: svgIntrinsicAttr;
    text: svgETextAttr;
    textPath: svgIntrinsicAttr;
    title: svgIntrinsicAttr;
    tspan: svgIntrinsicAttr;
    use: svgIntrinsicAttr;
    view: svgIntrinsicAttr;
}
interface svgAttr<T = DVal> extends IntrinsicAttr<T> {
    height?: T | undefined;
    width?: T | undefined;
    preserveAspectRatio?: T | undefined;
    fill?: T | undefined;
    stroke?: T | undefined;
    strokeWidth?: T | undefined;
    opacity?: T | undefined;
    display?: T | undefined;
    overflow?: T | undefined;
}
interface svgIntrinsicAttr<T = DVal> extends svgAttr<T> {
    transform?: T | undefined;
    role?: T | undefined;
    tabindex?: T | undefined;
    visibility?: T | undefined;
    fillOpacity?: T | undefined;
    fillRule?: T | undefined;
    stroke?: T | undefined;
    strokeWidth?: T | undefined;
    strokeOpacity?: T | undefined;
    strokeLinecap?: T | undefined;
    strokeLinejoin?: T | undefined;
    strokeMiterlimit?: T | undefined;
    strokeDasharray?: T | undefined;
    strokeDashoffset?: T | undefined;
    x?: T | undefined;
    y?: T | undefined;
    x1?: T | undefined;
    y1?: T | undefined;
    x2?: T | undefined;
    y2?: T | undefined;
    cx?: T | undefined;
    cy?: T | undefined;
    r?: T | undefined;
    rx?: T | undefined;
    ry?: T | undefined;
    d?: T | undefined;
    points?: T | undefined;
}
interface svgETextAttr<T = DVal> extends svgIntrinsicAttr<T> {
    fontSize?: T | undefined;
    fontFamily?: T | undefined;
    fontWeight?: T | undefined;
    textAnchor?: T | undefined;
    dominantBaseline?: T | undefined;
}

type NativeElementForTag<Tag extends PropertyKey> = Tag extends keyof HTMLElementTagNameMap ? Tag extends keyof SVGElementTagNameMap ? HTMLElementTagNameMap[Tag] | SVGElementTagNameMap[Tag] : HTMLElementTagNameMap[Tag] : Tag extends keyof SVGElementTagNameMap ? SVGElementTagNameMap[Tag] : never;
type NativeRefForTag<Tag extends PropertyKey> = Tag extends keyof HTMLElementTagNameMap ? Tag extends keyof SVGElementTagNameMap ? Ref<HTMLElementTagNameMap[Tag]> | Ref<SVGElementTagNameMap[Tag]> : Ref<HTMLElementTagNameMap[Tag]> : Tag extends keyof SVGElementTagNameMap ? Ref<SVGElementTagNameMap[Tag]> : never;
/**
 * Narrows refs for known native intrinsic tags while preserving the original
 * attribute shape for framework and custom tags without a DOM tag mapping.
 */
type IntrinsicRefAttributes<Attributes extends object> = {
    [Tag in keyof Attributes]: Tag extends keyof HTMLElementTagNameMap | keyof SVGElementTagNameMap ? Omit<Attributes[Tag], "ref" | "on"> & {
        ref?: NativeRefForTag<Tag> | undefined;
        on?: DOMEvents<NativeElementForTag<Tag>> | undefined;
    } : Attributes[Tag];
};

declare class DOM {
    tag: string;
    attr: DOMAttr;
    ctx: DOMContext[];
    constructor(tag: string, attr: DOMAttr, ctx: DOMContext[]);
}
declare function dom(tag: string | DOMComponent, attr?: DOMAttr | null, ...ctx: DOMContext[]): Promise<DOM>;
/**
 * JSX typing scoped to the classic `dom` factory. Keeping this namespace on
 * the factory lets classic TSX work without adding a competing global JSX
 * namespace when consumers use another automatic JSX library.
 */
declare namespace dom {
    /** JSX namespace resolved by TypeScript when `jsxFactory` is `dom`. */
    namespace JSX {
        export type Element = maybePromise<DOM>;
        type IntrinsicAttributeMap = ElementAttributes & SVGAttributes;
        export interface IntrinsicElements extends IntrinsicRefAttributes<IntrinsicAttributeMap> {
        }
        export {};
    }
}
declare const frag: (_attr: DOMAttr, ...ctx: DOMContext[]) => Promise<DOM>;

type HeadConfig = {
    /** Document language default. Page instances may override it with `Page.lang`. */
    lang?: string | undefined;
    base?: Record<string, string | boolean>[];
    title?: string;
    style?: string;
    description?: string;
    meta?: Record<string, string | boolean>[];
    link?: Record<string, string | boolean>[];
    script?: (Record<string, string | boolean> & {
        body?: string;
    })[];
    css?: string | string[];
    js?: string | string[];
    /** DOM-rendered head elements, useful for reactive text and attributes. */
    elements?: DOM[];
    /** @experimental Managed SEO metadata. Prefer {@link Seo}. */
    seo?: DOM | DOM[];
    /** @internal Tracks which head layer explicitly supplied title text. */
    seoTitleOrigin?: "defaults" | "page";
    /** @internal Tracks which head layer explicitly supplied description text. */
    seoDescriptionOrigin?: "defaults" | "page";
    /** @internal Number of SEO contributions belonging to the defaults layer. */
    seoDefaultCount?: number;
    /** @internal Number of ordinary DOM elements belonging to the defaults layer. */
    seoDefaultElementCount?: number;
};
type HeadResult = HeadConfig | DOM | string | void;
declare class HeadDefaults {
    readonly values: HeadConfig;
    head(value: HeadResult): void;
}

/** @experimental Props for the experimental {@link Seo} component. */
type SeoProps = {
    title?: string;
    description?: string;
    canonical?: string;
    image?: string;
    index?: boolean;
    precedence?: "page" | "managed" | "mirror";
    imageMetadata?: {
        width?: number;
        height?: number;
        type?: string;
        alt?: string;
    };
    type?: string;
    locale?: string;
    twitterSite?: string;
    themeColor?: string | {
        default?: string;
        light?: string;
        dark?: string;
    };
    alternates?: readonly {
        hreflang: string;
        href: string;
    }[];
};
/** @experimental Contribute route or app metadata to the managed document head. */
declare function Seo(props: SeoProps): DOM;

/**
 * State retained for a region between renders. `get` returns the value stored
 * by the previous render of the same region (or `undefined`), and `set` keeps
 * `value` for its next render. The runtime owns storage: values are plain data
 * that dies with the page, and they are only retained on pages that set
 * `Page.keepAlive`.
 */
interface RegionCache {
    /** Value retained by the previous render of this region, or `undefined`. */
    get(): unknown;
    /** Store `value` for this region's next render. */
    set(value: unknown): void;
}
/**
 * Page-stored region guards keep their data context while remaining
 * assignable through the framework's non-generic `Page` constructor surface.
 * The method form gives callback parameters TypeScript's standard bivariance;
 * the opaque app/page slots are intentional because `Page` has no app or
 * subclass generic. Consumers can still annotate a `RegionGuard` explicitly.
 */
type PageRegionGuard<TData extends Record<string, unknown>> = {
    bivarianceHack(context: RegionGuardContext<unknown, unknown, TData>): GuardResult | Promise<GuardResult>;
}["bivarianceHack"];
/** A lazily imported in-page region view, using the same `default` contract as `body()`. */
interface RegionModule {
    /**
     * Render the region view. `cache` is always provided: it is a working
     * read/write store on `keepAlive` pages and a no-op store everywhere else,
     * so modules stay portable.
     */
    default: (context: {
        page: Page;
        cache: RegionCache;
    }) => unknown | Promise<unknown>;
    /**
     * Head contributed while this region is displayed. Accepts the same values
     * as a body module `head`; the runtime recombines it with the page head on
     * region changes without a route transition.
     */
    head?: HeadResult | ((context: {
        page: Page;
    }) => HeadResult | Promise<HeadResult>);
}
/** Context passed to `Page.regionWillLeave` before a region changes. */
interface RegionLeaveContext<TData extends Record<string, unknown> = Record<string, unknown>> {
    /** Region currently displayed. */
    from: string;
    /** Region the navigation wants to display. */
    to: string;
    /** Target URL; the navigation is not committed when the hook runs. */
    url: YveeURL;
    /** Route parameters of the current page. */
    params: Record<string, string>;
    /** Mutable page data, including any data merged by earlier region refreshes. */
    data: TData;
    /** Page-lifetime abort signal; aborts when the page is left. */
    signal: AbortSignal;
}
/** Context passed to `Page.regionDidEnter` after a region view has settled. */
interface RegionEnterContext {
    /** Region that is now displayed. */
    region: string;
}
/** Imports one region view module; the runtime caches the promise per page and region. */
type RegionLoader = () => Promise<RegionModule>;
declare class Page<TData extends Record<string, unknown> = Record<string, unknown>> {
    #private;
    readonly resources: DisposalScope;
    /** The language for this page's document, inheriting the app default when omitted. */
    lang?: string;
    url: YveeURL;
    path: string;
    params: Record<string, string>;
    data: TData;
    error?: unknown;
    status: number;
    fetch?(context: PageFetchContext<TData>): Partial<TData> | Promise<Partial<TData>>;
    head?(): HeadResult | Promise<HeadResult>;
    body?(): unknown | Promise<unknown>;
    /**
     * Query parameter that selects the active region, for example `"tab"`.
     * Set it together with `regions`; without either value regions stay inactive.
     */
    regionParam?: string;
    /** Region shown when the URL omits the region parameter or names an unknown region. */
    defaultRegion?: string;
    /**
     * Remember the region the user last opened on this page's path and reopen it
     * when a later in-app navigation omits the region parameter. Explicit
     * composite region ids always win, and fresh document loads keep rendering
     * the URL's region. Pages built with `regionTree` also remember each level's
     * last composite view, so an in-app link to the bare level id reopens that
     * view instead of the level default. Requires `regions` and `regionParam`.
     */
    rememberRegion?: boolean;
    /**
     * Lazily imported region views keyed by region id. Switching regions updates
     * the URL query parameter without a page transition, so the page shell stays
     * mounted while only `regionContent` changes.
     */
    regions?: Record<string, RegionLoader>;
    /**
     * Retain plain state per region between renders on this page (off by
     * default). `true` keeps the five most recently rendered regions, and a
     * number sets that bound. Retained values are handed back through the
     * `cache` context member on the next render of the same region, which lets
     * form data, selections or fetched lists survive tab round-trips; the DOM is
     * rebuilt every time, so effects and subscriptions still belong to
     * `regionResources`. Requires `regions` and `regionParam`.
     */
    keepAlive?: number | true;
    /**
     * Guards that run when a region becomes active, keyed by region id. They run
     * before the region is imported and rendered, before `regionWillLeave`, and
     * before any history write, scroll capture or view change.
     *
     * On the initial load the resolved region's guards run after region
     * resolution (an unknown id resolves to `defaultRegion` first, and
     * `strictRegions` still 404s before them): `redirect` returns to the normal
     * server/client redirect loop, while `stop` leaves the request without a
     * page. Because a first-load `stop` has no client render path, login-style
     * gates should return `redirect` with `returnTo` instead.
     *
     * During an in-page swap a `stop` changes nothing at all, and a `redirect`
     * re-enters navigation at the redirect target. A history move that is denied
     * restores the previous URL. Guards are not run when the target region is
     * already displayed.
     */
    regionGuards?: Record<string, PageRegionGuard<TData>[]>;
    /**
     * Re-run `fetch` in the incoming region's scope on every in-page region
     * change, so a region can load its own data without a full page load. The
     * result merges into `page.data` before the region view renders. Ignored
     * without `regions` or `fetch`, and the initial document load keeps using the
     * normal `fetch` pass.
     */
    refreshOnRegionChange?: boolean;
    /**
     * Reject region ids the page does not declare. On the initial load an unknown
     * id renders the 404 error page; an in-app navigation or history move to an
     * unknown id is denied and the previous URL is restored instead of falling
     * back to `defaultRegion`. Off by default, which keeps the canonicalizing
     * default-region fallback.
     */
    strictRegions?: boolean;
    /**
     * Runs before an in-page region change writes history or swaps the view.
     * Throwing (or rejecting) cancels the navigation: the URL, history entry and
     * displayed region stay untouched and the error is reported through
     * `onError`. Not called when the target region is already displayed.
     */
    regionWillLeave?(context: RegionLeaveContext<TData>): void | Promise<void>;
    /**
     * Runs after an in-page region swap or region history move has settled.
     * Errors are reported through `onError` after the swap has committed. The
     * initial document load does not call this hook.
     */
    regionDidEnter?(context: RegionEnterContext): void | Promise<void>;
    /**
     * Id of the displayed region. The runtime owns this value: it writes the id
     * after resolving the URL, so views should only read it (for example to mark
     * the active tab). Do not assign to it from a view.
     */
    readonly region: IStateful<string>;
    /**
     * Outlet content for the active region. Render this state inside the page
     * view; the runtime replaces its value during region switches. Treat it as
     * read-only from application code.
     */
    readonly regionContent: IStateful<unknown>;
    /**
     * Resources owned by the active region. Each activation starts a fresh scope
     * and the previous scope is disposed before the next region renders. Page
     * `resources` are independent and only close when the page is left.
     */
    regionResources: DisposalScope;
    /**
     * Read the server-seeded data for this document at most once.
     *
     * During SSR (no `document`) it returns `this.data` on every call, so server
     * renders are deterministic. In the browser it returns the hydrated payload
     * for the first call of the initial mount and `undefined` for later calls,
     * re-renders and client-side navigations. `page.data` is never modified.
     * The optional generic is a caller-selected type assertion; no runtime check
     * verifies it against the data seeded into the page.
     */
    ssrData<T extends Record<string, unknown> = TData>(): T | undefined;
}
interface PageFetchContext<TData extends Record<string, unknown>> {
    url: YveeURL;
    params: Readonly<Record<string, string>>;
    data: TData;
    signal: AbortSignal;
    resources: DisposalScope;
}
declare class MissingPage extends Page {
    body(): maybePromise<DOM>;
}
declare class FailurePage extends Page {
    status: number;
    body(): maybePromise<DOM>;
}

type Constructor<T = object> = new (...args: any[]) => T;
type Transport = "page" | "socket";
interface RouteEntry<T = unknown> {
    path: string;
    transport: Transport;
    expression: RegExp;
    names: string[];
    controller: Constructor<T>;
}
interface RouteMatch<T> {
    entry: RouteEntry<T>;
    params: Record<string, string>;
}
declare function error(status: number): <T extends Constructor<Page>>(controller: T) => T;
declare const page: (path?: string) => <T extends Constructor>(controller: T) => T;
declare const route: (path?: string) => <T extends Constructor>(controller: T) => T;
declare const socketRoute: (path?: string) => <T extends Constructor>(controller: T) => T;
declare class RouteBook<T = unknown> {
    private readonly base;
    private readonly entries;
    constructor(base?: string);
    add(path: string, controller: Constructor<T>, transport?: Transport): {
        controller: Constructor<T>;
        transport: Transport;
        path: string;
        expression: RegExp;
        names: string[];
    };
    find(path: string, transport?: Transport): RouteMatch<T> | undefined;
    all(transport?: Transport): RouteEntry<T>[];
    /** @internal The declared pattern without the app mount prefix. */
    patternFor(entry: RouteEntry): string;
}
declare const interpolate: (pattern: string, values: Record<string, unknown> | unknown[]) => string;
/** @experimental Names captured by whole `:name` path segments. */
type RouteParamNames<Path extends string> = Path extends `${infer Segment}/${infer Rest}` ? RouteSegmentParamName<Segment> | RouteParamNames<Rest> : RouteSegmentParamName<Path>;
type RouteSegmentParamName<Segment extends string> = Segment extends `:${infer Name}` ? Name : never;
/** @experimental Required values accepted by a typed route's URL builder. */
type RouteParams<Path extends string> = {
    [Name in RouteParamNames<Path>]: string | number;
};
type RouteBuilderArgs<Path extends string> = [
    RouteParamNames<Path>
] extends [never] ? [params?: Record<string, never>] : [params: RouteParams<Path>];
/** @experimental A normalized route path with a compile-time checked URL builder. */
interface DefinedRoute<Path extends string> {
    readonly path: string;
    to(...args: RouteBuilderArgs<Path>): string;
}
/**
 * @experimental Define one route path for registration and typed URL building.
 * Parameter values are encoded with the same behavior as `interpolate`.
 */
declare function defineRoute<const Path extends string>(path: Path): DefinedRoute<Path>;

interface GuardApp<TData extends Record<string, unknown>> {
    data: TData;
    url: IStateful<YveeURL>;
}
/** A guard redirect decision. */
type GuardRedirect = {
    kind: "redirect";
    /** Destination path, optionally carrying its own query and hash. */
    to: string;
    /** Keep the current history entry instead of pushing a new one. */
    replace?: boolean;
    /**
     * Preserves the URL that was rejected as a `returnTo` query parameter on
     * `to`. `true` appends the current request URL (`path + search + hash`);
     * a string appends that explicit value instead. Omit it for a bare redirect.
     */
    returnTo?: boolean | string;
};
type GuardResult = void | {
    kind: "allow";
} | {
    kind: "stop";
} | GuardRedirect;
interface GuardContext<TApp = unknown, TPage = unknown, TData extends Record<string, unknown> = Record<string, unknown>> {
    app: TApp;
    page: TPage;
    url: YveeURL;
    params: Readonly<Record<string, string>>;
    data: TData;
    signal: AbortSignal;
    /**
     * `true` while guards run without a browser `window` (server rendering or
     * Bun), `false` for client-side navigation. Always populated by the guard
     * runner, so guard code can branch without touching globals.
     */
    readonly server: boolean;
}
/**
 * Guard context accepted by the runner before the environment flag is filled
 * in. Existing call sites may omit `server`; `checkGuards` normalizes it to a
 * full `GuardContext` for every guard.
 */
type GuardContextInput<TApp = unknown, TPage = unknown, TData extends Record<string, unknown> = Record<string, unknown>> = Omit<GuardContext<TApp, TPage, TData>, "server"> & {
    readonly server?: boolean;
};
type Guard<TApp = unknown, TPage = unknown, TData extends Record<string, unknown> = Record<string, unknown>> = (context: GuardContext<TApp, TPage, TData>) => GuardResult | Promise<GuardResult>;
/**
 * Guard context for a region becoming active. It is a `GuardContext` with the
 * region transition itself added, so the same guards, decisions and helpers
 * work for pages and regions.
 */
interface RegionGuardContext<TApp = unknown, TPage = unknown, TData extends Record<string, unknown> = Record<string, unknown>> extends GuardContext<TApp, TPage, TData> {
    /** Region id the navigation wants to display. */
    region: string;
    /** Region that was displayed before the change; `undefined` on the initial load. */
    from: string | undefined;
}
/**
 * A guard that runs when its region becomes active. Declare guards per region
 * through `Page.regionGuards`; `stop` keeps the previous region (and URL) and a
 * `redirect` re-enters navigation with the redirect target.
 */
type RegionGuard<TApp = unknown, TPage = unknown, TData extends Record<string, unknown> = Record<string, unknown>> = (context: RegionGuardContext<TApp, TPage, TData>) => GuardResult | Promise<GuardResult>;
type GuardFactory<Args extends unknown[] = [], TContext = GuardContext> = (...args: Args) => (context: TContext) => GuardResult | Promise<GuardResult>;
declare const createGuard: <Args extends unknown[], TContext = GuardContext>(factory: GuardFactory<Args, TContext>) => GuardFactory<Args, TContext>;
declare const use: (...guards: Guard<any, any, any>[]) => <T extends Constructor>(controller: T) => T;
/**
 * Returns `to` with the request URL (`path + search + hash`) appended as an
 * encoded `returnTo` query parameter. Guards can set `returnTo: true` instead;
 * this helper is for building a redirect target by hand.
 */
declare function buildReturnTo(url: YveeURL, to: string): string;
/**
 * Reads and decodes a `returnTo` query parameter from a redirect target, a
 * `URL`, or a parsed `YveeURL`. Returns `undefined` when the parameter is
 * absent, so a login view can fall back to its default destination.
 */
declare function readReturnTo(url: string | URL | YveeURL): string | undefined;

type ContextGuard<C = GuardContext> = (context: C) => GuardResult | Promise<GuardResult>;
type GuardPredicate<C = GuardContext> = (context: C) => boolean | Promise<boolean>;
type GuardRejection = Exclude<GuardResult, void | {
    kind: "allow";
}>;
type GuardFallback<C = GuardContext> = GuardRejection | ((context: C) => GuardRejection | Promise<GuardRejection>);
/** Requires a condition; use a context-derived fallback for redirects. */
declare function requireGuard<C = GuardContext>(predicate: GuardPredicate<C>, fallback?: GuardFallback<C>): ContextGuard<C>;
/** Evaluates guards in order and returns the first stop/redirect decision. */
declare function allGuards<C extends GuardContext<any, any, any> = GuardContext>(...guards: ContextGuard<C>[]): ContextGuard<C>;
/** Runs a guard only when its condition holds. */
declare function whenGuard<C = GuardContext>(predicate: GuardPredicate<C>, guard: ContextGuard<C>): ContextGuard<C>;
/** Validates route parameters before page fetch/render. */
declare function paramsGuard<C extends GuardContext<any, any, any> = GuardContext>(validators: Record<string, (value: string, context: C) => boolean | Promise<boolean>>, fallback?: GuardFallback<C>): ContextGuard<C>;

type Layout = (content: IStateful<unknown[]>) => maybePromise<DOMContext>;
interface YveeOptions {
    base?: string;
    history?: boolean;
    id?: string;
    /** Browser entry directory or JavaScript file URL. Defaults to `.`, which resolves to `./index.js` relative to the app's base URL. */
    client?: string;
    index?: string;
}
interface MountOptions<T> {
    id?: string;
    data?: T;
    class?: string | string[];
    hydrate?: boolean;
    nonce?: string;
}
interface BrowserYveeOptions {
    base?: string;
    id?: string;
    history?: boolean;
}
interface ServerYveeOptions {
    base?: string;
    id?: string;
    client?: string;
    index?: string;
}

declare const REGION_LEVEL: unique symbol;
/** Metadata `regionTree` records for one level id. */
interface RegionLevelMetadata {
    /** View rendered by the bare level id. */
    readonly defaultView: string;
    /** Declared view segments, in declaration order. */
    readonly views: readonly string[];
}
/** Context passed to a level chrome module. */
interface RegionChromeContext {
    /** Page that owns the region. */
    page: Page;
    /** Stateless cache: chrome must not retain state between renders. */
    cache: RegionCache;
    /** Render output of the active child view, to place where the panel belongs. */
    outlet: unknown;
}
/**
 * A lazily imported level chrome module. `default` renders the level shell and
 * places `outlet`; it must be stateless because the surrounding composite region
 * re-renders when the inner view changes.
 */
interface RegionChromeModule {
    /** Render the level chrome around `outlet`. */
    default: (context: RegionChromeContext) => unknown | Promise<unknown>;
    /** Head contributed while the level is displayed, combined with the view head. */
    head?: HeadResult | ((context: {
        page: Page;
    }) => HeadResult | Promise<HeadResult>);
}
/** Imports one level chrome module. */
type RegionChromeLoader = () => Promise<RegionChromeModule>;
/** Configuration accepted by `regionLevel`. */
interface RegionLevelOptions {
    /** Lazy chrome module that renders the shared level shell around the outlet. */
    chrome: RegionChromeLoader;
    /** View shown by the level id (`"analytics"`); defaults to the first `views` key. */
    default?: string;
    /** Child views keyed by their segment after the level id (`"analytics/<view>"`). */
    views: Record<string, RegionLoader>;
}
/**
 * A marked level produced by `regionLevel`. Pass it to `regionTree`; it is not a
 * `RegionLoader`, so nesting one inside `views` is a type error.
 */
interface RegionLevel extends RegionLevelOptions {
    /** Compile-time marker; the runtime never reads it. */
    readonly [REGION_LEVEL]: true;
}
/**
 * Mark a level for `regionTree`: a level id plus chrome around one of its views.
 * Flattens to the level id (its default view) and one `<level>/<view>` id per
 * `views` entry. Two levels are supported by design.
 */
declare function regionLevel(options: RegionLevelOptions): RegionLevel;
/**
 * Flatten a nested region declaration into the flat `regions` map that
 * `Page.regions` expects. Plain loaders are copied through unchanged; each
 * `regionLevel` adds its level id (the default view) and one composite
 * `<level>/<view>` id per view, all rendered inside the level chrome.
 *
 * Level ids and default views are recorded on the result and are readable
 * through `regionLevelIds` and `defaultViewFor`; they never appear as keys.
 */
declare function regionTree(entries: Record<string, RegionLoader | RegionLevel>): Record<string, RegionLoader>;
/**
 * Level ids recorded by `regionTree`, in declaration order; empty for maps
 * without level metadata (such as hand-built `Page.regions`).
 */
declare function regionLevelIds(regions: Record<string, RegionLoader>): readonly string[];
/**
 * Default view of a level id from `regionTree`, or `undefined` for non-level
 * or unknown ids.
 */
declare function defaultViewFor(regions: Record<string, RegionLoader>, regionId: string): string | undefined;

declare global {
    type events<T extends Elements = HTMLElement> = {
        [P in keyof GlobalEventHandlersEventMap]?: ((this: T, e: GlobalEventHandlersEventMap[P]) => void) | undefined;
    } & c_events<T>;
}

/** @experimental The event emitted for a committed browser page view. */
interface SiteAnalyticsEvent {
    readonly name: "page_view";
    readonly eventId: string;
    readonly routePattern: string;
    readonly pathname: string;
    readonly previousRoute?: Readonly<{
        routePattern: string;
        pathname: string;
    }>;
    readonly source: "mount" | "navigation" | "history";
    readonly commitMs: number;
}
/** @experimental Receives one committed page-view event. */
type SiteAnalyticsCallback = (event: SiteAnalyticsEvent) => void | Promise<void>;

type PageLoad = {
    kind: "ready";
    status: number;
    body: unknown[];
    head: HeadConfig;
    /** Head contribution of the initially displayed region, when it declares one. */
    regionHead?: HeadConfig;
    /** Route-level head before the region contribution, for later recombination. */
    baseHead?: HeadConfig;
    /** Matched, normalized registered route pattern for eligible page views. */
    route?: string;
    url: YveeURL;
    page?: Page;
    failure?: unknown;
    dispose?: () => void;
} | {
    kind: "stop";
} | {
    kind: "redirect";
    to: string;
    replace?: boolean;
};

/** Platform-neutral route, guard, head and loading support for app facades. */
declare class YveeAppCore<TData extends Record<string, unknown> = Record<string, unknown>, TApp = unknown> extends HeadDefaults {
    readonly id: string;
    readonly routes: RouteBook;
    data: TData;
    /** @internal */
    readonly pageErrors: Map<number, Constructor<Page<Record<string, unknown>>>>;
    /** @internal */
    readonly globalGuards: Guard<TApp, Page<TData>, TData>[];
    /** @internal */
    layout: Layout | undefined;
    private analyticsCallback?;
    constructor(id: string, base?: string);
    /** @experimental Register the page-view receiver; a later call replaces it. */
    analytics(callback: SiteAnalyticsCallback): this;
    /** @internal Receiver lookup used when a mount-scoped sink consumes a receipt. */
    protected getAnalyticsCallback(): SiteAnalyticsCallback | undefined;
    /** Bind the public facade used in guard contexts and hydration ownership. */
    protected bindApp(app: TApp): void;
    Main(layout?: Layout): this;
    use(...guards: Guard<TApp, Page<TData>, TData>[]): this;
    head(value: HeadResult): this;
    route(path: string): <C extends Constructor<Page>>(controller: C) => C;
    error(code: number, controller: Constructor<Page>): this;
    register(...controllers: Constructor[]): this;
    listRoutes(transport?: Transport): RouteEntry<unknown>[];
    /** Page paths including the base, with parameter names used as sample values. */
    listPaths(): string[];
    protected load(url: YveeURL, signal: AbortSignal, error?: number): Promise<PageLoad>;
}

export { DisposalScope as D, FailurePage as F, Page as P, Ref as R, RouteBook as W, YveeAppCore as Y, Seo as Z, SetStateful as a$, State as a1, StateHook as a2, allGuards as a4, buildReturnTo as a5, createGuard as a6, defaultViewFor as a7, dom as a8, error as a9, HeadDefaults as aO, IDNotConnected as aP, QState as aT, RecState as aU, RecStateful as aV, RefState as aW, SetState as a_, frag as aa, interpolate as ab, keyed as ac, normalizePath as ad, page as ae, paramsGuard as af, readReturnTo as ag, regionLevel as ah, regionLevelIds as ai, regionTree as aj, requireGuard as ak, route as al, toURL as am, use as an, whenGuard as ao, Mapper as aq, Stateful as ar, StateEffect as b0, StateFeedbackError as b1, StateLoaded as b3, assignStateForRouteCommit as b8, loaded as bD, registerRendererState as bQ, registerScopedElement as bR, reserveScopedElement as bS, resolveElementInRoot as bT, shallowEqual as bW, socketRoute as bX, clearScopedElement as bf, defineRoute as bk, encodeKeyedListKey as bp, getElementById as bs, getKeyedListDescriptor as bt, hook as bu, isKeyedList as bz, DOM as c, unregisterScopedElement as c7, useRef as c8, validateKeyedListKeys as c9, Derived as g, MissingPage as v };
export type { SiteAnalyticsCallback as $, RegionChromeModule as A, BrowserYveeOptions as B, Constructor as C, RegionEnterContext as E, Guard as G, HeadConfig as H, IStateful as I, RegionGuard as J, KeyedList as K, Layout as L, MountOptions as M, RegionGuardContext as N, RegionLeaveContext as O, RegionLevel as Q, RegionLevelMetadata as S, RegionLevelOptions as T, RegionLoader as U, RegionModule as V, RouteEntry as X, SeoProps as _, YveeURL as a, SiteAnalyticsEvent as a0, Transport as a3, Cleanup as aA, DOMRenderable as aB, CSSStyle as aC, DOMComponentAttr as aD, DOMComponentProps as aE, DOMEvents as aF, DOMNode as aG, DOMValue as aH, DVal as aI, DefinedRoute as aJ, DerivedOptions as aK, DerivedValue as aL, Disposable as aM, Equality as aN, IRecStateful as aQ, ISetStateful as aR, IntrinsicAttr as aS, RootedElementLookupOptions as aX, RouteParamNames as aY, RouteParams as aZ, RendererStateBinding as ap, Elements as as, StateUpdate as at, EAttr as au, maybePromise as av, YveeOptions as aw, ElementAttributes as ax, SVGAttributes as ay, IntrinsicRefAttributes as az, ContextGuard as b, svgAttr as b$, StateHookOptions as b2, StateOptions as b4, TagNames as b5, aAttr as b6, areaAttr as b7, audioAttr as b9, labelAttr as bA, liAttr as bB, linkAttr as bC, mapAttr as bE, menuAttr as bF, metaAttr as bG, meterAttr as bH, objectAttr as bI, olAttr as bJ, optgroupAttr as bK, optionAttr as bL, outputAttr as bM, paramAttr as bN, progressAttr as bO, qAttr as bP, scriptAttr as bU, selectAttr as bV, sourceAttr as bY, statefulValue as bZ, styleAttr as b_, baseAttr as ba, blockquoteAttr as bb, buttonAttr as bc, c_events as bd, canvasAttr as be, colAttr as bg, colgroupAttr as bh, contenteditableAttr as bi, dataAttr as bj, delAttr as bl, detailsAttr as bm, dialogAttr as bn, embedAttr as bo, fieldsetAttr as bq, formAttr as br, iframeAttr as bv, imgAttr as bw, inputAttr as bx, insAttr as by, svgETextAttr as c0, svgIntrinsicAttr as c1, tdAttr as c2, textareaAttr as c3, thAttr as c4, timeAttr as c5, trackAttr as c6, videoAttr as ca, ServerYveeOptions as cb, DOMAttr as d, DOMComponent as e, DOMContext as f, GuardApp as h, GuardContext as i, GuardContextInput as j, GuardFactory as k, GuardFallback as l, GuardPredicate as m, GuardRedirect as n, GuardRejection as o, GuardResult as p, HeadResult as q, KeyedListKey as r, KeyedListOptions as s, KeyedListSource as t, KeyedRow as u, PageFetchContext as w, RegionCache as x, RegionChromeContext as y, RegionChromeLoader as z };
