/**
 * About Me, told as one story: Make Sentences says "my brother" until About Me tells it about Sam. Then Suggest
 * updates learns from your messages. You accept what's true and reject a wrong guess, and later add it back. A helper
 * reads and types; you decide.
 */
import type { Page } from "playwright";
import type { Step } from "../../record.ts";
import { type Word, buildMessage, sayMessages } from "../../lib/Cells.ts";
import { arrow, click, highlight } from "../../lib/Highlight.ts";

const MESSAGE = "#content-encoding-area";
const MAKE = "#command-make-sentence";
const LAYER = "#sentence-choices";
const sentence = (text: string): string => `${LAYER} .sentenceChoice[data-sentence="${text}"]`;
const GENERIC_TEXT = "I want to go for a walk with my brother.";
const SAM_TEXT = "I want to go for a walk with Sam.";

const DIALOG = "#aboutMeDialog";
const ABOUT_ME = "#about-me-button";
const CATEGORY = `${DIALOG} #about-me-add-category`;
const NOTE_TEXT = `${DIALOG} #about-me-add-text`;
const ADD_NOTE = `${DIALOG} .aboutMeAddNote`;
const NOTES = `${DIALOG} section[aria-labelledby="about-me-notes-heading"]`;
const LEARNT = `${DIALOG} section[aria-labelledby="about-me-learnt-heading"]`;
const DISMISSED = `${DIALOG} section[aria-labelledby="about-me-dismissed-heading"]`;
const SUGGEST = `${DIALOG} .aboutMeSuggest`;
const STATUS = `${LEARNT} .statusMessage`;
const SUGGESTIONS = `${DIALOG} .aboutMeSuggestions`;
const CLOSE = `${DIALOG} .dialogFooter button`;
const SAM_FACT = "has a brother named Sam";
const MUSIC = "likes music";
const PET = "has a pet";
const button = (name: string, fact: string): string => `${DIALOG} button[aria-label="${name}: ${fact}"]`;
const card = (name: string, fact: string): string =>
  `${DIALOG} .aboutMeCard:has(button[aria-label="${name}: ${fact}"])`;

const I: Word = ["persons", "I, me"];
const WANT: Word = ["to_be", "want"];
const LIKE: Word = ["say_speak", "like"];
const WALK: Word = ["say_speak", "walk"];
const BROTHER: Word = ["persons", "brother"];
const MILK: Word = ["drink", "milk"];
const MUSIC_WORD: Word = ["bliss_symbol", "music"];
const ANIMAL: Word = ["environment", "animal"];

/** The story's message: I want walk brother. */
const STORY: Word[] = [I, WANT, WALK, BROTHER];

export const code = "U8";
export const style = "drawn";

/**
 * Before the video: say the messages Suggest updates learns from. "I like music" often, and "I want animal" once.
 * None is the story's message, so the first Make Sentences recalls nothing. About Me starts empty.
 */
export async function setup (page: Page): Promise<void> {
  await sayMessages(page, [
    [I, LIKE, MUSIC_WORD], [I, WANT, MILK], [I, LIKE, MUSIC_WORD], [I, WANT, ANIMAL],
    [I, LIKE, MUSIC_WORD], [I, WANT, WALK], [I, LIKE, MILK]
  ]);
}

/** Open About Me with the pointer. */
async function openAboutMe (page: Page): Promise<void> {
  await click(page, ABOUT_ME);
  await page.locator(DIALOG).waitFor();
}

export const steps: Step[] = [
  // 1. Why About Me. The title card hides building the message.
  {
    id: "title",
    chapter: "Why About Me",
    title: "About Me: an AI feature, desktop version only",
    action: (page) => buildMessage(page, STORY)
  },
  { id: "story", highlight: MESSAGE },
  { id: "make", action: (page) => click(page, MAKE) },
  {
    id: "generic",
    action: async (page) => {
      await page.locator(sentence(GENERIC_TEXT)).waitFor();
      if (await page.locator(sentence(SAM_TEXT)).count() > 0) {
        throw new Error("The sentences mention Sam before About Me does");
      }
      await highlight(page, sentence(GENERIC_TEXT));
    }
  },
  { id: "why", highlight: sentence(GENERIC_TEXT) },

  // 2. Tell it about you
  {
    id: "open",
    chapter: "Tell it about you",
    action: async (page) => {
      await arrow(page, ABOUT_ME);
      await page.waitForTimeout(2500);  // "...beside Adjust Settings."
      await openAboutMe(page);
    }
  },
  { id: "helper", highlight: DIALOG },
  {
    // A native dropdown's list is not recorded, so show the options as a list in the page.
    id: "categories",
    action: (page) => page.locator(CATEGORY).evaluate((element) => {
      const select = element as HTMLSelectElement;
      select.size = select.options.length;
    }),
    highlight: CATEGORY
  },
  {
    id: "note",
    action: async (page) => {
      await page.locator(CATEGORY).evaluate((select) => select.removeAttribute("size"));
      await page.selectOption(CATEGORY, "Family");
      await click(page, NOTE_TEXT);
      await page.locator(NOTE_TEXT).pressSequentially(SAM_FACT, { delay: 90 });
    }
  },
  {
    id: "added",
    action: async (page) => {
      await click(page, ADD_NOTE, { box: true });
      await highlight(page, NOTES);
    }
  },
  { id: "close", action: (page) => click(page, CLOSE) },
  {
    id: "remake",
    action: async (page) => {
      await click(page, MAKE);
      await page.locator(sentence(SAM_TEXT)).waitFor();
      await highlight(page, sentence(SAM_TEXT));
    }
  },

  // 3. It learns from your messages
  {
    id: "learn",
    chapter: "It learns from your messages",
    action: async (page) => {
      await openAboutMe(page);
      await click(page, SUGGEST, { box: true });
    }
  },
  { id: "reading", highlight: STATUS },
  {
    id: "two",
    action: (page) => page.locator(button("Accept", PET)).waitFor(),
    highlight: SUGGESTIONS
  },
  { id: "music", highlight: card("Accept", MUSIC) },
  { id: "music-accept", action: (page) => click(page, button("Accept", MUSIC), { box: true }) },
  { id: "learnt", highlight: card("Delete", MUSIC) },
  { id: "pet", highlight: card("Reject", PET) },
  { id: "pet-reject", action: (page) => click(page, button("Reject", PET), { box: true }) },
  { id: "turned-down", highlight: DISMISSED },
  {
    // Closed here, not under the next card: an open dialog draws above a title card.
    id: "control",
    action: async (page) => {
      await highlight(page, LEARNT);
      await page.waitForTimeout(3000);
      await click(page, CLOSE);
    }
  },

  // 4. Changing your mind
  { id: "month", chapter: "Changing your mind", title: true },
  { id: "add-back", action: openAboutMe, highlight: DISMISSED },
  { id: "add-back-choose", action: (page) => click(page, button("Add back", PET), { box: true }) },
  { id: "moved", highlight: card("Delete", PET) },
  {
    id: "delete",
    action: async (page) => {
      await highlight(page, button("Delete", PET));
      await page.waitForTimeout(3000);
      await click(page, CLOSE);
    }
  },

  // 5. Recap. The privacy card is not its own chapter: one line is under YouTube's 10-second minimum.
  { id: "private", chapter: "Recap", title: true },
  { id: "recap", highlight: ABOUT_ME },
  { id: "credits", credits: true }
];
