import { expect, it } from "bun:test";
import { CATT } from "@/dom/render/cat.dom";
import { OZ, Wizard } from "@/dom/render/oz.dom";

class OwnerElement extends EventTarget {
  isConnected = true;
  constructor(public id: string) { super(); }
}

it("does not let a late rejected stage reset a replacement that reused its ID", async () => {
  const previousDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
  const element = new OwnerElement("route-owner-reused");
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: { getElementById: (id: string) => id === element.id ? element : null },
  });
  let rejectOld!: (error: Error) => void;
  let startOld!: () => void;
  const oldStarted = new Promise<void>(resolve => { startOld = resolve; });
  const oldGate = new Promise<() => void>((_resolve, reject) => { rejectOld = reject; });
  let replacementCleanup = 0;
  const oldCatt = new CATT(element.id);
  oldCatt.setId(element.id);
  oldCatt.states.push(async () => { startOld(); return oldGate; });
  const nextCatt = new CATT(element.id);
  nextCatt.setId(element.id);
  nextCatt.states.push(async () => () => { replacementCleanup++; });
  const oldOZ = oldCatt.OZ.set(oldCatt);
  const nextOZ = nextCatt.OZ.set(nextCatt);

  try {
    const oldStage = Wizard.RPS(oldOZ);
    await oldStarted;
    await Wizard.RPS(nextOZ);
    rejectOld(new Error("late bind failure"));
    await expect(oldStage).rejects.toThrow("late bind failure");

    expect(replacementCleanup).toBe(0);
    Wizard.reset([element.id]);
    expect(replacementCleanup).toBe(1);
  } finally {
    Wizard.reset([element.id]);
    if (previousDocument) Object.defineProperty(globalThis, "document", previousDocument);
    else Reflect.deleteProperty(globalThis, "document");
  }
});

it("disposes a late state-event subscription without retaining it under a replacement ID", async () => {
  const previousDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
  const element = new OwnerElement("route-owner-late-state");
  Object.defineProperty(globalThis, "document", { configurable: true, value: { getElementById: (id: string) => id === element.id ? element : null } });
  let begin!: () => void;
  let release!: (stop: () => void) => void;
  const started = new Promise<void>(resolve => { begin = resolve; });
  const gate = new Promise<() => void>(resolve => { release = resolve; });
  let oldStops = 0;
  let replacementStops = 0;
  const old = new CATT(element.id); old.setId(element.id);
  old.events.set("state", () => [() => {}, [{ value: 0, call: () => () => { begin(); return gate; } }]]);
  const replacement = new CATT(element.id); replacement.setId(element.id);
  replacement.states.push(async () => () => { replacementStops++; });
  try {
    const pending = Wizard.RPS(old.OZ.set(old));
    await started;
    await Wizard.RPS(replacement.OZ.set(replacement));
    release(() => { oldStops++; });
    await pending;
    expect(oldStops).toBe(1);
    expect(replacementStops).toBe(0);
    Wizard.reset([element.id]);
    expect(oldStops).toBe(1);
    expect(replacementStops).toBe(1);
  } finally {
    Wizard.reset([element.id]);
    if (previousDocument) Object.defineProperty(globalThis, "document", previousDocument);
    else Reflect.deleteProperty(globalThis, "document");
  }
});
