import { $, $all, type ElementCollection, type QueryRoot } from "@yvee/qt";

const root: QueryRoot = document.createDocumentFragment();
const inferredButton = $("button", root);
const button: HTMLButtonElement | undefined = inferredButton?.e;
const explicit = $<HTMLAnchorElement>("anything", root);
const anchor: HTMLAnchorElement | undefined = explicit?.e;
const buttons: ElementCollection<HTMLButtonElement> = $all("button", root);
const list: ElementCollection<HTMLDivElement> = $all<HTMLDivElement>(".item", root);
const elements: ElementCollection<HTMLButtonElement> = $all([document.createElement("button")]);
const found: ElementCollection<HTMLSpanElement> = buttons.find("span");
void [button, anchor, list, elements, found];

// @ts-expect-error A button query is not an anchor.
const wrong: HTMLAnchorElement | undefined = inferredButton?.e;
void wrong;
