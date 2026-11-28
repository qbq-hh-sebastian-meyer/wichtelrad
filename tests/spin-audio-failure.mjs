import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
assert.ok(script, "app inline script exists");

function createApp() {
  const elements = new Map();
  const makeElement = (selector) => {
    const listeners = new Map();
    const element = {
      style: { transition: "", transform: "" },
      dataset: {},
      disabled: false,
      innerHTML: "",
      textContent: "",
      open: false,
      listeners,
      addEventListener: (type, listener) => listeners.set(type, listener),
      setAttribute: () => {},
      setPointerCapture: () => {},
      querySelector: () => null,
      showModal() { this.open = true; },
      close() { this.open = false; }
    };
    elements.set(selector, element);
    return element;
  };

  const selectors = [
    "#wheel", "#wheel-wrap", "#spin-button", "#spin-label", "#entry-list",
    "#entry-count", "#add-button", "#save-status", "#error-message",
    "#result-dialog", "#result-name", "#close-button"
  ];
  for (const selector of selectors) makeElement(selector);

  class MockAudioContext {
    constructor() {
      this.state = "suspended";
    }

    resume() {
      throw new DOMException("Mock iOS audio activation failure", "NotAllowedError");
    }
  }

  const window = {
    AudioContext: MockAudioContext,
    webkitAudioContext: MockAudioContext,
    matchMedia: () => ({ matches: false }),
    setTimeout: () => 1,
    clearTimeout: () => {}
  };
  const document = { querySelector: (selector) => elements.get(selector) };
  const localStorage = { getItem: () => null, setItem: () => {} };
  const context = vm.createContext({
    window,
    document,
    localStorage,
    console: { warn() {}, error() {} },
    performance: { now: () => 0 },
    DOMException,
    Math,
    JSON
  });

  vm.runInContext(script, context);
  return elements;
}

function assertSpinStarted(elements, inputName, trigger) {
  const wheel = elements.get("#wheel");
  assert.doesNotThrow(trigger, `${inputName} should survive an audio activation error`);
  assert.match(wheel.style.transition, /transform 5200ms/);
  assert.match(wheel.style.transform, /^rotate\(/);
}

const buttonApp = createApp();
assertSpinStarted(buttonApp, "button", () => buttonApp.get("#spin-button").listeners.get("click")());

const touchApp = createApp();
const wheelWrap = touchApp.get("#wheel-wrap");
const target = { closest: () => null };
const pointerDown = wheelWrap.listeners.get("pointerdown");
const pointerMove = wheelWrap.listeners.get("pointermove");
assertSpinStarted(touchApp, "touch gesture", () => {
  pointerDown({ pointerId: 1, pointerType: "touch", clientX: 10, clientY: 10, target });
  pointerMove({ pointerId: 1, clientX: 10, clientY: 60 });
});

console.log("PASS: button and touch gesture start the visual spin despite synchronous audio activation errors.");
