# Values, props and identity

Yvee passes values and references through its renderer. State subscriptions and
DOM bindings are explicit; ordinary JavaScript objects do not become reactive
just because they appear in props or children.

Related guides: [Rendering](rendering.md) for component and child shape,
[State](state.md) for equality and scheduling, and [Resource ownership](state.md#resource-ownership)
for scopes and cleanup.

## Props and children

A Yvee function component receives an attribute/props object first. JSX children
are passed as separate rest arguments, never as `props.children`:

```tsx
import type { DOMContext } from "yvee";

type Options = { theme: string };
function Panel(props: { options: Options }, ...children: DOMContext[]) {
  return <section data-theme={props.options.theme}>{children}</section>;
}

const options = { theme: "light" };
const panel = <Panel options={options}><p>Content</p></Panel>;
options.theme = "dark"; // the plain object changed; this does not rerender panel
```

Props are ordinary JavaScript values and Yvee does not freeze them or track
nested mutations. Object-valued props retain the object reference supplied at
construction, so component code can observe later mutations if it reads that
same object again. Automatic JSX makes a shallow copy of the top-level props
object while removing `children`; nested object values keep their references.
Classic component calls receive the attribute object passed to `dom`. Changing
a plain object does not schedule a render or refresh an already-produced DOM
tree. Pass a stateful value when a rendered binding should update. Children are
forwarded as rest arguments in both forms.

## State values, equality and copies

`State(value)` retains the value reference. Reading `.value` returns that same
value; it is not a defensive copy. Mutating an object or array in place changes
the stored object but does not emit an update. `.clone` asks
`structuredClone` for a copy. Assigning a value follows the configured equality
rule, which defaults to `Object.is`:

```ts
import { State, shallowEqual } from "yvee";

const original = { name: "Ada" };
const profile = State(original);
const sameReference = profile.value === original; // true
const snapshot = profile.clone; // structured copy

profile.value.name = "Grace"; // no assignment, so no notification
profile.value = { ...profile.value, name: "Lin" }; // new reference: notify

const flat = State({ page: 1 }, { equals: shallowEqual });
```

With the default rule, assigning the same reference is skipped and assigning
a new object notifies, even if its contents match. `shallowEqual` and custom
comparators can change that assignment decision; `equals: false` notifies on
every assignment. Comparators do not make nested mutation observable. See
[State equality](state.md#state) for comparator details. `clone` is an explicit
snapshot operation, not an automatic write policy: changing the copy does not
change the stored value until you assign it.

A stateful instance is a shared object. If several components or rendered roots
bind the same instance, updates are delivered to each live binding. A root's
cleanup removes that root's bindings; it does not dispose or reset the state
instance, and other bindings keep receiving updates. When the last registered
hook, loaded callback and DOM binding is removed, the state stops its internal
`updated` listener. Reuse a state intentionally for shared data; create a new
state when isolation is required.

```tsx
import { State } from "yvee";

const sharedCount = State(0);
function Counter() {
  return <button on={{ click: () => sharedCount.value++ }}>{sharedCount}</button>;
}

const left = <Counter />;
const right = <Counter />; // both bindings read the same state instance
```

## Derived values

`Derived` subscribes to the exact state instances in its dependency list. It
does not discover dependencies by reading values, and calculations run again
when dependencies update. It is not a referential memoization cache. The
returned interface is read-only in TypeScript, and `dispose()` or its owning
scope removes the input subscriptions; the last calculated value remains
readable:

```ts
import { Derived, State } from "yvee";

const first = State("Ada");
const last = State("Lovelace");
const fullName = await Derived([first, last], (given, family) => `${given} ${family}`);

first.value = "Augusta";
await fullName.flush();
fullName.value; // "Augusta Lovelace"
fullName.dispose();
```

Derived calculations are synchronous. They produce ordinary values, so an
object result is subject to the derived state's equality rule and retains its
result reference. Dispose derived values when their owner ends; see the
[Derived state guide](state.md#derived-state) for flush and error behavior.
The [derived tests](../test/core/derived.test.ts) exercise dependency updates,
chaining, failures and disposal.

## Element refs

`useRef()` creates a mutable ref whose `.element`, `.$` and `state.value` point
to the actual mounted element. For elements, `state.clone` preserves that same
element identity rather than cloning the DOM node. Rendering assigns the ref;
resetting that rendered owner clears it only if the ref still points to the
element that owner assigned. If a later mount has claimed the same ref, an old
owner's cleanup leaves the newer element intact.

```tsx
import { useRef } from "yvee";

const buttonRef = useRef<HTMLButtonElement>();
const button = <button ref={buttonRef}>Save</button>;
// After mount, buttonRef.element is the mounted HTMLButtonElement.
// The owning rendered tree clears it on reset if it still owns that value.
```

A ref is a mutable handle, not a query that follows replacements automatically.
It has one current element slot, even if multiple trees use the same `Ref`;
the latest assignment is the value the ref exposes.
When a tree is reset, its own assignment is released; render the replacement
with the ref again to point it at the new element. See the [ref cleanup tests](../test/dom/framework.test.ts)
for owner-safe reset behavior and element identity.

## Third-party DOM ownership

### Custom elements, light DOM and slots

Yvee owns the custom-element host and the light-DOM children it renders beneath
that host. The custom element owns its shadow root and the slot elements it
creates there; the browser assigns matching Yvee-rendered light-DOM children to
those slots. Do not let either owner mutate descendants managed by the other.
Yvee does not traverse or dispose resources created inside a custom element's
shadow root; the custom element should release those resources in its own
`disconnectedCallback` when needed.

Custom event handlers use the browser event map. Extend it before declaring the
handler to get the event detail type from the matching `on` property:

```ts
import type { JSX } from "yvee/jsx-runtime";

declare global {
  interface GlobalEventHandlersEventMap {
    "value-change": CustomEvent<{ value: string }>;
  }
}

const valueChange: NonNullable<JSX.IntrinsicElements["button"]["on"]> = {
  "value-change": function (event) {
    this.dataset.value = event.detail.value;
  },
};

void valueChange;
export {};
```

This is a TypeScript-only extension; Yvee's event listener runtime is unchanged.

Keep a widget's host outside Yvee's managed app root, such as a sibling of
`<main>`. The widget owner should stop its listeners, observers, timers and
other resources before removing that host. If navigation or application
teardown removes the host, the owner can dispose the widget and mount a fresh
instance into a new host. Yvee navigation leaves an external sibling alone;
Yvee does not manage its contents or lifecycle.

Do not let a third-party widget mutate descendants that Yvee renders and owns.
Reconciliation can replace or update those nodes, and external changes inside
that subtree are unsupported and are not guaranteed to survive. Yvee has no
portal API, and rendering managed content into an external DOM location through
a portal is unsupported. Give each system its own host and lifecycle.
