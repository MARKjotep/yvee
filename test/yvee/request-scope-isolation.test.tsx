import { describe, expect, it } from "bun:test";
import { Page, Scope, Yvee } from "../../src";

function barrier(count: number) {
  let release!: () => void;
  const waiting = new Promise<void>((resolve) => {
    release = resolve;
  });
  return async () => {
    if (--count === 0) release();
    await waiting;
  };
}

describe("request scope isolation", () => {
  it("keeps separately created scopes private even when names overlap", () => {
    const rootA = Scope.create({ "request-context": { owner: "root A" } });
    const rootB = Scope.create({ "request-context": { owner: "root B" } });

    expect(rootA.use("request-context").owner).toBe("root A");
    expect(rootB.use("request-context").owner).toBe("root B");
    expect(() => Scope.use("request-context")).toThrow("Scope is not registered");
  });

  it("keeps overlapping SSR requests on their own scope values", async () => {
    const meetInBody = barrier(2);
    type RequestData = {
      scope: ReturnType<typeof Scope.create<{ "request-context": { owner: string } }>>;
    };

    class ScopePage extends Page<RequestData> {
      override async body() {
        await meetInBody();
        return <p>{this.data.scope.use("request-context").owner}</p>;
      }
    }

    const app = new Yvee();
    app.route("/")(ScopePage);
    const render = app.server({
      dataFactory: ({ data }) => ({
        scope: Scope.create({ "request-context": { owner: String(data?.owner) } }),
      }),
    });

    const [responseA, responseB] = await Promise.all([
      render({ url: "/", data: { owner: "request A" } }),
      render({ url: "/", data: { owner: "request B" } }),
    ]);

    expect(responseA).toContain("request A");
    expect(responseA).not.toContain("request B");
    expect(responseB).toContain("request B");
    expect(responseB).not.toContain("request A");
    expect(() => Scope.use("request-context")).toThrow("Scope is not registered");
  });
});
