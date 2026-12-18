/**
 * Word Suggestions: choose words from the suggestion row, find a missing word in the palette and see the row learn
 * it, and see AI words (desktop version). Parts before the AI part run with the AI off, as on the website.
 */
import type { BrowserContext, Page } from "playwright";
import type { Step } from "../../record.ts";
import { type Word, folderCell, sayMessages, wordCell } from "../../lib/Cells.ts";
import { click, highlight } from "../../lib/Highlight.ts";

const PREDICTIONS = "#predicted-words";
const SPEAK = "#action-speak";
const DELETE_ALL = "#command-clear-encoding";
const AI_WORD = `${PREDICTIONS} .aiSuggestion`;
const FIRST_SUGGESTION = `${PREDICTIONS} .predictedWords > *:nth-child(1)`;

const I: Word = ["persons", "I, me"];
const YOU: Word = ["persons", "you"];
const MY: Word = ["persons", "my, mine"];
const WE: Word = ["persons", "we, us"];
const MOTHER: Word = ["persons", "mother"];
const WANT: Word = ["to_be", "want"];
const LIKE: Word = ["say_speak", "like"];
const LOVE: Word = ["say_speak", "love"];
const EAT: Word = ["say_speak", "eat"];
const WALK: Word = ["say_speak", "walk"];
const MILK: Word = ["drink", "milk"];
const COFFEE: Word = ["drink", "coffee"];
const MUSIC: Word = ["bliss_symbol", "music"];
const COOKIE: Word = ["food", "cookie"];
const SWIM: Word = ["do_does", "swim"];

// Saved before the video. See the plan's table for what each row then shows. Never the same message twice in a
// row: the app skips a message identical to the one before.
const MESSAGES: Word[][] = [
  [I, WANT, MILK], [I, LIKE, MUSIC], [I, WANT, MILK], [YOU, WANT, MILK], [I, WANT, MUSIC],
  [I, LIKE, MILK], [I, WANT, MILK], [MY, MOTHER], [I, EAT, COOKIE], [I, WANT, COFFEE],
  [I, LIKE, WALK], [WE, WALK], [I, WANT, MUSIC], [I, LOVE, MUSIC], [I, WANT, COOKIE],
  [MOTHER, EAT, COOKIE], [I, LIKE, COFFEE], [I, WANT, MILK], [I, WALK]
];

export const code = "U3";
export const style = "drawn";

// Parts 1 to 4 run with the AI off, so rows fill from saved messages alone, as on the website.
let aiOn = false;

/**
 * The suggestion cell showing `label`, as a plain CSS selector the highlight and click helpers can use. Fails the
 * recording when the word is not in the row, so a change in what the row offers is never recorded by mistake.
 */
async function suggestion (page: Page, label: string): Promise<string> {
  const cells = `${PREDICTIONS} .predictedWords > *`;
  const index = await page.locator(cells).evaluateAll(
    (elements, wanted) => elements.findIndex((element) => element.textContent?.includes(wanted)), label);
  if (index < 0) {
    throw new Error(`"${label}" is not in the suggestion row`);
  }
  return `${cells}:nth-child(${index + 1})`;
}

/** Fail the recording unless `label` is the first suggestion. */
async function expectFirst (page: Page, label: string): Promise<void> {
  if (await suggestion(page, label) !== FIRST_SUGGESTION) {
    const row = await page.locator(`${PREDICTIONS} .predictedWords > *`).allTextContents();
    throw new Error(`"${label}" is not first in the suggestion row: ${row.join(" | ")}`);
  }
}

/**
 * Click the suggestion showing each label in turn. After each click the pointer moves just below the row, so it does
 * not hide the next suggestion, which often comes in where the last one was.
 */
async function chooseSuggestions (page: Page, labels: string[]): Promise<void> {
  for (const label of labels) {
    await click(page, await suggestion(page, label));
    await page.evaluate((row) => {
      const pointer = document.getElementById("videoPointer")!;
      pointer.style.top = `${document.querySelector(row)!.getBoundingClientRect().bottom + 26}px`;
    }, PREDICTIONS);
  }
}

/** Serve `config.json` with the AI word query set by `aiOn`. */
export async function prepare (context: BrowserContext): Promise<void> {
  await context.route("**/config.json", async (route) => {
    const response = await route.fetch();
    const config = await response.json() as { wordPrediction: { enableModelQuery: boolean } };
    config.wordPrediction.enableModelQuery = aiOn;
    await route.fulfill({ response, json: config });
  });
}

/** Before the video: say each of `MESSAGES`. Ends on the home page with an empty message. */
export async function setup (page: Page): Promise<void> {
  await sayMessages(page, MESSAGES);
}

/** Turn the AI on and reload. Use only under a card, so the reload is not seen. */
async function reloadWithAi (page: Page): Promise<void> {
  await page.waitForTimeout(500);  // Until the card has faded in.
  aiOn = true;
  await page.reload();
  await page.locator(".screenPalette").waitFor();
}

export const steps: Step[] = [
  // 1. Word suggestions
  { id: "title", chapter: "Word suggestions", title: true },
  { id: "row", highlight: PREDICTIONS },

  // 2. Fewer choices
  { id: "goal", chapter: "Fewer choices" },
  { id: "pick-i", action: (page) => chooseSuggestions(page, ["I, me"]) },
  { id: "changes", highlight: PREDICTIONS },
  { id: "pick-want", action: (page) => chooseSuggestions(page, ["want"]) },
  { id: "pick-milk", action: (page) => chooseSuggestions(page, ["milk"]) },
  {
    id: "folders",
    action: async (page) => {
      await page.waitForTimeout(2500);  // "person for I"
      await highlight(page, folderCell("persons"));
      await page.waitForTimeout(700);  // "be for want"
      await highlight(page, folderCell("to_be"));
      await page.waitForTimeout(700);  // "and drink for milk"
      await highlight(page, folderCell("drink"));
      await page.waitForTimeout(3500);  // "With the row, it took just three."
    },
    // The runner draws a step's `highlight` after its action, and with none it removes the highlight.
    highlight: PREDICTIONS
  },
  { id: "speak", action: (page) => click(page, SPEAK) },

  // 3. When a word is missing: not in the row, found in the palette, then learned
  {
    id: "new-message",
    chapter: "When a word is missing",
    action: async (page) => {
      await page.waitForTimeout(2500);  // "Delete all gives you a fresh start."
      await click(page, DELETE_ALL);
      await chooseSuggestions(page, ["I, me", "like"]);
    }
  },
  { id: "no-swim", highlight: PREDICTIONS },
  {
    id: "palette",
    action: async (page) => {
      await page.waitForTimeout(4300);  // "Swim is in the do folder."
      await click(page, folderCell("do_does"), { box: true });
      await click(page, wordCell(SWIM));
    }
  },
  { id: "speak-new", action: (page) => click(page, SPEAK) },
  {
    id: "again",
    action: async (page) => {
      await click(page, DELETE_ALL);
      await chooseSuggestions(page, ["I, me", "like"]);
    }
  },
  { id: "learned", action: (page) => expectFirst(page, "swim"), highlight: FIRST_SUGGESTION },

  // 4. AI words, under a card that reloads with the AI on
  { id: "ai-title", chapter: "AI words", title: "AI words: desktop version", action: reloadWithAi },
  {
    id: "ai-love",
    action: async (page) => {
      await chooseSuggestions(page, ["I, me", "love"]);
      await expectFirst(page, "music");
    },
    highlight: FIRST_SUGGESTION
  },
  { id: "ai-dots", highlight: `${PREDICTIONS} .predictedWordWaiting` },
  { id: "ai-words", action: (page) => page.locator(AI_WORD).first().waitFor(), highlight: AI_WORD },
  {
    id: "ai-guess",
    // Boxed, not chosen: choosing it would leave the row empty during "If none fit, just carry on".
    action: async (page) => {
      await page.waitForTimeout(3400);  // "like you, choose it"
      await highlight(page, await suggestion(page, "you"));
      await page.waitForTimeout(5400);  // To the end of the line.
    }
  },

  // 5. On the website
  {
    id: "website",
    chapter: "On the website",
    title: "On the website: no AI words. Forgets your messages when you close it",
    // Under the card, so the recap shows a row with no AI words.
    action: (page) => page.locator(DELETE_ALL).click()
  },
  { id: "recap", highlight: PREDICTIONS },
  { id: "credits", credits: true }
];
