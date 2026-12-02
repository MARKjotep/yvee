# Cross-framework authoring fixture contract

This fixture compares authoring and observable behavior; it is not a framework
ranking or performance test. It uses the local package versions recorded in
`package.json`/`bun.lock` and the router/server integrations approved for this
comparison. The fixture does not add any Yvee runtime API or claim that these
frameworks share implementation semantics.

## Shared user-visible behavior

- The `/books` page starts with `Clicks: 0`; clicking the button shows
  `Clicks: 1` without replacing the application root.
- The list starts with the book `Kindred` (`id: 1`). Submitting a non-empty
  title sends JSON to `/api/books`; a valid `{ id, title }` response is added
  as a new stable-ID row and a success notice is shown. Invalid response data
  is rejected and never enters the typed list.
- A required title input uses native browser constraint validation.
- The `/books` route is guarded at both the client-navigation and direct SSR
  request layers. A denied direct request must not render the protected book
  page. The fixture server returns a `302` to `/login` for React, Preact and
  Solid; Vue and SvelteKit return HTTP `403`. This is fixture-host policy and
  each framework's allowed behavior, not a promise that the routers choose
  identical defaults. Browser denial views may also differ; each fixture
  records them. None of these route guards authorizes real APIs or mutations.
- A direct allowed `/books` request returns HTTP `200` and server-rendered
  initial markup containing the counter, form, and `Kindred` row. The
  corresponding client app hydrates or mounts and remains interactive.

## Verification boundary

Each framework owns an isolated app and `verify` command. Verification must
observe actual allowed and denied SSR status/body and a real Chromium page, not
infer output from the source snippet. Allowed SSR must assert status `200` and
initial markup; denied SSR must assert the framework-specific response and
absence of protected book markup. The test stubs `/api/books` deterministically
and checks the resulting DOM. It does not compare timing, bundle size,
framework quality, assistive-technology output, production authorization
security, or production deployment behavior.

The Yvee reference behavior is in
[`test/yvee/reference-examples.test.tsx`](../../test/yvee/reference-examples.test.tsx)
and its route/form semantics are documented in the main guides. Yvee's guard
stop renders HTTP 403 during SSR; competitor fixtures must record their
framework-specific denial response rather than claim exact status parity when
the chosen router does not provide it.
