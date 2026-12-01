import { State } from "../../../src/core/state/stateful.core";
import { dom, renderDom } from "../../../src/dom/dom.dom";
import { Idm } from "../../../src/dom/render/idm.dom";

declare global {
  interface Window {
    yveeInteractionReady?: Promise<void>;
    yveeInteraction?: { readonly value: string; submitted?: [string, FormDataEntryValue][] };
  }
}

async function mountInteraction() {
  const interaction = State("server value");
  const input = await dom("input", {
    id: "yvee-interaction-input",
    name: "title",
    value: interaction,
    on: {
      input() { interaction.value = (this as HTMLInputElement).value; },
    },
  }, []);
  const submit = await dom("button", { type: "submit" }, "Submit");
  const reset = await dom("button", { type: "reset" }, "Reset");
  const form = await dom("form", {
    id: "yvee-interaction-form",
    on: {
      submit(event) {
        event.preventDefault();
        window.yveeInteraction!.submitted = [...new FormData(this as HTMLFormElement).entries()];
      },
      reset() { interaction.value = "server value"; },
    },
  }, input, submit, reset);
  const foreignInput = await dom("input", { id: "yvee-interaction-foreign-input", value: "native" }, []);
  const foreignObject = await dom("foreignObject", {}, foreignInput);
  const path = await dom("path", { id: "yvee-interaction-path", fill: "currentColor" }, []);
  const svg = await dom("svg", { viewBox: "0 0 10 10", id: "yvee-interaction-svg" }, foreignObject, path);
  const root = await dom("div", { id: "yvee-interaction-root" }, form, svg);
  const rendered = await renderDom(root, new Idm("t022-interaction"));
  const mount = document.createElement("div");
  mount.id = "t022-mount";
  mount.innerHTML = rendered.ctx;
  document.body.append(mount);
  await rendered.oz.stage();
  window.yveeInteraction = {
    get value() { return interaction.value; },
  };
}

window.yveeInteractionReady = mountInteraction();
