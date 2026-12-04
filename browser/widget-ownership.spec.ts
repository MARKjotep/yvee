import { expect, test } from '@playwright/test';

type WidgetFixtureWindow = Window & {
  fixture: {
    app: {
      history: { navigate(path: string): void };
    };
  };
  widgetOwnership?: { clicks: number };
};

test('a third-party widget sibling stays outside Yvee navigation and cleans up by its owner', async ({ page }) => {
  await page.goto('/a');
  await expect(page.locator('body > main h1')).toHaveText('a');

  await page.evaluate(() => {
    const host = document.createElement('aside');
    host.id = 'third-party-widget';
    const button = document.createElement('button');
    button.textContent = 'Widget action';
    host.append(button);

    const widget = { clicks: 0 };
    const onClick = () => { widget.clicks++; };
    button.addEventListener('click', onClick);
    document.body.append(host);
    Object.assign(window, {
      widgetOwnership: widget,
      disposeWidget: () => {
        button.removeEventListener('click', onClick);
        host.remove();
      },
    });
  });

  await page.evaluate(async () => {
    await (window as WidgetFixtureWindow).fixture.app.history.navigate('/b');
  });
  await expect(page.locator('body > main h1')).toHaveText('b');
  await expect(page.locator('body > #third-party-widget')).toHaveCount(1);
  await page.getByRole('button', { name: 'Widget action' }).click();
  expect(await page.evaluate(() => (window as WidgetFixtureWindow).widgetOwnership?.clicks)).toBe(1);

  const cleanup = await page.evaluate(() => {
    const button = document.querySelector<HTMLButtonElement>('#third-party-widget button')!;
    const retainedHost = button.parentElement!;
    (window as Window & { disposeWidget(): void }).disposeWidget();
    button.click();
    return {
      hostRemoved: !retainedHost.isConnected,
      clicksAfterCleanup: (window as WidgetFixtureWindow).widgetOwnership?.clicks,
    };
  });
  expect(cleanup).toEqual({ hostRemoved: true, clicksAfterCleanup: 1 });
  await expect(page.locator('body > main h1')).toHaveText('b');
});

declare global {
  interface Window {
    disposeWidget?: () => void;
  }
}
