import json
from pathlib import Path

VO_DIR = Path("public/audio/vo")
OUT = Path("public/timings.json")
TOTAL_DURATION = 44.80
FPS = 30

# Line starts are tuned to the regenerated Brian (+30%) voiceover so every beat
# — including the interview, the one-week-later time jump and the final CTA —
# fits inside 44.80 seconds with clean breathing room.
LINE_STARTS = {
    1: 0.10,   # opening: joined BSc CSIT, unsure, no connections, no event info
    2: 5.00,   # resume original script from ~5s: first day
    3: 8.55,   # ideas but self-doubt
    4: 10.40,  # Instagram discovery + CSITAN as one valley-wide community
    5: 17.60,  # inner doubt
    6: 20.37,  # what's the worst that could happen?
    7: 22.34,  # fill form and hit submit
    8: 25.10,  # call for interview
    9: 27.35,  # interview with full honesty
    10: 29.05, # one week later — selected as EM
    11: 31.30, # growth montage
    12: 35.85, # before / after
    13: 39.15, # CTA
}

SHOTS = [
    {"id": 1, "name": "Joined CSIT", "start": 0.00, "end": 5.00, "set": "campus"},
    {"id": 2, "name": "First Day", "start": 5.00, "end": 8.50, "set": "classroom"},
    {"id": 3, "name": "Hesitation", "start": 8.50, "end": 10.35, "set": "classroom"},
    {"id": 4, "name": "Instagram Community Post", "start": 10.35, "end": 17.52, "set": "corridor"},
    {"id": 5, "name": "Self Doubt", "start": 17.52, "end": 20.30, "set": "corridor"},
    {"id": 6, "name": "The Risk", "start": 20.30, "end": 22.27, "set": "corridor"},
    {"id": 7, "name": "Submit", "start": 22.27, "end": 25.02, "set": "corridor"},
    {"id": 8, "name": "Interview Call", "start": 25.02, "end": 27.28, "set": "corridor"},
    {"id": 9, "name": "Interview", "start": 27.28, "end": 29.02, "set": "interview"},
    {"id": 10, "name": "One Week Later Selected EM", "start": 29.02, "end": 31.15, "set": "corridor"},
    {"id": 11, "name": "Impact Montage", "start": 31.15, "end": 35.70, "set": "growth"},
    {"id": 12, "name": "Before After", "start": 35.70, "end": 39.05, "set": "split"},
    {"id": 13, "name": "Call To Action", "start": 39.05, "end": 44.80, "set": "cta"},
]

WORD_MAP = {
    "See-sit-an": "CSITAN",
    "See-sit-an's": "CSITAN's",
    "E.M.": "EM",
    "B.Sc": "BSc",
    "Instagram": "Instagram",
}

# Sentence-case display form + punctuation for the pop captions.
DISPLAY_OVERRIDES = {
    1: {3: "CSIT,", 7: "unsure.", 9: "connections,", 15: "events."},
    2: {4: "CSIT.", 9: "sure."},
    3: {2: "ideas...", 7: "myself."},
    4: {2: "Instagram...", 6: "CSITAN:", 15: "Valley.", 18: "open."},
    5: {2: "said,", 3: "You?", 5: "skills.", 8: "you."},
    6: {6: "happen?", 7: "Rejection?"},
    7: {3: "it.", 6: "eyes.", 9: "submit."},
    8: {2: "later...", 9: "interview."},
    9: {6: "honesty."},
    10: {2: "later...", 6: "EM!"},
    11: {4: "everything.", 7: "events,", 10: "people,", 14: "skills."},
    12: {3: "unsure.", 8: "communicator,", 10: "builder,", 12: "leader."},
    13: {4: "ready.", 6: "scared.", 11: "open.", 17: "skills!"},
}

# Manual caption phrase lengths; each list sums to the line's word count.
CHUNK_SIZES = {
    1: [4, 4, 3, 5],
    2: [2, 3, 2, 3],
    3: [3, 3, 2],
    4: [3, 3, 3, 4, 3, 3],
    5: [3, 3, 3],
    6: [3, 3, 2],
    7: [4, 3, 3],
    8: [3, 4, 3],
    9: [2, 2, 3],
    10: [3, 1, 3],
    11: [3, 2, 3, 3, 4],
    12: [4, 3, 2, 2, 2],
    13: [5, 2, 3, 2, 3, 3],
}


def display_word(text, line_id=None, index=None):
    if line_id in DISPLAY_OVERRIDES and index in DISPLAY_OVERRIDES[line_id]:
        return DISPLAY_OVERRIDES[line_id][index]
    mapped = WORD_MAP.get(text, text)
    return mapped[:1].upper() + mapped[1:] if mapped.islower() else mapped


def build_chunks(line_id, words):
    """Group spoken words into hand-tuned, readable caption phrases."""
    sizes = CHUNK_SIZES[line_id]
    assert sum(sizes) == len(words), (line_id, sum(sizes), len(words))
    chunks = []
    cursor = 0
    for size in sizes:
        items = words[cursor : cursor + size]
        cursor += size
        c_start = items[0]["start"]
        c_end = words[cursor]["start"] if cursor < len(words) else items[-1]["start"] + items[-1]["duration"] + 0.22
        chunks.append(
            {
                "start": round(c_start, 4),
                "end": round(c_end, 4),
                "words": items,
            }
        )
    return chunks


def main():
    raw = json.loads((VO_DIR / "raw_timings.json").read_text(encoding="utf-8"))
    lines = []
    for item in raw:
        lid = item["id"]
        start = LINE_STARTS[lid]
        first_offset = item["words"][0]["start"]
        audio_start = start - first_offset
        words = []
        for wi, w in enumerate(item["words"]):
            ws = round(audio_start + w["start"], 4)
            we = round(audio_start + w["start"] + w["duration"], 4)
            words.append(
                {
                    "spoken": w["text"],
                    "text": display_word(w["text"], lid, wi),
                    "start": ws,
                    "end": we,
                    "duration": round(w["duration"], 4),
                }
            )
        chunks = build_chunks(lid, words)
        line = {
            "id": lid,
            "display": item["display"],
            "spoken": item["spoken"],
            "file": item["file"],
            "audioStart": round(audio_start, 4),
            "start": round(start, 4),
            "end": words[-1]["end"],
            "words": words,
            "chunks": chunks,
        }
        lines.append(line)
        print(f"line {lid:02d}: {line['start']:6.2f} -> {line['end']:6.2f}  ({len(chunks)} chunks)")

    timeline = {
        "title": "APPLY SCARED",
        "fps": FPS,
        "duration": TOTAL_DURATION,
        "frames": int(round(TOTAL_DURATION * FPS)),
        "width": 1080,
        "height": 1920,
        "shots": SHOTS,
        "lines": lines,
    }
    OUT.write_text(json.dumps(timeline, indent=2), encoding="utf-8")
    print(f"Timeline: {TOTAL_DURATION}s / {timeline['frames']} frames -> {OUT}")


if __name__ == "__main__":
    main()
