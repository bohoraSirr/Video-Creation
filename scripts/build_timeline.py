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
    1: 0.90,   # opening: huss-huss-huss chant, then valley-wide BSc CSIT confidence hook
    2: 6.46,   # resume original script: first day
    3: 9.99,   # ideas but self-doubt
    4: 11.78,  # Instagram discovery + CSITAN as one valley-wide community
    5: 18.95,  # inner doubt
    6: 21.69,  # what's the worst that could happen?
    7: 23.63,  # fill form and hit submit
    8: 26.37,  # call for interview
    9: 28.62,  # interview with full honesty
    10: 30.27, # one week later — selected as EM
    11: 32.10, # growth montage
    12: 36.35, # before / after
    13: 39.60, # CTA
}

# Semantic time map: old 44.8s cut -> revised cut with the opening huss hook.
# Overlay/world logic stays authored against the old semantic clock and is
# remapped through these anchors, while captions/VO use the new clock directly.
RETIME_ANCHORS = [
    (0.0, 0.0),
    (5.0, 6.34),
    (8.5, 9.94),
    (8.55, 9.99),
    (10.2231, 11.6631),
    (10.35, 11.73),
    (10.4, 11.78),
    (17.4557, 18.8358),
    (17.52, 18.87),
    (17.6, 18.95),
    (20.2327, 21.5827),
    (20.3, 21.62),
    (20.37, 21.69),
    (22.2046, 23.5246),
    (22.27, 23.56),
    (22.34, 23.63),
    (24.8669, 26.1569),
    (25.02, 26.29),
    (25.1, 26.37),
    (27.2327, 28.5027),
    (27.28, 28.55),
    (27.35, 28.62),
    (28.8019, 30.0719),
    (29.02, 30.24),
    (29.05, 30.27),
    (30.5788, 31.7988),
    (31.15, 31.95),
    (31.3, 32.1),
    (35.3365, 36.1365),
    (35.7, 36.2),
    (35.85, 36.35),
    (38.8962, 39.3962),
    (39.05, 39.5),
    (39.15, 39.6),
    (43.9461, 44.3961),
    (44.8, 44.8),
]

SHOTS = [
    {"id": 1, "name": "Joined CSIT", "start": 0.0, "end": 6.34, "set": "campus"},
    {"id": 2, "name": "First Day", "start": 6.34, "end": 9.94, "set": "classroom"},
    {"id": 3, "name": "Hesitation", "start": 9.94, "end": 11.73, "set": "classroom"},
    {"id": 4, "name": "Instagram Community Post", "start": 11.73, "end": 18.87, "set": "corridor"},
    {"id": 5, "name": "Self Doubt", "start": 18.87, "end": 21.62, "set": "corridor"},
    {"id": 6, "name": "The Risk", "start": 21.62, "end": 23.56, "set": "corridor"},
    {"id": 7, "name": "Submit", "start": 23.56, "end": 26.29, "set": "corridor"},
    {"id": 8, "name": "Interview Call", "start": 26.29, "end": 28.55, "set": "corridor"},
    {"id": 9, "name": "Interview", "start": 28.55, "end": 30.24, "set": "interview"},
    {"id": 10, "name": "One Week Later Selected EM", "start": 30.24, "end": 31.95, "set": "corridor"},
    {"id": 11, "name": "Impact Montage", "start": 31.95, "end": 36.20, "set": "growth"},
    {"id": 12, "name": "Before After", "start": 36.20, "end": 39.50, "set": "split"},
    {"id": 13, "name": "Call To Action", "start": 39.50, "end": 44.80, "set": "cta"},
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
    1: {2: "Valley,", 13: "confidence...", 20: "form."},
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
    1: [3, 3, 2, 4, 2, 3, 4],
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
    retime = {"anchors": [{"old": o, "new": n} for o, n in RETIME_ANCHORS]}
    Path("public/retime.json").write_text(json.dumps(retime, indent=2), encoding="utf-8")
    print(f"Timeline: {TOTAL_DURATION}s / {timeline['frames']} frames -> {OUT}")


if __name__ == "__main__":
    main()
