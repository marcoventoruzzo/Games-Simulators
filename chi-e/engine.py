"""Motore Python utilizzabile su CPython e nel browser con Pyodide."""
import json
import random

def parse_catalog(text):
    people = []
    for row in text.strip().splitlines():
        category, era, *groups = row.split("|")
        for level, group in enumerate(groups, 1):
            for title in group.split(";"):
                title = title.strip()
                if title:
                    people.append(dict(name=title, title=title, category=category, era=era, level=level))
    return people

def candidates(people, category, era, level, seen, blocked=()):
    excluded = set(seen) | set(blocked)
    pool = [p for p in people if p["name"] not in excluded
            and (category == "all" or p["category"] == category)
            and (era == "all" or p["era"] == era)
            and p["level"] == level]
    random.shuffle(pool)
    return pool

def alternatives(people, correct, cohorts, history=()):
    """Preferisce omogeneità biografica e alternanza, senza mai mescolare i sessi."""
    import unicodedata
    def key(name):
        return "".join(c for c in unicodedata.normalize("NFKD", name.casefold()) if c.isalnum())
    c = correct
    if c.get("gender") not in ("M", "F"):
        raise ValueError("Metadati del personaggio insufficienti.")
    levels = {key(p["name"]): p["level"] for p in people}
    recent = {}
    counts = {}
    for age, names in enumerate(reversed(history)):
        for name in names:
            k = key(name)
            counts[k] = counts.get(k, 0) + 1
            recent[k] = recent.get(k, 0) + max(0, 18 - 3 * age)
    pool = {}
    for p in [*cohorts, *people]:
        k = key(p["name"])
        if (k != key(c["name"]) and p.get("gender") == c["gender"]
                and p["category"] == c["category"] and p["era"] == c["era"]):
            pool.setdefault(k, p)
    def score(p):
        k = key(p["name"])
        gap = abs(p["year"] - c["year"])
        return (0 if p["cohort"] == c["cohort"] else 16) + min(gap / 22, 30) + min(counts.get(k, 0) * 4, 32) + recent.get(k, 0) + 2 * abs(levels.get(k, 2 if c["level"] <= 2 else 3) - c["level"]) + random.random() * 6
    # Gruppi molto popolati consentono di restare nello stesso ambiente.
    close = [p for p in pool.values() if p["cohort"] == c["cohort"]]
    eligible = close if len(close) >= 6 else list(pool.values())
    if len(eligible) < 3:
        raise ValueError("Non ci sono abbastanza alternative compatibili.")
    names = [p["name"] for p in sorted(eligible, key=score)[:3]] + [c["name"]]
    random.shuffle(names)
    return names

def dispatch(action, payload):
    p = json.loads(payload)
    if action == "parse": result = parse_catalog(p["text"])
    elif action == "candidates": result = candidates(p["people"], p["category"], p["era"], p["level"], p["seen"], p.get("blocked", []))
    elif action == "options": result = alternatives(p["people"], p["correct"], p["cohorts"], p.get("history", []))
    else: raise ValueError(action)
    return json.dumps(result, ensure_ascii=False)
