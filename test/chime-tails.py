"""Check the shipped chimes for clicks, including where one note ends
under another. Run with python3 test/chime-tails.py."""

import struct
import wave
from pathlib import Path

sounds = Path(__file__).resolve().parents[1] / "sounds"
for name in ("vibraphone", "kalimba", "herald", "tine", "fairy", "mission"):
    with wave.open(str(sounds / f"{name}.wav")) as audio:
        assert audio.getparams()[:3] == (1, 2, 48000)
        rate = audio.getframerate()
        samples = [s for s, in struct.iter_unpack("<h", audio.readframes(audio.getnframes()))]
    assert samples[-1] == 0, f"{name} doesn't end at silence"
    if name == "mission":
        # Even a click-free chord can ring loudly right up to the fade.
        # Half a second after the last strike, be at least 24 dB down.
        tail = samples[int(0.7 * rate):]
        assert max(map(abs, tail), default=0) * 16 < max(map(abs, samples)), "mission rings too long"
    # Past the bright attacks, before the notes finish their release.
    samples = samples[int((0.4 if name == "mission" else 0.8) * rate):]
    # Repeated half-differences filter out the ringing notes but keep
    # sharp steps. In 16-bit sample units the clean tails peak below 2,
    # the old clicks at 7 to 161 (including three in the vibraphone).
    for _ in range(8):
        samples = [(a - b) / 2 for a, b in zip(samples, samples[1:])]
    peak = max(map(abs, samples))
    assert peak < 4, f"{name} has a click in its tail (peak {peak:.2f})"
    print(f"ok  {name} (peak {peak:.2f})")
