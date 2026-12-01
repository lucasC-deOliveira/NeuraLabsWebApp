const widgetTitles = { study: "NeuraLabs — Estudo", pomodoro: "NeuraLabs — Pomodoro" };
type WidgetKind = keyof typeof widgetTitles;
const STYLES = 'link[rel="stylesheet"], style';
const activeOwners = { study: new WeakSet<Window>(), pomodoro: new WeakSet<Window>() };

export interface StudyWidgetHost {
  target: HTMLElement;
  dispose: () => void;
}

function syncWidgetStyles(source: Document, target: Document): void {
  target.head.querySelectorAll(STYLES).forEach((node) => node.remove());
  source.head.querySelectorAll(STYLES).forEach((node) => {
    target.head.append(target.importNode(node, true));
  });
}

function syncWidgetTheme(source: Document, target: Document): void {
  const sourceRoot = source.documentElement;
  const widgetRoot = target.documentElement;
  widgetRoot.className = sourceRoot.className;
  widgetRoot.lang = sourceRoot.lang;
  widgetRoot.style.cssText = sourceRoot.style.cssText;
  for (const name of ["data-color-theme", "data-neon"]) {
    const value = sourceRoot.getAttribute(name);
    if (value === null) widgetRoot.removeAttribute(name);
    else widgetRoot.setAttribute(name, value);
  }
}

function initializeWidgetDocument(source: Document, target: Document, title: string): void {
  const base = target.createElement("base");
  base.href = source.baseURI;
  target.head.append(base);
  target.title = title;
  target.body.className = "bg-background text-foreground";
  syncWidgetTheme(source, target);
  syncWidgetStyles(source, target);
}

function watchWidgetAppearance(source: Document, target: Document): MutationObserver {
  const observer = new MutationObserver((records) => {
    if (records.some((record) => record.target === source.documentElement)) syncWidgetTheme(source, target);
    if (records.some((record) => record.target !== source.documentElement)) syncWidgetStyles(source, target);
  });
  observer.observe(source.documentElement, { attributes: true });
  observer.observe(source.head, { childList: true, subtree: true, characterData: true });
  return observer;
}

/** Provides a same-origin document for the current study session, e.g. openStudyWidget(window, restoreModal). */
export function openStudyWidget(owner: Window, onClose: () => void): StudyWidgetHost | null {
  return openWidget(owner, "study", onClose);
}

/** Provides a floating host for the existing timer, e.g. openPomodoroWidget(window, closeWidget). */
export function openPomodoroWidget(owner: Window, onClose: () => void): StudyWidgetHost | null {
  return openWidget(owner, "pomodoro", onClose);
}

function openWidget(owner: Window, kind: WidgetKind, onClose: () => void): StudyWidgetHost | null {
  const active = activeOwners[kind];
  if (active.has(owner)) return null;
  const popup = owner.open("about:blank", `neuralabs-${kind}-widget`);
  if (!popup) return null;
  const target = popup.document;
  try { initializeWidgetDocument(owner.document, target, widgetTitles[kind]); }
  catch { popup.close(); return null; }
  active.add(owner);
  const appearance = watchWidgetAppearance(owner.document, target);
  popup.addEventListener("pagehide", onClose, { once: true });
  const closeCheck = owner.setInterval(() => { if (popup.closed) onClose(); }, 500);
  popup.focus();
  return {
    target: target.body,
    dispose: () => {
      appearance.disconnect();
      active.delete(owner);
      owner.clearInterval(closeCheck);
      popup.removeEventListener("pagehide", onClose);
      if (!popup.closed) popup.close();
    },
  };
}
