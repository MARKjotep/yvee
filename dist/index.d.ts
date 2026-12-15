/// <reference path="./assets.d.ts" />
import { H as HeadConfig, ar as RendererDeliveryGate, as as RendererStateBinding, at as Mapper, au as Stateful, av as Elements, aw as StateUpdate, ax as maybePromise, c as DOM, ay as EAttr, Z as RouteBook, I as IStateful, Y as YveeAppCore, a as YveeURL, D as DisposalScope, az as YveeOptions, L as Layout, G as Guard, P as Page, q as HeadResult, C as Constructor, a5 as Transport, _ as RouteEntry, M as MountOptions, d as DOMAttr, f as DOMContext, aA as ElementAttributes, aB as SVGAttributes, aC as IntrinsicRefAttributes, aa as dom, aD as Cleanup, aE as DOMRenderable } from './chunks/core.d-BoS_rx-C.js';
export { aF as CSSStyle, b as ContextGuard, e as DOMComponent, aG as DOMComponentAttr, aH as DOMComponentProps, aI as DOMEvents, aJ as DOMNode, aK as DOMValue, aL as DVal, aM as DefinedRoute, g as Derived, aN as DerivedOptions, aO as DerivedValue, aP as Disposable, aQ as Equality, F as FailurePage, h as GuardApp, i as GuardContext, j as GuardContextInput, k as GuardFactory, l as GuardFallback, m as GuardPredicate, n as GuardRedirect, o as GuardRejection, p as GuardResult, aR as HeadDefaults, aS as IDNotConnected, aT as IRecStateful, aU as ISetStateful, aV as IntrinsicAttr, K as KeyedList, r as KeyedListKey, s as KeyedListOptions, t as KeyedListSource, u as KeyedRow, v as LayoutContext, w as MissingPage, x as PageFetchContext, y as PageLeaveContext, aW as QState, aX as RecState, aY as RecStateful, R as Ref, aZ as RefState, z as RegionCache, A as RegionChromeContext, E as RegionChromeLoader, J as RegionChromeModule, N as RegionEnterContext, O as RegionGuard, Q as RegionGuardContext, S as RegionLeaveContext, T as RegionLevel, U as RegionLevelMetadata, V as RegionLevelOptions, W as RegionLoader, X as RegionModule, a_ as RootedElementLookupOptions, a$ as RouteParamNames, b0 as RouteParams, $ as Seo, a0 as SeoProps, b1 as SetState, b2 as SetStateful, a1 as SiteAnalyticsCallback, a2 as SiteAnalyticsEvent, a3 as State, b3 as StateEffect, b4 as StateFeedbackError, a4 as StateHook, b5 as StateHookOptions, b6 as StateLoaded, b7 as StateOptions, b8 as TagNames, b9 as aAttr, a6 as allGuards, ba as areaAttr, bb as assignStateForRouteCommit, bc as audioAttr, bd as baseAttr, be as blockquoteAttr, a7 as buildReturnTo, bf as buttonAttr, bg as c_events, bh as canvasAttr, bi as clearScopedElement, bj as colAttr, bk as colgroupAttr, bl as contenteditableAttr, a8 as createGuard, bm as dataAttr, a9 as defaultViewFor, bn as defineRoute, bo as delAttr, bp as detailsAttr, bq as dialogAttr, br as embedAttr, bs as encodeKeyedListKey, ab as error, bt as fieldsetAttr, bu as formAttr, ac as frag, bv as getElementById, bw as getKeyedListDescriptor, bx as hook, by as iframeAttr, bz as imgAttr, bA as inputAttr, bB as insAttr, ad as interpolate, bC as isKeyedList, ae as keyed, bD as labelAttr, bE as liAttr, bF as linkAttr, bG as loaded, bH as mapAttr, bI as menuAttr, bJ as metaAttr, bK as meterAttr, af as normalizePath, bL as objectAttr, bM as olAttr, bN as optgroupAttr, bO as optionAttr, bP as outputAttr, ag as page, bQ as paramAttr, ah as paramsGuard, bR as prepareStateForRouteCommit, bS as progressAttr, bT as qAttr, ai as readReturnTo, aj as regionLevel, ak as regionLevelIds, al as regionTree, bU as registerRendererState, bV as registerScopedElement, am as requireGuard, bW as reserveScopedElement, bX as resolveElementInRoot, an as route, bY as scriptAttr, bZ as selectAttr, b_ as shallowEqual, b$ as socketRoute, c0 as sourceAttr, c1 as statefulValue, c2 as styleAttr, c3 as svgAttr, c4 as svgETextAttr, c5 as svgIntrinsicAttr, c6 as tdAttr, c7 as textareaAttr, c8 as thAttr, c9 as timeAttr, ao as toURL, ca as trackAttr, cb as unregisterScopedElement, ap as use, cc as useRef, cd as validateKeyedListKeys, ce as videoAttr, aq as whenGuard } from './chunks/core.d-BoS_rx-C.js';
import { O as OutputBudget, S as ServerRenderer, a as ServerRequest, b as ServerOptions } from './chunks/server.d-DqXnO3fp.js';
export { c as ServerDataContext, d as ServerOutputLimitError, e as ServerStatusResult } from './chunks/server.d-DqXnO3fp.js';

/** Synchronous, nestable batching. Values change immediately; subscribers see the final values. */
declare function batch<T>(callback: () => T): T;

type ScopeConfig = Record<string, object>;

interface ScopeSet<C extends ScopeConfig> {
    use<Name extends keyof C & string>(name: Name): C[Name];
}
/** Shared named objects, exposed through the static register/use interface. */
declare class _Scope {
    private constructor();
    /** An independent container. It never publishes values to global Scope/Field. */
    static create<C extends ScopeConfig>(config: C): ScopeSet<C>;
    static register<C extends ScopeConfig>(config: C): ScopeSet<C>;
    /** Prefer the typed handle returned by register when it is available. */
    static use<TValue extends object>(name: string): TValue;
}
/** Describes the static interface of the Scope class. */
interface ScopeStatic {
    create<C extends ScopeConfig>(config: C): ScopeSet<C>;
    register<C extends ScopeConfig>(config: C): ScopeSet<C>;
    /** Caller-selected type only; no runtime validator checks the returned value. */
    use<TValue extends object>(name: string): TValue;
}
type Scope = _Scope;
declare const Scope: ScopeStatic;

type ScopeDecorator<V> = <This>(value: undefined, context: ClassFieldDecoratorContext<This, V>) => (this: This, initialValue: V) => V;
type ScopeProxy<T extends object> = {
    readonly [K in keyof T]: ScopeDecorator<T[K]>;
};
interface FieldScopeSet<C extends ScopeConfig> {
    use<Name extends keyof C & string>(name: Name): ScopeProxy<C[Name]>;
}
/** Standard class-field decorators backed by the same registry as Scope. */
declare class _FieldScope {
    static register<C extends ScopeConfig>(config: C): FieldScopeSet<C>;
    static use<T extends object>(name: string): ScopeProxy<T>;
}
/**
 * Describes the static interface of the Field class
 */
interface FieldScopeStatic {
    register<C extends ScopeConfig>(config: C): FieldScopeSet<C>;
    use<T extends object>(name: string): ScopeProxy<T>;
}
type Field = _FieldScope;
declare const Field: FieldScopeStatic;

declare class Stored<T extends Record<PropertyKey, unknown>> {
    private readonly state;
    private readonly dev;
    constructor(initial: T, options?: {
        dev?: boolean;
    });
    get __(): T;
    bind(values: Partial<T>): void;
    set<K extends keyof T, P extends keyof T[K]>(key: K, prop: P, value: T[K][P]): void;
    fn<R>(fn: (state: T) => R): () => R;
    safe<K extends keyof T>(key: K): NonNullable<T[K]>;
}

type successStatus<T extends Record<string, unknown> = {}> = {
    success: boolean;
    data: T;
    message?: string;
};
type errorStatus = {
    success: boolean;
    error: {
        message: string;
        code: string;
    } & Record<string, unknown>;
};

type EventHandler = (event: MessageEvent) => void;
type EventMap = Record<string, EventHandler>;
declare class EventStream {
    readonly url: string;
    readonly stream: EventSource;
    private readonly handlers;
    private closed;
    constructor(url: string, withCredentials?: boolean);
    on(events: EventMap): this;
    off(eventName?: string, handler?: EventHandler): this;
    close(): void;
}
/** @deprecated Prefer dedicated eventStreams(); retain EventStream when sharing a connection intentionally. */
declare function eventStream(url: string, withCredentials?: boolean): EventStream;

type ColumnType = "text" | "integer" | "number" | "boolean" | "date" | "json";
/** Validation and index metadata; IndexedDB itself is schemaless. */
declare class Column {
    readonly type: ColumnType;
    primaryKey: boolean;
    required: boolean;
    isUnique: boolean;
    indexed: boolean;
    autoIncrement: boolean;
    hasDefault: boolean;
    private defaultValue;
    constructor(type: ColumnType);
    get primary(): this;
    get notNull(): this;
    get index(): this;
    get unique(): this;
    get defaultNow(): this;
    default(value: unknown | (() => unknown)): this;
    value(): unknown;
    validate(name: string, value: unknown): void;
}
declare const t: {
    text: () => Column;
    int: () => Column;
    number: () => Column;
    boolean: () => Column;
    timestamp: () => Column;
    json: () => Column;
    serial: () => Column;
};

declare class Schema<T extends object> {
    readonly table: string;
    private readonly definitions;
    readonly keyPath: string;
    readonly autoIncrement: boolean;
    constructor(table: string, definitions: Record<keyof T, Column>);
    entries(): Array<[string, Column]>;
    prepare(input: Partial<T>): T;
    /** Call only within an IndexedDB versionchange transaction. */
    upgrade(db: IDBDatabase, transaction: IDBTransaction): void;
}

declare class DbRepository<T extends object> {
    private readonly db;
    readonly schema: Schema<T>;
    constructor(db: IDBDatabase, schema: Schema<T>);
    insert(input: Partial<T>): Promise<IDBValidKey>;
    /** Replaces the whole record, or inserts it when its key does not exist. */
    put(input: Partial<T>): Promise<IDBValidKey>;
    find(key: IDBValidKey): Promise<T | undefined>;
    findAll(query?: IDBValidKey | IDBKeyRange, limit?: number): Promise<T[]>;
    findByIndex(name: keyof T & string, query?: IDBValidKey | IDBKeyRange, limit?: number): Promise<T[]>;
    private readAll;
    /** Reads and patches the record in the same atomic transaction. */
    update(key: IDBValidKey, changes: Partial<T>): Promise<T | undefined>;
    count(query?: IDBValidKey | IDBKeyRange): Promise<number>;
    delete(key: IDBValidKey | IDBKeyRange): Promise<void>;
    clear(): Promise<void>;
}

type StoreSchema = Pick<Schema<object>, "table" | "keyPath" | "autoIncrement" | "entries" | "upgrade">;
interface OpenOptions {
    /** Useful for tests or a worker-specific factory. Defaults to globalThis.indexedDB. */
    factory?: IDBFactory;
    /** Ask other tabs to close their connections. The open request remains pending. */
    onBlocked?: (event: IDBVersionChangeEvent) => void;
    /** Runs after declared stores/indexes are created. Queue IDB requests synchronously. */
    upgrade?: (db: IDBDatabase, transaction: IDBTransaction, oldVersion: number, newVersion: number) => void;
}
declare class IndexedDatabase {
    readonly connection: IDBDatabase;
    private readonly schemas;
    private constructor();
    static open(name: string, version: number, schemas: readonly StoreSchema[], options?: OpenOptions): Promise<IndexedDatabase>;
    repository<T extends object>(schema: Schema<T>): DbRepository<T>;
    close(): void;
}

/** Selects one of two values using a boolean condition. */
declare function Toggled<T>(bool: boolean, value: T): T | undefined;
declare function Toggled<T, U>(bool: boolean, value: T, otherwise: U): T | U;

/** Attribute definitions and CSS/code are application-authored; values may be untrusted. */
declare function validateAttribute(name: string, value: unknown): void;

type HeadCleanup = (() => void) & {
    ready: Promise<void>;
    activate(): Promise<void>;
    cancel(): void;
};
declare function applyHead(config: HeadConfig, owner: string, options?: {
    keepExisting?: boolean;
    deferTitle?: boolean;
    /** Set only when an accepted outgoing view can remain on screen on failure. */
    hasAcceptedView?: boolean;
    idSeed?: string;
    nonce?: string;
    documentLanguage?: string | undefined;
    /** App id used to distinguish same-app base ownership from nested apps. */
    baseScope?: string;
}): HeadCleanup;

/** Generates a sequence of hierarchical DOM IDs for rendered nodes. */
declare class Idm {
    readonly nonce?: string | undefined;
    readonly scopedTargets: boolean;
    scopedRow?: string | undefined;
    private counter;
    private readonly baseId;
    constructor(seed?: string, counter?: number, nonce?: string | undefined, scopedTargets?: boolean, scopedRow?: string | undefined);
    /** Resumes the sequence from an ID previously generated by this class. */
    static fromId(id: string, nonce?: string, scopedTargets?: boolean, scopedRow?: string): Idm;
    get id(): string;
    get nextId(): string;
    get childId(): Idm;
    takeScopedRow(): string | undefined;
    append(prefix?: string): Idm;
}

/** Identifies the plan entry that writes a target's children. `nodeKey` locates it at bind time. */
interface RendererContentTarget<T = unknown> {
    readonly id: string;
    readonly render: (value: T) => Promise<{
        html: string;
        oz: OZ;
    }>;
}
/** Exact top-level nodes owned by one installation, including any bound root. */
interface RendererBindingRoot {
    readonly nodes: readonly Node[];
}
/** One installation and its owned descendants. Object identity is the generation. */
interface RendererBindingGeneration {
    readonly root: RendererBindingRoot;
    readonly ready: Promise<void>;
    /** Exact state registrations acquired by this generation after `ready`. */
    readonly preinstalled: readonly RendererStateBinding[];
    /** Exact acquired registrations for one source object. */
    registrationsFor?(source: object): readonly RendererStateBinding[];
    pause(): void;
    resume(): void;
    /** Disconnect attempt cancellation after ownership is transferred to the mount. */
    adopt?(): void;
    retire(): void;
}
/** Private mount hook for dynamic exact-node branches such as keyed rows. */
interface ManagedRendererOwnerContext {
    readonly gate?: RendererDeliveryGate;
    registerBranch(target: Element, generation: RendererBindingGeneration): void;
    retireGeneration(target: Element, generation: RendererBindingGeneration): void;
    retireBranch(target: Element): void;
    trackKeyedOwner(target: Element, active: () => boolean): () => void;
    sweepDisconnectedKeyedOwners(): void;
}

/** Private source-preserving description of one renderer binding in a plan. */
interface RendererBindingPlan<T = unknown> {
    readonly source: Stateful<T>;
    readonly callback: (this: Elements, value: T, update: StateUpdate) => unknown;
    readonly phase: "update" | "loaded";
    readonly nodeKey: string;
    readonly setup: (id: string) => Promise<() => void>;
    readonly setupIdentity: object;
    /** Absent for bindings that belong to the element rather than its children. */
    readonly contentTarget?: RendererContentTarget<T>;
}
interface DeferredAttributeValue {
    readonly __boundedAttributeValue: true;
    readonly value: unknown;
    readonly attributeName?: string;
}
type AttributeSegment = string | DeferredAttributeValue;
declare class CATT {
    xid: string;
    IDM: Idm;
    map: Mapper<string, AttributeSegment[]>;
    states: ((id: string) => Promise<() => void>)[];
    /** Binding metadata accompanies legacy closures until managed acquisition is wired. */
    bindingPlans: RendererBindingPlan<any>[];
    events: Mapper<string, (...arg: any) => any>;
    OZ: OZ;
    private internalId?;
    scoped: boolean;
    boundedAttributes: boolean;
    proposedValues: ReadonlyMap<object, unknown>;
    constructor(xid: string, IDM?: Idm, _OZ?: OZ);
    ownerTag: string;
    addOwner(id: string, activate: (element: Elements, managed?: boolean, ownerContext?: ManagedRendererOwnerContext) => () => void): void;
    addBinding<T>(binding: RendererBindingPlan<T>): this;
    stateValue<T>(state: Stateful<T>): T;
    setScopedRow(id: string): void;
    attr_push(key: string, val: any, pre?: string): void;
    get attr(): string;
    /** Serialize and charge the complete attribute sequence in document order. */
    renderAttrBudgeted(budget: OutputBudget, skipKeys?: ReadonlySet<string>): string;
    set id(id: string);
    get id(): string | undefined;
    setId(id: string): void;
}

declare class OZ {
    private readonly scopedTargets;
    private readonly pendingTargets;
    private readonly pendingOwners;
    private readonly owners;
    private readonly activeOwners;
    private readonly tokens;
    private readonly stageOwners;
    private events;
    private states;
    private readonly bindingPlans;
    /** Exact source records preserved by this plan, including nested OZ.push calls. */
    get bindings(): readonly RendererBindingPlan[];
    /** Split managed resources into layout and exact content-target lifetimes. */
    partitionByContentTarget(root: ParentNode & {
        readonly nodeType: number;
    }, layoutTarget?: Element): {
        target: Element | undefined;
        plan: OZ;
    }[];
    /** Acquires the captured plan against one exact root. Legacy RPS remains available. */
    bindRendererGeneration(root: ParentNode & {
        readonly nodeType: number;
    }, signal?: AbortSignal, autoResume?: boolean, ownerContext?: ManagedRendererOwnerContext, deliveryGate?: RendererDeliveryGate): {
        root: {
            nodes: Node[];
        };
        readonly preinstalled: RendererStateBinding[];
        registrationsFor(source: object): RendererStateBinding[];
        ready: Promise<void>;
        pause(): void;
        resume(): void;
        adopt(): void;
        retire(): void;
    };
    private windowEvents;
    private documentEvents;
    private readonly windowListenerStops;
    private readonly documentListenerStops;
    private resetST;
    private resetEV;
    get keys(): string[];
    get ownerKeys(): string[];
    addOwner(id: string, activate: (element: Elements, managed?: boolean, ownerContext?: ManagedRendererOwnerContext) => () => void): this;
    addScopedTarget(id: string, rowScope?: string): this;
    set(catt: CATT): this;
    push(_OZ: this): this;
    stage(isCurrent?: () => boolean, stageOwner?: object): Promise<this>;
    get processWindowEvents(): this;
    get processDocumentEvents(): this;
    reset(id: string[]): this;
    resetScope(prefix: string): this;
    private resetOwners;
    private resetDisconnectedOwners;
    RPS(oz?: this, isCurrent?: () => boolean): Promise<this>;
}

interface RenderedDOM {
    ctx: string;
    oz: OZ;
    id: string | undefined;
}
/** Internal SSR variant; the public low-level renderDom contract stays unchanged. */
declare function renderDomWithBudget(node: maybePromise<DOM>, pid?: Idm | string, budget?: OutputBudget, signal?: AbortSignal, proposedValues?: ReadonlyMap<object, unknown>): Promise<RenderedDOM>;

declare const attr_value: (value: unknown, attributeName?: string) => string;

declare class ATTR {
    attr: EAttr;
    constructor(attr?: EAttr);
    get(catt: CATT, attr?: EAttr, pre?: string): void;
    /** SSR path; CATT charges the complete serialized attribute sequence in order. */
    getBounded(catt: CATT): void;
    private populate;
    unload<T>(x: string): T | undefined;
}

type renderedDom = RenderedDOM;
declare function renderDom(node: maybePromise<DOM>, pid?: Idm | string): Promise<RenderedDOM>;

interface SocketRouteSource {
    routes: RouteBook;
}
type MessageFailure = 'parse' | 'validation' | 'handler';
/** Lifecycle of a socket connection: waiting to connect or retry, open, or closed/disposed. */
type SocketConnectionState = 'connecting' | 'open' | 'closed';
interface JsonMessageOptions<T> {
    validate?: (value: unknown) => value is T;
    onError?: (error: unknown, phase: MessageFailure, event: MessageEvent) => void;
}
interface SocketLoadOptions {
    signal?: AbortSignal;
    /** No retries by default. The retry budget resets when a connection opens. */
    retry?: {
        attempts: number;
        delay?: number;
        maxDelay?: number;
        shouldRetry?: (event: CloseEvent, retryNumber: number) => boolean;
    };
}
declare class SocketController {
    connection?: WebSocket;
    path: string;
    params: Record<string, string>;
    /**
     * Reactive connection state, bindable from a view like `app.loading`.
     * Starts as `"connecting"`, becomes `"open"` once the native socket opens and
     * queued frames flush, and `"closed"` when the socket closes or the hub
     * disposes the controller. Retries cycle `"closed"` back to `"connecting"`.
     */
    readonly state: IStateful<SocketConnectionState>;
    private queue;
    private disposed;
    open(_event: Event): void;
    message(_event: MessageEvent): void | Promise<void>;
    close(_event: CloseEvent): void;
    error(_event: Event): void;
    messageError(error: unknown, phase: MessageFailure, _event: MessageEvent): void;
    /**
     * Sends a JSON frame, queueing it in FIFO order while the socket is missing
     * or not open. Queued frames flush once when the connection opens, including
     * after a retry reconnect. Frames sent to a disposed controller are dropped.
     * The queue is unbounded while waiting, so senders should avoid producing
     * frames faster than the connection can open. Never throws: serialization
     * and native send failures are logged and the frame is skipped.
     *
     * Unlike `sendJson`, this does not drop frames sent before the socket opens.
     */
    send(value: unknown): void;
    /** Fire-and-forget: silently drops the frame unless the socket is open now. */
    sendJson(value: unknown): void;
    /** @internal Binds the native socket and enters `"connecting"`. */
    attach(socket: WebSocket): void;
    /** @internal Enters `"open"`; the hub flushes queued frames after the `open` hook. */
    opened(): void;
    /** @internal Sends queued frames in FIFO order if the socket is open. */
    flush(): void;
    /** @internal Enters `"closed"`; queued frames survive for a retry reconnect. */
    closed(): void;
    /** @internal Disposes the controller: clears queued frames and enters `"closed"`. */
    dispose(): void;
    private transmit;
    onMessage<T = unknown>(handler: (value: T, event: MessageEvent) => void | Promise<void>, options?: JsonMessageOptions<T>): this;
}
declare class SocketHub {
    private readonly app;
    private readonly connections;
    constructor(app: SocketRouteSource);
    load(path: string, options?: SocketLoadOptions): SocketController;
    unload(path: string): void;
    closeAll(): void;
}

/**
 * The value returned by `render()` can be called on a server to create HTML.
 * In a browser it also behaves like the mount promise for backwards-compatible
 * client startup (`app.render().then(...)`).
 */
type RenderResult<T extends Record<string, unknown>> = ServerRenderer<T> & Promise<() => void> & {
    /**
     * The Yvee instance that produced this renderer; call `listPaths()` or
     * `listRoutes()` on it from bundles, tests, and static-export tooling.
     */
    readonly app: Yvee<T>;
};
declare class Yvee<T extends Record<string, unknown> = Record<string, unknown>> extends YveeAppCore<T, Yvee<T>> {
    readonly url: IStateful<YveeURL>;
    readonly loading: IStateful<boolean>;
    readonly socket: SocketHub;
    private readonly hasGeneratedId;
    readonly history: {
        navigate: (path: string | YveeURL, state?: Record<string, unknown>) => void;
        replace: (path: string | YveeURL, state?: Record<string, unknown>) => void;
        back: () => void;
        forward: () => void;
    };
    resources: DisposalScope;
    private readonly root;
    private readonly browser;
    private readonly makeServer;
    onError?: (error: unknown, url: YveeURL) => void;
    constructor(options?: YveeOptions);
    Main(layout?: Layout): this;
    use(...guards: Guard<Yvee<T>, Page<T>, T>[]): this;
    head(value: HeadResult): this;
    route(path: string): <C extends Constructor<Page>>(controller: C) => C;
    error(code: number, controller: Constructor<Page>): this;
    register(...controllers: Constructor[]): this;
    listRoutes(transport?: Transport): RouteEntry<unknown>[];
    listPaths(): string[];
    /** Render a concrete route URL to a complete HTML document without mounting. */
    renderHTML(url: ServerRequest<T>["url"], options?: Omit<ServerRequest<T>, "url">): Promise<string>;
    render(options?: MountOptions<T>): RenderResult<T>;
    dispose(): void;
    server(options?: ServerOptions<T>): ServerRenderer<T>;
}

/**
 * Automatic JSX runtime for Yvee (`"jsx": "react-jsx"`,
 * `"jsxImportSource": "yvee"`).
 *
 * Bun and TypeScript import `jsx`/`jsxs` from `yvee/jsx-runtime` (or `jsxDEV`
 * from `yvee/jsx-dev-runtime` in development). JSX children arrive on the
 * props object here and are forwarded to {@link dom} as rest arguments, so
 * component authors keep the usual `(props, ...children)` contract. Nothing
 * needs to be imported in `.tsx` files; classic `dom`/`frag` usage keeps
 * working unchanged.
 */
type JsxType = Parameters<typeof dom>[0];
type JsxProps = Record<string, unknown> & {
    children?: DOMContext | undefined;
};
/**
 * Compile target for a JSX element with zero or one child.
 *
 * Bun and TypeScript call this from automatic-runtime output; it renders the
 * element through {@link dom} and returns the same promise.
 */
declare function jsx(type: JsxType, props: JsxProps | null, key?: unknown): Promise<DOM>;
/**
 * Compile target for a JSX element with multiple static children.
 *
 * Behaves like {@link jsx}: array `children` are forwarded as rest arguments.
 */
declare function jsxs(type: JsxType, props: JsxProps | null, key?: unknown): Promise<DOM>;
/**
 * Development-runtime compile target.
 *
 * Identical to {@link jsx}; the source/self debugging arguments are accepted
 * for compatibility and ignored.
 */
declare function jsxDEV(type: JsxType, props: JsxProps | null, key?: unknown, _isStatic?: boolean, _source?: unknown, _self?: unknown): Promise<DOM>;
/**
 * JSX fragment component (`<>…</>`).
 *
 * Null or omitted attributes are accepted because the automatic runtime does
 * not pass a props object for fragments.
 */
declare function Fragment(attr?: DOMAttr | null, ...ctx: DOMContext[]): Promise<DOM>;
/**
 * JSX types resolved by TypeScript from the `jsxImportSource` module when the
 * automatic runtime is enabled.
 *
 * This namespace is scoped to the automatic runtime module. The classic
 * `dom` factory exposes its own scoped `JSX` namespace; Yvee adds no global
 * `JSX` declaration, so other JSX libraries can coexist in the same project.
 */
declare namespace JSX {
    export type Element = maybePromise<DOM>;
    type IntrinsicAttributeMap = ElementAttributes & SVGAttributes;
    type IntrinsicElementProps = IntrinsicRefAttributes<IntrinsicAttributeMap> & {
        [Tag in keyof IntrinsicAttributeMap]: {
            children?: DOMContext | undefined;
        };
    };
    /**
     * Intrinsic tags can be extended by consumers through module augmentation:
     * `declare module "yvee/jsx-runtime" { namespace JSX { interface
     * IntrinsicElements { "my-tag": MyTagProps } } }`.
     */
    export interface IntrinsicElements extends IntrinsicElementProps {
    }
    /**
     * Allows JSX children on components whose props type does not declare
     * `children`.
     *
     * The automatic runtime type-checker merges children into the attribute
     * object; Yvee forwards them to components as rest arguments, never on
     * `props`, so this only satisfies the attribute merge.
     */
    export interface IntrinsicAttributes {
        children?: DOMContext | undefined;
    }
    export {};
}

/**
 * `true` when the module is evaluated in a browser (a global `window` exists).
 *
 * Evaluated once at module scope with `typeof window`, so importing this module
 * during server rendering or in Bun never throws. Use it in guards, pages and
 * auth helpers instead of repeating `typeof window === "undefined"` checks.
 */
declare const isClient: boolean;

type StoreName = "localStorage" | "sessionStorage";

interface StorageSchema<T> {
    version: number;
    validate: (value: unknown) => value is T;
    fallback: () => T;
    /** Destination version -> migration from the preceding version. */
    migrations?: Readonly<Record<number, (value: unknown) => unknown>>;
}
interface StorageChange {
    key: string | null;
    oldValue: string | null;
    newValue: string | null;
}
interface StorageWatchOptions {
    signal?: AbortSignal;
    scope?: DisposalScope;
}
declare class VersionedValue<T> {
    private readonly store;
    private readonly base;
    private readonly schema;
    readonly key: string;
    constructor(store: BrowserStore, base: string, schema: StorageSchema<T>);
    get(): T;
    set(value: T): this;
    remove(): this;
    watch(callback: (change: StorageChange) => void, options?: StorageWatchOptions): Cleanup;
    private check;
}
declare class StoredValue<T = unknown> {
    private readonly storeName;
    readonly key: string;
    private current;
    constructor(storeName: StoreName, key: string, current: T);
    get value(): T;
    set value(value: T);
    set(value: T): this;
    save(): this;
    remove(): this;
    as: {
        str: () => string;
        int: () => number;
        float: () => number;
        bool: () => boolean;
        /** Caller-selected assertion; this conversion does not validate JSON. */
        json: <R = unknown>() => R;
    };
    private storage;
}
declare class BrowserStore {
    private readonly storeName;
    constructor(storeName: StoreName);
    versioned<T>(key: string, schema: StorageSchema<T>): VersionedValue<T>;
    /** Native storage events from other documents; same-document writes do not notify. */
    watch(key: string, callback: (change: StorageChange) => void, { signal, scope }?: StorageWatchOptions): Cleanup;
    /**
     * Validated read: parses the stored JSON and returns its value only when it
     * passes `validate`; otherwise `.value` is `undefined`. Invalid entries are
     * left in storage, so call `.remove()` to discard them. A function argument
     * is always treated as a validator.
     */
    get<T>(key: string, validate: (value: unknown) => value is T): StoredValue<T | undefined>;
    /**
     * Trusts the fallback's generic type for parsed JSON; it does not validate
     * stored data. An explicit type argument is a caller assertion. Use the
     * validator overload for untrusted values.
     */
    get<T = unknown>(key: string, fallback?: T): StoredValue<T | undefined>;
    /** Writes immediately; storage/serialization failures propagate to the caller. */
    set<T>(key: string, value: T): StoredValue<T>;
    remove(key: string): this;
    has(key: string): boolean;
    private storage;
}
declare const local: BrowserStore;
declare const session: BrowserStore;

/**
 * Non-success HTTP response. `body` holds the parsed JSON error body when one
 * was readable. The message is the explicit `message` argument, then a string
 * `error` or `message` field on `body`, then `HTTP <status> <statusText>`.
 */
declare class HTTPError extends Error {
    readonly response: Response;
    /** Parsed JSON body of the response, or `undefined` when it was not JSON. */
    readonly body?: unknown;
    constructor(response: Response, message?: string, body?: unknown);
    /**
     * Builds an `HTTPError` after cloning the response and parsing its JSON body.
     * The clone is taken first, so `response` stays readable for other callers.
     * Parse failures leave `body` undefined.
     */
    static fromResponse(response: Response, message?: string): Promise<HTTPError>;
}
interface RequestRetry {
    /** Additional attempts, from 0 to 5. Only GET, HEAD and OPTIONS may retry. */
    attempts: number;
    delayMs?: number;
    /** @experimental Use bounded exponential backoff with full jitter by default. */
    backoff?: "exponential";
    /** @experimental Maximum exponential delay in milliseconds; defaults to 30,000. */
    maxDelayMs?: number;
    /** @experimental Disable full jitter for deterministic exponential delays. */
    jitter?: boolean;
}
interface CsrfOptions {
    /** Header carrying the token. Defaults to `x-csrf-token`. */
    header?: string;
    /** JSON body field carrying the token. Defaults to `csrfToken`. */
    field?: string;
    /** Token minting endpoint. Defaults to `/csrf`; `false` disables minting. */
    endpoint?: string | false;
    /** Additional origins allowed for CSRF protected requests and token minting. */
    allowedOrigins?: readonly string[];
}
interface JSONRequestOptions<T> extends RequestInit {
    validate: (value: unknown) => value is T;
    retry?: RequestRetry;
    fetch?: typeof globalThis.fetch;
    /** @experimental Receives redacted request failure details; callback errors are ignored. */
    onDiagnostic?: (diagnostic: {
        kind: "network" | "http" | "parse" | "validation" | "timeout" | "cancelled" | "other";
        status?: number;
    }) => void;
    /**
     * Attaches a CSRF token to the request header and, for a JSON body, a body
     * field. `true` uses the `x-csrf-token` header, the `csrfToken` field, the
     * `csrf_token` cookie, a `meta[name="csrf-token"]` tag, then a cached or
     * freshly minted token from `GET /csrf`. Existing body fields are never
     * overwritten.
     */
    csrf?: boolean | CsrfOptions;
}
/** Fetches JSON and optionally reports a redacted diagnostic at failure. */
declare function requestJSON<T>(input: RequestInfo | URL, options: JSONRequestOptions<T>): Promise<T>;
interface FormRequestOptions<T> extends Omit<RequestInit, "body"> {
    /** JSON payload, serialized as the request body. Ignored when `body` is set. */
    data?: unknown;
    /** Raw body such as `FormData`; takes precedence over `data`. */
    body?: BodyInit | null;
    /** Optional validator for the parsed JSON success payload. */
    validate?: (value: unknown) => value is T;
    /** CSRF options forwarded to `requestJSON`. */
    csrf?: boolean | CsrfOptions;
    fetch?: typeof globalThis.fetch;
    /** @experimental Adds a redacted failure diagnostic to the result. */
    diagnostics?: true;
}
interface FormResult<T> {
    ok: boolean;
    /** HTTP status, or `0` when no response was received. */
    status: number;
    data?: T | undefined;
    /** Server error text when available, otherwise the failure message. */
    error?: string | undefined;
    /** @experimental Present only when `FormRequestOptions.diagnostics` is true and the request fails. */
    diagnostic?: {
        kind: "network" | "http" | "parse" | "validation" | "timeout" | "cancelled" | "other";
        status?: number;
    };
}
/**
 * Submits a JSON or `FormData` body without throwing.
 * HTTP and network failures resolve to `{ ok: false, status, error }`; a
 * missing response reports status `0`. A 204/205 success has no `data`.
 */
declare function requestForm<T = unknown>(url: string | URL, options?: FormRequestOptions<T>): Promise<FormResult<T>>;

/**
 * Reads a cookie from `document.cookie` in the browser.
 * Returns `undefined` without a `document` or when the cookie is absent.
 * Values are decoded once; a malformed percent-encoding returns the raw value.
 */
declare function readCookie(name: string): string | undefined;

interface StreamHandlers {
    open?: (event: Event) => void;
    error?: (event: Event) => void;
    message?: (event: MessageEvent) => void;
    [name: string]: ((event: MessageEvent) => void) | ((event: Event) => void) | undefined;
}
interface StreamOptions extends EventSourceInit {
    signal?: AbortSignal;
}
/** Dedicated EventSource; native SSE reconnection continues until close/abort. */
declare function eventStreams(url: string, handlers?: StreamHandlers, options?: StreamOptions): EventSource;

/** JSON data only: rejects undefined roots, cycles and unsupported JSON values. */
declare function serializePayload(value: unknown): string;
declare function renderJSONScript(value: unknown, options: {
    id: string;
    nonce?: string;
    owner?: string;
}): string;

/** @experimental Props for the experimental component ErrorBoundary. */
interface ErrorBoundaryProps extends DOMAttr {
    /** Lazily construct the protected subtree. Required so reset can retry it. */
    render: () => DOMContext;
    /** Render an error UI. The reset function retries the render callback. */
    fallback: (error: unknown, reset: () => Promise<void>) => DOMRenderable;
}
/**
 * @experimental Component boundary for rejected async component construction
 * and promise-valued contexts in the returned DOM subtree.
 */
declare function ErrorBoundary(props: ErrorBoundaryProps): Promise<DOM>;

/** Experimental bounds for explicit region stylesheet preloading. */
interface PreloadRegionOptions {
    /** Stop awaiting work and skip stylesheet hints that have not started. */
    signal?: AbortSignal;
    /** Maximum stylesheet hints for this call (default 8, hard maximum 16). */
    maxStyles?: number;
}
/**
 * Explicitly load one configured region module and a bounded set of its static
 * stylesheet URLs. This does not render the region or run its function head,
 * data, scripts, or DOM; browser `import()` transfer itself cannot be aborted.
 * @experimental
 */
declare function preloadRegion(page: Page, id: string, options?: PreloadRegionOptions): Promise<void>;

export { ATTR, BrowserStore, Cleanup, Column, Constructor, DOM, DOMAttr, DOMContext, DOMRenderable, DbRepository, DisposalScope, EAttr, ElementAttributes, Elements, ErrorBoundary, EventStream, Field, Fragment, Guard, HTTPError, HeadConfig, HeadResult, IStateful, IndexedDatabase, JSX, Layout, MountOptions, Page, RouteBook, RouteEntry, SVGAttributes, Schema, Scope, ServerOptions, ServerRenderer, ServerRequest, SocketController, SocketHub, StateUpdate, Stateful, Stored, StoredValue, Toggled, Transport, VersionedValue, Yvee, YveeOptions, YveeURL, applyHead, attr_value, batch, dom, eventStream, eventStreams, isClient, jsx, jsxDEV, jsxs, local, preloadRegion, readCookie, renderDom, renderDomWithBudget, renderJSONScript, requestForm, requestJSON, serializePayload, session, t, validateAttribute };
export type { ColumnType, CsrfOptions, ErrorBoundaryProps, EventMap, FieldScopeSet, FormRequestOptions, FormResult, JSONRequestOptions, JsonMessageOptions, MessageFailure, OpenOptions, PreloadRegionOptions, RenderResult, RenderedDOM, RequestRetry, ScopeDecorator, ScopeProxy, ScopeSet, SocketConnectionState, SocketLoadOptions, StorageChange, StorageSchema, StorageWatchOptions, StreamHandlers, StreamOptions, errorStatus, renderedDom, successStatus };
