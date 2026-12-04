import { Elem } from "@yvee/qt";

const host = new Elem(document.createElement("div"));
const insertion = host.insert("beforeend");

insertion.sanitizedHTML("<strong>name</strong>", (source) => {
  source.toUpperCase();
  return document.createDocumentFragment();
});
insertion.unsafeHTML("<strong>trusted</strong>");
insertion.HTML("<strong>legacy</strong>");
insertion.text("plain text");

// @ts-expect-error The sanitizer callback is required.
insertion.sanitizedHTML("<strong>name</strong>");
// @ts-expect-error Sanitizers must return a DocumentFragment synchronously.
insertion.sanitizedHTML("<strong>name</strong>", (source) => source);
// @ts-expect-error Async sanitizers cross the synchronous insertion boundary.
insertion.sanitizedHTML("<strong>name</strong>", async () => document.createDocumentFragment());
