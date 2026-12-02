import { describe, expect, it } from "bun:test";
import { Scope } from "../../src/index";

describe("scope ownership boundaries", () => {
  it("shares named registrations globally while keeping created containers private", () => {
    const name = "scope-owner-boundaries-t146";
    const registered = Scope.register({
      [name]: { owner: "package-global" },
    });
    const globalScope = registered.use(name);

    expect(Scope.use<{ owner: string }>(name)).toBe(globalScope);

    const firstRequest = Scope.create({
      [name]: { owner: "first-request" },
    });
    const secondRequest = Scope.create({
      [name]: { owner: "second-request" },
    });

    expect(firstRequest.use(name)).toEqual({ owner: "first-request" });
    expect(secondRequest.use(name)).toEqual({ owner: "second-request" });
    expect(firstRequest.use(name)).not.toBe(secondRequest.use(name));
    expect(firstRequest.use(name)).not.toBe(globalScope);
    expect(secondRequest.use(name)).not.toBe(globalScope);
    expect(Scope.use<{ owner: string }>(name)).toBe(globalScope);
  });
});
