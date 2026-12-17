/**
 * Installing the Desktop Version: for support people. Web pages are captured PNGs, the Mac and Windows screens are
 * drawn slides that mark what to press, and the app's own parts are recorded live.
 */
import { createServer, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import type { BrowserContext, Page } from "playwright";
import type { Step } from "../../record.ts";
import { arrow, click, highlight } from "../../lib/Highlight.ts";

const MAKE_SENTENCE = "#command-make-sentence";
const PREDICTIONS = "#predicted-words";
const SETTINGS = ".symbolEntryToolbar > button:nth-of-type(2)";
const SETTINGS_DIALOG = "#adjustSettingsDialog";
const ERASE = ".eraseAllDataTrigger";
const SETUP_DIALOG = "#firstRunSetupDialog";
const OLLAMA_TAGS = "http://127.0.0.1:11434/api/tags";
const OLLAMA_PULL = "http://127.0.0.1:11434/api/pull";
const CORS = { "Access-Control-Allow-Origin": "*" };
const DOWNLOAD = `${SETUP_DIALOG} .firstRunSetupDownload`;
const PROGRESS = `${SETUP_DIALOG} .firstRunSetupProgress`;
// With Ollama off, the choices are the Install Ollama link, then Try again, then Continue without AI features.
const TRY_AGAIN = `${SETUP_DIALOG} .firstRunSetupChoices > button:first-of-type`;
const CONTINUE = `${SETUP_DIALOG} .firstRunSetupChoices > button:last-of-type`;
const FIRST_WORD = `${PREDICTIONS} button`;
// A download as Ollama streams it: 20 steps a quarter second apart, so the bar fills in 5 seconds.
const PULL_TOTAL = 8_000_000_000;
const PULL_STEPS = 20;
const PULL_STEP_MS = 250;
// The first words the suggestion row offers, most used first, and the label each shows. As in scripts/layout/.
const OPENERS: [word: string, label: string][] = [
  ["see", "see, look"], ["sandwich", "sandwich"], ["dessert", "dessert"], ["angry", "angry"], ["hungry", "hungry"]
];
const MODULES = {
  gloss: "/src/client/utils/GlossLookupUtils.ts",
  log: "/src/client/core/MessageLog.ts"
};

export const code = "S1";
export const style = "drawn";
// Waits below are where the narration names the next thing, measured from the step's start.

/** How Ollama answers: as normal, with no models (the setup dialog offers the download), or not at all. */
type Ollama = "ready" | "noModel" | "off";
let ollama: Ollama = "ready";
// Set once the download has streamed to 100%. Ends it, and the app then reloads itself.
let finishPull: (() => void) | undefined;

/** Stream download progress as Ollama does, then hold the last line until `finishPull` is called. */
function streamPull (response: ServerResponse): void {
  response.writeHead(200, { ...CORS, "Content-Type": "application/x-ndjson", Connection: "close" });
  let step = 0;
  const timer = setInterval(() => {
    step++;
    const completed = PULL_TOTAL * step / PULL_STEPS;
    response.write(`${JSON.stringify({ status: "pulling", digest: "sha256:video", total: PULL_TOTAL, completed })}\n`);
    if (step === PULL_STEPS) {
      clearInterval(timer);
      finishPull = () => response.end(`${JSON.stringify({ status: "success" })}\n`);
    }
  }, PULL_STEP_MS);
}

/** Answer `/api/tags` by the `ollama` state, and stream `/api/pull` from a local server. Added after the stubs, so
 * asked first. */
export async function prepare (context: BrowserContext): Promise<void> {
  const server = createServer((_, response) => streamPull(response));
  server.unref();  // So it does not keep the recording running.
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const pullUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/pull`;

  await context.route(OLLAMA_TAGS, async (route) => {
    if (ollama === "ready" || route.request().method() === "OPTIONS") {
      await route.fallback();
    } else if (ollama === "off") {
      await route.abort("connectionrefused");
    } else {
      await route.fulfill({ headers: CORS, json: { models: [] } });
    }
  });
  await context.route(OLLAMA_PULL, async (route) => {
    if (route.request().method() === "OPTIONS") {
      await route.fallback();
      return;
    }
    // Sent on, not fulfilled, so the progress streams in line by line.
    await route.continue({ url: pullUrl });
  });
}

/** Save messages that open with `OPENERS` so the suggestion row is filled, then reload. As in scripts/layout/. */
export async function setup (page: Page): Promise<void> {
  await page.evaluate(async ({ openers, urls }) => {
    type Payload = Record<string, unknown> & { label: string };
    const { resolveWordPayload } = await import(urls.gloss) as {
      resolveWordPayload: (word: string, history: Map<string, Payload>, language: string) => { payload?: Payload }
    };
    const { saveMessageRecord } = await import(urls.log) as { saveMessageRecord: (payloads: Payload[]) => void };
    for (let count = openers.length; count > 0; count--) {
      for (const [word, label] of openers.slice(0, count)) {
        const { payload } = resolveWordPayload(word, new Map(), "en");
        if (!payload) {
          throw new Error(`No Bliss symbol for "${word}"`);
        }
        saveMessageRecord([{ ...payload, label }]);
      }
    }
  }, { openers: OPENERS, urls: MODULES });
  // Saving to storage is not awaited by the app; give it time before the reload reads it back.
  await page.waitForTimeout(500);
  await page.reload();
  await page.locator(".screenPalette").waitFor();
}

/** Set how Ollama answers, and reload. Use only under a card, so the reload is not seen. */
async function reload (page: Page, state: Ollama): Promise<void> {
  ollama = state;
  await page.reload();
  await page.locator(".screenPalette").waitFor();
  if (state !== "ready") {
    await page.waitForFunction(() => document.querySelector<HTMLDialogElement>("#firstRunSetupDialog")?.open === true);
    // The dialog opens above the card; theme.css hides it until then. Show the card again, so it is on top.
    await page.evaluate(() => {
      const card = document.getElementById("videoTitle")!;
      card.hidePopover();
      card.showPopover();
    });
  }
}

/** Hide the drawn pointer, which otherwise stays where it last clicked. The next click glides it in again. */
async function hidePointer (page: Page): Promise<void> {
  await page.evaluate(() => { document.getElementById("videoPointer")!.style.display = "none"; });
}

export const steps: Step[] = [
  { id: "title", chapter: "Two versions", title: true },
  { id: "public-site", slide: "slides/public-site.html" },
  {
    id: "desktop",
    // "Its AI runs on this computer".
    action: async (page) => {
      await page.waitForTimeout(3900);
      await arrow(page, PREDICTIONS, "Word suggestions");
      await page.waitForTimeout(1500);
      await arrow(page, MAKE_SENTENCE, "Sentence suggestions");
    }
  },
  { id: "requirements", chapter: "Before you start", slide: "slides/requirements.html" },
  { id: "response-time", slide: "slides/response-time.html" },
  { id: "ollama-download", chapter: "Install Ollama", slide: "slides/ollama-download.html" },
  { id: "ollama-running", slide: "slides/mac-ollama-running.html" },
  { id: "download", chapter: "Download Adaptive Palette", slide: "slides/release.html" },
  // The same page with no marks: the zips were boxed in the step before.
  { id: "own-version", slide: "slides/release-plain.html" },
  { id: "mac-title", chapter: "On a Mac", title: "Installing on a Mac" },
  { id: "mac-drag", slide: "slides/mac-drag.html" },
  { id: "mac-warning", slide: "slides/mac-warning.html" },
  { id: "mac-apple-menu", slide: "slides/mac-apple-menu.html" },
  { id: "mac-privacy", slide: "slides/mac-privacy.html" },
  { id: "mac-open-anyway", slide: "slides/mac-open-anyway.html" },
  { id: "mac-password", slide: "slides/mac-password.html" },
  { id: "win-title", chapter: "On Windows", title: "Installing on Windows" },
  { id: "win-drag", slide: "slides/win-drag.html" },
  { id: "win-app-file", slide: "slides/win-app-file.html" },
  { id: "win-protected", slide: "slides/win-protected.html" },
  // Under the slide, start the app again as on a first run: Ollama has no model, so the setup dialog shows.
  { id: "win-run-anyway", slide: "slides/win-run-anyway.html", action: (page) => reload(page, "noModel") },
  { id: "start", chapter: "Start the app", banner: "Your browser opens at localhost:3210" },
  {
    id: "setup-dialog",
    // In an action, so the box is drawn after the banner is gone and the app is full size.
    action: async (page) => {
      await highlight(page, SETUP_DIALOG);
      await page.waitForTimeout(8850);  // "Choose Download"
      await click(page, DOWNLOAD, { box: true });
      await hidePointer(page);  // So it does not cover the progress bar.
    }
  },
  { id: "setup-progress", highlight: PROGRESS },
  {
    id: "setup-no-ollama",
    chapter: "If Ollama is not running",
    slide: "slides/no-ollama.html",
    // Under the card: finish the download (the app reloads itself, now with the model), then turn Ollama off.
    action: async (page) => {
      if (!finishPull) {
        throw new Error("The download has not finished streaming");
      }
      ollama = "ready";
      const reloaded = page.waitForEvent("load");
      finishPull();
      await reloaded;
      await page.locator(".screenPalette").waitFor();
      await reload(page, "off");
    }
  },
  {
    id: "setup-try-again",
    // Ollama answers again, so Try again finds the model and the app reloads with the AI on. Hold on it.
    action: async (page) => {
      ollama = "ready";
      await click(page, TRY_AGAIN, { box: true });
      await page.locator(MAKE_SENTENCE).waitFor();
      await hidePointer(page);
      await page.waitForTimeout(2000);
    }
  },
  // Under the card, Ollama is off again, so the dialog is back when it fades.
  {
    id: "ai-off-title",
    chapter: "When the AI is off",
    title: "When the AI is off",
    action: (page) => reload(page, "off")
  },
  {
    id: "setup-continue",
    // Boxed before the pointer moves, not by the click: a box kept through the click would sit over the palette
    // once the dialog closes.
    action: async (page) => {
      await highlight(page, CONTINUE);
      await page.waitForTimeout(1000);
      await click(page, CONTINUE);
    }
  },
  {
    id: "ai-off",
    // With no model, the palette leaves out the Make Sentences button; the word suggestions still work.
    action: async (page) => {
      await page.waitForTimeout(4200);  // "Word suggestions"
      await arrow(page, PREDICTIONS);
      await click(page, FIRST_WORD);
    }
  },
  { id: "ai-on", title: "Start Ollama, then start the app again" },
  // Under the card, back to the app with the AI on.
  {
    id: "keeps-running",
    chapter: "Stopping the app",
    title: "Closing the tab does not stop the app",
    action: (page) => reload(page, "ready")
  },
  { id: "stop-windows", slide: "slides/win-console.html" },
  { id: "stop-mac", slide: "slides/stop-mac.html" },
  {
    id: "erase",
    // Drawn by the runner after the action, so it stays to the end of the step.
    highlight: ERASE,
    action: async (page) => {
      await click(page, SETTINGS);
      await page.locator(SETTINGS_DIALOG).locator(ERASE).scrollIntoViewIfNeeded();
    }
  },
  { id: "credits", credits: true }
];
