import { expect, test } from '@playwright/test';

test('text rendering escapes values and preserves the documented surrounding DOM identity', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));

  await page.goto('/text-identity');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');

  await expect(page.locator('#escaped')).toHaveText('<script>literal & safe</script>');
  await expect(page.locator('#escaped script, #escaped img')).toHaveCount(0);
  await expect(page.locator('#adjacent')).toHaveText('left42 right');
  await expect(page.locator('#unicode')).toHaveText('こんにちは — 🧪');
  await expect(page.locator('#empty')).toHaveText('');
  await expect(page.locator('#boolean')).toHaveText('false');
  await expect(page.locator('#nested-fragments')).toHaveText('outer inner nested end');
  await expect(page.locator('#nested-fragments em')).toHaveText('nested');

  await page.evaluate(() => {
    const textOwner = document.querySelector('#text-owner')!;
    const reactiveOwner = document.querySelector('#reactive-owner')!;
    const before = document.querySelector('#text-before')!;
    const after = document.querySelector('#text-after')!;
    const branchOwner = document.querySelector('#branch-owner')!;
    const branch = branchOwner.firstElementChild!;
    const textChild = reactiveOwner.firstChild!;
    Object.assign(window, { __textIdentityBefore: { textOwner, reactiveOwner, before, after, branchOwner, branch, textChild } });
  });

  await page.locator('#update-text').click();
  await expect(page.locator('#reactive-owner')).toHaveText('<svg onload="globalThis.injected=true">updated & safe</svg>');
  await expect(page.locator('#reactive-owner svg')).toHaveCount(0);
  await page.evaluate(() => {
    const before = (window as unknown as { __textIdentityBefore: Record<string, Element | Node> }).__textIdentityBefore;
    const textOwner = document.querySelector('#text-owner')!;
    const reactiveOwner = document.querySelector('#reactive-owner')!;
    Object.assign(window, { __textIdentityAfterText: {
      textOwnerSame: before.textOwner === textOwner,
      reactiveOwnerSame: before.reactiveOwner === reactiveOwner,
      beforeSame: before.before === document.querySelector('#text-before'),
      afterSame: before.after === document.querySelector('#text-after'),
      childReplaced: before.textChild !== reactiveOwner.firstChild,
    } });
  });
  expect(await page.evaluate(() => (window as unknown as { __textIdentityAfterText: Record<string, boolean> }).__textIdentityAfterText)).toEqual({
    textOwnerSame: true, reactiveOwnerSame: true, beforeSame: true, afterSame: true, childReplaced: true,
  });

  await page.locator('#update-branch').click();
  await expect(page.locator('#branch-owner')).toHaveText('second branch');
  await expect(page.locator('#branch-owner [data-branch="second"]')).toHaveCount(1);
  const branchIdentity = await page.evaluate(() => {
    const before = (window as unknown as { __textIdentityBefore: Record<string, Element | Node> }).__textIdentityBefore;
    return {
      ownerSame: before.branchOwner === document.querySelector('#branch-owner'),
      childReplaced: before.branch !== document.querySelector('#branch-owner')!.firstElementChild,
    };
  });
  expect(branchIdentity).toEqual({ ownerSame: true, childReplaced: true });
  expect(errors).toEqual([]);
});
