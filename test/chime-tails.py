"""Check the shipped chimes for clicks, including where one note ends
under another. Run with python3 test/chime-tails.py."""

import struct
import wave
from pathlib import Path

sounds = Path(__file__).resolve().parents[1] / "sounds"
for name in ("vibraphone", "kalimba", "herald", "tine", "fairy", "mission"):
    with wave.open(str(sounds / f"{name}.wav")) as audio:
        assert audio.getparams()[:3] == (1, 2, 48000)
        # Past the bright attacks, before the first bell cuts out at 0.9s.
        audio.setpos(int(0.8 * audio.getframerate()))
        samples = [s for s, in struct.iter_unpack("<h", audio.readframes(audio.getnframes()))]
    assert samples[-1] == 0, f"{name} doesn't end at silence"
    # Repeated half-differences filter out the ringing notes but keep
    # sharp steps. In 16-bit sample units the clean tails peak below 2,
    # the old clicks at 7 to 161 (including three in the vibraphone).
    for _ in range(8):
        samples = [(a - b) / 2 for a, b in zip(samples, samples[1:])]
    peak = max(map(abs, samples))
    assert peak < 4, f"{name} has a click in its tail (peak {peak:.2f})"
    print(f"ok  {name} (peak {peak:.2f})")
