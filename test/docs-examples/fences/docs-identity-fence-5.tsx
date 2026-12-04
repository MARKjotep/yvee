// @docs-example source=docs/identity.md fence=5 part=main
// @docs-example-body-start
import { useRef } from "yvee";

const buttonRef = useRef<HTMLButtonElement>();
const button = <button ref={buttonRef}>Save</button>;
// After mount, buttonRef.element is the mounted HTMLButtonElement.
// The owning rendered tree clears it on reset if it still owns that value.
// @docs-example-body-end

export {};
