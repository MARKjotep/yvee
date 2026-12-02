import type { IntrinsicAttr } from "./base.attr.dom";
import type {
  aAttr,
  areaAttr,
  audioAttr,
  baseAttr,
  blockquoteAttr,
  buttonAttr,
  canvasAttr,
  colAttr,
  colgroupAttr,
  dataAttr,
  delAttr,
  detailsAttr,
  dialogAttr,
  fieldsetAttr,
  formAttr,
  iframeAttr,
  imgAttr,
  inputAttr,
  insAttr,
  labelAttr,
  liAttr,
  linkAttr,
  mapAttr,
  menuAttr,
  metaAttr,
  meterAttr,
  objectAttr,
  olAttr,
  optgroupAttr,
  optionAttr,
  outputAttr,
  paramAttr,
  progressAttr,
  qAttr,
  scriptAttr,
  selectAttr,
  sourceAttr,
  styleAttr,
  tdAttr,
  textareaAttr,
  thAttr,
  timeAttr,
  trackAttr,
  videoAttr,
} from "./html-tags.attr.dom";

export interface ElementAttributes {
  link: linkAttr;
  base: baseAttr;
  meta: metaAttr;

  // Basic ----------------------------------
  p: IntrinsicAttr;
  br: IntrinsicAttr;
  hr: IntrinsicAttr;
  h: IntrinsicAttr;
  cmnt: IntrinsicAttr;
  root: IntrinsicAttr;

  // Styles and Semantics ----------------------------------
  div: IntrinsicAttr;
  span: IntrinsicAttr;
  header: IntrinsicAttr;
  hgroup: IntrinsicAttr;
  footer: IntrinsicAttr;
  main: IntrinsicAttr;
  section: IntrinsicAttr;
  search: IntrinsicAttr;
  article: IntrinsicAttr;
  aside: IntrinsicAttr;
  details: detailsAttr;
  dialog: dialogAttr;
  summary: IntrinsicAttr;
  data: dataAttr;
  // Programming ----------------------------------
  noscript: IntrinsicAttr;
  object: objectAttr;
  param: paramAttr;
  script: scriptAttr;
  output: outputAttr;
  // Links ----------------------------------
  a: aAttr;
  nav: IntrinsicAttr;
  style: styleAttr;
  // Audio / Video ----------------------------------
  audio: audioAttr;
  video: videoAttr;
  source: sourceAttr;
  track: trackAttr;
  // Images ----------------------------------
  img: imgAttr;
  map: mapAttr;
  area: areaAttr;
  canvas: canvasAttr;
  figcaption: IntrinsicAttr;
  figure: IntrinsicAttr;
  picture: IntrinsicAttr;
  // IFrame ----------------------------------
  iframe: iframeAttr;
  // Forms and Input ----------------------------------
  form: formAttr;
  input: inputAttr;
  textarea: textareaAttr;
  button: buttonAttr;
  select: selectAttr;
  optgroup: optgroupAttr;
  option: optionAttr;
  label: labelAttr;
  fieldset: fieldsetAttr;
  legend: IntrinsicAttr;
  datalist: IntrinsicAttr;
  // Tables ----------------------------------
  table: IntrinsicAttr;
  caption: IntrinsicAttr;
  th: thAttr;
  tr: IntrinsicAttr;
  td: tdAttr;
  thead: IntrinsicAttr;
  tbody: IntrinsicAttr;
  tfoot: IntrinsicAttr;
  col: colAttr;
  colgroup: colgroupAttr;
  // Formatting ----------------------------------

  b: IntrinsicAttr;
  i: IntrinsicAttr;
  q: qAttr;
  s: IntrinsicAttr;
  u: IntrinsicAttr;
  em: IntrinsicAttr;
  rp: IntrinsicAttr;
  del: delAttr;
  dfn: IntrinsicAttr;
  ins: insAttr;
  kbd: IntrinsicAttr;
  pre: IntrinsicAttr;
  sub: IntrinsicAttr;
  sup: IntrinsicAttr;
  var: IntrinsicAttr;
  wbr: IntrinsicAttr;
  cite: IntrinsicAttr;
  time: timeAttr;
  abbr: IntrinsicAttr;
  code: IntrinsicAttr;
  mark: IntrinsicAttr;
  samp: IntrinsicAttr;
  meter: meterAttr;
  small: IntrinsicAttr;
  strong: IntrinsicAttr;
  address: IntrinsicAttr;
  progress: progressAttr;
  template: IntrinsicAttr;
  blockquote: blockquoteAttr;
  // List ----------------------------------
  menu: menuAttr;
  ul: IntrinsicAttr;
  ol: olAttr;
  li: liAttr;
  dl: IntrinsicAttr;
  dt: IntrinsicAttr;
  dd: IntrinsicAttr;

  h1: IntrinsicAttr;
  h2: IntrinsicAttr;
  h3: IntrinsicAttr;
  h4: IntrinsicAttr;
  h5: IntrinsicAttr;
  h6: IntrinsicAttr;
}

