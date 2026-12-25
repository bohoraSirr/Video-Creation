import argparse
import asyncio
import json
from pathlib import Path

import edge_tts

# Spoken text is kept separate from display text so names can be pronounced naturally.
LINES = [
    {
        "id": 1,
        "display": "In this valley, everyone who joins BSc CSIT is sure in life and confidence... but I am unsure in that form.",
        "spoken": "In this valley, everyone who joins B.Sc. CSIT is sure in life and confidence, but I am unsure in that form.",
    },
    {
        "id": 2,
        "display": "First day of BSc CSIT. Everyone else sounded so sure.",
        "spoken": "First day of B.Sc. CSIT. Everyone else sounded so sure.",
    },
    {
        "id": 3,
        "display": "I had ideas... but I kept doubting myself.",
        "spoken": "I had ideas... but I kept doubting myself.",
    },
    {
        "id": 4,
        "display": "Then on Instagram... there it was. CSITAN: one community of BSc CSIT students across Kathmandu Valley. EM Form open.",
        "spoken": "Then on Instagram... there it was. See-sit-an: one community of B.Sc. CSIT students across Kathmandu Valley. E.M. Form open.",
    },
    {
        "id": 5,
        "display": "My brain said, \"You? No skills. They'll reject you.\"",
        "spoken": "My brain said, You? No skills. They'll reject you.",
    },
    {
        "id": 6,
        "display": "But what's the worst that could happen? Rejection?",
        "spoken": "But what's the worst that could happen? Rejection?",
    },
    {
        "id": 7,
        "display": "So I filled it. Closed my eyes. And hit submit.",
        "spoken": "So I filled it. Closed my eyes. And hit submit.",
    },
    {
        "id": 8,
        "display": "A day later... I got a call for an interview.",
        "spoken": "A day later... I got a call for an interview.",
    },
    {
        "id": 9,
        "display": "I gave the interview with full honesty.",
        "spoken": "I gave the interview with full honesty.",
    },
    {
        "id": 10,
        "display": "One week later... selected as an EM!",
        "spoken": "One week later... selected as an E.M.!",
    },
    {
        "id": 11,
        "display": "That brave click changed everything. I organized events, met real people, and built real skills.",
        "spoken": "That brave click changed everything. I organized events, met real people, and built real skills.",
    },
    {
        "id": 12,
        "display": "I walked in unsure. I walked out a communicator, a builder, a leader.",
        "spoken": "I walked in unsure. I walked out a communicator, a builder, a leader.",
    },
    {
        "id": 13,
        "display": "Don't wait to feel ready. Apply scared. CSITAN's EM form is open. Apply now and build your skills!",
        "spoken": "Don't wait to feel ready. Apply scared. See-sit-an's E.M. form is open. Apply now, and build your skills!",
    },
]


async def synth_line(line, voice, rate, pitch, volume, out_dir):
    out_mp3 = out_dir / f"line_{line['id']:02d}.mp3"
    communicate = edge_tts.Communicate(
        line["spoken"],
        voice,
        rate=rate,
        pitch=pitch,
        volume=volume,
        boundary="WordBoundary",
    )
    words = []
    audio_bytes = 0
    with open(out_mp3, "wb") as f:
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                f.write(chunk["data"])
                audio_bytes += len(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                words.append(
                    {
                        "text": chunk["text"],
                        "start": chunk["offset"] / 1e7,
                        "duration": chunk["duration"] / 1e7,
                    }
                )
    return {
        "id": line["id"],
        "display": line["display"],
        "spoken": line["spoken"],
        "file": out_mp3.name,
        "bytes": audio_bytes,
        "words": words,
    }


async def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--voice", default="en-US-BrianNeural")
    parser.add_argument("--rate", default="+30%")
    parser.add_argument("--pitch", default="+0Hz")
    parser.add_argument("--volume", default="+0%")
    parser.add_argument("--out", default="public/audio/vo")
    args = parser.parse_args()

    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    results = []
    for line in LINES:
        result = await synth_line(line, args.voice, args.rate, args.pitch, args.volume, out_dir)
        results.append(result)
        last = result["words"][-1]
        end = last["start"] + last["duration"]
        print(f"line {result['id']:02d}: {end:.2f}s  ({len(result['words'])} words)  {result['display'][:58]}")
    (out_dir / "raw_timings.json").write_text(json.dumps(results, indent=2), encoding="utf-8")
    print(f"TOTAL speech: {sum((r['words'][-1]['start'] + r['words'][-1]['duration']) for r in results):.2f}s")


if __name__ == "__main__":
    asyncio.run(main())
