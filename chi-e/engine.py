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

def alternatives(people, correct):
    pool = [p for p in people if p["name"] != correct["name"]
            and p["category"] == correct["category"] and p["era"] == correct["era"]]
    random.shuffle(pool)
    pool.sort(key=lambda p: abs(p["level"]-correct["level"]))
    names = list(dict.fromkeys(p["name"] for p in pool))
    if len(names) < 3:
        raise ValueError("Non ci sono abbastanza alternative.")
    names = names[:3] + [correct["name"]]
    random.shuffle(names)
    return names

def dispatch(action, payload):
    p = json.loads(payload)
    if action == "parse": result = parse_catalog(p["text"])
    elif action == "candidates": result = candidates(p["people"], p["category"], p["era"], p["level"], p["seen"], p.get("blocked", []))
    elif action == "options": result = alternatives(p["people"], p["correct"])
    else: raise ValueError(action)
    return json.dumps(result, ensure_ascii=False)
