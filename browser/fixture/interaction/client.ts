import { State } from "../../../src/core/state/stateful.core";
import { dom, renderDom } from "../../../src/dom/dom.dom";
import { Idm } from "../../../src/dom/render/idm.dom";

declare global {
  interface Window {
    yveeInteractionReady?: Promise<void>;
  yveeInteraction?: {
    readonly value: string;
    submitted?: [string, FormDataEntryValue][];
    formSubmitted?: [string, string | { name: string; size: number }][];
    formSubmitEvents?: number;
    eventFirstClicks?: number;
    eventSecondClicks?: number;
    replaceEventBranch?: () => Promise<void>;
    updateSvgFontSize?: () => Promise<void>;
  };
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
  const requiredLabel = await dom("label", { for: "yvee-form-required" }, "Required title");
  const required = await dom("input", {
    id: "yvee-form-required",
    name: "requiredText",
    value: "required default",
    required: true,
  }, []);
  const readonlyLabel = await dom("label", { for: "yvee-form-readonly" }, "Read only value");
  const readonly = await dom("input", {
    id: "yvee-form-readonly",
    name: "readonlyText",
    value: "readonly default",
    readOnly: true,
  }, []);
  const disabledLabel = await dom("label", { for: "yvee-form-disabled" }, "Disabled value");
  const disabled = await dom("input", {
    id: "yvee-form-disabled",
    name: "disabledText",
    value: "disabled default",
    disabled: true,
  }, []);
  const checkedLabel = await dom("label", { for: "yvee-form-checked" }, "Checked tag");
  const checked = await dom("input", {
    id: "yvee-form-checked",
    type: "checkbox",
    name: "tag",
    value: "selected",
    checked: true,
  }, []);
  const uncheckedLabel = await dom("label", { for: "yvee-form-unchecked" }, "Unchecked tag");
  const unchecked = await dom("input", {
    id: "yvee-form-unchecked",
    type: "checkbox",
    name: "tag",
    value: "omitted",
  }, []);
  const radioOneLabel = await dom("label", { for: "yvee-form-radio-one" }, "First mode");
  const radioOne = await dom("input", {
    id: "yvee-form-radio-one",
    type: "radio",
    name: "mode",
    value: "first",
  }, []);
  const radioTwoLabel = await dom("label", { for: "yvee-form-radio-two" }, "Second mode");
  const radioTwo = await dom("input", {
    id: "yvee-form-radio-two",
    type: "radio",
    name: "mode",
    value: "second",
    checked: true,
  }, []);
  const selectLabel = await dom("label", { for: "yvee-form-colors" }, "Colors");
  const colorOne = await dom("option", { value: "red", selected: true }, "Red");
  const colorTwo = await dom("option", { value: "green" }, "Green");
  const colorThree = await dom("option", { value: "blue", selected: true }, "Blue");
  const colors = await dom("select", {
    id: "yvee-form-colors",
    name: "colors",
    multiple: true,
  }, colorOne, colorTwo, colorThree);
  const fileLabel = await dom("label", { for: "yvee-form-upload" }, "Upload");
  const upload = await dom("input", {
    id: "yvee-form-upload",
    type: "file",
    name: "upload",
  }, []);
  const formSubmit = await dom("button", { type: "submit" }, "Send controls");
  const formReset = await dom("button", { type: "reset" }, "Clear controls");
  const controlsForm = await dom("form", {
    id: "yvee-form-controls",
    on: {
      submit(event) {
        event.preventDefault();
        const entries = [...new FormData(this as HTMLFormElement).entries()];
        window.yveeInteraction!.formSubmitEvents = (window.yveeInteraction!.formSubmitEvents ?? 0) + 1;
        window.yveeInteraction!.formSubmitted = entries.map(([name, value]) => [
          name,
          value instanceof File ? { name: value.name, size: value.size } : value,
        ]);
      },
    },
  },
    requiredLabel, required,
    readonlyLabel, readonly,
    disabledLabel, disabled,
    checkedLabel, checked, uncheckedLabel, unchecked,
    radioOneLabel, radioOne, radioTwoLabel, radioTwo,
    selectLabel, colors,
    fileLabel, upload,
    formSubmit, formReset,
  );
  const firstEventButton = await dom("button", {
    id: "yvee-interaction-event-button",
    on: { click() { window.yveeInteraction!.eventFirstClicks!++; } },
  }, "first handler");
  const eventBranch = State(firstEventButton);
  const eventOwner = await dom("div", { id: "yvee-interaction-event-owner" }, eventBranch);
  const foreignInput = await dom("input", { id: "yvee-interaction-foreign-input", value: "native" }, []);
  const nestedPath = await dom("path", {
    id: "yvee-interaction-nested-path",
    "fill-rule": "nonzero",
    "stroke-width": "3",
  }, []);
  const nestedSvg = await dom("svg", { id: "yvee-interaction-nested-svg", viewBox: "1 2 3 4" }, nestedPath);
  const foreignObject = await dom("foreignObject", { id: "yvee-interaction-foreign-object" }, foreignInput, nestedSvg);
  const path = await dom("path", {
    id: "yvee-interaction-path",
    fill: "currentColor",
    "fill-rule": "evenodd",
    "stroke-width": "2",
  }, []);
  const svgFontSize = State("12px");
  const tspan = await dom("tspan", { id: "yvee-interaction-tspan", "font-size": svgFontSize }, "SVG text");
  const text = await dom("text", {}, tspan);
  const svg = await dom("svg", { viewBox: "0 0 10 10", id: "yvee-interaction-svg" }, foreignObject, path, text);
  const root = await dom("div", { id: "yvee-interaction-root" }, form, controlsForm, svg, eventOwner);
  const rendered = await renderDom(root, new Idm("t022-interaction"));
  const mount = document.createElement("div");
  mount.id = "t022-mount";
  mount.innerHTML = rendered.ctx;
  document.body.append(mount);
  await rendered.oz.stage();
  window.yveeInteraction = {
    get value() { return interaction.value; },
    updateSvgFontSize: async () => { svgFontSize.value = "24px"; await svgFontSize.flush(); },
    eventFirstClicks: 0,
    eventSecondClicks: 0,
    replaceEventBranch: async () => {
      eventBranch.value = await dom("button", {
        id: "yvee-interaction-event-button",
        on: { click() { window.yveeInteraction!.eventSecondClicks!++; } },
      }, "second handler");
      await eventBranch.flush();
    },
  };
}

window.yveeInteractionReady = mountInteraction();
