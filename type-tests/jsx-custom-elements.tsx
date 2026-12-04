/* A consumer can add a known intrinsic tag without opening every unknown tag. */
declare module "yvee/jsx-runtime" {
  namespace JSX {
    interface IntrinsicElements {
      "yvee-meter": {
        value: number;
        unit?: "percent" | "decibel";
      };
    }
  }
}

const meter = <yvee-meter value={72} unit="percent" />;

// @ts-expect-error The consumer's declared custom-element props stay typed.
const invalidMeterValue = <yvee-meter value="loud" />;
// @ts-expect-error Unknown tags remain errors after one custom tag is added.
const unknownWidget = <unregistered-widget value={72} />;

void meter;
void invalidMeterValue;
void unknownWidget;
