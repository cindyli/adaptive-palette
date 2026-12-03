/**
 * Shows two switches, Move and Select, and drives the app's switch scanning with real key presses, as a switch user
 * would. Scanning must be on (see `docs/AccessMethods.md`); its keys are Space (Move) and Enter (Select).
 *
 * Steps name what to reach, never how many presses: `moveTo` presses Move until the scan is on the target, so a
 * changed layout fails the recording rather than choosing the wrong cell.
 */
import type { Page } from "playwright";

export type Switch = "move" | "select";

const KEYS: Record<Switch, string> = { move: "Space", select: "Enter" };
// A press lights its switch this long.
const LIT_MS = 350;
// The time from one press to the next in a run of Move.
const STEP_MS = 700;
// More presses than any row or column has: past it, the target cannot be reached.
const MAX_PRESSES = 30;

/** The exit stop after a row's last cell: the dark row with "↩ Exit row". Give it to `moveTo`. */
export const EXIT_ROW = "#switchScanOverlay[data-exit]";

// The band's height. The app is made shorter by as much, so nothing is covered.
const BAND_PX = 80;

const SWITCHES_CSS = `
  /* Switches far enough from the edge and each other that an arrow's label to one covers neither. */
  #videoSwitches {
    position: fixed; inset: auto 0 0 0; width: 100%; height: ${BAND_PX}px; box-sizing: border-box;
    margin: 0; padding: 0; border: 0; background: #222; overflow: visible; pointer-events: none;
    display: flex; align-items: center; justify-content: center; gap: 300px;
  }
  .videoSwitch { display: flex; align-items: center; gap: 14px; font: bold 26px/1 sans-serif; color: #fff; }
  .videoSwitchButton { width: 52px; height: 52px; border-radius: 50%; border: 4px solid #fff;
    box-shadow: 0 4px 0 #fff; transition: transform 120ms, box-shadow 120ms, filter 120ms; }
  .videoSwitch[data-switch="move"] .videoSwitchButton { background: #1e6fd9; }
  .videoSwitch[data-switch="select"] .videoSwitchButton { background: #e07b00; }
  .videoSwitch.videoPressed .videoSwitchButton {
    transform: translateY(4px); box-shadow: 0 0 0 #fff, 0 0 0 8px #ffd400; filter: brightness(1.35);
  }
  .videoHelperCaption { display: none; position: absolute; right: 40px; font: bold 26px/1 sans-serif; color: #fff; }
  #videoSwitches.videoHelper .videoSwitch { opacity: 0.3; }
  #videoSwitches.videoHelper .videoHelperCaption { display: block; }
`;

/**
 * Draw the two switches in a band along the bottom of the screen, above the app and any open box, and make the app
 * shorter to fit above the band.
 */
export async function showSwitches (page: Page): Promise<void> {
  await page.evaluate(({ css, band }) => {
    if (document.getElementById("videoSwitches")) {
      return;
    }
    const style = document.createElement("style");
    // In a stylesheet, not the body's style, which the recorder clears each step. Not zoom: switch scanning places
    // its outline from screen positions, which a zoomed body would scale a second time.
    style.textContent = `${css}
      body { height: calc(100dvh - ${band}px); }`;
    document.documentElement.append(style);
    const holder = document.createElement("div");
    holder.id = "videoSwitches";
    holder.popover = "manual";
    holder.innerHTML = [["move", "Move"], ["select", "Select"]].map(([key, label]) =>
      `<div class="videoSwitch" data-switch="${key}"><div class="videoSwitchButton"></div><span>${label}</span></div>`
    ).join("") + "<div class=\"videoHelperCaption\">Helper typing</div>";
    document.documentElement.append(holder);
    holder.showPopover();
  }, { css: SWITCHES_CSS, band: BAND_PX });
}

/** Dim the switches and show "Helper typing" while a helper types, or undo it. */
export async function showHelperTyping (page: Page, typing: boolean): Promise<void> {
  await page.evaluate((on) => {
    document.getElementById("videoSwitches")!.classList.toggle("videoHelper", on);
  }, typing);
}

/** Press one switch: light its picture and send its key, then wait for the next press. */
export async function press (page: Page, which: Switch): Promise<void> {
  await page.evaluate(({ key, litMs }) => {
    const holder = document.getElementById("videoSwitches")!;
    // Again each press, so the switches stay above a box opened since.
    holder.hidePopover();
    holder.showPopover();
    const picture = holder.querySelector(`[data-switch="${key}"]`)!;
    picture.classList.add("videoPressed");
    setTimeout(() => picture.classList.remove("videoPressed"), litMs);
  }, { key: which, litMs: LIT_MS });
  await page.keyboard.press(KEYS[which]);
  await page.waitForTimeout(STEP_MS);
}

/**
 * Whether the scan is on `selector`: the ringed cell is a match, the row outline goes around a match, or
 * `selector` is `EXIT_ROW` and the scan is on the exit stop.
 */
async function scanIsOn (page: Page, selector: string): Promise<boolean> {
  return page.evaluate((target) => {
    const overlay = document.getElementById("switchScanOverlay");
    const ring = document.querySelector(".switchScanCell");
    const outline = overlay && !overlay.hidden ? overlay.getBoundingClientRect() : undefined;
    return [...document.querySelectorAll<HTMLElement>(target)].some((element) => {
      if (element === ring || (element === overlay && outline)) {
        return true;
      }
      if (!outline || overlay!.hasAttribute("data-exit")) {
        return false;
      }
      const rect = element.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      return rect.width > 0 && x > outline.left && x < outline.right && y > outline.top && y < outline.bottom;
    });
  }, selector);
}

/**
 * Press Move until the scan is on `selector`: its row when choosing rows, its cell inside a row. No press when it is
 * already there.
 */
export async function moveTo (page: Page, selector: string): Promise<void> {
  for (let presses = 0; !(await scanIsOn(page, selector)); presses++) {
    if (presses === MAX_PRESSES) {
      throw new Error(`the scan did not reach ${selector} in ${MAX_PRESSES} presses`);
    }
    await press(page, "move");
  }
}

/** Choose a cell from row level: go to its row, Select, go to the cell, Select. */
export async function choose (page: Page, selector: string): Promise<void> {
  await moveTo(page, selector);
  await press(page, "select");
  await moveTo(page, selector);
  await press(page, "select");
}
