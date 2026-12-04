/** Consumer-style ref typing for intrinsic elements and ordinary components. */
import { Ref } from "yvee";

const inputRef = new Ref<HTMLInputElement>();
const buttonRef = new Ref<HTMLButtonElement>();
const svgAnchorRef = new Ref<SVGAElement>();
const htmlAnchorRef = new Ref<HTMLAnchorElement>();

const input = <input ref={inputRef} />;
const svgRef = new Ref<SVGSVGElement>();
const svg = <svg ref={svgRef} />;
const htmlAnchor = <a ref={htmlAnchorRef} />;
const svgAnchor = <svg><a ref={svgAnchorRef} /></svg>;
// @ts-expect-error Shared HTML/SVG tags still reject unrelated elements.
const invalidHtmlAnchorRef = <a ref={buttonRef} />;
// @ts-expect-error Shared HTML/SVG tags still reject unrelated elements.
const invalidSvgAnchorRef = <svg><a ref={buttonRef} /></svg>;

// The ref keeps its declared target type after passing through intrinsic JSX.
const inputElement: HTMLInputElement | undefined = inputRef.element;
const inputAlias: HTMLInputElement | undefined = inputRef.$;

// Ref's own setter is element-specific.
const buttonElement = document.createElement("button");
// @ts-expect-error A button cannot be assigned to an input ref.
inputRef.element = buttonElement;

type InputProps = { ref: Ref<HTMLInputElement> };

function InputField(props: InputProps) {
  // Ordinary components forward refs through their declared props.
  return <input ref={props.ref} />;
}

const componentRef = new Ref<HTMLInputElement>();
const inputField = <InputField ref={componentRef} />;

// The declared component prop rejects a ref for another element type.
// @ts-expect-error InputField declares an input-specific ref prop.
const invalidComponentRef = <InputField ref={buttonRef} />;

// Intrinsic tags use their corresponding native DOM element types.
// @ts-expect-error An input ref cannot target a button.
const invalidInputRef = <input ref={buttonRef} />;
// @ts-expect-error An SVG ref cannot target an HTML button.
const invalidSvgRef = <svg ref={buttonRef} />;
// @ts-expect-error SVG refs retain their SVG-specific target.
const invalidSvgElementRef = <svg ref={inputRef} />;

void input;
void svg;
void htmlAnchor;
void svgAnchor;
void invalidHtmlAnchorRef;
void invalidSvgAnchorRef;
void inputElement;
void inputAlias;
void InputField;
void inputField;
void invalidComponentRef;
void invalidInputRef;
void invalidSvgRef;
void invalidSvgElementRef;
