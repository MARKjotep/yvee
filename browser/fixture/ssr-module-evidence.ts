import { expect, type Page, type Response } from "@playwright/test";

/** Verify the script shipped in SSR and its effective URL, not a post-hydration tag. */
export async function expectSSRModule(
  page: Page,
  response: Response | null,
  expectedPath: string,
): Promise<void> {
  expect(response?.status()).toBe(200);
  const html = await response!.text();
  const scripts = await page.evaluate(({ html, url }) => {
    const head = new DOMParser().parseFromString(html, "text/html").head;
    const base = new URL(head.querySelector("base")?.getAttribute("href") ?? url, url);
    return [...head.querySelectorAll("script[type=module][src]")].map(script =>
      new URL(script.getAttribute("src")!, base).pathname,
    );
  }, { html, url: response!.url() });
  expect(scripts.filter(path => path === expectedPath)).toHaveLength(1);
}
