import { expect, test } from '@playwright/test';

type HydrationInputsWindow = Window & {
  fixture: {
    attributeValue: { value: string };
  };
};

test('matching SSR controls retain pre-ready edits, focus and selection', async ({ page }) => {
  let releaseClient!: () => void;
  const clientGate = new Promise<void>(resolve => { releaseClient = resolve; });
  let announceClientRequest!: () => void;
  const clientRequested = new Promise<void>(resolve => { announceClientRequest = resolve; });

  await page.route('**/client.js', async route => {
    announceClientRequest();
    await clientGate;
    await route.continue();
  });

  try {
    const navigation = page.goto('/attributes');
    await clientRequested;

    const input = page.locator('#attribute-value');
    const checkbox = page.locator('#attribute-checked');
    const originalInput = await input.elementHandle();
    const originalCheckbox = await checkbox.elementHandle();
    expect(originalInput).not.toBeNull();
    expect(originalCheckbox).not.toBeNull();

    await input.fill('hydration edit');
    await checkbox.uncheck();
    await input.focus();
    await input.evaluate(element => (element as HTMLInputElement).setSelectionRange(1, 4));

    releaseClient();
    await navigation;
    await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');

    await expect(input).toHaveValue('hydration edit');
    await expect(checkbox).not.toBeChecked();
    await expect(input).toBeFocused();
    expect(await input.evaluate(element => {
      const control = element as HTMLInputElement;
      return { start: control.selectionStart, end: control.selectionEnd };
    })).toEqual({ start: 1, end: 4 });
    expect(await input.evaluate((element, original) => element === original, originalInput)).toBe(true);
    expect(await checkbox.evaluate((element, original) => element === original, originalCheckbox)).toBe(true);

    await page.keyboard.insertText('X');
    await expect(input).toHaveValue('hXation edit');
    await input.fill('post-ready edit');
    await expect(input).toHaveValue('post-ready edit');

    await page.evaluate(() => {
      (window as unknown as HydrationInputsWindow).fixture.attributeValue.value = 'post-ready reactive update';
    });
    await expect(input).toHaveAttribute('value', 'post-ready reactive update');
    await expect(input).toHaveValue('post-ready edit');

    await checkbox.check();
    await expect(checkbox).toBeChecked();
  } finally {
    releaseClient();
  }
});

test('stale reactive defaults do not replace text during rapid user typing', async ({ page }) => {
  await page.goto('/attributes');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');

  const input = page.locator('#attribute-value');
  await input.fill('');
  await page.keyboard.insertText('typed ');

  // The model still contains its initial value when it emits this update.
  await page.evaluate(() => {
    (window as unknown as HydrationInputsWindow).fixture.attributeValue.value = 'stale model value';
  });
  await expect(input).toHaveAttribute('value', 'stale model value');
  await expect(input).toHaveValue('typed ');

  await page.keyboard.insertText('after update');
  await expect(input).toHaveValue('typed after update');
});

test('synthetic composition edits survive a stale reactive default update', async ({ page }) => {
  await page.goto('/attributes');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  const input = page.locator('#attribute-value');

  await input.evaluate(element => {
    const control = element as HTMLInputElement;
    control.focus();
    control.select();
    control.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, data: '' }));
    control.setRangeText('composed text');
    control.dispatchEvent(new InputEvent('input', { bubbles: true, data: 'composed text', inputType: 'insertCompositionText', isComposing: true }));
  });

  await page.evaluate(() => {
    (window as unknown as HydrationInputsWindow).fixture.attributeValue.value = 'stale model value';
  });
  await expect(input).toHaveAttribute('value', 'stale model value');
  await expect(input).toHaveValue('composed text');
  await input.evaluate(element => {
    const control = element as HTMLInputElement;
    control.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: 'composed text' }));
  });
});

test('simulated autofill-like edits survive stale reactive default updates', async ({ page }) => {
  await page.goto('/attributes');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
  const input = page.locator('#attribute-value');

  // Programmatic value plus input event only simulates an autofill-like edit;
  // it is not evidence about real browser autofill or platform profiles.
  await input.evaluate(element => {
    const control = element as HTMLInputElement;
    control.value = 'simulated autofill';
    control.dispatchEvent(new InputEvent('input', { bubbles: true, data: 'simulated autofill', inputType: 'insertReplacementText' }));
  });
  await page.evaluate(() => {
    (window as unknown as HydrationInputsWindow).fixture.attributeValue.value = 'stale model value';
  });

  await expect(input).toHaveAttribute('value', 'stale model value');
  await expect(input).toHaveValue('simulated autofill');
});
