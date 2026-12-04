import { expect, test } from '@playwright/test';

test('custom elements preserve SSR attributes and light DOM, assign slots, and receive native custom events', async ({ page, request }) => {
  const response = await request.get('/custom-elements');
  expect(response.ok()).toBe(true);
  const serverHTML = await response.text();
  expect(serverHTML).toContain('<yvee-probe');
  expect(serverHTML).toContain('data-contract="preserved"');
  expect(serverHTML).toContain('slot="label"');
  expect(serverHTML).toContain('Named slot child');
  expect(serverHTML).toContain('Default slot child');

  await page.addInitScript(() => {
    customElements.define('yvee-probe', class extends HTMLElement {
      connectedCallback() {
        if (this.shadowRoot) return;
        const root = this.attachShadow({ mode: 'open' });
        root.innerHTML = '<header><slot name="label"></slot></header><main><slot></slot></main>';
      }
    });
  });
  await page.goto('/custom-elements');

  const host = page.locator('#yvee-probe');
  await expect(host).toHaveAttribute('data-contract', 'preserved');
  await expect(host).toHaveAttribute('aria-label', 'Yvee custom element');
  await expect(host.locator(':scope > #custom-label')).toHaveText('Named slot child');
  await expect(host.locator(':scope > #custom-default')).toHaveText('Default slot child');
  await expect.poll(() => host.evaluate(element => {
    const root = element.shadowRoot;
    return root?.querySelector<HTMLSlotElement>('slot[name="label"]')?.assignedElements().map(child => child.textContent?.trim());
  })).toEqual(['Named slot child']);

  await host.evaluate(element => {
    element.dispatchEvent(new CustomEvent('yvee-ping', { detail: 'received', bubbles: true }));
  });
  await expect(host).toHaveAttribute('data-event-detail', 'received');
});
