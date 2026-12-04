// @docs-example source=docs/routing.md fence=2 part=main
// @docs-example-body-start
import { Page, type PageFetchContext } from "yvee";

class AccountPage extends Page<{ account?: unknown }> {
  override async fetch({ signal }: PageFetchContext<{ account?: unknown }>) {
    const requestSignal = AbortSignal.any([signal, AbortSignal.timeout(8_000)]);
    const response = await fetch("/api/account", { signal: requestSignal });
    if (!response.ok) throw new Response(null, { status: response.status });
    return { account: await response.json() };
  }
}
// @docs-example-body-end
