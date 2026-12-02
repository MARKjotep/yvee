import { expect, test } from '@playwright/test';

type AttributeFixture = {
  attributeEditable: { value: boolean };
  attributeValue: { value: string };
  attributeChecked: { value: boolean };
  setAttributeValueProperty(value: string): void;
};

type StyleFixture = {
  styleBackground: { value: string };
  styleAccent: { value: string };
};

type ChildPropsFixture = {
  childPropsPrototypeRegression(): {
    html: HTMLInputElement;
    svg: SVGSVGElement & { value: string };
  };
};

test('child props keep __proto__ inert for HTML and SVG elements', async ({ page }) => {
  await page.goto('/attributes');
  const result = await page.evaluate(() => {
    const fixture = (window as unknown as { fixture: ChildPropsFixture }).fixture;
    const { html, svg } = fixture.childPropsPrototypeRegression();
    const htmlProto = Object.getPrototypeOf(html) as object;
    const svgProto = Object.getPrototypeOf(svg) as object;
    const htmlProtoValue = Object.getOwnPropertyDescriptor(html, '__proto__')?.value as { polluted?: boolean };
    const svgProtoValue = Object.getOwnPropertyDescriptor(svg, '__proto__')?.value as { polluted?: boolean };
    return {
      html: {
        prototypeIntact: htmlProto === HTMLInputElement.prototype,
        ownProtoValue: htmlProtoValue?.polluted,
        id: html.id,
        value: html.value,
        pollutedPrototype: (htmlProto as { polluted?: boolean }).polluted,
      },
      svg: {
        prototypeIntact: svgProto === SVGSVGElement.prototype,
        ownProtoValue: svgProtoValue?.polluted,
        id: svg.id,
        value: svg.value,
        pollutedPrototype: (svgProto as { polluted?: boolean }).polluted,
      },
    };
  });

  expect(result).toEqual({
    html: { prototypeIntact: true, ownProtoValue: true, id: 'child-props', value: 'assigned value', pollutedPrototype: undefined },
    svg: { prototypeIntact: true, ownProtoValue: true, id: 'child-props', value: 'assigned value', pollutedPrototype: undefined },
  });
});

test('attribute booleans, value reflection, and explicit live value setters stay distinct', async ({ page }) => {
  await page.goto('/attributes');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');

  const value = page.locator('#attribute-value');
  const checked = page.locator('#attribute-checked');
  const editable = page.locator('#attribute-editable');
  await expect(value).toHaveAttribute('value', 'attribute value');
  await expect(value).toHaveValue('attribute value');
  await expect(checked).toHaveAttribute('checked', '');
  await expect(checked).toBeChecked();
  await expect(editable).toHaveAttribute('contenteditable', 'true');
  await expect(editable).toHaveAttribute('data-enabled', 'true');
  await expect(editable).toHaveAttribute('aria-hidden', 'false');

  await page.evaluate(() => { (window as unknown as { fixture: AttributeFixture }).fixture.attributeEditable.value = false; });
  await expect(editable).toHaveAttribute('contenteditable', 'false');
  await page.evaluate(() => { (window as unknown as { fixture: AttributeFixture }).fixture.attributeChecked.value = false; });
  await expect(checked).not.toHaveAttribute('checked', '');
  await expect(checked).not.toBeChecked();

  await page.evaluate(() => { (window as unknown as { fixture: AttributeFixture }).fixture.setAttributeValueProperty('live property value'); });
  await expect(value).toHaveAttribute('value', 'attribute value');
  await expect(value).toHaveValue('live property value');
  await page.evaluate(() => { (window as unknown as { fixture: AttributeFixture }).fixture.attributeValue.value = 'updated attribute'; });
  await expect(value).toHaveAttribute('value', 'updated attribute');
  await expect(value).toHaveValue('live property value');
});

test('reactive camelCase style properties and custom properties update and clear in the browser', async ({ page }) => {
  await page.goto('/styles');
  const target = page.locator('#style-target');
  await expect(target).toHaveClass('style-card active');
  await expect(target).toHaveCSS('background-color', 'rgb(255, 0, 0)');
  await expect.poll(() => target.evaluate(element => getComputedStyle(element).getPropertyValue('--accent').trim())).toBe('red');

  await page.evaluate(() => {
    const fixture = (window as unknown as { fixture: StyleFixture }).fixture;
    fixture.styleBackground.value = 'rgb(0, 128, 0)';
    fixture.styleAccent.value = 'blue';
  });
  await expect(target).toHaveCSS('background-color', 'rgb(0, 128, 0)');
  await expect.poll(() => target.evaluate(element => getComputedStyle(element).getPropertyValue('--accent').trim())).toBe('blue');

  await page.evaluate(() => {
    const fixture = (window as unknown as { fixture: StyleFixture }).fixture;
    fixture.styleBackground.value = '';
    fixture.styleAccent.value = '';
  });
  await expect.poll(() => target.evaluate(element => (element as HTMLElement).style.getPropertyValue('background-color'))).toBe('');
  await expect.poll(() => target.evaluate(element => (element as HTMLElement).style.getPropertyValue('--accent'))).toBe('');
});
