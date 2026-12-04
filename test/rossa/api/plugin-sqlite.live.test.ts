import { describe, expect, it } from "bun:test";
import {
  createServiceToken, createSqliteDatabase, DbRepository, DbSchema,
  Methods, Rossa, route as httpRoute, sqliteDialect, sqliteIntegrityCheck, t, type ctx,
} from "rossa";
import { Page, route as pageRoute, Yvee } from "../../../src/yvee";
import { fetchWithTimeout } from "../harness/live-server";

type Item = { id: number; label: string };
const items = createServiceToken<DbRepository<Item>>("SQLite inventory");
const enabled = process.env.YVEE_ROSSA_LIVE === "1";

for (const base of ["/", "/journal"]) {
  describe.skipIf(!enabled)(`Rossa plugins and SQLite at ${base}`, () => {
    it("starts SQLite before the Yvee route, renders updated rows, and disposes plugins in reverse order", async () => {
      const prefix = base === "/" ? "" : base;
      const trace: string[] = [];
      const host = new Rossa({ basePath: prefix });
      host.usePlugin({
        id: "inventory-page",
        dependencies: ["inventory"],
        initialize(context) {
          trace.push("page initialized");
          const repository = context.require(items);
          const app = new Yvee<Item>({ base, history: false });

          @pageRoute("/inventory/:id")
          class InventoryPage extends Page<Item> {
            override body() { return `Inventory item ${this.data.id}: ${this.data.label}`; }
          }

          app.register(InventoryPage);
          const render = app.server();

          @httpRoute("/inventory/:id")
          class InventoryRoute extends Methods {
            async get({ params, req, res }: ctx) {
              const row = await repository.find({ id: Number(params.id) });
              if (!row) return res.null(404);
              const { html, status } = await render.withStatus({ url: req.request.url, data: row, signal: req.request.signal });
              return res.status(status).html(html);
            }

            async put({ params, res }: ctx) {
              await repository.update({ id: Number(params.id) }, { label: "Reserved" });
              return res.null(204);
            }
          }

          context.registerController(InventoryRoute);
          return () => { trace.push("page disposed"); };
        },
      }, {
        id: "inventory",
        async initialize(context) {
          trace.push("database initialized");
          const connection = await createSqliteDatabase(":memory:");
          try {
            const repository = new DbRepository(connection.db, new DbSchema<Item>(
              "inventory", { id: t.serial().primary, label: t.text().notNull }, sqliteDialect,
            ));
            await repository.create();
            await repository.insert({ id: 1, label: "Available" });
            expect((await sqliteIntegrityCheck(connection.db)).ok).toBe(true);
            context.provide(items, repository);
          } catch (error) {
            await connection.close();
            throw error;
          }
          return async () => {
            await connection.close();
            trace.push("database disposed");
          };
        },
      });

      const server = await host.start({ hostname: "127.0.0.1", port: 0 });
      try {
        expect(trace).toEqual(["database initialized", "page initialized"]);
        const url = new URL(`${prefix}/inventory/1`, server.url);
        const initial = await fetchWithTimeout(url);
        expect(initial.status).toBe(200);
        expect(await initial.text()).toContain("Inventory item 1: Available");
        expect((await fetchWithTimeout(url, { method: "PUT" })).status).toBe(204);
        expect(await (await fetchWithTimeout(url)).text()).toContain("Inventory item 1: Reserved");
        expect((await fetchWithTimeout(new URL(`${prefix}/inventory/2`, server.url))).status).toBe(404);
      } finally {
        await host.lifecycle.shutdown();
      }
      expect(trace).toEqual(["database initialized", "page initialized", "page disposed", "database disposed"]);
    });
  });
}
