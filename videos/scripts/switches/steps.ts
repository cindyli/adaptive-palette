/**
 * Using Two Switches: build "my head painful" and say it with only Move and Select, getting out of a wrong row and
 * removing a wrong word.
 *
 * Nothing is clicked on screen: every choice is a switch press, shown by the switch pictures. Only the boxes scene is
 * set up with clicks, under its title card, and a helper types with the pointer.
 */
import type { BrowserContext, Page } from "playwright";
import type { Step } from "../../record.ts";
import { arrow, click } from "../../lib/Highlight.ts";
import { EXIT_ROW, choose, moveTo, press, showHelperTyping, showSwitches } from "../../lib/Switches.ts";

const PERSON_FOLDER = "[data-branchto=\"persons\"]";
const BODY_FOLDER = "[data-branchto=\"body_related\"]";
const FEELINGS_FOLDER = "[data-branchto=\"feelings\"]";
const MY = "[id=\"SVG:16161/8497/12663:SVG-b643966d-7057-4adb-a790-1d3073dbb6bd\"]";
const HEAD = "[id=\"14689-9a19d0a3-8afb-4d74-8db1-dbe214f9edb1\"]";
const PAINFUL = "[id=\"painful-57dd2a90-af40-425b-b0fd-de418d011bb9\"]";
const HOME = "#command-go-to-root";
const MAKE_SENTENCES = "#command-make-sentence";
const SPEAK = "#action-speak";
const DELETE = "#command-del-last-encoding";
const MOVE_SWITCH = "[data-switch=\"move\"] .videoSwitchButton";
const SELECT_SWITCH = "[data-switch=\"select\"] .videoSwitchButton";
const TYPE_YOURS = ".sentenceTypeYourOwn input";
const TYPED = "My head hurts a lot.";
const BOX = "#discardEditDialog";
const KEEP_SENTENCES = `${BOX} .dialogFooter button:nth-of-type(2)`;
const SENTENCES = ".sentenceChoice";
const SCAN_OUTLINE = "#switchScanOverlay";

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

/** Press Home from row level. */
async function goHome (page: Page): Promise<void> {
  await choose(page, HOME);
}

/**
 * Under the boxes card: make sentences for the message, then press Delete, so "Change your message?" is open when
 * the card goes. Real clicks, not presses, as this is not seen.
 */
async function openChangeBox (page: Page): Promise<void> {
  await page.waitForTimeout(500);  // Until the card has faded in, so the change is not seen through it.
  await page.locator(MAKE_SENTENCES).click();
  await page.locator(SENTENCES).first().waitFor();
  await page.locator(DELETE).click();
  await page.locator(BOX).waitFor();
  // The box opens in the top layer, above the switches and the card. Show both again, the card last.
  await page.evaluate(() => {
    for (const id of ["videoSwitches", "videoTitle"]) {
      const element = document.getElementById(id)!;
      element.hidePopover();
      element.showPopover();
    }
  });
}

export const steps: Step[] = [
  { id: "title", chapter: "Two switches", title: true },
  { id: "switches", action: showSwitches },
  { id: "move-switch", action: (page) => arrow(page, MOVE_SWITCH, "Move: next row or cell") },
  { id: "select-switch", action: (page) => arrow(page, SELECT_SWITCH, "Select: choose it") },
  { id: "goal" },

  { id: "outline", chapter: "Rows, then cells", action: (page) => arrow(page, SCAN_OUTLINE) },
  { id: "move", action: (page) => press(page, "move") },
  {
    id: "to-person",
    action: async (page) => {
      await page.waitForTimeout(2600);  // "Keep pressing Move"
      await moveTo(page, PERSON_FOLDER);
    }
  },
  { id: "enter-row", action: (page) => press(page, "select") },
  { id: "open-folder", action: (page) => press(page, "select") },

  {
    id: "wrong-row",
    chapter: "Wrong row?",
    action: async (page) => {
      await page.waitForTimeout(2900);  // "press Select here"
      await press(page, "select");
    }
  },
  {
    id: "exit-row",
    action: async (page) => {
      await moveTo(page, EXIT_ROW);
      await arrow(page, SCAN_OUTLINE);
      await page.waitForTimeout(4450);  // "Press Select."
      await press(page, "select");
    }
  },
  {
    id: "next-row",
    action: async (page) => {
      await page.waitForTimeout(2700);  // "Press Move"
      await moveTo(page, MY);
    }
  },
  {
    id: "my",
    action: async (page) => {
      await press(page, "select");
      await moveTo(page, MY);
      await page.waitForTimeout(1400);  // "Select adds it"
      await press(page, "select");
    }
  },
  { id: "stays" },

  {
    id: "home-row",
    chapter: "Go home",
    action: async (page) => {
      await moveTo(page, HOME);
      await arrow(page, HOME);
    }
  },
  {
    id: "home",
    action: async (page) => {
      await press(page, "select");
      await page.waitForTimeout(700);  // "move to Home"
      await moveTo(page, HOME);
      await page.waitForTimeout(400);  // "select it"
      await press(page, "select");
    }
  },
  {
    id: "head",
    action: async (page) => {
      await choose(page, BODY_FOLDER);
      await choose(page, HEAD);
    }
  },
  { id: "home-again", action: goHome },

  {
    id: "feelings",
    chapter: "Wrong word?",
    action: async (page) => {
      await page.waitForTimeout(1600);  // So it opens at "Open it."
      await choose(page, FEELINGS_FOLDER);
    }
  },
  {
    id: "slip",
    action: async (page) => {
      await press(page, "select");
      await moveTo(page, PAINFUL);
      await press(page, "move");  // One too many: sick.
      await press(page, "select");
    }
  },
  { id: "delete", action: (page) => choose(page, DELETE) },
  { id: "painful", action: (page) => choose(page, PAINFUL) },

  {
    id: "speak",
    chapter: "Say it",
    action: async (page) => {
      await page.waitForTimeout(350);  // "Go to the row with your message"
      await choose(page, SPEAK);
    }
  },

  { id: "boxes-title", chapter: "Boxes and help", title: true, action: openChangeBox },
  {
    id: "box",
    action: async (page) => {
      // The ring starts on the close button. "the ring goes from one button to the next": to Change anyway.
      await page.waitForTimeout(13350);
      await press(page, "move");
    }
  },
  {
    id: "keep",
    action: async (page) => {
      await page.waitForTimeout(300);  // "Press Move"
      await moveTo(page, KEEP_SENTENCES);
      await page.waitForTimeout(1800);  // "and Select"
      await press(page, "select");
    }
  },
  {
    id: "helper",
    action: async (page) => {
      await showHelperTyping(page, true);
      await click(page, TYPE_YOURS);
      await page.keyboard.type(TYPED, { delay: 120 });
    }
  },

  {
    id: "recap",
    chapter: "Recap",
    action: async (page) => {
      await showHelperTyping(page, false);
      // The helper's pointer stays on screen in the drawn style; the recap is the user's again.
      await page.evaluate(() => { document.getElementById("videoPointer")!.style.display = "none"; });
    }
  },
  { id: "credits", credits: true }
];
