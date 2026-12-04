import { expect, test } from '@playwright/test';

type ChildPropsFixture = {
  childPropsPrototypeRegression(): {
    html: HTMLInputElement;
    svg: SVGSVGElement & { value: string };
  };
};

test('child props keep __proto__ inert for HTML and SVG elements', async ({ page }) => {
  await page.goto('/sanitized-html');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes');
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
