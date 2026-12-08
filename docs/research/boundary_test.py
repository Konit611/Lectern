import json, time, urllib.request, sys

M = "⟦|⟧"
CASES = [  # (text with marker, expected split?)
    (f"Mr.{M} Smith went home.", False),
    (f"He was born A.D. 121.{M} His father died young.", True),
    (f"He was born A.D.{M} 121. His father died young.", False),
    (f"M.{M} Antoninus was born at Rome, on the 26th of April.", False),
    (f"From my mother, piety and beneficence.{M} From my great-grandfather, not to have frequented public schools.", True),
    (f"What is badness?{M} It is that which thou hast often seen.", True),
    (f"From Rusticus I received the impression, i.e.{M} that my character required improvement.", False),
    (f"See the Emperor Hadrian, cf.{M} ch. 3, for the same view.", False),
    (f"He went to St.{M} Paul's to pray.", False),
    (f"He said, 'Do this thing.'{M} And he did it at once.", True),
    (f"Herod died in 4 B.C.{M} His son Archelaus ruled Judaea.", True),
    (f"In 4 B.C.{M} Herod died in Jericho.", False),
]

SYS_A = ("You judge sentence boundaries in English prose (19th-century translations of classical texts). "
         f"The marker {M} shows one candidate position. Decide whether a NEW SENTENCE begins right after the marker. "
         "Answer only JSON: {\"split\": true} or {\"split\": false}.")

SYS_B = ("You judge sentence boundaries in English prose (19th-century translations of classical texts). "
         f"The marker {M} shows one candidate position, right after a punctuation mark. Reason in this order:\n"
         "1. Is the period before the marker part of an abbreviation (titles like Mr., St.; Roman first-name initials like M., L.; "
         "era marks like A.D., B.C.; Latin abbreviations like i.e., e.g., cf., viz.; ch., p.)?\n"
         "2. Even if it is an abbreviation, does the sentence ALSO end there (the next words start a new independent sentence)?\n"
         "3. Question marks, exclamation marks, and closing quotes after a full sentence usually end the sentence.\n"
         "Answer only JSON: {\"abbreviation\": true|false, \"split\": true|false}.")

def ask(model, system, text, think):
    body = {"model": model, "system": system, "prompt": f"Text: {text}", "format": "json",
            "stream": False, "think": think, "options": {"temperature": 0, "num_ctx": 4096}}
    req = urllib.request.Request("http://localhost:11434/api/generate", json.dumps(body).encode(),
                                 {"Content-Type": "application/json"})
    t = time.time()
    with urllib.request.urlopen(req, timeout=300) as r:
        d = json.load(r)
    try:
        ans = json.loads(d["response"]).get("split")
    except Exception:
        ans = None
    return ans, time.time() - t

CONFIGS = [("qwen3:30b", "A", False), ("qwen3:30b", "B", False), ("qwen3:30b", "B", True),
           ("qwen3:14b", "A", False), ("qwen3:14b", "B", False)]

results = {}
for model, p, think in CONFIGS:
    sysmsg = SYS_A if p == "A" else SYS_B
    ask(model, sysmsg, "Warm up.", False)  # load model, exclude from timing
    key = f"{model} | prompt {p} | think {'on' if think else 'off'}"
    rows = []
    for text, exp in CASES:
        ans, sec = ask(model, sysmsg, text, think)
        rows.append((text, exp, ans, sec))
    ok = sum(1 for _, e, a, _ in rows if a == e)
    avg = sum(r[3] for r in rows) / len(rows)
    results[key] = (ok, avg, [i + 1 for i, (_, e, a, _) in enumerate(rows) if a != e])
    print(f"{key}: {ok}/{len(rows)} correct, avg {avg:.1f}s, wrong cases {results[key][2]}", flush=True)

print("\nCases:")
for i, (t, e) in enumerate(CASES, 1):
    print(f"{i:2d}. expect split={e!s:5}  {t}")
