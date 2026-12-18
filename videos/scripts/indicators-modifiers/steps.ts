/**
 * Bliss Strategy: Indicators and Modifiers, told as one story: telling a friend about yesterday's cold walk with your
 * brother Sam. A past indicator turns walk into walked; opposite of turns hot into cold, a word the chart lacks.
 */
import type { Page } from "playwright";
import type { Step } from "../../record.ts";
import { clickAndHear } from "../../lib/AppSpeech.ts";
import { type Word, buildMessage, folderCell, sayMessages, wordCell } from "../../lib/Cells.ts";
import { arrow, click } from "../../lib/Highlight.ts";

const MESSAGE = "#content-encoding-area";
const AT_CURSOR = `${MESSAGE} .cursorCaret`;
const PENDING = `${AT_CURSOR} .pendingLabel`;
/** The symbol at the cursor once its AI label is in. A selector of its own, so the box sized for the waiting label is redrawn. */
const AI_AT_CURSOR = `${AT_CURSOR}:has(.aiBadge)`;
const SPEAK = "#action-speak";
const HOME = "#command-go-to-root";
const BACKWARD = "#command-move-caret-backwards";
const FORWARD = "#command-move-caret-forwards";
const ADD_INDICATOR = "#command-indicators";
const REMOVE_INDICATOR = "#remove-indicator";
const ADD_MODIFIER = "#command-modifiers";
const UNDO_MODIFIER = "#undo-modifier";
const MOST_USED_INDICATORS = ["plural", "action", "description", "past", "present", "future", "thing"]
  .map((name) => `#indicator-${name}`).join(", ");
const COMMANDS = [ADD_INDICATOR, REMOVE_INDICATOR, ADD_MODIFIER, UNDO_MODIFIER].join(", ");

const I: Word = ["persons", "I, me"];
const WANT: Word = ["to_be", "want"];
const LIKE: Word = ["say_speak", "like"];
const WALK: Word = ["say_speak", "walk"];
const BROTHER: Word = ["persons", "brother"];
const HOT: Word = ["big_large", "hot"];
const MILK: Word = ["drink", "milk"];
const MUSIC: Word = ["bliss_symbol", "music"];

/** The story's message before any change: I walk brother. */
const STORY: Word[] = [I, WALK, BROTHER];

export const code = "U6";
export const style = "drawn";

/** Before the video: say a few messages so the suggestion row is filled. None of them is the story's message. */
export async function setup (page: Page): Promise<void> {
  await sayMessages(page, [[I, WANT, MILK], [I, LIKE, MUSIC], [I, WANT, WALK], [I, LIKE, MILK]]);
}

/**
 * Wait until the symbol at the cursor is labelled `label`, not counting the AI mark. Fails the recording when it is
 * not, so a changed table or stub is never recorded by mistake.
 */
async function waitForLabel (page: Page, label: string): Promise<void> {
  try {
    await page.waitForFunction(({ selector, wanted }) => {
      const symbol = document.querySelector(selector)?.cloneNode(true) as HTMLElement | undefined;
      symbol?.querySelectorAll(".aiBadge").forEach((badge) => badge.remove());
      return symbol?.textContent?.trim() === wanted;
    }, { selector: AT_CURSOR, wanted: label }, { timeout: 15000 });
  } catch {
    const shown = await page.locator(AT_CURSOR).textContent();
    throw new Error(`The symbol at the cursor is "${shown?.trim()}", not "${label}"`);
  }
}

/** Fail the recording unless the label at the cursor carries the AI mark. */
async function expectAiMark (page: Page): Promise<void> {
  await page.locator(`${AT_CURSOR} .aiBadge`).waitFor();
}

export const steps: Step[] = [
  // 1. The story. The title card hides building the message.
  {
    id: "title",
    chapter: "Bliss Strategy: Indicators and Modifiers",
    title: true,
    action: (page) => buildMessage(page, STORY)
  },
  { id: "story", highlight: MESSAGE },
  { id: "now", highlight: `${MESSAGE} .blissSymbol:nth-child(2)` },

  // 2. Indicators: walk becomes walked.
  { id: "indicators", chapter: "Indicators", title: "Indicators" },
  {
    id: "cursor",
    action: async (page) => {
      await click(page, BACKWARD);
      await waitForLabel(page, "walk");
    },
    highlight: AT_CURSOR
  },
  { id: "add-indicator", action: (page) => click(page, ADD_INDICATOR) },
  { id: "indicator-tour", highlight: MOST_USED_INDICATORS },
  {
    id: "future",
    action: async (page) => {
      await click(page, "#indicator-future", { box: true });
      await waitForLabel(page, "will walk");
    },
    highlight: AT_CURSOR
  },
  {
    id: "past",
    action: async (page) => {
      await click(page, "#indicator-past", { box: true });
      await waitForLabel(page, "walked");
      await arrow(page, AT_CURSOR);
    }
  },
  {
    id: "known",
    action: async (page) => {
      if (await page.locator(`${AT_CURSOR} .aiBadge`).count() > 0) {
        throw new Error("walked has an AI mark; it should come from the table");
      }
    },
    highlight: AT_CURSOR
  },
  // Speak keeps the message, and the cursor stays on walked.
  { id: "speak-walked", action: (page) => clickAndHear(page, SPEAK) },
  {
    id: "remove",
    action: async (page) => {
      await click(page, REMOVE_INDICATOR);
      await waitForLabel(page, "walk");
    },
    highlight: AT_CURSOR
  },

  // 3. Modifiers: hot becomes cold.
  { id: "modifiers", chapter: "Modifiers", title: "Modifiers" },
  { id: "no-cold", action: (page) => click(page, HOME) },
  {
    id: "hot",
    action: async (page) => {
      await click(page, FORWARD);
      await click(page, folderCell(HOT[0]), { box: true });
      await click(page, wordCell(HOT), { box: true });
      await waitForLabel(page, "hot");
    },
    highlight: AT_CURSOR
  },
  { id: "add-modifier", action: (page) => click(page, ADD_MODIFIER) },
  { id: "modifier-tour", highlight: "#modifier-opposite-of" },
  {
    // The "cold" stub waits 10 seconds, so the label waits through this step and cold lands as the next is said.
    id: "opposite",
    action: async (page) => {
      await click(page, "#modifier-opposite-of", { box: true });
      await page.locator(PENDING).waitFor();
    },
    highlight: AT_CURSOR
  },
  {
    id: "cold",
    action: async (page) => {
      await waitForLabel(page, "cold");
      await expectAiMark(page);
    },
    highlight: `${AT_CURSOR} .aiBadge`
  },
  { id: "no-ai", highlight: AI_AT_CURSOR },

  // 4. Stack and undo
  {
    id: "very",
    chapter: "Stack and undo",
    action: async (page) => {
      await click(page, "#modifier-very", { box: true });
      await waitForLabel(page, "freezing");
    },
    highlight: AT_CURSOR
  },
  {
    // Cold was asked about already, so the session cache answers at once.
    id: "undo",
    action: async (page) => {
      await click(page, UNDO_MODIFIER);
      await waitForLabel(page, "cold");
    },
    highlight: AT_CURSOR
  },

  // 5. Say it: the app says "I walk brother cold".
  { id: "speak", chapter: "Say it", action: (page) => clickAndHear(page, SPEAK) },

  // 6. Recap
  { id: "recap", chapter: "Recap", highlight: COMMANDS },
  { id: "credits", credits: true }
];
