import { Stateful } from "yvee";

export function createComponentState(initial: string): Stateful<string> {
  return new Stateful(initial);
}
