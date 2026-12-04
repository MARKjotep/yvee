import { RouteBook, local, requestJSON } from "yvee";

type Profile = { id: number; name: string };
const isProfile = (value: unknown): value is Profile =>
  typeof value === "object" && value !== null &&
  typeof (value as Record<string, unknown>).id === "number" &&
  typeof (value as Record<string, unknown>).name === "string";

class ProfilePage {}
const routes = new RouteBook<ProfilePage>("/app");
routes.add("/people/:id", ProfilePage);
const match = routes.find("/app/people/7");
if (match?.params.id !== "7") throw new Error("packed route lookup failed");

const profile = await requestJSON<Profile>("/profile", {
  validate: isProfile,
  fetch: async () => new Response(JSON.stringify({ id: 7, name: "Ada" }), {
    headers: { "content-type": "application/json" },
  }),
});
if (profile.name !== "Ada") throw new Error("packed validated request failed");

const stored = local.get("profile", isProfile);
if (stored.value !== undefined) throw new Error("server-safe storage read was unexpected");
console.log("Packed routing, validated request, and browser storage APIs executed.");
