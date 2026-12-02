import {
  Yvee, Page, RouteBook, Schema, t, IndexedDatabase, local, session,
  requestJSON,
  defineRoute,
  type RouteEntry, type RouteParamNames, type RouteParams, type PageFetchContext, type Guard, type RegionGuard,
  type StorageSchema,
} from "yvee";

type AccountData = { account: { id: number; name: string }; flags: string[] };
type Draft = { id: number; title: string; published: boolean };

class AccountPage extends Page<AccountData> {
  override fetch(context: PageFetchContext<AccountData>) {
    const id: number = context.data.account.id;
    const routeId: string | undefined = context.params.id;
    // Route parameters intentionally remain string-indexed records.
    const dynamicParameter: string | undefined = context.params["future-param"];
    void routeId;
    void dynamicParameter;
    // @ts-expect-error A known fetch field must keep its declared property type.
    const invalidPatch: Partial<AccountData> = { account: { id: "bad", name: "Ada" } };
    void invalidPatch;
    return id > 0 ? { account: { id, name: "Ada" }, typo: true } : { flags: ["invalid"] };
  }

  override body() {
    const name: string = this.data.account.name;
    const pageId: string | undefined = this.params.id;
    // @ts-expect-error Page data stays constrained to AccountData.
    this.data.account.missing;
    void pageId;
    return name;
  }
}

const app = new Yvee<AccountData>();
app.route("/accounts/:id")(AccountPage);
const listedRoutes: RouteEntry[] = app.listRoutes();
const routeBook = new RouteBook<AccountPage>();
const registered: RouteEntry<AccountPage> = routeBook.add("/accounts/:id", AccountPage);
const accountRoute = defineRoute("/accounts/:account_id");
const accountHref: string = accountRoute.to({ account_id: 42 });
const exactParamName: RouteParamNames<"/teams/:team/users/:user_id"> = "user_id";
const routeParams: RouteParams<"/accounts/:account_id"> = { account_id: "42" };
const homeRoute = defineRoute("/");
const homeHref: string = homeRoute.to();
// @ts-expect-error A route builder requires every named parameter.
accountRoute.to({});
// @ts-expect-error Route parameters accept strings and numbers only.
accountRoute.to({ account_id: true });
// @ts-expect-error Route builders reject extra parameter names on object literals.
accountRoute.to({ account_id: "42", account: "extra" });
// @ts-expect-error A route with no parameters does not accept arbitrary values.
homeRoute.to({ id: "42" });
// @ts-expect-error RouteParams contains only path parameter names.
const extraRouteParam: RouteParams<"/accounts/:account_id"> = { account_id: "42", account: "extra" };
void accountHref;
void exactParamName;
void routeParams;
void homeHref;
void extraRouteParam;
const found = routeBook.find("/accounts/42");
if (found) {
  const controller: AccountPage = new found.entry.controller();
  const parsedId: string | undefined = found.params.id;
  const dynamicParam: string | undefined = found.params.other;
  void controller;
  void parsedId;
  void dynamicParam;
}
void listedRoutes;
void registered;

const inlineGuard: Guard<Yvee<AccountData>, Page<AccountData>, AccountData> = context => {
  const accountName: string = context.page.data.account.name;
  const flag: string | undefined = context.data.flags[0];
  // @ts-expect-error Guard page data remains typed.
  context.data.account.missing;
  return accountName && flag ? { kind: "allow" } : { kind: "stop" };
};
app.use(context => {
  const accountId: number = context.page.data.account.id;
  // @ts-expect-error Inline app guards retain the app's data type.
  context.data.account.missing;
  return accountId > 0 ? { kind: "allow" } : { kind: "stop" };
});
app.use(inlineGuard);

const regionGuard: RegionGuard<Yvee<AccountData>, Page<AccountData>, AccountData> = context => {
  const region: string = context.region;
  const previousRegion: string | undefined = context.from;
  const accountId: number = context.data.account.id;
  // @ts-expect-error Region guards retain the declared page data type.
  context.data.account.missing;
  return region !== previousRegion && accountId > 0 ? { kind: "allow" } : undefined;
};
void regionGuard;

const page = new AccountPage();
const defaultPage: Page = page;
void defaultPage;
page.regionGuards = { settings: [regionGuard] };
page.regionGuards = {
  settings: [context => {
    const accountId: number = context.data.account.id;
    // @ts-expect-error Inferred region guard data is bound to AccountData.
    context.data.account.missing;
    return accountId > 0 ? { kind: "allow" } : { kind: "stop" };
  }],
};
const wrongRegionDataGuard: RegionGuard<
  Yvee<{ unrelated: boolean }>,
  Page<{ unrelated: boolean }>,
  { unrelated: boolean }
> = context => context.data.unrelated ? { kind: "allow" } : { kind: "stop" };
// @ts-expect-error A page only accepts region guards bound to its own data.
page.regionGuards = { settings: [wrongRegionDataGuard] };
page.regionWillLeave?.( {
  from: "settings", to: "profile", url: app.url.value,
  params: { id: "42" }, data: page.data, signal: new AbortController().signal,
});

const validateAccount = (value: unknown): value is AccountData =>
  typeof value === "object" && value !== null && "account" in value && "flags" in value;
const fetchedAccount = await requestJSON<AccountData>("/api/account", { validate: validateAccount });
const accountName: string = fetchedAccount.account.name;
// @ts-expect-error A validated request result keeps its declared object shape.
fetchedAccount.account.missing;
const fetchedNumber = await requestJSON("/api/count", {
  validate: (value): value is number => typeof value === "number",
});
const countText: string = fetchedNumber.toFixed();
// @ts-expect-error The validated result cannot be assigned to an unrelated shape.
const invalidValidation: { id: string } = fetchedAccount;
void accountName;
void countText;
void invalidValidation;

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every(item => typeof item === "string");
const savedFlags = local.get("flags", isStringArray);
const maybeFlags: string[] | undefined = savedFlags.value;
savedFlags.set(["beta"]).save();
// @ts-expect-error Validated storage values reject the wrong value type.
savedFlags.set(42);
local.set("last-account", { id: 1, name: "Ada" });
// @ts-expect-error Immediate storage writes preserve the supplied value type.
local.set("last-account", "Ada").set(1);
const sessionCount = session.get<number>("count", 0);
const countOrUndefined: number | undefined = sessionCount.value;
sessionCount.value = 2;
// @ts-expect-error StoredValue assignments retain their declared value type.
sessionCount.value = "two";
void maybeFlags;
void countOrUndefined;

const storageSchema: StorageSchema<Draft> = {
  version: 2,
  validate: (value): value is Draft => typeof value === "object" && value !== null && "id" in value && "title" in value && "published" in value,
  fallback: () => ({ id: 0, title: "", published: false }),
  migrations: { 2: value => ({ ...(value as object), published: false }) },
};
const versionedDraft = session.versioned("draft", storageSchema);
const draftValue: Draft = versionedDraft.get();
versionedDraft.set({ id: 1, title: "Typed", published: true });
// @ts-expect-error Versioned storage writes must satisfy the validated schema.
versionedDraft.set({ id: "1", title: "Wrong", published: true });
const wrongDraftValidator = (value: unknown): value is { id: string } => typeof value === "object" && value !== null;
// @ts-expect-error A versioned validator must narrow to the declared schema type.
const invalidStorageSchema: StorageSchema<Draft> = { ...storageSchema, validate: wrongDraftValidator };
void draftValue;
void invalidStorageSchema;

const draftSchema = new Schema<Draft>("drafts", {
  id: t.serial().primary,
  title: t.text().notNull,
  published: t.boolean().default(false),
});
const database = await IndexedDatabase.open("drafts", 1, [draftSchema]);
const drafts = database.repository(draftSchema);
const draft = await drafts.find(1);
const title: string | undefined = draft?.title;
await drafts.insert({ title: "Typed", published: true });
await drafts.update(1, { published: false });
// @ts-expect-error Indexed DB writes preserve schema field types.
await drafts.insert({ title: 7 });
// @ts-expect-error Indexed DB patches preserve schema field types.
await drafts.update(1, { published: "yes" });
// @ts-expect-error Indexed DB index names are constrained to schema fields.
await drafts.findByIndex("missing");
database.close();
void title;
