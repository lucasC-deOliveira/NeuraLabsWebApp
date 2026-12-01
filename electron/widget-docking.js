const SNAP_DISTANCE = 28;
const SIDES = ["bottom", "right", "left", "top"];

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function dockPosition(study, timer, area, side) {
  const maxX = area.x + area.width - timer.width;
  const maxY = area.y + area.height - timer.height;
  if (maxX < area.x || maxY < area.y) return null;
  const x = side === "right" ? study.x + study.width : side === "left" ? study.x - timer.width : clamp(study.x, area.x, maxX);
  const y = side === "bottom" ? study.y + study.height : side === "top" ? study.y - timer.height : clamp(study.y, area.y, maxY);
  return x >= area.x && x <= maxX && y >= area.y && y <= maxY ? { x, y, side } : null;
}

/** Finds space beside the study window, preferring its current side when possible. */
function findWidgetDock(study, timer, area, { preferred, nearby = false } = {}) {
  const candidates = SIDES.map((side) => dockPosition(study, timer, area, side)).filter(Boolean);
  if (!nearby) return candidates.find(({ side }) => side === preferred) ?? candidates[0] ?? null;
  const distance = ({ x, y }) => Math.hypot(x - timer.x, y - timer.y);
  const nearest = candidates.sort((a, b) => distance(a) - distance(b))[0];
  return nearest && distance(nearest) <= SNAP_DISTANCE ? nearest : null;
}

function fitStudyForDock(study, timer, area, side) {
  const horizontal = side === "left" || side === "right";
  const width = horizontal ? study.width + timer.width : study.width;
  const height = horizontal ? Math.max(study.height, timer.height) : study.height + timer.height;
  if (width > area.width || height > area.height) return null;
  const offsetX = side === "left" ? timer.width : 0;
  const offsetY = side === "top" ? timer.height : 0;
  return {
    x: clamp(study.x - offsetX, area.x, area.x + area.width - width) + offsetX,
    y: clamp(study.y - offsetY, area.y, area.y + area.height - height) + offsetY,
  };
}

/** Keeps the widgets together until detached, including closing a docked pair. */
function createWidgetDocking(getWorkArea) {
  let study;
  let timer;
  let dockSide;
  let pendingSummon;
  let timerSummoned = false;
  let snapCheck;

  function align(nearby = false) {
    if (!study || !timer) return false;
    const studyBounds = study.getBounds();
    const timerBounds = timer.getBounds();
    const width = studyBounds.width;
    const matchingTimer = { ...timerBounds, width };
    const position = findWidgetDock(studyBounds, matchingTimer, getWorkArea(studyBounds), { preferred: dockSide, nearby });
    dockSide = position?.side;
    if (!position) return false;
    if (position.x !== timerBounds.x || position.y !== timerBounds.y || width !== timerBounds.width) {
      timer.setBounds({ ...matchingTimer, x: position.x, y: position.y });
    }
    return true;
  }

  function follow() {
    if (dockSide) align();
  }

  function dockOnSummon(side) {
    const studyBounds = study.getBounds();
    const workArea = getWorkArea(studyBounds);
    const matchingTimer = { ...timer.getBounds(), width: studyBounds.width };
    const fitted = fitStudyForDock(studyBounds, matchingTimer, workArea, side);
    dockSide = undefined;
    if (fitted && (fitted.x !== studyBounds.x || fitted.y !== studyBounds.y)) {
      study.setPosition(fitted.x, fitted.y);
    }
    dockSide = side;
    return align();
  }

  function requestDock(side = "bottom") {
    if (!study || !SIDES.includes(side)) return false;
    timerSummoned = true;
    if (timer) return dockOnSummon(side);
    pendingSummon = side;
    return true;
  }

  function trackStudy(window) {
    study = window;
    window.on("move", follow);
    window.on("resize", follow);
    window.once("closed", () => {
      if (study !== window) return;
      const companion = dockSide || timerSummoned ? timer : undefined;
      study = undefined;
      dockSide = undefined;
      pendingSummon = undefined;
      timerSummoned = false;
      companion?.close();
    });
  }

  function trackTimer(window) {
    timer = window;
    window.on("move", () => {
      clearTimeout(snapCheck);
      snapCheck = setTimeout(() => align(true), 120);
    });
    window.on("resize", follow);
    window.once("closed", () => {
      if (timer !== window) return;
      const companion = dockSide && !timerSummoned ? study : undefined;
      clearTimeout(snapCheck);
      timer = undefined;
      dockSide = undefined;
      timerSummoned = false;
      companion?.close();
    });
    if (pendingSummon) {
      const side = pendingSummon;
      pendingSummon = undefined;
      dockOnSummon(side);
    }
  }

  return { requestDock, trackStudy, trackTimer };
}

module.exports = { createWidgetDocking, findWidgetDock };
