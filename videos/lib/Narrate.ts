/**
 * Text to speech. The only place that calls a speech engine, so changing the voice or the engine
 * changes this file (and `edgeTts.py`) only.
 */
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

/** Where the Python environment for edge-tts is installed (see the README). */
const TTS_DIR = path.join(homedir(), ".cache", "adaptive-palette-tts");
const PYTHON = path.join(TTS_DIR, "venv", "bin", "python");
const SCRIPT = path.join(import.meta.dirname, "edgeTts.py");

/**
 * The Edge voices for each narration language: `voice` for the narrator, `appVoice` for what the app says, so the
 * two are told apart. A fixed voice keeps recordings the same. List the voices with
 * `edge-tts --list-voices`. `sayAs` respells words the voice says wrong. Only the speech changes: captions keep
 * the written word.
 */
export const VOICES: Record<string, { voice: string, appVoice: string, sayAs?: Record<string, string> }> = {
  en: {
    voice: "en-US-JennyNeural",
    appVoice: "en-US-AndrewNeural",
    sayAs: { OCAD: "Oh-cad", "Msg Style button": "M S G Style button", "Msg Style": "Message Style", "13.5": "thirteen point five", "adaptive-palette.pages.dev": "adaptive palette dot pages dot dev" }
  }
};
/** A little slower than the voice's normal pace, so the narration is easy to follow. */
const RATE = "-5%";
/** Seconds of silence after a sentence, so ideas stay apart. */
const SENTENCE_PAUSE = "1.2";

/**
 * Speak `text` into an audio file.
 * @param text - What to say.
 * @param lang - The narration language; must have a voice in `VOICES`.
 * @param outFile - Where to write the clip; a `.wav` path.
 * @param speaker - "app" for the app's voice, otherwise the narrator.
 * @returns The clip's length in seconds.
 */
export async function narrate (
  text: string, lang: string, outFile: string, speaker: "narrator" | "app" = "narrator"
): Promise<number> {
  const voice = VOICES[lang];
  if (!voice) {
    throw new Error(`No voice for language "${lang}". Add one to VOICES in videos/lib/Narrate.ts.`);
  }
  if (!existsSync(PYTHON)) {
    throw new Error(`edge-tts is not installed in ${TTS_DIR}. See "Requirements" in videos/README.md.`);
  }
  const spoken = Object.entries(voice.sayAs ?? {})
    .reduce((said, [word, respelt]) => said.replaceAll(word, respelt), text);
  await run(PYTHON, ["-I", SCRIPT, speaker === "app" ? voice.appVoice : voice.voice, RATE, SENTENCE_PAUSE, outFile, spoken]);
  const { stdout } = await run("ffprobe", [
    "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", outFile
  ]);
  return Number(stdout.trim());
}
