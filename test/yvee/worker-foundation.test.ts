import { expect, test } from "bun:test";
import { getServiceWorkerContainer } from "../../src/yvee/platform/service-worker/browser-environment";
import { requireWorkerWindow } from "../../src/yvee/platform/worker/browser-environment";
import {
  hasWorkerEnvelope,
  workerProtocol,
} from "../../src/yvee/platform/worker/protocol";

test("server runtimes cannot start either browser worker client", () => {
  expect(typeof globalThis.Worker).toBe("function");
  expect(requireWorkerWindow).toThrow("require a browser window");
  expect(getServiceWorkerContainer()).toBeUndefined();
});

test("worker envelopes require an own protocol marker and a positive safe integer ID", () => {
  expect(hasWorkerEnvelope({ protocol: workerProtocol, id: 1 })).toBe(true);
  expect(hasWorkerEnvelope({ protocol: "another-protocol", id: 1 })).toBe(
    false,
  );
  expect(hasWorkerEnvelope({ protocol: workerProtocol, id: 0 })).toBe(false);
  expect(hasWorkerEnvelope({ protocol: workerProtocol, id: 1.5 })).toBe(false);
  expect(
    hasWorkerEnvelope({
      protocol: workerProtocol,
      id: Number.MAX_SAFE_INTEGER + 1,
    }),
  ).toBe(false);
  expect(
    hasWorkerEnvelope(Object.create({ protocol: workerProtocol, id: 1 })),
  ).toBe(false);
  expect(hasWorkerEnvelope(null)).toBe(false);
});
