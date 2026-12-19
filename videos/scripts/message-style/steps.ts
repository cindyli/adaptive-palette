/**
 * Msg Style, told with the message from Make Sentences: you want to walk with your brother Sam. With no style the
 * sentences tell Sam; with Intent: question they ask him. A week later, Feeling: sad and Intent: request are mixed.
 * Model replies come from `stubs.json`, matched on the attributes line of the prompt.
 */
import type { Page } from "playwright";
import type { Step } from "../../record.ts";
import { clickAndHear } from "../../lib/AppSpeech.ts";
import { type Word, buildMessage, sayMessages } from "../../lib/Cells.ts";
import { arrow, click } from "../../lib/Highlight.ts";

const MESSAGE = "#content-encoding-area";
const MAKE = "#command-make-sentence";
const MSG_STYLE = "#command-message-attributes";
const SUGGESTIONS = "#predicted-words";
const BAR = ".messageAttributesBar";
const CHIP = `${BAR} .messageAttributeChip`;
const LAYER = "#sentence-choices";
const DONE = `${LAYER} .sentenceDone`;
const sentence = (text: string): string => `${LAYER} .sentenceChoice[data-sentence="${text}"]`;
const attribute = (name: string): string => `#attribute-${name}`;
/** A palette row: its heading and every attribute in it, boxed as one. */
const row = (category: string, names: string[]): string =>
  [`#attribute-label-${category}`, ...names.map(attribute)].join(", ");
/** The four rows of the attributes palette. */
const ROWS = {
  intent: row("intent", ["question", "request", "help"]),
  tone: row("tone", ["friendly", "polite", "serious"]),
  feeling: row("feeling", ["happy", "sad", "angry", "worried"]),
  priority: row("priority", ["urgent", "emergency"])
};
const ABOUT_ME_MODULE = "/src/client/features/about-me/AboutMeState.ts";

const PLAIN_TEXT = "I want to go for a walk with Sam.";
const QUESTION_TEXT = "Sam, can we go for a walk?";
const SAD_TEXT = "I'm feeling sad. Sam, can we go for a walk, please?";

const I: Word = ["persons", "I, me"];
const WANT: Word = ["to_be", "want"];
const LIKE: Word = ["say_speak", "like"];
const WALK: Word = ["say_speak", "walk"];
const BROTHER: Word = ["persons", "brother"];
const MILK: Word = ["drink", "milk"];
const MUSIC: Word = ["bliss_symbol", "music"];

/** The story's message: I want walk brother. */
const STORY: Word[] = [I, WANT, WALK, BROTHER];

export const code = "U5";
export const style = "drawn";

/** The message area's HTML, to check that choosing a style leaves the message alone. */
const messageHtml = (page: Page): Promise<string> => page.locator(MESSAGE).innerHTML();

/** Click an attribute with a box, and throw if that changed the message. */
async function chooseStyle (page: Page, name: string): Promise<void> {
  const before = await messageHtml(page);
  await click(page, attribute(name), { box: true });
  if (await messageHtml(page) !== before) {
    throw new Error(`Choosing ${name} changed the message`);
  }
}

/**
 * Before the video: save the About Me fact the sentences use, and say a few messages so the suggestion row is filled.
 * None of them is the story's message, so Make Sentences recalls nothing.
 */
export async function setup (page: Page): Promise<void> {
  // The module path is passed in, not written in `import()`, so TypeScript does not try to resolve it.
  await page.evaluate(async (url) => {
    const aboutMe = await import(url) as { addFact: (category: string, text: string) => Promise<void> };
    await aboutMe.addFact("Family", "has a brother named Sam");
  }, ABOUT_ME_MODULE);
  await sayMessages(page, [[I, WANT, MILK], [I, LIKE, MUSIC], [I, WANT, WALK], [I, LIKE, MILK]]);
}

export const steps: Step[] = [
  // 1. Why Msg Style. The title card hides building the message.
  {
    id: "title",
    chapter: "Msg Style",
    title: "Msg Style: an AI feature, desktop version only",
    action: (page) => buildMessage(page, STORY)
  },
  { id: "story", highlight: MESSAGE },
  { id: "make", action: (page) => click(page, MAKE) },
  {
    id: "tells",
    action: async (page) => {
      await page.locator(sentence(PLAIN_TEXT)).waitFor();
      const first = await page.locator(`${LAYER} .sentenceChoice`).first().getAttribute("data-sentence");
      if (first?.endsWith("?")) {
        throw new Error("With no style, the first sentence is a question");
      }
    },
    highlight: sentence(PLAIN_TEXT)
  },
  { id: "button", highlight: MSG_STYLE },

  // 2. Choose a style
  { id: "open-style", chapter: "Choose a style", action: (page) => click(page, MSG_STYLE) },
  { id: "purpose", highlight: Object.values(ROWS).join(", ") },
  { id: "intent", highlight: ROWS.intent },
  { id: "tone", highlight: ROWS.tone },
  { id: "feeling", highlight: ROWS.feeling },
  { id: "priority", highlight: ROWS.priority },
  { id: "not-words", highlight: attribute("happy") },
  { id: "question", action: (page) => chooseStyle(page, "question") },
  { id: "chip", action: (page) => arrow(page, CHIP) },
  {
    id: "remake",
    action: (page) => click(page, MAKE),
    highlight: sentence(QUESTION_TEXT)
  },
  { id: "say", action: (page) => clickAndHear(page, sentence(QUESTION_TEXT)) },
  { id: "not-spoken", action: (page) => arrow(page, CHIP) },

  // 3. Mix styles. The title card hides Done and building the message again.
  {
    id: "week",
    chapter: "Mix styles",
    title: true,
    action: async (page) => {
      await page.waitForTimeout(500);  // Let the card fade in (400 ms) first, so the screen clearing is not seen.
      await page.locator(DONE).click();
      await buildMessage(page, STORY);
    }
  },
  { id: "sad-story", highlight: MESSAGE },
  { id: "open", action: (page) => click(page, MSG_STYLE) },
  { id: "mistake", action: (page) => chooseStyle(page, "angry") },
  { id: "unmistake", action: (page) => chooseStyle(page, "angry") },
  {
    id: "sad",
    action: async (page) => {
      await chooseStyle(page, "sad");
      await chooseStyle(page, "request");
    }
  },
  { id: "back2", highlight: CHIP },
  { id: "chip-off", action: (page) => arrow(page, `${CHIP}[aria-label$="sad"]`) },
  {
    id: "make2",
    action: async (page) => {
      await click(page, MAKE);
      await page.locator(sentence(SAD_TEXT)).waitFor();
      await arrow(page, sentence(QUESTION_TEXT));
    }
  },
  { id: "new", highlight: sentence(SAD_TEXT) },
  { id: "say2", action: (page) => clickAndHear(page, sentence(SAD_TEXT)) },
  { id: "suggest", highlight: SUGGESTIONS },

  // 4. Done
  { id: "stays", chapter: "Done", highlight: CHIP },
  {
    id: "done",
    action: async (page) => {
      await click(page, DONE);
      if (await page.locator(CHIP).count() > 0) {
        throw new Error("A style chip is still shown after Done");
      }
    },
    highlight: MESSAGE
  },

  // 5. Recap
  { id: "recap", chapter: "Recap", highlight: MSG_STYLE },
  { id: "credits", credits: true }
];
