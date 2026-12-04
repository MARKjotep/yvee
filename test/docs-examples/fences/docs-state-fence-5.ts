// @docs-example source=docs/state.md fence=5 part=main
// @docs-example-body-start
import { requestJSON, State } from "yvee";

type AsyncState<T> =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success"; data: T }
  | { status: "refreshing"; data: T }
  | { status: "error"; error: unknown }
  | { status: "refresh-error"; data: T; error: unknown };

interface Profile {
  name: string;
}

const isProfile = (value: unknown): value is Profile =>
  typeof value === "object" && value !== null && "name" in value
  && typeof value.name === "string";

const profile = State<AsyncState<Profile>>({ status: "idle" });

async function loadProfile(refresh = false): Promise<void> {
  const current = profile.value;
  const previous = current.status === "success" || current.status === "refreshing"
    || current.status === "refresh-error"
    ? current.data
    : undefined;

  profile.value = refresh && previous !== undefined
    ? { status: "refreshing", data: previous }
    : { status: "loading" };

  try {
    const data = await requestJSON("/api/profile", { validate: isProfile });
    profile.value = { status: "success", data };
  } catch (error) {
    profile.value = previous !== undefined
      ? { status: "refresh-error", data: previous, error }
      : { status: "error", error };
  }
}
// @docs-example-body-end

export {};
