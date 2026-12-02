import { expect, test } from "@playwright/test";

type StorageFixture = {
  storage: {
    local: {
      get(key: string, fallback?: string): { value: string | undefined };
      set(key: string, value: string): unknown;
    };
  };
};

test("report third-party iframe storage denial, partitioning, or sharing", async ({ page, browser, browserName }) => {
  await page.goto("/a");
  const topLevelOrigin = await page.evaluate(() => location.origin);
  const fixtureUrl = new URL(page.url());
  const thirdPartyUrl = `http://localhost:${fixtureUrl.port}/a`;
  expect(new URL(thirdPartyUrl).origin).not.toBe(topLevelOrigin);
  const key = `third-party-storage:${crypto.randomUUID()}`;
  await page.setContent(`<iframe id="third-party" title="Third-party fixture" src="${thirdPartyUrl}"></iframe>`);
  expect(await page.evaluate(() => location.origin)).toBe(topLevelOrigin);

  const iframe = page.frameLocator("#third-party");
  await expect(iframe.locator("html")).toHaveAttribute("data-ready", "yes");

  const thirdParty = page.frames().find(frame => frame.url().startsWith(thirdPartyUrl));
  expect(thirdParty, "localhost fixture iframe should load in the same browser context").toBeDefined();
  const outcome = await thirdParty!.evaluate(({ key }) => {
    const fixture = (window as unknown as { fixture: StorageFixture }).fixture;
    let writeError = "";
    try {
      fixture.storage.local.set(key, "iframe-value");
    } catch (error) {
      writeError = error instanceof Error ? error.name : String(error);
    }
    const read = fixture.storage.local.get(key, "fallback").value;
    return { origin: location.origin, writeError, read };
  }, { key });
  expect(outcome.origin).toBe(new URL(thirdPartyUrl).origin);
  expect(outcome.origin).not.toBe(topLevelOrigin);

  const engine = `${browserName} ${browser.version()}`;
  if (outcome.writeError) {
    expect(outcome.read).toBe("fallback");
    const branch = `browser-native third-party storage denial (${outcome.writeError}; fallback read) on ${engine}; origins ${topLevelOrigin} -> ${outcome.origin}`;
    test.info().annotations.push({ type: "third-party-storage", description: branch });
    console.info(branch);
    return;
  }

  expect(outcome.read).toBe("iframe-value");
  await page.goto(thirdPartyUrl);
  const firstPartyRead = await page.evaluate(({ key }) => {
    try {
      return { value: window.localStorage.getItem(key), error: "" };
    } catch (error) {
      return { value: null, error: error instanceof Error ? error.name : String(error) };
    }
  }, { key });
  expect(firstPartyRead.error, "first-party local storage should be readable").toBe("");
  expect([null, JSON.stringify("iframe-value")], "first-party storage should either be isolated or expose the same serialized value").toContain(firstPartyRead.value);

  const partitioning = firstPartyRead.value === null ? "partitioned" : "shared/unpartitioned";
  const branch = `successful ${partitioning} third-party storage on ${engine}; origins ${topLevelOrigin} -> ${outcome.origin}; first-party value ${firstPartyRead.value === null ? "absent" : "visible"}`;
  test.info().annotations.push({ type: "third-party-storage", description: branch });
  console.info(branch);
});
