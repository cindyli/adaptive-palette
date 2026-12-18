/**
 * Compose a New Word, told from the AAC user's side. Part 1: there is no zoo on the chart, so build it from garden and
 * animal, name it, say it and save it to the place folder. Part 2: Combine marker, Split, Space and Comma, building
 * female teacher from woman and teacher.
 */
import type { Page } from "playwright";
import type { Step } from "../../record.ts";
import { clickAndHear } from "../../lib/AppSpeech.ts";
import { type Word, buildMessage, folderCell, sayMessages, wordCell } from "../../lib/Cells.ts";
import { arrow, click, hidePointer } from "../../lib/Highlight.ts";
import { type GoalWord, hideGoal, markGoalDone, showGoal } from "../../lib/Switches.ts";

const MESSAGE = "#content-encoding-area";
const NEW_WORD = `${MESSAGE} .newWord`;
const PARTS = `${NEW_WORD} .blissSymbol:not(.combineMarker)`;
const MARKERS = `${NEW_WORD} .combineMarker`;
const AT_CURSOR = `${MESSAGE} .cursorCaret`;
const HOME = "#command-go-to-root";
const SPEAK = "#action-speak";
const COMPOSE = "#command-new-word";
const SAVE = "#command-save-word";
const DONE = "#command-done-word";
const CANCEL = "#command-cancel-word";
const SPLIT = "#command-split-word";
const COMBINE = "#command-combine-marker";
const SPACE = "#command-word-space";
const COMMA = "#command-comma";
const BACKWARD = "#command-move-caret-backwards";
const DELETE = "#command-del-last-encoding";
const DELETE_ALL = "#command-clear-encoding";
const DIALOG_TITLE = "#nameWordDialog-title";
const NAME_FORM = ".wordNameForm";
const SAVED_CELL = "[id^=\"saved-word-\"]";

/** The name button at `index` from 1: the default name first, then the AI names. */
const nameButton = (index: number): string => `.wordNames button:nth-child(${index})`;

const I: Word = ["persons", "I, me"];
const WANT: Word = ["to_be", "want"];
const LIKE: Word = ["say_speak", "like"];
const SATURDAY: Word = ["day_night", "Saturday"];
const BROTHER: Word = ["persons", "brother"];
const GARDEN: Word = ["place", "garden"];
const ANIMAL: Word = ["environment", "animal"];
const WOMAN: Word = ["man_woman", "woman"];
const TEACHER: Word = ["man_woman", "teacher"];
const MILK: Word = ["drink", "milk"];
const MUSIC: Word = ["bliss_symbol", "music"];

// The message Part 1 builds, as on the goal slide. Zoo is garden and animal.
const GOAL: GoalWord[] = [
  { composition: 2320, label: "Saturday" },
  { composition: 1840, label: "I" },
  { composition: 2705, label: "want" },
  { composition: [344, "/", 122], label: "zoo" },
  { composition: 1344, label: "brother" }
];
const GOAL_ZOO = ".videoGoalWord:nth-child(4)";

export const code = "U7";
export const style = "drawn";

/** Before the video: say a few messages so the suggestion row is filled. None of them is the story's message. */
export async function setup (page: Page): Promise<void> {
  await sayMessages(page, [[I, WANT, MILK], [I, LIKE, MUSIC], [I, LIKE, MILK]]);
}

/** Open `word`'s folder from Home and choose it, with boxes, as a viewer would. */
async function chooseWord (page: Page, word: Word): Promise<void> {
  await click(page, HOME);
  await click(page, folderCell(word[0]), { box: true });
  await click(page, wordCell(word), { box: true });
}

/** Fail the recording unless the new word's parts, commas included, read `labels` in order. */
async function expectParts (page: Page, labels: string[]): Promise<void> {
  const want = labels.join(" | ");
  try {
    await page.waitForFunction(({ selector, wanted }) =>
      [...document.querySelectorAll<HTMLElement>(selector)].map((part) => part.innerText.trim()).join(" | ") === wanted,
    { selector: PARTS, wanted: want }, { timeout: 5000 });
  } catch {
    const shown = await page.locator(PARTS).allInnerTexts();
    throw new Error(`The new word reads "${shown.map((text) => text.trim()).join(" | ")}", not "${want}"`);
  }
}

/** Fail the recording unless the naming dialog's heading is `title`. */
async function expectDialogTitle (page: Page, title: string): Promise<void> {
  const shown = (await page.locator(DIALOG_TITLE).innerText({ timeout: 10000 })).trim();
  if (shown !== title) {
    throw new Error(`The dialog says "${shown}", not "${title}"`);
  }
}

/** Wait for the name button at `index`, and fail unless it says `name`. */
async function expectName (page: Page, index: number, name: string): Promise<void> {
  const text = (await page.locator(nameButton(index)).innerText({ timeout: 10000 })).trim();
  if (!text.includes(name)) {
    throw new Error(`Name ${index} is "${text}", not "${name}"`);
  }
}

/** Fail the recording unless the place folder's last cell is the saved zoo. */
async function expectZooSaved (page: Page): Promise<void> {
  const text = (await page.locator(SAVED_CELL).innerText({ timeout: 5000 })).trim();
  if (text !== "zoo") {
    throw new Error(`The saved cell says "${text}", not "zoo"`);
  }
}

export const steps: Step[] = [
  // 1. The story. The title card hides building the start of the message.
  {
    id: "title",
    chapter: "Your own word",
    title: "Compose a New Word",
    action: (page) => buildMessage(page, [SATURDAY, I, WANT])
  },
  {
    id: "story",
    slide: "goal.html",
    // Fills the slide's symbols too, and draws the strip under the slide, so it is there when the slide fades.
    action: async (page) => {
      await showGoal(page, GOAL);
      for (const index of [0, 1, 2]) {
        await markGoalDone(page, index);
      }
    }
  },
  { id: "no-zoo", highlight: MESSAGE },
  { id: "idea", highlight: GOAL_ZOO },

  // 2. Build zoo.
  {
    id: "compose",
    chapter: "Build it",
    action: async (page) => {
      await click(page, COMPOSE, { box: true });
      // Combine marker takes Compose new word's place under the pointer.
      await hidePointer(page);
      await arrow(page, NEW_WORD);
    }
  },
  { id: "box", highlight: NEW_WORD },
  { id: "swap", highlight: `${DONE}, ${CANCEL}` },
  { id: "cancel", highlight: CANCEL },
  { id: "tools", highlight: `${SPLIT}, ${COMBINE}, ${SPACE}, ${COMMA}` },
  {
    id: "garden",
    action: async (page) => {
      await click(page, folderCell(GARDEN[0]), { box: true });
      await click(page, wordCell(GARDEN), { box: true });
      await expectParts(page, ["garden"]);
    }
  },
  {
    id: "animal",
    action: async (page) => {
      await chooseWord(page, ANIMAL);
      await expectParts(page, ["garden", "animal"]);
    },
    highlight: NEW_WORD
  },

  // 3. Name it. The names stub waits 3 seconds, so the AI names land while the default is read.
  {
    id: "done",
    chapter: "Name it",
    action: async (page) => {
      await click(page, DONE);
      await expectDialogTitle(page, "Name this word");
    },
    highlight: DIALOG_TITLE
  },
  { id: "default", action: (page) => expectName(page, 1, "garden animal"), highlight: nameButton(1) },
  {
    id: "ai-names",
    action: async (page) => {
      await expectName(page, 2, "zoo");
      await expectName(page, 3, "animal park");
      await expectName(page, 4, "wildlife park");
    },
    highlight: `${nameButton(2)}, ${nameButton(3)}, ${nameButton(4)}`
  },
  { id: "type", highlight: NAME_FORM },
  {
    id: "zoo",
    action: async (page) => {
      await click(page, nameButton(2), { box: true });
      await hidePointer(page);
      await markGoalDone(page, 3);
    }
  },

  // 4. Say it.
  { id: "in-message", chapter: "Say it", highlight: AT_CURSOR },
  {
    id: "brother",
    action: async (page) => {
      await chooseWord(page, BROTHER);
      await markGoalDone(page, 4);
    }
  },
  { id: "speak", action: (page) => clickAndHear(page, SPEAK) },

  // 5. Save it to the place folder.
  { id: "save-why", chapter: "Save it", action: hideGoal, highlight: SAVE },
  {
    id: "save-place",
    action: async (page) => {
      await click(page, HOME);
      await click(page, folderCell(GARDEN[0]), { box: true });
    }
  },
  { id: "save-cursor", action: (page) => click(page, BACKWARD), highlight: AT_CURSOR },
  {
    id: "save",
    action: async (page) => {
      await click(page, SAVE);
      await expectZooSaved(page);
    },
    // A box, not an arrow: the cell is in the bottom row, so an arrow from below would be off the screen.
    highlight: SAVED_CELL
  },
  // The reload under the card shows zoo comes back from storage. The message is empty after it.
  {
    id: "next-week",
    title: true,
    action: async (page) => {
      await page.reload();
    }
  },
  {
    id: "reuse",
    action: async (page) => {
      await click(page, folderCell(GARDEN[0]), { box: true });
      await expectZooSaved(page);
      await clickAndHear(page, SAVED_CELL);
    }
  },

  // 6. Part 2: Combine marker, Split, Space and Comma.
  {
    id: "more",
    chapter: "More ways to build",
    title: true,
    action: async (page) => {
      await page.locator(DELETE_ALL).click();
      await page.locator(HOME).click();
    }
  },
  { id: "teacher-story" },
  {
    id: "combine-first",
    action: async (page) => {
      await click(page, COMPOSE, { box: true });
      await click(page, COMBINE, { box: true });
      await arrow(page, MARKERS);
    }
  },
  {
    id: "woman-teacher",
    action: async (page) => {
      await click(page, folderCell(WOMAN[0]), { box: true });
      await click(page, wordCell(WOMAN), { box: true });
      await click(page, wordCell(TEACHER), { box: true });
      await expectParts(page, ["woman", ",", "teacher"]);
    }
  },
  // A step of its own, so the arrow is held while its sentence is read.
  { id: "comma", action: (page) => arrow(page, `${PARTS}:nth-of-type(3)`) },
  {
    id: "split",
    action: async (page) => {
      await click(page, SPLIT, { box: true });
      await expectParts(page, ["woman", ",", "person", ",", "giving", ",", "knowledge"]);
    },
    highlight: NEW_WORD
  },
  {
    id: "backward",
    action: async (page) => {
      for (let press = 0; press < 4; press++) {
        await click(page, BACKWARD);
      }
      const atCursor = (await page.locator(AT_CURSOR).innerText()).trim();
      if (atCursor !== "person") {
        throw new Error(`The cursor is on "${atCursor}", not "person"`);
      }
    },
    highlight: AT_CURSOR
  },
  {
    id: "delete",
    action: async (page) => {
      await click(page, DELETE, { box: true });
      await expectParts(page, ["woman", ",", "giving", ",", "knowledge"]);
    },
    highlight: NEW_WORD
  },
  { id: "combine-off", highlight: COMBINE },
  { id: "space-comma", highlight: `${SPACE}, ${COMMA}` },
  {
    id: "done-teacher",
    action: async (page) => {
      await click(page, DONE);
      await expectDialogTitle(page, "Name this word");
      await expectName(page, 1, "woman giving knowledge");
      // The dialog grows when the AI names come, which would leave a box drawn before them in the wrong place.
      await expectName(page, 2, "female teacher");
    },
    highlight: nameButton(1)
  },
  {
    id: "female",
    action: async (page) => {
      await click(page, nameButton(2), { box: true });
      // The dialog closes, leaving the pointer on a palette cell.
      await hidePointer(page);
    }
  },

  // 7. Recap
  { id: "recap", chapter: "Recap", highlight: `${COMPOSE}, ${SAVE}` },
  { id: "credits", credits: true }
];
