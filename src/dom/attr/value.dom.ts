import { escapeHTML } from "@/dom/render/escape.dom";
import { writeEscapedHTML } from "@/dom/render/escape.dom";
import { isArray, isBoolean, isFunction, isPlainObject, ngify } from "@/utils";

const booleanAttributes = new Set([
  "allowfullscreen",
  "async",
  "autofocus",
  "autoplay",
  "checked",
  "controls",
  "default",
  "defer",
  "disabled",
  "formnovalidate",
  "hidden",
  "inert",
  "ismap",
  "itemscope",
  "loop",
  "multiple",
  "muted",
  "nomodule",
  "novalidate",
  "open",
  "playsinline",
  "readonly",
  "required",
  "reversed",
  "selected",
]);

export const isBooleanAttribute = (name: string) =>
  booleanAttributes.has(name.toLowerCase());

/** Converts an attribute value for inclusion in generated HTML. */
export const attr_value_source = (value: unknown, attributeName?: string): string => {
  if (isArray(value)) {
    return value.filter((item) => item !== undefined).join(" ");
  }
  if (isPlainObject(value)) return ngify(value);
  if (isFunction(value)) return attr_value_source(value(), attributeName);
  if (value === undefined || value === null) return "";
  if (isBoolean(value) && isBooleanAttribute(attributeName ?? "") && value) {
    return "";
  }
  return String(value);
};

export const attr_value = (value: unknown, attributeName?: string): string =>
  escapeHTML(attr_value_source(value, attributeName));

/** Render-only attribute conversion that charges escaped spans before joining them. */
export const attr_value_spanned = (
  value: unknown,
  attributeName: string | undefined,
  append: (span: string) => void,
): void => {
  writeEscapedHTML(attr_value_source(value, attributeName), append);
};

/** Converts a value for Element.setAttribute; DOM APIs do not need HTML escaping. */
export const dom_attr_value = (value: unknown, attributeName?: string): string => {
  if (isArray(value)) {
    return value.filter((item) => item !== undefined).join(" ");
  }
  if (isPlainObject(value)) return ngify(value);
  if (isFunction(value)) return dom_attr_value(value(), attributeName);
  if (value === undefined || value === null) return "";
  if (isBoolean(value) && isBooleanAttribute(attributeName ?? "") && value) {
    return "";
  }
  return String(value);
};
