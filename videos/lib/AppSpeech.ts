/**
 * Lets the viewer hear what the app says. The page's `speechSynthesis` is replaced so nothing plays and each text is
 * kept. `clickAndHear` voices the newest one with the app voice and keeps the clip; the runner mixes the clips in.
 * Only `clickAndHear` voices speech, so a plain click on Speak stays silent.
 */
import path from "node:path";
import type { BrowserContext, Page } from "playwright";
import { click } from "./Highlight.ts";
import { narrate } from "./Narrate.ts";

/** A clip of the app speaking, `start` seconds from the video's start. */
export interface AppClip { clip: string; start: number; duration: number; text: string }

/** What the page said, with the clock time it said it. */
type Said = { text: string; time: number }[];

let session: { workDir: string; lang: string; t0: number; clips: AppClip[]; narrationEnd: number } | undefined;

/** Replace speech in every page of `context`, keeping what is said in `window.videoSpeech`. */
export async function installAppSpeech (context: BrowserContext): Promise<void> {
  await context.addInitScript(() => {
    const said: Said = [];
    (window as unknown as { videoSpeech: Said }).videoSpeech = said;
    speechSynthesis.speak = (utterance: SpeechSynthesisUtterance) => {
      said.push({ text: utterance.text, time: Date.now() });
    };
    speechSynthesis.cancel = () => {};
  });
}

/** Start keeping clips for a recording whose timeline starts at the clock time `t0`. */
export function startAppSpeech (workDir: string, lang: string, t0: number): void {
  session = { workDir, lang, t0, clips: [], narrationEnd: 0 };
}

/** Note when the current step's narration ends, in seconds from `t0`, so the app does not talk over it. */
export function setNarrationEnd (seconds: number): void {
  if (session) {
    session.narrationEnd = seconds;
  }
}

/** The clips kept since `startAppSpeech`. */
export function appSpeechClips (): AppClip[] {
  return session?.clips ?? [];
}

/**
 * Wait for the step's narration to end, click `selector` as `click()` does, then voice what the app said with the app voice, timed from the click, and wait
 * until it has been said. Fails the recording when the click said nothing.
 */
export async function clickAndHear (page: Page, selector: string): Promise<void> {
  if (!session) {
    throw new Error("clickAndHear needs startAppSpeech first");
  }
  const said = (): Promise<Said> => page.evaluate(() => (window as unknown as { videoSpeech: Said }).videoSpeech);
  const { t0 } = session;
  const elapsed = (): number => (Date.now() - t0) / 1000;
  await page.waitForTimeout(Math.max(0, session.narrationEnd - elapsed()) * 1000);
  const before = (await said()).length;
  await click(page, selector);
  const latest = (await said()).slice(before).at(-1);
  if (!latest) {
    throw new Error(`Clicking ${selector} said nothing`);
  }
  const clip = path.join(session.workDir, `app-${session.clips.length}.wav`);
  const duration = await narrate(latest.text, session.lang, clip, "app");
  const start = (latest.time - session.t0) / 1000;
  session.clips.push({ clip, start, duration, text: latest.text });
  await page.waitForTimeout(Math.max(0, start + duration - elapsed()) * 1000);
}
