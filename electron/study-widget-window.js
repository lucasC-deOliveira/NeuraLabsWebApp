const windows = new Map([
  ["neuralabs-study-widget", { title: "NeuraLabs — Estudo", width: 520, height: 620, minWidth: 320, minHeight: 280 }],
  ["neuralabs-pomodoro-widget", { title: "NeuraLabs — Pomodoro", width: 300, height: 205, minWidth: 240, minHeight: 195 }],
]);

function isWidgetFrame(frameName) {
  return windows.has(frameName);
}

/** Applies native window options only to known local widgets. */
function widgetOpenOptions(url, frameName) {
  const bounds = windows.get(frameName);
  if (url !== "about:blank" || !bounds) return null;
  return {
    action: "allow",
    overrideBrowserWindowOptions: {
      ...bounds,
      alwaysOnTop: true,
      frame: false,
      minimizable: false,
      maximizable: false,
      autoHideMenuBar: true,
      webPreferences: { contextIsolation: true, nodeIntegration: false },
    },
  };
}

module.exports = { widgetOpenOptions, isWidgetFrame };
