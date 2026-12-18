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
  /* The message being built, in Bliss, at the left of the band. A check marks each word already in the message. */
  .videoGoal { position: absolute; left: 32px; top: 0; bottom: 0; display: flex; align-items: center; gap: 18px; }
  .videoGoalWord { position: relative; display: flex; flex-direction: column; align-items: center; gap: 4px;
    font: bold 16px/1 sans-serif; color: #fff; }
  .videoGoalWord [data-bliss] { display: flex; height: 44px; padding: 2px 6px; background: #fff; border-radius: 6px; }
  .videoGoalWord svg { height: 100%; width: auto; }
  .videoGoalWord.videoGoalDone::after { content: "✓"; position: absolute; top: -6px; right: -10px;
    font: bold 26px/1 sans-serif; color: #3ddc84; }
  /* A band with only the goal, for a video without switches: the goal in the middle. */
  #videoSwitches:not(:has(.videoSwitch)) .videoGoal { position: static; }
`;

/** Draw the band along the bottom of the screen with `content`, and make the app shorter to fit above it. */
async function addBand (page: Page, content: string): Promise<void> {
  await page.evaluate(({ css, band, html }) => {
    if (document.getElementById("videoSwitches")) {
      return;
    }
    const style = document.createElement("style");
    style.id = "videoSwitchesStyle";
    // In a stylesheet, not the body's style, which the recorder clears each step. Not zoom: switch scanning places
    // its outline from screen positions, which a zoomed body would scale a second time.
    style.textContent = `${css}
      body { height: calc(100dvh - ${band}px); }`;
    document.documentElement.append(style);
    const holder = document.createElement("div");
    holder.id = "videoSwitches";
    holder.popover = "manual";
    holder.innerHTML = html;
    document.documentElement.append(holder);
    holder.showPopover();
  }, { css: SWITCHES_CSS, band: BAND_PX, html: content });
}

/**
 * Draw the two switches in a band along the bottom of the screen, above the app and any open box, and make the app
 * shorter to fit above the band.
 */
export async function showSwitches (page: Page): Promise<void> {
  await addBand(page, [["move", "Move"], ["select", "Select"]].map(([key, label]) =>
    `<div class="videoSwitch" data-switch="${key}"><div class="videoSwitchButton"></div><span>${label}</span></div>`
  ).join(""));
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
 * already there. `gapMs` adds a wait after each press, to slow a run down. Returns the number of presses, so a step
 * can check the count its narration says.
 */
export async function moveTo (page: Page, selector: string, { gapMs = 0 }: { gapMs?: number } = {}): Promise<number> {
  let presses = 0;
  for (; !(await scanIsOn(page, selector)); presses++) {
    if (presses === MAX_PRESSES) {
      throw new Error(`the scan did not reach ${selector} in ${MAX_PRESSES} presses`);
    }
    await press(page, "move");
    await page.waitForTimeout(gapMs);
  }
  return presses;
}

/** Choose a cell from row level: go to its row, Select, go to the cell, Select. */
export async function choose (page: Page, selector: string): Promise<void> {
  await moveTo(page, selector);
  await press(page, "select");
  await moveTo(page, selector);
  await press(page, "select");
}

/** A word of the message a video builds: its Bliss composition and its English label. */
export interface GoalWord {
  /** A Bliss id, or a composition such as `[392, "/", 122]` for a word built from characters. */
  composition: number | (number | string)[];
  label: string;
}

// The app's module that draws Bliss symbols, by its dev server path, so the page's own copy is used.
const SVG_UTILS = "/src/client/utils/SvgUtils.ts";

/**
 * Draw a Bliss symbol into each empty element with `data-bliss="<composition>"`, such as on a slide, with the app's
 * own builder. The composition is an id, or JSON such as `[392,"/",122]`.
 */
export async function fillBlissSymbols (page: Page): Promise<void> {
  await page.evaluate(async (url) => {
    const { getSvgElement } = await import(url) as {
      getSvgElement: (composition: number | (number | string)[]) => SVGElement
    };
    for (const holder of document.querySelectorAll<HTMLElement>("[data-bliss]:empty")) {
      holder.append(getSvgElement(JSON.parse(holder.dataset.bliss!) as number | (number | string)[]));
    }
  }, SVG_UTILS);
}

/**
 * Show `words` in Bliss with their labels in the band along the bottom: at the left of the switches, or alone in a
 * band of its own when the video has no switches.
 */
export async function showGoal (page: Page, words: GoalWord[]): Promise<void> {
  await addBand(page, "");
  await page.evaluate((goal) => {
    const strip = document.createElement("div");
    strip.className = "videoGoal";
    strip.innerHTML = goal.map(({ composition, label }) =>
      `<div class="videoGoalWord"><span data-bliss='${JSON.stringify(composition)}'></span>${label}</div>`
    ).join("");
    document.getElementById("videoSwitches")!.append(strip);
  }, words);
  await fillBlissSymbols(page);
}

/** Check the goal word at `index` (from 0), as it is now in the message. */
export async function markGoalDone (page: Page, index: number): Promise<void> {
  await page.evaluate((at) => {
    document.querySelectorAll(".videoGoalWord")[at].classList.add("videoGoalDone");
  }, index);
}

/** Remove the goal strip, and its band when the band has no switches, so the app is full height again. */
export async function hideGoal (page: Page): Promise<void> {
  await page.evaluate(() => {
    document.querySelector(".videoGoal")?.remove();
    const band = document.getElementById("videoSwitches");
    if (band && !band.querySelector(".videoSwitch")) {
      band.remove();
      document.getElementById("videoSwitchesStyle")?.remove();
    }
  });
}
