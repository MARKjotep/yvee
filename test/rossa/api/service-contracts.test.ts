import { describe, expect, it } from "bun:test";
import {
  Methods,
  Rossa,
  generateOpenAPIDocument,
  operation,
  route,
  z,
} from "rossa";

@route("/catalog/:id")
class CatalogItem extends Methods {
  @operation({
    operationId: "getCatalogItem",
    summary: "Read one catalog item",
    tags: ["catalog"],
    params: { schema: z.object({ id: z.string() }) },
    responses: {
      "200": { description: "Catalog item returned" },
      "404": { description: "Catalog item not found" },
    },
    security: [],
  })
  get() {
    return Response.json({ id: "local-1", label: "fixture" });
  }
}

describe("Rossa operation and OpenAPI service contracts", () => {
  it("keeps annotated route metadata aligned with dispatch and generated OpenAPI", async () => {
    const host = new Rossa({ basePath: "/api" });
    host.register(CatalogItem);

    const response = await host.test(new Request("https://rossa.test/api/catalog/local-1"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ id: "local-1", label: "fixture" });

    const snapshot = host.getOpenAPISnapshot();
    expect(snapshot.operations).toHaveLength(1);
    expect(snapshot.operations[0]).toMatchObject({
      operationId: "getCatalogItem",
      method: "GET",
      path: "/api/catalog/:id",
      tags: ["catalog"],
    });
    const document = generateOpenAPIDocument(snapshot, {
      title: "Local catalog contract",
      version: "1.0.0",
      servers: [{ url: "https://rossa.test" }],
    });
    expect(document.openapi).toBe("3.1.0");
    expect(document.info).toMatchObject({ title: "Local catalog contract", version: "1.0.0" });
    expect(document.paths).toHaveProperty("/api/catalog/{id}");
    expect((document.paths as Record<string, Record<string, any>>)["/api/catalog/{id}"]?.get)
      .toMatchObject({ operationId: "getCatalogItem", summary: "Read one catalog item" });
  });

  it("leaves unannotated routes out of the public OpenAPI operation list", () => {
    @route("/internal/status")
    class InternalStatus extends Methods {
      get() { return Response.json({ ready: true }); }
    }

    const host = new Rossa();
    host.register(CatalogItem, InternalStatus);
    expect(host.getOpenAPISnapshot().operations.map((entry) => entry.operationId))
      .toEqual(["getCatalogItem"]);
    expect(host.getOpenAPISnapshot().routes).toContainEqual(expect.objectContaining({
      path: "/internal/status",
      methods: expect.arrayContaining(["GET"]),
    }));
  });
});
