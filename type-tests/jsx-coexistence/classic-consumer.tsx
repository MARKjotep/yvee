/** @jsx dom */
import { dom } from "yvee";

// Classic JSX resolves intrinsic types through the factory namespace, without
// requiring or declaring a global JSX namespace.
export const classicButton = <button disabled={false} title="classic" />;
