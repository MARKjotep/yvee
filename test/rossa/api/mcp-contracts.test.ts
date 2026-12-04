import { describe, expect, it } from "bun:test";
import { McpController, Rossa, mcp, z } from "rossa";
import type { ctx } from "rossa";

const protocolVersion = "2025-11-25";
let builds = 0;
let toolCalls = 0;

interface RpcMessage {
  result?: {
    protocolVersion?: string;
    serverInfo?: { name: string };
    capabilities?: Record<string, unknown>;
    tools?: Array<{ name: string }>;
    resources?: Array<{ uri: string }>;
    prompts?: Array<{ name: string }>;
    content?: Array<{ type: string; text?: string }>;
    contents?: Array<{ uri: string; text: string }>;
    messages?: Array<{ content: { text: string } }>;
    isError?: boolean;
  };
  error?: { code: number; message: string };
}

@mcp("/mcp", { origin: "https://client.example.test" })
class ContractController extends McpController {
  override build(server: Parameters<McpController["build"]>[0], context: ctx) {
    builds += 1;
    const requestId = context.req.request.headers.get("x-fixture-request") ?? "none";
    server.registerTool(
      "read_fixture",
      {
        description: "Return a fixed value for the local contract test.",
        inputSchema: z.object({ label: z.string() }),
      },
      async ({ label }) => {
        toolCalls += 1;
        return { content: [{ type: "text", text: `${requestId}:${label}` }] };
      },
    );
    server.registerResource(
      "fixture",
      "fixture://local/value",
      { mimeType: "text/plain" },
      async (uri) => ({ contents: [{ uri: uri.href, text: "fixture value" }] }),
    );
    server.registerPrompt(
      "fixture_prompt",
      { argsSchema: z.object({ topic: z.string() }) },
      ({ topic }) => ({
        messages: [{ role: "user", content: { type: "text", text: `Discuss ${topic}` } }],
      }),
    );
  }
}

function createHost(basePath: string) {
  const host = new Rossa({ basePath });
  host.registerMCP(ContractController);
  return host;
}

function mountedPath(basePath: string) {
  return `${basePath}/mcp` || "/mcp";
}

async function exchange(
  host: Rossa,
  basePath: string,
  body: unknown,
  options: { method?: string; origin?: string; requestId?: string } = {},
) {
  const headers = new Headers({
    accept: "application/json, text/event-stream",
    "content-type": "application/json",
    "mcp-protocol-version": protocolVersion,
  });
  if (options.origin) headers.set("origin", options.origin);
  if (options.requestId) headers.set("x-fixture-request", options.requestId);
  return host.test(new Request(`https://rossa.test${mountedPath(basePath)}`, {
    method: options.method ?? "POST",
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }));
}

async function rpc(
  host: Rossa,
  basePath: string,
  method: string,
  params: Record<string, unknown> = {},
  id = 1,
) {
  return exchange(host, basePath, { jsonrpc: "2.0", id, method, params });
}

async function decodeMessage(response: Response): Promise<RpcMessage> {
  const contentType = response.headers.get("content-type") ?? "";
  const body = await response.text();
  if (contentType.includes("application/json")) return JSON.parse(body) as RpcMessage;

  // Streamable HTTP may send JSON-RPC messages as SSE data events. Decode only
  // the message payload; event IDs, resumability, and reconnect behavior are out
  // of scope for this request/response contract.
  const data = body
    .split(/\r?\n/)
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trimStart())
    .join("\n");
  if (!data) throw new Error(`Expected an MCP response body, got ${contentType || "no content type"}`);
  return JSON.parse(data) as RpcMessage;
}

for (const basePath of ["", "/api"] as const) {
  describe(`Rossa MCP local request contracts at ${basePath || "/"}`, () => {
  it("initializes and advertises the capabilities registered by a request-scoped controller", async () => {
    builds = 0;
    const host = createHost(basePath);
    const initialize = await rpc(host, basePath, "initialize", {
      protocolVersion,
      capabilities: {},
      clientInfo: { name: "yvee-local-contract", version: "1.0.0" },
    });
    expect(initialize.status).toBe(200);
    const initialized = await decodeMessage(initialize);
    expect(initialized.result?.protocolVersion).toBe(protocolVersion);
    expect(initialized.result?.serverInfo?.name).toBe("ContractController");
    expect(initialized.result?.capabilities).toHaveProperty("tools");
    expect(initialized.result?.capabilities).toHaveProperty("resources");
    expect(initialized.result?.capabilities).toHaveProperty("prompts");

    const tools = await decodeMessage(await rpc(host, basePath, "tools/list"));
    const resources = await decodeMessage(await rpc(host, basePath, "resources/list"));
    const prompts = await decodeMessage(await rpc(host, basePath, "prompts/list"));
    expect(tools.result?.tools?.map((tool) => tool.name)).toEqual(["read_fixture"]);
    expect(resources.result?.resources?.map((resource) => resource.uri)).toEqual(["fixture://local/value"]);
    expect(prompts.result?.prompts?.map((prompt) => prompt.name)).toEqual(["fixture_prompt"]);
    expect(builds).toBe(4);
  });

  it("invokes a deterministic read-only tool and reads its resource and prompt", async () => {
    toolCalls = 0;
    const host = createHost(basePath);
    const call = await decodeMessage(await rpc(host, basePath, "tools/call", {
      name: "read_fixture",
      arguments: { label: "sample" },
    }, 2));
    expect(call.result?.content).toEqual([{ type: "text", text: "none:sample" }]);
    expect(toolCalls).toBe(1);

    const resource = await decodeMessage(await rpc(host, basePath, "resources/read", {
      uri: "fixture://local/value",
    }, 3));
    expect(resource.result?.contents).toEqual([
      { uri: "fixture://local/value", text: "fixture value" },
    ]);
    const prompt = await decodeMessage(await rpc(host, basePath, "prompts/get", {
      name: "fixture_prompt",
      arguments: { topic: "MCP contracts" },
    }, 4));
    expect(prompt.result?.messages?.[0]?.content.text).toBe("Discuss MCP contracts");
  });

  it("returns protocol errors for unknown tools and invalid tool arguments", async () => {
    toolCalls = 0;
    const host = createHost(basePath);
    const unknown = await decodeMessage(await rpc(host, basePath, "tools/call", {
      name: "missing_tool",
      arguments: {},
    }));
    expect(unknown.error).toBeDefined();

    const invalid = await decodeMessage(await rpc(host, basePath, "tools/call", {
      name: "read_fixture",
      arguments: { label: 42 },
    }));
    expect(invalid.error ?? invalid.result?.isError).toBeTruthy();
    expect(toolCalls).toBe(0);
  });

  it("applies mount and Origin policy and keeps stateless exchanges request-scoped", async () => {
    builds = 0;
    const host = createHost(basePath);
    // No Origin is valid for non-browser clients.
    expect((await rpc(host, basePath, "tools/list", {}, 10)).status).toBe(200);
    const allowed = await exchange(host, basePath, {
      jsonrpc: "2.0", id: 11, method: "tools/call",
      params: { name: "read_fixture", arguments: { label: "ok" } },
    }, { origin: "https://client.example.test", requestId: "exchange-one" });
    const allowedMessage = await decodeMessage(allowed);
    expect(allowed.status).toBe(200);
    expect(allowedMessage.result?.content?.[0]?.text).toBe("exchange-one:ok");
    const nextExchange = await exchange(host, basePath, {
      jsonrpc: "2.0", id: 12, method: "tools/call",
      params: { name: "read_fixture", arguments: { label: "next" } },
    }, { requestId: "exchange-two" });
    expect((await decodeMessage(nextExchange)).result?.content?.[0]?.text).toBe("exchange-two:next");
    const rejected = await exchange(host, basePath, { jsonrpc: "2.0", id: 14, method: "tools/list", params: {} }, {
      origin: "https://attacker.example.test",
    });
    expect(rejected.status).toBe(403);

    const wrongPath = basePath ? "/mcp" : "/api/mcp";
    const wrongMount = await host.test(new Request(`https://rossa.test${wrongPath}`, { method: "POST" }));
    expect(wrongMount.status).toBe(404);
    expect(builds).toBe(3);
  });

  it("documents the supported HTTP method boundary without exercising EventSource", async () => {
    const host = createHost(basePath);
    expect((await exchange(host, basePath, undefined, { method: "GET" })).status).toBe(405);
    expect((await exchange(host, basePath, undefined, { method: "DELETE" })).status).toBe(405);
    expect((await exchange(host, basePath, undefined, { method: "OPTIONS" })).status).toBe(404);
  });
  });
}
