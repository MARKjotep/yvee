/** @jsxImportSource ./alternate */

// This shared tag deliberately gives `disabled` a different, incompatible
// type than Yvee does. Both files are checked in one TypeScript program.
export const alternateButton = (
  <button alternateAction="save" disabled={{ reason: "explicit" }} />
);

// @ts-expect-error The alternate runtime requires its object-shaped disabled prop.
export const rejectsYveeDisabledShape = <button alternateAction="save" disabled={false} />;
