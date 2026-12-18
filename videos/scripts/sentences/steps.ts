/**
 * Make Sentences, told as one story: you want to go for a walk with your brother Sam. Speak says the key words; Make
 * Sentences says them as a full sentence. The app's speech is heard in a second voice through `clickAndHear`.
 */
import type { Page } from "playwright";
import type { Step } from "../../record.ts";
import { clickAndHear } from "../../lib/AppSpeech.ts";
import { type Word, buildMessage, folderCell, sayMessages, wordCell } from "../../lib/Cells.ts";
import { arrow, click, highlight } from "../../lib/Highlight.ts";

const MESSAGE = "#content-encoding-area";
const SPEAK = "#action-speak";
const MAKE = "#command-make-sentence";
const DELETE = "#command-del-last-encoding";
const LAYER = "#sentence-choices";
const STATUS = `${LAYER} .statusMessage`;
const sentence = (text: string): string => `${LAYER} .sentenceChoice[data-sentence="${text}"]`;
const FIRST_TEXT = "I want to go for a walk with Sam.";
const SECOND_TEXT = "Can Sam and I go for a walk?";
const TYPED_TEXT = "Sam, can we walk to the park?";
const FIRST = sentence(FIRST_TEXT);
const TODAY_TEXT = "I want to go for a walk with Sam today.";
const TYPE_BOX = `${LAYER} .sentenceTypeYourOwn input`;
const TYPED_SPEAK = `${LAYER} .sentenceTypeYourOwn button[type="submit"]`;
const EDIT = `${LAYER} .sentenceEditMessage`;
const DONE = `${LAYER} .sentenceDone`;
const DIALOG = "#discardEditDialog";
const CHANGE_ANYWAY = `${DIALOG} .dialogFooter button:nth-of-type(1)`;
const KEEP = `${DIALOG} .dialogFooter button:nth-of-type(2)`;
const ABOUT_ME_MODULE = "/src/client/features/about-me/AboutMeState.ts";

const I: Word = ["persons", "I, me"];
const WANT: Word = ["to_be", "want"];
const LIKE: Word = ["say_speak", "like"];
const WALK: Word = ["say_speak", "walk"];
const BROTHER: Word = ["persons", "brother"];
const MILK: Word = ["drink", "milk"];
const MUSIC: Word = ["bliss_symbol", "music"];
const TODAY: Word = ["day_night", "today"];

/** The story's message: I want walk brother. */
const STORY: Word[] = [I, WANT, WALK, BROTHER];

export const code = "U4";
export const style = "drawn";

/**
 * Before the video: save the About Me fact the sentences use, and say a few messages so the suggestion row is filled.
 * None of them is the story's message, so the first Make Sentences recalls nothing.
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
  // 1. Make Sentences. The title card hides building the message.
  {
    id: "title",
    chapter: "Make Sentences",
    title: "Make Sentences: an AI feature, desktop version only",
    action: (page) => buildMessage(page, STORY)
  },
  { id: "story", highlight: MESSAGE },
  { id: "speak", action: (page) => clickAndHear(page, SPEAK) },
  { id: "why", highlight: MAKE },

  // 2. Make sentences
  { id: "make", chapter: "Make sentences", action: (page) => click(page, MAKE) },
  {
    id: "wait",
    action: (page) => page.locator(STATUS, { hasText: "Making sentences" }).waitFor(),
    highlight: STATUS
  },
  { id: "first", action: (page) => page.locator(FIRST).waitFor(), highlight: FIRST },
  { id: "second", highlight: sentence(SECOND_TEXT) },
  { id: "bliss", highlight: `${FIRST} .blissSentence` },
  { id: "ai-mark", action: (page) => arrow(page, `${FIRST} .aiBadge`) },
  { id: "sam", highlight: FIRST },

  // 3. Say it
  { id: "choose", chapter: "Say it", action: (page) => clickAndHear(page, FIRST) },
  { id: "stay", highlight: LAYER },

  // 4. None fit?
  { id: "none-fit", chapter: "None fit?", highlight: TYPE_BOX },
  {
    id: "type",
    action: async (page) => {
      await click(page, TYPE_BOX);
      await page.locator(TYPE_BOX).pressSequentially(TYPED_TEXT, { delay: 90 });
      await clickAndHear(page, TYPED_SPEAK);
    }
  },

  // 5. Changing your message
  {
    id: "delete",
    chapter: "Changing your message",
    action: (page) => click(page, DELETE),
    highlight: DIALOG
  },
  {
    id: "keep",
    action: async (page) => {
      await highlight(page, CHANGE_ANYWAY);
      await page.waitForTimeout(2500);  // "Keep sentences leaves everything as it was."
      await click(page, KEEP, { box: true });
    }
  },
  { id: "edit", action: (page) => click(page, EDIT) },
  {
    id: "today",
    action: async (page) => {
      await click(page, folderCell(TODAY[0]));
      await click(page, wordCell(TODAY));
    },
    highlight: MESSAGE
  },
  {
    // A different message from the story's, so "It remembers" still recalls the typed sentence.
    id: "remake",
    action: async (page) => {
      await click(page, MAKE);
      await page.locator(sentence(TODAY_TEXT)).waitFor();
    },
    highlight: sentence(TODAY_TEXT)
  },
  { id: "say-new", action: (page) => clickAndHear(page, sentence(TODAY_TEXT)) },

  // 6. Done
  { id: "done", chapter: "Done", action: (page) => click(page, DONE) },

  // 7. It remembers. The title card hides building the same message again.
  {
    id: "next-day",
    chapter: "It remembers",
    title: true,
    action: (page) => buildMessage(page, STORY)
  },
  {
    // The log keeps one sentence per message, the last one said: the typed one, not FIRST_TEXT.
    id: "recall",
    action: async (page) => {
      await click(page, MAKE);
      const recalled = page.locator(sentence(TYPED_TEXT));
      await recalled.waitFor();
      if (await recalled.locator(".aiBadge").count() > 0) {
        throw new Error("The recalled sentence has an AI mark");
      }
      await highlight(page, sentence(TYPED_TEXT));
    }
  },
  {
    // Two sentences are asked for, so the model's first fills the one slot left, with an AI mark.
    id: "more",
    action: (page) => page.locator(`${FIRST}.aiSuggestion`).waitFor(),
    highlight: FIRST
  },

  // 8. Recap
  { id: "recap", chapter: "Recap", highlight: MAKE },
  { id: "credits", credits: true }
];
