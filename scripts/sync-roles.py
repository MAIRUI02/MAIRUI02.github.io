"""Run after the catalog import: python scripts/sync-roles.py notion-export.csv
Accepts a full CSV or JSON rows with 作品名, 可攻略原著角色 and 可攻略人物.
"""
from pathlib import Path
import csv, json, re, sys

data = Path(__file__).resolve().parents[1] / "works-data.js"
source = Path(sys.argv[1])
hp, real = "可攻略原著角色", "可攻略人物"

def names(value):
    if isinstance(value, dict):
        value = value["multi_select"]
    if isinstance(value, str):
        value = json.loads(value) if value.strip().startswith("[") else re.split("[,，、]", value)
    if value is None:
        return []
    if not isinstance(value, list):
        raise ValueError(value)
    tokens = (v["name"] if isinstance(v, dict) else v for v in value)
    return list(dict.fromkeys(t.strip() for t in tokens if t.strip() not in ("", "暂无", "未设定")))

with source.open(encoding="utf-8-sig", newline="") as f:
    rows = list(csv.DictReader(f)) if source.suffix.lower()==".csv" else json.load(f)
if isinstance(rows, dict):
    rows = rows["results"]
lookup = {}
for r in rows:
    key = r["作品名"].strip()
    roles = names(r[hp]), names(r[real])
    if key in lookup and lookup[key] != roles:
        raise ValueError("Ambiguous title: " + key)
    lookup[key] = roles

raw = data.read_bytes().decode("utf-8")
start, end = raw.index("["), raw.rindex("]")+1
works = json.loads(raw[start:end])
# Known spelling difference between the local catalog and Notion.
aliases = {"《普绪赫之歌》": "《普叙赫之歌》"}
missing = []
for w in works:
    key = w["name"].strip()
    pair = lookup.get(key, lookup.get(aliases.get(key)))
    if pair is None:
        missing.append(w["id"])
        if "HP" in w["tags"] or "真人区" in w["tags"]:
            raise ValueError("Missing section work: " + w["id"])
        continue
    w["hpCharacters"], w["celebrityPeople"] = pair
if not works or len(missing) == len(works):
    raise ValueError("No matching works")
result = json.dumps(works, ensure_ascii=False, separators=(",", ":"))
data.write_bytes((raw[:start]+result+raw[end:]).encode("utf-8"))
print("Matched",len(works)-len(missing),"unchanged",missing)
