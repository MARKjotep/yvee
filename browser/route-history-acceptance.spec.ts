import { expect, test } from '@playwright/test';

for (const scenario of [{ cancel: false, replace: false, fail: false }, { cancel: true, replace: false, fail: false }, { cancel: false, replace: true, fail: true }]) {
  test(`private managed history acceptance ${scenario.cancel ? 'cancels' : scenario.replace ? 'replaces with a failing receipt' : 'pushes'} as a pair`, async ({ page }) => {
    await page.goto('/a');
    await expect(page.locator('h1')).toHaveText('a');
    const result = await page.evaluate(async input => {
      const fixture = (window as unknown as { fixture: { privateRouteAcceptance(cancelled: boolean, replace: boolean, fail: boolean): Promise<unknown> } }).fixture;
      return fixture.privateRouteAcceptance(input.cancel, input.replace, input.fail);
    }, scenario) as { beforeFresh: string[]; observed: string[]; reentries: string[]; errors: string[]; oldCleanup: number; intentURL: string; title?: string; rowTitle?: string; headContent?: string; old: boolean; url: string; stateURL: string; page?: string; receipts: number };
    expect(result.beforeFresh).toEqual([]);
    // T864 (2026-12-06): the reentrant navigate is deferred until publication,
    // but this fixture's intent client has no route load, so its URL state is
    // commit-owned and stays at the committed value. `reentries` below proves
    // the deferred call actually ran after acceptance or rollback.
    expect(result.intentURL).toBe('/intent-start');
    if (scenario.cancel) {
      expect(result.old).toBe(true);
      expect(result.receipts).toBe(0);
      expect(result.url).toBe('/a');
      expect(result.stateURL).toBe('/a');
      expect(result.observed).toEqual([]);
      expect(result.reentries).toEqual(['/a:candidate', '/a:old']);
      expect(result.oldCleanup).toBe(0);
    } else {
      expect(result.old).toBe(false);
      expect(result.receipts).toBe(1);
      expect(result.url).toBe('/private-accepted');
      expect(result.stateURL).toBe('/private-accepted');
      expect(result.page).toBe('candidate');
      expect(result.reentries).toEqual(['/a:candidate', '/private-accepted:candidate']);
      expect(result.oldCleanup).toBe(1);
      if (scenario.fail) {
        expect(result.errors).toHaveLength(2);
        expect(result.errors[0]).toContain('receipt failure');
        expect(result.errors[1]).toContain('cleanup failed');
      } else expect(result.errors).toEqual([]);
      expect(result.title).toBe('latest');
      expect(result.rowTitle).toBe('latest');
      expect(result.headContent).toBe('latest');
      expect(result.observed).toEqual(['node', 'row', 'document', 'head', 'window']);
    }
  });
}

for (const failure of ['adoption', 'resume'] as const) {
  test(`managed journal restores exact body, head and bindings after ${failure} fails`, async ({ page }) => {
    await page.goto('/a');
    await expect(page.locator('h1')).toHaveText('a');
    const result = await page.evaluate(async mode => {
      const fixture = (window as unknown as { fixture: { privateRouteFault(mode: 'adoption' | 'resume'): Promise<unknown> } }).fixture;
      return fixture.privateRouteFault(mode);
    }, failure);
    expect(result).toEqual({ sameNodes: true, sameHandles: true, sameHead: true, sameHeadHandles: true, titles: ['updated', 'updated'], headContent: 'updated', retired: 2, candidateCleanup: 2, candidateDelivery: 0, receipts: 0 });
  });
}
