import { dom, type DOMAttr } from "yvee";
import type { SVGAttributes } from "../src/dom/attr/svg.attr.dom";

const bag: Record<string, unknown> = {};
const attrs: DOMAttr = bag;
dom("select", bag);

const svg = <svg focusable="false" viewBox="0 0 10 10" xmlns="http://www.w3.org/2000/svg"><symbol viewBox="0 0 1 1"/><text><tspan font-size="12px"/></text><linearGradient gradientUnits="userSpaceOnUse"/><path clip-path="url(#a)"/></svg>;
const nativeSvg = { "font-size": "12px", "dominant-baseline": "middle", "fill-rule": "evenodd", "stroke-width": "2", "stroke-opacity": "1", "stroke-linecap": "round", "stroke-linejoin": "round", "stroke-miterlimit": "4", "stroke-dasharray": "2", "stroke-dashoffset": "1", viewBox: "0 0 10 10" } satisfies SVGAttributes["tspan"];
const legacyText = { fontSize: "12", fontFamily: "serif", fontWeight: "bold", textAnchor: "middle", dominantBaseline: "middle" } satisfies SVGAttributes["text"];
type Assert<T extends true> = T;
type LegacyTextKeysRemainScoped = Assert<Extract<keyof SVGAttributes["tspan"], "fontSize" | "fontFamily" | "fontWeight" | "textAnchor" | "dominantBaseline"> extends never ? true : false>;
const html = <><th scope="col" abbr="name"/><button popovertarget="menu" command="show-modal"/><input popovertarget="menu"/><div popover="auto" inert inputmode="text"/><img fetchpriority="high"/><script nomodule/><source width="1"/></>;
// @ts-expect-error popover trigger attributes are limited to buttons and inputs
const badTrigger = <div popovertarget="menu"/>;
// @ts-expect-error abbr is a th attribute, not a td attribute
const badCell = <td abbr="name"/>;
// @ts-expect-error unknown intrinsic property remains rejected
const badIntrinsic = <div unknownProperty="x"/>;
function Component(props: { name: string }) { return <div>{props.name}</div>; }
// @ts-expect-error component props remain strict
const badComponent = <Component name="x" typo="y"/>;
void [attrs, svg, nativeSvg, legacyText, html, badTrigger, badCell, badIntrinsic, badComponent];
