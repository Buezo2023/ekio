#!/usr/bin/env python3
"""Split an ElevenLabs batch render into one mp3 per text.

A batch is a single eleven_v4 narration of N texts joined by `[long pause]` tags (about
1.4 s of silence each; see README, "Audio del curso"). This tool finds the pauses, cuts the N clips, levels the batch to a common
loudness so every voice sits at the same volume, and writes `<out>/<file>.mp3`.

    python3 scripts/audio-pack.py batch.mp3 items.json public/audio/us

`items.json` is a list of `{"file": "<slug>", "text": "..."}` in the order they were
spoken. An item may carry `"tempo": 0.9` to slow just that clip down (pitch is kept); the
planner uses it for the few short phrases the model rushes. The run stops (writing nothing) unless the number of detected clips equals the
number of texts, so a skipped or merged word can never shift every file after it.
"""

import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

TARGET_LUFS = -19.0
HEAD_PAD = 0.07  # seconds of room kept before the first sound
TAIL_PAD = 0.16  # ...and after the last one
BITRATE = '80k'


def run(cmd: list[str]) -> str:
    done = subprocess.run(cmd, capture_output=True, text=True)
    if done.returncode:
        sys.exit(f"{' '.join(cmd[:3])}…: {done.stderr.strip()[-400:]}")
    return done.stderr + done.stdout


def duration(path: Path) -> float:
    out = run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(path)])
    return float(out.strip().splitlines()[-1])


def loudness(path: Path) -> float:
    out = run(['ffmpeg', '-hide_banner', '-nostats', '-i', str(path), '-af', 'ebur128=peak=true', '-f', 'null', '-'])
    values = re.findall(r'I:\s+(-?\d+(?:\.\d+)?)\s+LUFS', out)
    return float(values[-1])


def speech_spans(path: Path, total: float, noise_db: float, min_gap: float) -> list[tuple[float, float]]:
    out = run(['ffmpeg', '-hide_banner', '-nostats', '-i', str(path), '-af',
               f'silencedetect=noise={noise_db}dB:d={min_gap}', '-f', 'null', '-'])
    starts = [float(x) for x in re.findall(r'silence_start:\s*(-?\d+(?:\.\d+)?)', out)]
    ends = [float(x) for x in re.findall(r'silence_end:\s*(-?\d+(?:\.\d+)?)', out)]
    spans: list[tuple[float, float]] = []
    cursor = 0.0
    for start, end in zip(starts, ends):
        if start > cursor + 0.05:
            spans.append((cursor, start))
        cursor = end
    if total > cursor + 0.05 and len(starts) == len(ends):
        spans.append((cursor, total))
    return spans


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument('batch', type=Path)
    parser.add_argument('items', type=Path)
    parser.add_argument('out', type=Path)
    parser.add_argument('--lufs', type=float, default=TARGET_LUFS)
    parser.add_argument('--dry-run', action='store_true', help='only report the split')
    args = parser.parse_args()

    items = json.loads(args.items.read_text())
    total = duration(args.batch)

    spans: list[tuple[float, float]] = []
    for noise in (-40, -45, -35, -50):
        for gap in (1.0, 0.8, 0.7, 0.6, 0.5):
            spans = speech_spans(args.batch, total, noise, gap)
            if len(spans) == len(items):
                break
        if len(spans) == len(items):
            break
    if len(spans) != len(items):
        sys.exit(f'expected {len(items)} clips but found {len(spans)}: nothing written')

    lengths = [end - start for start, end in spans]
    shortest = min(range(len(lengths)), key=lengths.__getitem__)
    longest = max(range(len(lengths)), key=lengths.__getitem__)
    print(f'{len(items)} clips · {total:.1f}s · shortest {lengths[shortest]:.2f}s ({items[shortest]["text"]!r})'
          f' · longest {lengths[longest]:.2f}s ({items[longest]["text"]!r})')
    if args.dry_run:
        for item, (start, end) in zip(items, spans):
            print(f'  {start:8.2f} {end - start:5.2f}  {item["text"]}')
        return

    gain = args.lufs - loudness(args.batch)
    args.out.mkdir(parents=True, exist_ok=True)
    for index, (item, (start, end)) in enumerate(zip(items, spans)):
        begin = max(0.0, start - HEAD_PAD)
        # Never run into the next clip's breath: stop at the middle of the pause.
        limit = (spans[index + 1][0] + end) / 2 if index + 1 < len(spans) else total
        finish = min(end + TAIL_PAD, limit)
        length = finish - begin
        tempo = float(item.get('tempo', 1.0))
        tempo_filter = f'atempo={tempo:.3f},' if abs(tempo - 1.0) > 0.005 else ''
        out_length = length / tempo
        target = args.out / f"{item['file']}.mp3"
        tmp = target.with_suffix('.tmp.mp3')
        run(['ffmpeg', '-y', '-hide_banner', '-loglevel', 'error', '-ss', f'{begin:.3f}', '-t', f'{length:.3f}',
             '-i', str(args.batch), '-af',
             f'{tempo_filter}volume={gain:.2f}dB,alimiter=limit=0.89:level=disabled,afade=t=in:d=0.01,'
             f'afade=t=out:st={max(0.0, out_length - 0.06):.3f}:d=0.06',
             '-ac', '1', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', BITRATE, '-map_metadata', '-1', str(tmp)])
        tmp.replace(target)
    print(f'wrote {len(items)} files to {args.out} (gain {gain:+.1f} dB)')


if __name__ == '__main__':
    main()
