import type { JSX } from "yvee/jsx-runtime";

type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends
  (<T>() => T extends B ? 1 : 2)
    ? true
    : false;
type Assert<T extends true> = T;
type ButtonHandler<K extends keyof NonNullable<JSX.IntrinsicElements["button"]["on"]>> =
  NonNullable<NonNullable<JSX.IntrinsicElements["button"]["on"]>[K]>;
type EventOf<T> = T extends (this: any, event: infer E) => any ? E : never;
type TargetOf<T> = ThisParameterType<Extract<T, (...args: any[]) => any>>;

interface AnnouncementDetail {
  source: "keyboard" | "pointer";
  message: string;
}

declare global {
  interface GlobalEventHandlersEventMap {
    yveeannouncement: CustomEvent<AnnouncementDetail>;
  }
}

type CompositionPayload = Assert<
  Equal<EventOf<ButtonHandler<"compositionstart">>, CompositionEvent>
>;
type PointerPayload = Assert<
  Equal<EventOf<ButtonHandler<"pointerdown">>, PointerEvent>
>;
type KeyboardPayload = Assert<
  Equal<EventOf<ButtonHandler<"keydown">>, KeyboardEvent>
>;
type CustomPayload = Assert<
  Equal<EventOf<ButtonHandler<"yveeannouncement">>, CustomEvent<AnnouncementDetail>>
>;
type CompositionTarget = Assert<
  Equal<TargetOf<ButtonHandler<"compositionstart">>, HTMLButtonElement>
>;
type PointerTarget = Assert<
  Equal<TargetOf<ButtonHandler<"pointerdown">>, HTMLButtonElement>
>;
type KeyboardTarget = Assert<
  Equal<TargetOf<ButtonHandler<"keydown">>, HTMLButtonElement>
>;
type CustomTarget = Assert<
  Equal<TargetOf<ButtonHandler<"yveeannouncement">>, HTMLButtonElement>
>;

const accessibleButton = (
  <button
    on={{
      compositionstart(event) {
        const target: HTMLButtonElement = this;
        const compositionData: string = event.data;
        // @ts-expect-error CompositionEvent data is text, not a number.
        const wrongCompositionData: number = event.data;
        void [target, compositionData, wrongCompositionData];
      },
      pointerdown(event) {
        const target: HTMLButtonElement = this;
        const pointerId: number = event.pointerId;
        // @ts-expect-error PointerEvent does not expose a keyboard key.
        const wrongPointerPayload: string = event.key;
        // @ts-expect-error The receiving element is a button.
        const wrongPointerTarget: HTMLInputElement = this;
        void [target, pointerId, wrongPointerPayload, wrongPointerTarget];
      },
      keydown(event) {
        const target: HTMLButtonElement = this;
        const key: string = event.key;
        // @ts-expect-error KeyboardEvent key is a string, not a number.
        const wrongKey: number = event.key;
        void [target, key, wrongKey];
      },
      yveeannouncement(event) {
        const target: HTMLButtonElement = this;
        const detail: AnnouncementDetail = event.detail;
        const message: string = event.detail.message;
        // @ts-expect-error The custom event detail's message is a string.
        const wrongDetail: number = event.detail.message;
        // @ts-expect-error The custom detail has no unrelated field.
        const wrongDetailField: string = event.detail.unrecognized;
        void [target, detail, message, wrongDetail, wrongDetailField];
      },
    }}
  />
);

void accessibleButton;
void (0 as unknown as CompositionPayload);
void (0 as unknown as PointerPayload);
void (0 as unknown as KeyboardPayload);
void (0 as unknown as CustomPayload);
void (0 as unknown as CompositionTarget);
void (0 as unknown as PointerTarget);
void (0 as unknown as KeyboardTarget);
void (0 as unknown as CustomTarget);
