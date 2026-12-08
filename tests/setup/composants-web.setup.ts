/**
 * Setup du projet Vitest `components-web` (jsdom) : matchers DOM de
 * Testing Library (`toBeChecked`, `toHaveValue`…).
 */
import "@testing-library/jest-dom/vitest";
import { vi } from "vitest";

/**
 * Testing Library ne détecte les fake timers que via le global `jest` :
 * sans ce pont, `waitFor` reste bloqué quand `vi.useFakeTimers()` est actif
 * (ses minuteries de relance sont simulées et ne se déclenchent jamais).
 */
Object.defineProperty(globalThis, "jest", {
  configurable: true,
  value: {
    advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms),
  },
});

/*
 * Les routeurs de données de react-router construisent une `Request` (undici,
 * Node) avec un `AbortSignal` de jsdom, que Node refuse. En test uniquement,
 * le signal est retiré quand Node ne le reconnaît pas.
 */
const RequestNode = globalThis.Request;
class RequestCompatJsdom extends RequestNode {
  constructor(entree: RequestInfo | URL, init?: RequestInit) {
    if (init?.signal) {
      const { signal: _signal, ...reste } = init;
      super(entree, reste);
    } else {
      super(entree, init);
    }
  }
}
Object.defineProperty(globalThis, "Request", {
  configurable: true,
  writable: true,
  value: RequestCompatJsdom,
});
