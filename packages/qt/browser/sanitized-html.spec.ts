import { expect, test, type Page } from "@playwright/test";

async function openFixture(page: Page) {
  await page.goto("/sanitized-html");
  await expect(page.locator("html")).toHaveAttribute("data-ready", "yes");
}

test("the real reference sanitizer keeps formatting and text while removing executable content", async ({ page }) => {
  const blockedRequests: string[] = [];
  page.on("request", request => {
    if (request.url().includes("sanitized-html-should-not-load")) blockedRequests.push(request.url());
  });
  await openFixture(page);
  const result = await page.evaluate(() => {
    const host = document.querySelector("#host")!;
    const run = (window as any).sanitizedHTMLFixture.append(
      host,
      "beforeend",
      '<p>kept <strong>formatting</strong> &amp; text</p><script>window.__sanitizedExecuted = true</script><img src="/sanitized-html-should-not-load" onerror="window.__sanitizedExecuted = true"><em onclick="window.__sanitizedExecuted = true">also kept</em>',
    );
    return {
      html: host.innerHTML,
      text: host.textContent,
      calls: run.calls,
      tags: [...host.querySelectorAll("*")].map(node => node.localName),
      attrs: [...host.querySelectorAll("*")].flatMap(node => [...node.attributes].map(attribute => attribute.name)),
      executed: Boolean((window as any).__sanitizedExecuted),
    };
  });
  expect(result.text).toBe("kept formatting & textalso kept");
  expect(result.tags).toEqual(["p", "strong", "em"]);
  expect(result.attrs).toEqual([]);
  expect(result.calls).toBe(1);
  expect(result.executed).toBe(false);
  expect(blockedRequests).toEqual([]);
});

test("sanitized fragments preserve node identity and avoid a second HTML parse", async ({ page }) => {
  await openFixture(page);
  const result = await page.evaluate(() => {
    const host = document.querySelector("#host")!;
    const nodes = (window as any).sanitizedHTMLFixture.appendWithParserTraps(host, "<p>identity <strong>preserved</strong></p>");
    return nodes.map((node: Node) => node.parentNode === host);
  });
  expect(result).toEqual([true]);
  await expect(page.locator("#host strong")).toHaveText("preserved");
});

test("sanitized insertion supports all four positions in native order", async ({ page }) => {
  await openFixture(page);
  const orders = await page.evaluate(() => {
    const fixture = (window as any).sanitizedHTMLFixture;
    const host = document.querySelector("#host")!;
    const parent = host.parentElement!;
    const target = document.createElement("span");
    target.id = "target";
    host.replaceChildren(document.createElement("i"));
    host.firstElementChild!.id = "existing";

    fixture.append(host, "afterbegin", "<strong>begin</strong>");
    const afterbegin = [...host.children].map(node => node.localName + (node.id || node.textContent));
    fixture.append(host, "beforeend", "<strong>end</strong>");
    const beforeend = [...host.children].map(node => node.localName + (node.id || node.textContent));

    parent.insertBefore(target, host);
    fixture.append(target, "beforebegin", "<strong>before</strong>");
    const beforebegin = [...parent.children].map(node => node.localName + (node.id || node.textContent));
    fixture.append(target, "afterend", "<strong>after</strong>");
    const afterend = [...parent.children].map(node => node.localName + (node.id || node.textContent));
    return { afterbegin, beforeend, beforebegin, afterend };
  });
  expect(orders.afterbegin).toEqual(["strongbegin", "iexisting"]);
  expect(orders.beforeend).toEqual(["strongbegin", "iexisting", "strongend"]);
  expect(orders.beforebegin).toEqual(["strongbefore", "spantarget", "divhost"]);
  expect(orders.afterend).toEqual(["strongbefore", "spantarget", "strongafter", "divhost"]);
});

test("sanitized insertion accepts every documented HTML destination", async ({ page }) => {
  await openFixture(page);
  const result = await page.evaluate(() => {
    const fixture = (window as any).sanitizedHTMLFixture;
    const names = ["div", "main", "section", "article", "aside", "header", "footer", "nav", "blockquote", "li", "td", "th"];
    const positions = ["afterbegin", "beforeend", "beforebegin", "afterend"] as const;
    const accepted: string[] = [];
    for (const name of names) {
      for (const position of positions) {
        const destination = document.createElement(name);
        const target = document.createElement("span");
        destination.append(target);
        document.body.append(destination);
        const element = position === "afterbegin" || position === "beforeend" ? destination : target;
        fixture.append(element, position, "<strong>accepted</strong>");
        accepted.push(`${name}:${position}`);
        destination.remove();
      }
    }
    return accepted;
  });
  expect(result).toHaveLength(48);
});

test("empty fragments are valid and callback failures or invalid output leave the destination unchanged", async ({ page }) => {
  await openFixture(page);
  const result = await page.evaluate(() => {
    const host = document.querySelector("#host")!;
    host.textContent = "original";
    const fixture = (window as any).sanitizedHTMLFixture;
    const empty = fixture.append(host, "beforeend", "<script>removed</script>");
    let callbackError: string | undefined;
    let wrongOutputError: string | undefined;
    try {
      fixture.insert(host, "beforeend", "not inserted", () => { throw new Error("sanitizer failed"); });
    } catch (error) { callbackError = (error as Error).message; }
    try {
      fixture.insert(host, "beforeend", "not inserted", (() => "not a fragment") as any);
    } catch (error) { wrongOutputError = (error as Error).name; }
    return { emptyNodes: empty.nodes.length, text: host.textContent, callbackError, wrongOutputError };
  });
  expect(result.emptyNodes).toBe(0);
  expect(result.text).toBe("original");
  expect(result.callbackError).toBe("sanitizer failed");
  expect(result.wrongOutputError).toBe("TypeError");
});

test("unsupported destinations reject before calling the sanitizer", async ({ page }) => {
  await openFixture(page);
  const result = await page.evaluate(() => {
    const fixture = (window as any).sanitizedHTMLFixture;
    const host = document.createElement("span");
    document.body.append(host);
    let calls = 0;
    let error: string | undefined;
    try {
      fixture.insert(host, "beforeend", "<b>unused</b>", () => { calls += 1; return document.createDocumentFragment(); });
    } catch (caught) { error = (caught as Error).name; }
    host.remove();
    return { calls, error };
  });
  expect(result).toEqual({ calls: 0, error: "TypeError" });
});

test("fragment realm checks accept inert documents, reject other windows and revalidate the target parent", async ({ page }) => {
  await openFixture(page);
  const result = await page.evaluate(() => {
    const fixture = (window as any).sanitizedHTMLFixture;
    const host = document.querySelector<HTMLDivElement>("#host")!;
    const inertDocument = document.implementation.createHTMLDocument("inert");
    const inertFragment = inertDocument.createDocumentFragment();
    const inertStrong = inertDocument.createElement("strong");
    inertStrong.textContent = "adopted";
    inertFragment.append(inertStrong);
    fixture.insert(host, "beforeend", "accepted", () => inertFragment);
    const inertAccepted = host.lastElementChild === inertStrong && inertStrong.ownerDocument === document;

    const iframe = document.createElement("iframe");
    document.body.append(iframe);
    const otherRealmFragment = iframe.contentDocument!.createDocumentFragment();
    const beforeWrongRealm = host.innerHTML;
    let crossRealmError: string | undefined;
    try {
      fixture.insert(host, "beforeend", "rejected", () => otherRealmFragment);
    } catch (error) {
      crossRealmError = (error as Error).name;
    }
    const crossRealmUnchanged = host.innerHTML === beforeWrongRealm;
    iframe.remove();

    const firstParent = document.createElement("div");
    const secondParent = document.createElement("section");
    const target = document.createElement("span");
    firstParent.append(target);
    document.body.append(firstParent, secondParent);
    let reparentError: string | undefined;
    try {
      fixture.insert(target, "beforebegin", "rejected", () => {
        secondParent.append(target);
        return document.createDocumentFragment();
      });
    } catch (error) {
      reparentError = (error as Error).name;
    }
    const reparentUnchanged = firstParent.childNodes.length === 0 &&
      secondParent.childNodes.length === 1 && secondParent.firstChild === target;
    firstParent.remove();
    secondParent.remove();

    return { inertAccepted, crossRealmError, crossRealmUnchanged, reparentError, reparentUnchanged };
  });
  expect(result).toEqual({
    inertAccepted: true,
    crossRealmError: "TypeError",
    crossRealmUnchanged: true,
    reparentError: "TypeError",
    reparentUnchanged: true,
  });
});

test("trusted raw HTML compatibility and plain text insertion stay explicit", async ({ page }) => {
  await openFixture(page);
  const result = await page.evaluate(() => {
    const fixture = (window as any).sanitizedHTMLFixture;
    const host = document.querySelector("#host")!;
    fixture.unsafe(host, "<strong id='legacy'>legacy raw</strong>");
    fixture.unsafeHTML(host, "<em>trusted raw</em>");
    fixture.text(host, "<img src=x> plain text");
    return { html: host.innerHTML, text: host.textContent };
  });
  expect(result.html).toContain('<strong id="legacy">legacy raw</strong>');
  expect(result.html).toContain("<em>trusted raw</em>");
  expect(result.text).toContain("<img src=x> plain text");
  await expect(page.locator("#host img")).toHaveCount(0);
});
