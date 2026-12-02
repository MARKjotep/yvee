import { Ref, type DOMComponent, type DOMContext } from "yvee";

/* Required and optional component props follow the function signature. */
type ProfileProps = {
  name: string;
  nickname?: string;
};

function Profile(props: ProfileProps, ...children: DOMContext[]) {
  return (
    <section data-profile={props.name} data-nickname={props.nickname}>
      {children}
    </section>
  );
}

const profile = (
  <Profile name="Ada" nickname="A">
    <span>content</span>
    {42}
  </Profile>
);

// @ts-expect-error Required `name` is missing.
const missingRequiredProp = <Profile />;
// @ts-expect-error Component props reject unknown attributes.
const invalidComponentProp = <Profile name="Ada" nicknmae="A" />;
// @ts-expect-error `nickname` is a string when present.
const invalidOptionalProp = <Profile name="Ada" nickname={false} />;

/* Generic props and callback parameters are inferred from JSX attributes. */
function Select<T>(props: {
  options: readonly T[];
  selected: T;
  onSelect: (value: T) => void;
}, ...children: DOMContext[]) {
  props.onSelect(props.selected);
  return <div>{children}</div>;
}

const genericSelect = (
  <Select
    options={["red", "green"]}
    selected="red"
    onSelect={(color) => {
      const inferredColor: string = color;
      // @ts-expect-error The callback value is inferred as string.
      const invalidColor: number = color;
      void inferredColor;
      void invalidColor;
    }}
  >
    <span>choose</span>
  </Select>
);

// @ts-expect-error `selected` must match the inferred string option type.
const mismatchedGenericValue = <Select options={["red", "green"]} selected={1} onSelect={(color) => void color} />;

/* Children are rest arguments and never become `props.children`. */
function ChildProbe(props: { label: string }, ...children: DOMContext[]) {
  // @ts-expect-error JSX children are passed as rest args, not on props.
  const absent = props.children;
  void absent;
  return <div aria-label={props.label}>{children}</div>;
}

const childProbe = (
  <ChildProbe label="body">
    <em>first</em>
    <strong>second</strong>
  </ChildProbe>
);

/* Explicit component annotations preserve common attrs without opening props. */
type TypedCardProps = { title: string };
const TypedCard: DOMComponent<TypedCardProps> = (props, ...children) => (
  <article title={props.title} class={props.title}>
    {children}
  </article>
);

const typedCard = (
  <TypedCard
    title="Typed"
    id="typed-card"
    class="card"
    style={{ color: "navy" }}
    data-card="typed"
    ref={new Ref<HTMLElement>()}
    on={{ click() {} }}
  >
    <span>content</span>
  </TypedCard>
);

// @ts-expect-error Explicit component props reject undeclared names.
const invalidTypedCardProp = <TypedCard title="Typed" titlle="typo" />;


void profile;
void missingRequiredProp;
void invalidComponentProp;
void invalidOptionalProp;
void genericSelect;
void mismatchedGenericValue;
void childProbe;
void typedCard;
void invalidTypedCardProp;
