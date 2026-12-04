import { test } from "node:test";
import assert from "node:assert/strict";

import { launchPlayWindow } from "./play-launch.ts";
import { PLAY_HTML, PLAY_PATH, PLAY_READY } from "./play-window.ts";

type Listener = (event: { origin: string; source: unknown; data: unknown }) => void;

function fakeWindow(openResult: "open" | "blocked") {
  const listeners: Listener[] = [];
  const posted: { data: unknown; target: string }[] = [];
  const opened: string[] = [];
  const popup = { postMessage: (data: unknown, target: string) => posted.push({ data, target }), focus() {} };
  const win = {
    location: { origin: "https://portal.test" },
    screen: { availWidth: 1280, availHeight: 800 },
    open: (url: string) => {
      opened.push(url);
      return openResult === "open" ? popup : null;
    },
    addEventListener: (_: string, fn: Listener) => listeners.push(fn),
    removeEventListener: (_: string, fn: Listener) => listeners.splice(listeners.indexOf(fn), 1),
    setTimeout: () => 1,
    clearTimeout: () => undefined,
  };
  (globalThis as unknown as { window: unknown }).window = win;
  return { popup, listeners, posted, opened };
}

test("막히면 null, 창을 열지 못했으니 귀도 열지 않는다", () => {
  const w = fakeWindow("blocked");
  assert.equal(launchPlayWindow({ html: "<p>x</p>", title: "t" }), null);
  assert.deepEqual(w.opened, [PLAY_PATH]);
  assert.equal(w.listeners.length, 0);
});

test("짝 창·같은 출처의 READY 에만, 늦게 온 코드도 건넨다", async () => {
  const w = fakeWindow("open");
  const stop = launchPlayWindow(Promise.resolve({ html: "<p>g</p>", title: "10301 뱀 게임" }));
  assert.ok(stop);
  const fire = w.listeners[0];
  fire({ origin: "https://evil.test", source: w.popup, data: { type: PLAY_READY } });
  fire({ origin: "https://portal.test", source: {}, data: { type: PLAY_READY } });
  fire({ origin: "https://portal.test", source: w.popup, data: { type: "other" } });
  await new Promise((r) => setImmediate(r));
  assert.equal(w.posted.length, 0);
  fire({ origin: "https://portal.test", source: w.popup, data: { type: PLAY_READY } });
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(w.posted, [
    { data: { type: PLAY_HTML, html: "<p>g</p>", title: "10301 뱀 게임" }, target: "https://portal.test" },
  ]);
  stop!();
  assert.equal(w.listeners.length, 0);
});
