/// <reference path="../assets.d.ts" />
import { a as YveeURL } from './core.d-BDqcbwXg.js';

/** Error raised when a server render exceeds its configured output limit. */
declare class ServerOutputLimitError extends Error {
    readonly maxOutputBytes: number;
    constructor(maxOutputBytes: number);
}
/** A point to which a speculative output generation can be rolled back. */
interface OutputBudgetCheckpoint {
    readonly reservedBytes: number;
    readonly pendingHighSurrogate: boolean;
}
/** Request-local exact UTF-8 accounting for serialized output spans. */
declare class OutputBudget {
    readonly maxOutputBytes: number;
    private reserved;
    private pendingHighSurrogate;
    constructor(maxOutputBytes: number);
    /** Reserve a known number of UTF-8 bytes before retaining its source span. */
    reserveBytes(bytes: number): void;
    /**
     * Measure and reserve a span before it is appended. A trailing high
     * surrogate is held pending until the next span determines whether it is
     * paired across the boundary. Only this one code unit can be uncharged.
     */
    reserveSpan(span: string): number;
    /** Charge a trailing unpaired high surrogate before returning the document. */
    finish(): number;
    /** End a text span when markup or another explicit boundary follows. */
    separate(): number;
    checkpoint(): OutputBudgetCheckpoint;
    rollback(checkpoint: OutputBudgetCheckpoint): void;
    private ensureFits;
}

interface ServerRequest<TData> {
    /** URL used to select the page for this render. */
    url: string | URL | YveeURL;
    /** Request data exposed to the page and its fetch method. */
    data?: TData;
    /** Error status to render through the registered error page. */
    error?: number;
    /** Unique per response; pass the same value to the client mount. */
    nonce?: string;
    /** Abort signal for request-bound page loading and data creation. */
    signal?: AbortSignal;
}
/** HTML and the HTTP status produced by a server render. */
interface ServerStatusResult {
    html: string;
    status: number;
    /** Present only when a guard stopped the requested page; currently `"guard-stop"`. */
    reason?: string;
}
interface ServerDataContext<TData> extends ServerRequest<TData> {
    signal: AbortSignal;
    /** Register resources acquired by dataFactory; runs on success, failure or abort. */
    onDispose(cleanup: () => void | Promise<void>): void;
}
interface ServerOptions<TData extends Record<string, unknown>> {
    id?: string;
    class?: string | string[];
    data?: TData;
    /** Return fresh request-owned mutable data/services. Plain data inputs are frozen snapshots. */
    dataFactory?: (context: ServerDataContext<TData>) => TData | Promise<TData>;
    /** Inclusive limit for the complete uncompressed UTF-8 HTML document. */
    maxOutputBytes?: number;
}
interface ServerRenderer<TData extends Record<string, unknown>> {
    /** Render a request and return its HTML document. */
    (request: ServerRequest<TData>): Promise<string>;
    withStatus(request: ServerRequest<TData>): Promise<ServerStatusResult>;
}

export { OutputBudget as O, ServerOutputLimitError as d };
export type { ServerRenderer as S, ServerRequest as a, ServerOptions as b, ServerDataContext as c, ServerStatusResult as e };
