"""
Speak text into a .wav file with an Edge voice, through edge-tts. Called by Narrate.ts.

Usage: python edgeTts.py <voice> <rate> <phrase pause> <sentence pause> <out.wav> <text>

Each phrase is spoken on its own, trimmed of the silence edge-tts puts around it, and joined to the next
with silence: <phrase pause> seconds after a comma or colon, <sentence pause> seconds after a sentence.
"""
import asyncio
import io
import re
import sys

import edge_tts
import numpy as np
import soundfile as sf

voice, rate, phrase_pause, sentence_pause, out_file, text = sys.argv[1:]

# Quieter than this counts as silence when trimming a phrase's ends.
SILENCE = 0.01


async def speak(phrase):
    """Return one phrase as mono samples with its silent ends trimmed, and the sample rate."""
    mp3 = io.BytesIO()
    async for chunk in edge_tts.Communicate(phrase, voice, rate=rate).stream():
        if chunk["type"] == "audio":
            mp3.write(chunk["data"])
    mp3.seek(0)
    samples, sample_rate = sf.read(mp3, dtype="float32")
    if samples.ndim > 1:
        samples = samples.mean(axis=1)
    loud = np.nonzero(np.abs(samples) > SILENCE)[0]
    if loud.size:
        samples = samples[loud[0]:loud[-1] + 1]
    return samples, sample_rate


async def main():
    parts = []
    sample_rate = 24000
    for s, sentence in enumerate(re.split(r"(?<=[.!?])\s+", text.strip())):
        if s:
            parts.append(np.zeros(int(sample_rate * float(sentence_pause)), np.float32))
        for p, phrase in enumerate(re.split(r"(?<=[,:])\s+", sentence)):
            if p:
                parts.append(np.zeros(int(sample_rate * float(phrase_pause)), np.float32))
            samples, sample_rate = await speak(phrase)
            parts.append(samples)
    sf.write(out_file, np.concatenate(parts), sample_rate)


asyncio.run(main())
