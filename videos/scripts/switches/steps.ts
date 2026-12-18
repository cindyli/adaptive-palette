/**
 * Using Two Switches: build "my head painful" and say it with only Move and Select, getting out of a wrong row and
 * removing a wrong word. The message being built stays on screen in Bliss, in the switch band.
 *
 * Nothing is clicked on screen: every choice is a switch press, shown by the switch pictures. Where the narration
 * counts presses, `moveExactly` checks the count, so a changed layout fails the recording instead of the narration
 * going wrong.
 */
import type { BrowserContext, Page } from "playwright";
import type { Step } from "../../record.ts";
import { arrow } from "../../lib/Highlight.ts";
import {
  EXIT_ROW, type GoalWord, choose, hideGoal, markGoalDone, moveTo, press, showGoal, showSwitches
} from "../../lib/Switches.ts";

const PERSON_FOLDER = "[data-branchto=\"persons\"]";
const BODY_FOLDER = "[data-branchto=\"body_related\"]";
const FEELINGS_FOLDER = "[data-branchto=\"feelings\"]";
const MY = "[id=\"SVG:16161/8497/12663:SVG-b643966d-7057-4adb-a790-1d3073dbb6bd\"]";
const HEAD = "[id=\"14689-9a19d0a3-8afb-4d74-8db1-dbe214f9edb1\"]";
const PAINFUL = "[id=\"painful-57dd2a90-af40-425b-b0fd-de418d011bb9\"]";
const HOME = "#command-go-to-root";
const SPEAK = "#action-speak";
const DELETE = "#command-del-last-encoding";
const MOVE_SWITCH = "[data-switch=\"move\"] .videoSwitchButton";
const SELECT_SWITCH = "[data-switch=\"select\"] .videoSwitchButton";
const SCAN_OUTLINE = "#switchScanOverlay";

// The message the video builds, as on the goal slide.
const GOAL: GoalWord[] = [
  { composition: 2052, label: "my" },
  { composition: 376, label: "head" },
  { composition: 2126, label: "painful" }
];

export const code = "U2";
export const style = "drawn";

/** Turn switch scanning on, by serving `config.json` with it enabled. */
export async function prepare (context: BrowserContext): Promise<void> {
  await context.route("**/config.json", async (route) => {
    const response = await route.fetch();
    const config = await response.json() as { switchScanning: { enabled: boolean } };
    config.switchScanning.enabled = true;
    await route.fulfill({ response, json: config });
  });
}

/** Press Move until the scan is on `selector`, and fail unless that took the `count` presses the narration says. */
async function moveExactly (page: Page, selector: string, count: number): Promise<void> {
  const presses = await moveTo(page, selector);
  if (presses !== count) {
    throw new Error(`the narration says ${count} Moves to ${selector}, but it took ${presses}`);
  }
}

export const steps: Step[] = [
  { id: "title", chapter: "Two switches", title: true },
  { id: "switches", action: showSwitches },
  { id: "move-switch", action: (page) => arrow(page, MOVE_SWITCH, "Move: next row or cell") },
  { id: "select-switch", action: (page) => arrow(page, SELECT_SWITCH, "Select: choose it") },
  {
    id: "goal",
    slide: "goal.html",
    // Fills the slide's symbols too, and draws the strip under the slide, so it is there when the slide fades.
    action: (page) => showGoal(page, GOAL)
  },

  { id: "outline", chapter: "Rows, then cells", action: (page) => arrow(page, SCAN_OUTLINE) },
  { id: "move", action: (page) => press(page, "move") },
  {
    id: "to-person",
    action: async (page) => {
      await arrow(page, PERSON_FOLDER);
      await page.waitForTimeout(1800);  // "Keep pressing Move"
      await moveTo(page, PERSON_FOLDER);
    }
  },
  { id: "enter-row", action: (page) => press(page, "select") },
  { id: "open-folder", action: (page) => press(page, "select") },

  {
    id: "wrong-row",
    chapter: "Wrong row?",
    action: async (page) => {
      await arrow(page, MY);
      await page.waitForTimeout(2600);  // "you press Select"
      await press(page, "select");
    }
  },
  {
    id: "exit-row",
    action: async (page) => {
      await page.waitForTimeout(1500);  // "keep pressing Move"
      await moveTo(page, EXIT_ROW, { gapMs: 1000 });
      await arrow(page, SCAN_OUTLINE);
      await page.waitForTimeout(2500);  // "Press Select."
      await press(page, "select");
    }
  },
  { id: "next-row", action: (page) => moveExactly(page, MY, 1) },
  { id: "my-enter", action: (page) => press(page, "select") },
  { id: "my-move", action: async (page) => { await moveTo(page, MY); } },
  {
    id: "my-select",
    action: async (page) => {
      await press(page, "select");
      await markGoalDone(page, 0);
    }
  },
  { id: "stays" },

  {
    id: "home-row",
    chapter: "Go home",
    action: async (page) => {
      await page.waitForTimeout(3300);  // "first go back to the home page"
      await moveTo(page, HOME);
      await arrow(page, HOME);
    }
  },
  {
    id: "home",
    action: async (page) => {
      await press(page, "select");
      await moveExactly(page, HOME, 1);
      await press(page, "select");
    }
  },
  {
    id: "body",
    action: async (page) => {
      await arrow(page, BODY_FOLDER);
      await page.waitForTimeout(2600);  // "so press Select"
      await press(page, "select");
      await moveExactly(page, BODY_FOLDER, 3);
      await press(page, "select");
    }
  },
  {
    id: "head",
    action: async (page) => {
      await arrow(page, HEAD);
      await page.waitForTimeout(2200);  // "Select, Move to head"
      await press(page, "select");
      await moveExactly(page, HEAD, 1);
      await press(page, "select");
      await markGoalDone(page, 1);
    }
  },
  {
    id: "home-again",
    action: async (page) => {
      await page.waitForTimeout(1300);  // "Move, Move, ..."
      await moveExactly(page, HOME, 5);
      await press(page, "select");
      await moveExactly(page, HOME, 1);
      await press(page, "select");
    }
  },

  {
    id: "feelings",
    chapter: "Wrong word?",
    action: async (page) => {
      await page.waitForTimeout(3600);  // "Move to the second row"
      await moveExactly(page, FEELINGS_FOLDER, 1);
      await press(page, "select");
      await moveExactly(page, FEELINGS_FOLDER, 2);
      await press(page, "select");
    }
  },
  {
    id: "painful-row",
    action: async (page) => {
      await arrow(page, PAINFUL);
      await page.waitForTimeout(1800);  // "Select, then Move to painful"
      await press(page, "select");
      await moveExactly(page, PAINFUL, 3);
    }
  },
  {
    id: "slip",
    action: async (page) => {
      await page.waitForTimeout(1500);  // "one time too many"
      await press(page, "move");  // Sick.
      await page.waitForTimeout(1200);  // "Select, and sick goes"
      await press(page, "select");
    }
  },
  {
    id: "delete",
    action: async (page) => {
      await arrow(page, DELETE);
      await page.waitForTimeout(3600);  // "Keep pressing Move"
      await choose(page, DELETE);
    }
  },
  {
    id: "painful",
    action: async (page) => {
      await moveExactly(page, PAINFUL, 1);
      await press(page, "select");
      await moveTo(page, PAINFUL);
      await press(page, "select");
      await markGoalDone(page, 2);
    }
  },

  {
    id: "speak",
    chapter: "Say it",
    action: async (page) => {
      await page.waitForTimeout(1800);  // "Keep pressing Move"
      await choose(page, SPEAK);
    }
  },

  // The finished strip stays up while the message is spoken.
  { id: "recap", chapter: "Recap", action: hideGoal },
  { id: "credits", credits: true }
];
