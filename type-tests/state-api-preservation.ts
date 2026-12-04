/** Consumer probes for state, derived, hook/effect, and typed scope APIs. */
import {
  Derived,
  Field,
  RecState,
  Scope,
  SetState,
  State,
  StateEffect,
  StateLoaded,
  StateHook,
  type IStateful,
} from 'yvee';

// Inferred and explicit State<T> values retain their contracts in both directions.
const inferredState = State({ title: 'draft', count: 0 });
const title: string = inferredState.value.title;
inferredState.value = { title: 'published', count: 1 };
// @ts-expect-error State assignment must preserve the inferred object shape.
inferredState.value = { title: 'bad', count: 'one' };
// @ts-expect-error State values reject undeclared fields.
inferredState.value.missing;

const explicitState = State<number | null>(null);
const nullableNumber: number | null = explicitState.value;
explicitState.value = 4;
// @ts-expect-error Explicit State<T> preserves the declared union.
explicitState.value = 'four';
void title;
void nullableNumber;

// SetState preserves the element type for values, membership and mutation helpers.
const selectedIds = SetState([1, 2]);
const ids: Set<number> = selectedIds.value;
selectedIds.add(3);
const hasId: boolean = selectedIds.has(2);
selectedIds.delete(1);
selectedIds.clear();
// @ts-expect-error SetState rejects elements outside the inferred type.
selectedIds.add('3');
// @ts-expect-error SetState's exposed value remains a Set<number>.
selectedIds.value = new Set(['1']);
void ids;
void hasId;

// RecState keeps each key paired with its declared value type.
type IsAny<T> = 0 extends (1 & T) ? true : false;
const profile = RecState({ name: 'Ada', active: true });
profile.set('name', 'Grace');
profile.set('active', false);
const profileName: string = profile.value.name;
const profileEntries = profile.entries();
type EntryValue = (typeof profileEntries)[number][1];
// Generic record entries use unknown because structurally extra enumerable keys
// may exist at runtime even when they are absent from T.
type EntriesExposeAny = IsAny<EntryValue> extends true ? true : never;
// @ts-expect-error Entry values must not collapse to any.
const entriesExposeAny: EntriesExposeAny = true;
const safelyTypedEntries: Array<[string, unknown]> = profileEntries;
// @ts-expect-error Entry values remain unknown until narrowed.
const unvalidatedEntryValue: string | boolean = profileEntries[0]![1];
// @ts-expect-error RecState.set rejects a value incompatible with the selected key.
profile.set('active', 'yes');
// @ts-expect-error RecState.set rejects keys absent from the record.
profile.set('missing', 1);
// @ts-expect-error RecState.value preserves each property type.
profile.value.name = 10;
void profileName;
void profileEntries;
void entriesExposeAny;
void safelyTypedEntries;
void unvalidatedEntryValue;

const sourceCount: IStateful<number> = State(1);
const sourceLabel: IStateful<string> = State('ready');
const derived = await Derived<[number, string], string>(
  [sourceCount, sourceLabel],
  (count, label) => `${label}:${count}`,
);
const derivedText: string = derived.value;
// @ts-expect-error Derived callback parameters preserve heterogeneous tuple order.
await Derived<[number, string], string>([sourceCount, sourceLabel], (first, second) => `${first.toUpperCase()}:${second.toFixed()}`);
// @ts-expect-error Derived results are exposed as read-only state.
derived.value = 'changed';
// @ts-expect-error Derived calculations must be synchronous.
await Derived<[number], Promise<number>>([sourceCount], async count => count + 1);
derived.dispose();
void derivedText;

const hookStop = await StateHook<[number, string]>(
  (count, label) => { const n: number = count; const s: string = label; void n; void s; },
  [sourceCount, sourceLabel],
);
// @ts-expect-error Hook callback parameters remain ordered as their dependencies.
await StateHook<[number, string]>((label: string, count: number) => { label.toUpperCase(); count.toFixed(); }, [sourceCount, sourceLabel]);
hookStop();

// State helpers infer heterogeneous callback parameters from their state tuple.
const inferredHookStop = await StateHook(
  (count, label) => { const n: number = count; const s: string = label; void n; void s; },
  [sourceCount, sourceLabel],
);
inferredHookStop();
const loadedStop = await StateLoaded(
  (count, label) => { const n: number = count; const s: string = label; void n; void s; },
  [sourceCount, sourceLabel],
);
loadedStop();

const effectStop = await StateEffect<[number, string]>(
  async ({ signal, isCurrent }, count, label) => {
    signal.throwIfAborted();
    const n: number = count;
    const s: string = label;
    const current: boolean = isCurrent();
    void n; void s; void current;
  },
  [sourceCount, sourceLabel],
);
// @ts-expect-error Effect callback values preserve their declared types.
await StateEffect<[number, string]>((_update, count, label) => { count.toUpperCase(); label.toFixed(); }, [sourceCount, sourceLabel]);
effectStop();
const inferredEffectStop = await StateEffect(
  (_update, count, label) => { const n: number = count; const s: string = label; void n; void s; },
  [sourceCount, sourceLabel],
);
inferredEffectStop();

// create/register handles remain local and retain each named scope's object shape.
const localScope = Scope.create({
  request: { user: 'Ada', retry: 2 },
  flags: { enabled: true },
});
const requestUser: string = localScope.use('request').user;
const retryCount: number = localScope.use('request').retry;
const featureEnabled: boolean = localScope.use('flags').enabled;
// @ts-expect-error ScopeSet.use accepts only names in this container.
localScope.use('missing');
// @ts-expect-error ScopeSet.use rejects fields absent from the selected scope.
localScope.use('request').enabled;
// @ts-expect-error Scope.create values retain their registered property types.
localScope.use('request').retry = 'often';

const registeredScope = Scope.register({
  typeProbeT202: { token: 'secret', attempts: 3 },
});
const registeredToken: string = registeredScope.use('typeProbeT202').token;
// @ts-expect-error Registered ScopeSet.use rejects unknown names.
registeredScope.use('notRegistered');
// @ts-expect-error Registered scope values retain their property types.
registeredScope.use('typeProbeT202').attempts = 'three';

// Field.register exposes a typed decorator proxy, including field initializer types.
const accountFields = Field.register({
  typeProbeAccountT202: { name: 'Ada', level: 1 },
});
class AccountModel {
  @(accountFields.use('typeProbeAccountT202').name) name = 'default';
  @(accountFields.use('typeProbeAccountT202').level) level = 0;
}
const account = new AccountModel();
const accountName: string = account.name;
const accountLevel: number = account.level;
// @ts-expect-error FieldScopeSet.use rejects names outside its registered config.
accountFields.use('missingFieldScope');
// @ts-expect-error FieldScopeSet.use rejects fields outside the selected scope.
accountFields.use('typeProbeAccountT202').missing;

// Direct generic use is caller-selected and remains available when a typed
// registered handle is not in scope; it does not add runtime validation.
const assertedScope = Scope.use<{ token: string; attempts: number }>('typeProbeT202');
const assertedToken: string = assertedScope.token;
const assertedAttempts: number = assertedScope.attempts;
// @ts-expect-error Direct Scope.use returns the caller-selected object shape.
assertedScope.unknown;
const directFields = Field.use<{ name: string; level: number }>('typeProbeAccountT202');
class DirectAccountModel {
  @(directFields.name) name = 'default';
  @(directFields.level) level = 0;
}
const directAccount = new DirectAccountModel();
const directAccountName: string = directAccount.name;
const directAccountLevel: number = directAccount.level;
// @ts-expect-error Field.use proxies only keys in the caller-selected shape.
directFields.missing;
void requestUser;
void retryCount;
void featureEnabled;
void registeredToken;
void accountName;
void accountLevel;
void assertedToken;
void assertedAttempts;
void directAccountName;
void directAccountLevel;
