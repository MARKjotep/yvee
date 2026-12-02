import type { IntrinsicAttr } from "./base.attr.dom";
import type { DVal } from "./value-types.attr.dom";

export interface SVGAttributes {
  // SVG Elements  ----------------------------------
  svg: svgAttr & { viewBox?: DVal | undefined };
  path: svgIntrinsicAttr;
  circle: svgIntrinsicAttr;
  animate: svgIntrinsicAttr;
  animateMotion: svgIntrinsicAttr;
  animateTransform: svgIntrinsicAttr;
  clipPath: svgIntrinsicAttr;
  defs: svgIntrinsicAttr;
  desc: svgIntrinsicAttr;
  ellipse: svgIntrinsicAttr;
  feBlend: svgIntrinsicAttr;
  feColorMatrix: svgIntrinsicAttr;
  feComponentTransfer: svgIntrinsicAttr;
  feComposite: svgIntrinsicAttr;
  feConvolveMatrix: svgIntrinsicAttr;
  feDiffuseLighting: svgIntrinsicAttr;
  feDisplacementMap: svgIntrinsicAttr;
  feDistantLight: svgIntrinsicAttr;
  feDropShadow: svgIntrinsicAttr;
  feFlood: svgIntrinsicAttr;
  feFuncA: svgIntrinsicAttr;
  feFuncB: svgIntrinsicAttr;
  feFuncG: svgIntrinsicAttr;
  feFuncR: svgIntrinsicAttr;
  feGaussianBlur: svgIntrinsicAttr;
  feImage: svgIntrinsicAttr;
  feMerge: svgIntrinsicAttr;
  feMergeNode: svgIntrinsicAttr;
  feMorphology: svgIntrinsicAttr;
  feOffset: svgIntrinsicAttr;
  fePointLight: svgIntrinsicAttr;
  feSpecularLighting: svgIntrinsicAttr;
  feSpotLight: svgIntrinsicAttr;
  feTile: svgIntrinsicAttr;
  feTurbulence: svgIntrinsicAttr;
  filter: svgIntrinsicAttr;
  foreignObject: svgIntrinsicAttr;
  g: svgIntrinsicAttr;
  image: svgIntrinsicAttr;
  line: svgIntrinsicAttr;
  linearGradient: svgIntrinsicAttr;
  marker: svgIntrinsicAttr;
  mask: svgIntrinsicAttr;
  metadata: svgIntrinsicAttr;
  mpath: svgIntrinsicAttr;
  pattern: svgIntrinsicAttr;
  polygon: svgIntrinsicAttr;
  polyline: svgIntrinsicAttr;
  radialGradient: svgIntrinsicAttr;
  rect: svgIntrinsicAttr;
  set: svgIntrinsicAttr;
  stop: svgIntrinsicAttr;
  symbol: svgIntrinsicAttr;
  text: svgETextAttr;
  textPath: svgIntrinsicAttr;
  title: svgIntrinsicAttr;
  tspan: svgIntrinsicAttr;
  use: svgIntrinsicAttr;
  view: svgIntrinsicAttr;
}

export interface svgAttr<T = DVal> extends IntrinsicAttr<T> {
  height?: T | undefined;
  width?: T | undefined;
  preserveAspectRatio?: T | undefined;
  fill?: T | undefined;
  stroke?: T | undefined;
  strokeWidth?: T | undefined;
  opacity?: T | undefined;
  display?: T | undefined;
  overflow?: T | undefined;
}

export interface svgIntrinsicAttr<T = DVal> extends svgAttr<T> {
  transform?: T | undefined;
  role?: T | undefined;
  tabindex?: T | undefined;
  visibility?: T | undefined;
  fillOpacity?: T | undefined;
  fillRule?: T | undefined;
  stroke?: T | undefined;
  strokeWidth?: T | undefined;
  strokeOpacity?: T | undefined;
  strokeLinecap?: T | undefined;
  strokeLinejoin?: T | undefined;
  strokeMiterlimit?: T | undefined;
  strokeDasharray?: T | undefined;
  strokeDashoffset?: T | undefined;
  x?: T | undefined;
  y?: T | undefined;
  x1?: T | undefined;
  y1?: T | undefined;
  x2?: T | undefined;
  y2?: T | undefined;
  cx?: T | undefined;
  cy?: T | undefined;
  r?: T | undefined;
  rx?: T | undefined;
  ry?: T | undefined;
  d?: T | undefined;
  points?: T | undefined;
}

export interface svgETextAttr<T = DVal> extends svgIntrinsicAttr<T> {
  fontSize?: T | undefined;
  fontFamily?: T | undefined;
  fontWeight?: T | undefined;
  textAnchor?: T | undefined;
  dominantBaseline?: T | undefined;
}

