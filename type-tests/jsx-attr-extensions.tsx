import { State } from "yvee";
import type { EAttr, IntrinsicAttr } from "@/dom/attr/base.attr.dom";

/* --------------------------------------------------------------------------
 * SVG attributes use the Yvee SVG attribute map and accept reactive values.
 * -------------------------------------------------------------------------- */

const svgWidth = State(240);
const svg = (
  <svg viewBox="0 0 240 120" width={svgWidth} role="img">
    <path d="M0 0 L20 20" fill="rebeccapurple" strokeWidth={2} />
    <circle cx={12} cy={12} r={8} />
  </svg>
);

// @ts-expect-error SVG's declared width value contract excludes objects.
const invalidSvgWidth = <svg width={{ pixels: 240 }} />;
// @ts-expect-error A misspelled SVG attribute should not be accepted.
const invalidSvgAttribute = <path strokWitdh={2} />;

/* --------------------------------------------------------------------------
 * CSS property names and values are constrained; custom properties remain open.
 * -------------------------------------------------------------------------- */

const styles = (
  <div
    style={{
      color: "rebeccapurple",
      marginTop: 8,
      display: "grid",
      "--accent": "#639",
    }}
  />
);

// @ts-expect-error Unknown CSS property names are rejected.
const invalidCssProperty = <div style={{ colro: "red" }} />;
// @ts-expect-error CSS style values exclude object values.
const invalidCssValue = <div style={{ color: { value: "red" } }} />;

/* --------------------------------------------------------------------------
 * data-* and aria-* support primitive and reactive values.
 * -------------------------------------------------------------------------- */

const dynamicLabel = State("Current label");
const semantics = (
  <button data-count={3} data-active={true} aria-label={dynamicLabel} aria-expanded={false} />
);

// TypeScript permits arbitrary values for hyphenated attributes in direct
// JSX syntax, even when the intrinsic property is narrower. Attribute bags
// retain the declared DVal contract and are checked when assigned or spread.
const dataAndAriaProps: EAttr = {
  "data-count": 3,
  "data-active": State(true),
  "aria-label": dynamicLabel,
  "aria-expanded": false,
};
// @ts-expect-error data-* prop objects use Yvee's primitive/reactive value type.
const invalidDataProps: IntrinsicAttr = { "data-count": { value: 3 } };
// @ts-expect-error aria-* prop objects use Yvee's primitive/reactive value type.
const invalidAriaProps: IntrinsicAttr = { "aria-label": { value: "label" } };
const uncheckedDataJsx = <div data-count={{ value: 3 }} />;
const uncheckedAriaJsx = <button aria-label={{ value: "label" }} />;

/* --------------------------------------------------------------------------
 * Consumers can declare known custom elements without weakening other tags.
 * -------------------------------------------------------------------------- */

// @ts-expect-error Unknown tags must remain rejected instead of becoming `any`.
const unknownElement = <unregistered-widget arbitrary={{ value: 1 }} />;

void svg;
void invalidSvgWidth;
void invalidSvgAttribute;
void styles;
void invalidCssProperty;
void invalidCssValue;
void semantics;
void dataAndAriaProps;
void invalidDataProps;
void invalidAriaProps;
void uncheckedDataJsx;
void uncheckedAriaJsx;
void unknownElement;
