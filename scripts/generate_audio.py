"""Render the speech manifest with a small cast of neural voices (human-like).

Each manifest item carries the voice to use per accent (`item["voice"]`), chosen
by scripts/generate-audio.mjs from a fixed cast so the platform sounds like
several narrators — a stable duet for vocabulary drills, a rotating cast for
sentences, dialogues and games.
"""

import argparse
import asyncio
import json
import os
import sys
from pathlib import Path

try:
    import edge_tts
except ImportError:
    sys.exit("edge-tts is not installed. Run: python3 -m pip install --user edge-tts")

PROJECT_ROOT = Path(__file__).resolve().parent.parent

# Slightly slower than conversational speech so learners can hear the vowel,
# with a small pitch offset per voice so the cast does not share one delivery.
VOICE_SETTINGS = {
    "en-US-AvaMultilingualNeural": {"rate": "-6%", "pitch": "-2Hz"},
    "en-US-AndrewMultilingualNeural": {"rate": "-5%", "pitch": "-1Hz"},
    "en-US-EmmaMultilingualNeural": {"rate": "-6%", "pitch": "+1Hz"},
    "en-US-BrianMultilingualNeural": {"rate": "-5%", "pitch": "-1Hz"},
    "en-GB-SoniaNeural": {"rate": "-6%", "pitch": "+0Hz"},
    "en-GB-RyanNeural": {"rate": "-5%", "pitch": "-2Hz"},
    "en-GB-LibbyNeural": {"rate": "-6%", "pitch": "+1Hz"},
    "en-GB-ThomasNeural": {"rate": "-5%", "pitch": "-1Hz"},
}

DEFAULT_VOICE = {"us": "en-US-AvaMultilingualNeural", "gb": "en-GB-SoniaNeural"}

CONCURRENCY = 6


async def render_one(item: dict, accent: str, force: bool) -> str:
    target = PROJECT_ROOT / "public" / "audio" / accent / f"{item['file']}.mp3"
    if target.exists() and not force:
        return "skip"
    voice = (item.get("voice") or {}).get(accent) or DEFAULT_VOICE[accent]
    settings = VOICE_SETTINGS.get(voice, {"rate": "-6%", "pitch": "+0Hz"})
    # Write to a temp file first so a failed render never leaves a broken mp3.
    tmp = target.with_suffix(".tmp.mp3")
    communicate = edge_tts.Communicate(item["text"], voice, rate=settings["rate"], pitch=settings["pitch"])
    await communicate.save(str(tmp))
    os.replace(tmp, target)
    return "ok"


async def run(items, force: bool) -> None:
    semaphore = asyncio.Semaphore(CONCURRENCY)
    counters = {"ok": 0, "skip": 0, "fail": 0}

    async def worker(item):
        async with semaphore:
            for accent in ("us", "gb"):
                try:
                    counters[await render_one(item, accent, force)] += 1
                except Exception as error:  # noqa: BLE001
                    counters["fail"] += 1
                    voice = (item.get("voice") or {}).get(accent, "?")
                    tmp = PROJECT_ROOT / "public" / "audio" / accent / f"{item['file']}.tmp.mp3"
                    if tmp.exists():
                        tmp.unlink()
                    print(f"  ! {accent}/{item['file']} [{voice}] ({item['text']}): {error}")

    await asyncio.gather(*(worker(item) for item in items))
    print(f"audio: {counters['ok']} rendered, {counters['skip']} unchanged, {counters['fail']} failed")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--manifest", required=True)
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()

    manifest = json.loads(Path(args.manifest).read_text())
    asyncio.run(run(manifest["items"], args.force))


if __name__ == "__main__":
    main()
