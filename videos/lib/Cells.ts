/**
 * Finds and clicks cells of the standard chart, for scripts that build messages.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Page } from "playwright";

const PALETTES = path.resolve(import.meta.dirname, "../../public/palette-sets/standardBlissChart/palettes");
const HOME = "#command-go-to-root";
const SPEAK = "#action-speak";
const DELETE_ALL = "#command-clear-encoding";

/** A word on the standard chart: the folder it is in, and its English label. */
export type Word = [folder: string, label: string];

/** The home folder cell that opens `folder`. */
export function folderCell (folder: string): string {
  return `[data-branchto="${folder}"]`;
}

/** The cell labelled `label` in the palette `folder`, by its id in the palette file. */
export function wordCell ([folder, label]: Word): string {
  const palette = JSON.parse(readFileSync(path.join(PALETTES, `${folder}.json`), "utf8")) as {
    cells: Record<string, { options?: { label?: { en?: string } } }>
  };
  const id = Object.keys(palette.cells).find((key) => palette.cells[key].options?.label?.en === label);
  if (!id) {
    throw new Error(`No "${label}" in ${folder}.json`);
  }
  return `[id="${id}"]`;
}

/** Click `selector` at once, with no pointer, unless it is disabled, as Home is on the home page. */
async function quickClick (page: Page, selector: string): Promise<void> {
  const cell = page.locator(selector).first();
  if (await cell.isEnabled()) {
    await cell.click();
  }
}

/** Add `message` to the current one with quick clicks, from Home each time, and end on Home. Use only where it is not seen. */
export async function buildMessage (page: Page, message: Word[]): Promise<void> {
  for (const word of message) {
    await quickClick(page, HOME);
    await quickClick(page, folderCell(word[0]));
    await quickClick(page, wordCell(word));
  }
  await quickClick(page, HOME);
}

/**
 * Say each message by clicking its cells and Speak, so the saved messages are the ones a user's clicks make. Ends on
 * the home page with an empty message. Never give the same message twice in a row: the app skips a repeat.
 */
export async function sayMessages (page: Page, messages: Word[][]): Promise<void> {
  for (const message of messages) {
    await quickClick(page, DELETE_ALL);
    await buildMessage(page, message);
    await quickClick(page, SPEAK);
  }
  await quickClick(page, DELETE_ALL);
  await quickClick(page, HOME);
  // Saving is not awaited by the app; give it time to finish.
  await page.waitForTimeout(500);
}
