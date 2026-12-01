import { expect, it } from "vitest";

const { widgetOpenOptions } = require("../../electron/study-widget-window.js") as {
  widgetOpenOptions(url: string, frameName: string): unknown;
};

it("allows a native always-on-top window only for the matching blank widget", () => {
  expect(widgetOpenOptions("about:blank", "neuralabs-study-widget")).toMatchObject({
    action: "allow",
    overrideBrowserWindowOptions: { alwaysOnTop: true, frame: false, minimizable: false, maximizable: false },
  });
  expect(widgetOpenOptions("about:blank", "neuralabs-pomodoro-widget")).toMatchObject({
    overrideBrowserWindowOptions: { alwaysOnTop: true, frame: false, width: 300 },
  });
  expect(widgetOpenOptions("about:blank", "other")).toBeNull();
  expect(widgetOpenOptions("https://example.com", "neuralabs-study-widget")).toBeNull();
});
