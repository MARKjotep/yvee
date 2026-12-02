import { ServerOutputLimitError as RootOutputLimitError, Yvee, type ServerOptions, type ServerRenderer } from "yvee";
import { ServerOutputLimitError as ServerOutputLimitErrorExport, ServerYvee } from "yvee/server";

const legacy = new Yvee<{ value: string }>();
const server = new ServerYvee<{ value: string }>();
const options: ServerOptions<{ value: string }> = { maxOutputBytes: 1024 };
const legacyRenderer: ServerRenderer<{ value: string }> = legacy.server(options);
const serverRenderer: ServerRenderer<{ value: string }> = server.server(options);
const sameError: typeof RootOutputLimitError = ServerOutputLimitErrorExport;
const error = new ServerOutputLimitErrorExport(1024);
const maxOutputBytes: number = error.maxOutputBytes;
// @ts-expect-error ServerOutputLimitError.maxOutputBytes is immutable.
error.maxOutputBytes = 2048;
// @ts-expect-error Limits must be numbers.
legacy.server({ maxOutputBytes: "1024" });
void [legacyRenderer, serverRenderer, sameError, maxOutputBytes];
