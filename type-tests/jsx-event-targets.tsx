import type { JSX } from "yvee/jsx-runtime";

type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends
  (<T>() => T extends B ? 1 : 2)
    ? true
    : false;
type Assert<T extends true> = T;
type Handler<K extends keyof NonNullable<JSX.IntrinsicElements["button"]["on"]>> =
  NonNullable<NonNullable<JSX.IntrinsicElements["button"]["on"]>[K]>;
type InputHandler = NonNullable<
  NonNullable<JSX.IntrinsicElements["input"]["on"]>["input"]
>;
type PathHandler = NonNullable<
  NonNullable<JSX.IntrinsicElements["path"]["on"]>["click"]
>;
type EventOf<T extends (...args: any[]) => any> = Parameters<T>[0];
type TargetOf<T> = ThisParameterType<T>;

// These exact checks report whether intrinsic `on` preserves each element's
// target. They currently fail because the shared event map is `DOMEvents<any>`.
type ButtonTarget = Assert<Equal<TargetOf<Handler<"click">>, HTMLButtonElement>>;
type InputTarget = Assert<Equal<TargetOf<InputHandler>, HTMLInputElement>>;
type PathTarget = Assert<Equal<TargetOf<PathHandler>, SVGPathElement>>;
type ButtonClickEvent = Assert<Equal<EventOf<Handler<"click">>, PointerEvent>>;
type InputEvent = Assert<Equal<EventOf<InputHandler>, Event>>;
type PathClickEvent = Assert<Equal<EventOf<PathHandler>, PointerEvent>>;

const htmlAndSvgHandlers = (
  <>
    <button
      on={{
        click(event) {
          const target: HTMLButtonElement = this;
          const mouseX: number = event.clientX;
          // @ts-expect-error A button handler target is not an input.
          const wrongTarget: HTMLInputElement = this;
          // @ts-expect-error Click receives MouseEvent, which has no keyboard key.
          const wrongPayload: string = event.key;
          void [target, mouseX, wrongTarget, wrongPayload];
        },
        ready(event) {
          const target: HTMLButtonElement = this;
          const nativeEvent: Event = event;
          void [target, nativeEvent];
        },
      }}
    />
    <input
      on={{
        input(event) {
          const target: HTMLInputElement = this;
          const nativeEvent: Event = event;
          // @ts-expect-error An input handler target is not a button.
          const wrongTarget: HTMLButtonElement = this;
          void [target, nativeEvent, wrongTarget];
        },
      }}
    />
    <svg>
      <path
        on={{
          click(event) {
            const target: SVGPathElement = this;
            const mouseX: number = event.clientX;
            // @ts-expect-error An SVG path handler target is not a button.
            const wrongTarget: HTMLButtonElement = this;
            void [target, mouseX, wrongTarget];
          },
        }}
      />
    </svg>
  </>
);

void htmlAndSvgHandlers;
