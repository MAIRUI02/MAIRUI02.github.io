"""Merge browser exports and map only images changed in this Git working tree."""
import json
import re
import subprocess
from pathlib import Path


def read_json(path):
    if not path.exists():
        return {}
    value = json.loads(path.read_text(encoding="utf-8-sig"))
    if not isinstance(value, dict):
        raise ValueError("{} must contain a JSON object".format(path.name))
    return value


def prepare(root):
    root = Path(root).resolve()
    datasets = {}
    exports = []
    # Validate every export before changing either master file.
    for filename in ("new-cover-mapping.json", "cover-overrides.json"):
        master = read_json(root / filename)
        pattern = re.compile(r"^" + re.escape(Path(filename).stem) + r"\s*\(.+\)\.json$", re.I)
        copies = sorted((p for p in root.glob("*.json") if pattern.match(p.name)), key=lambda p: p.stat().st_mtime)
        for copy in copies:
            master.update(read_json(copy))
            exports.append(copy)
        datasets[filename] = master

    mapping = datasets["new-cover-mapping.json"]
    catalog = (root / "index.html").read_text(encoding="utf-8")
    known = set(re.findall(r"works/(work-\d+)\.html", catalog))
    def git(*args):
        return subprocess.check_output(["git", *args], cwd=str(root)).decode("utf-8").split("\0")
    changed = set(git("diff", "--name-only", "-z", "HEAD", "--", "assets/covers"))
    changed.update(git("ls-files", "--others", "--exclude-standard", "-z", "--", "assets/covers"))
    candidates = {}
    for name in sorted(changed):
        path = Path(name)
        if path.parent.as_posix() != "assets/covers" or not (root / path).is_file():
            continue
        match = re.fullmatch(r"(work-\d+)\.(png|jpe?g|webp|gif|avif)", path.name, re.I)
        if match:
            work_id = match.group(1).lower()
            if work_id not in known:
                raise ValueError("{}: no matching work in the current catalog".format(path.name))
            candidates.setdefault(work_id, []).append(path.name)
    for work_id, files in candidates.items():
        if len(files) != 1:
            raise ValueError("{}: multiple changed images {}; keep only the intended replacement".format(work_id, ", ".join(files)))
        mapping[work_id] = {"file": files[0]}
        print("[AUTO] {} -> {}".format(work_id, files[0]))

    # Do not overwrite user exports if an image is missing or a crop is invalid.
    for work_id, entry in mapping.items():
        filename = entry.get("file") if isinstance(entry, dict) else None
        if not isinstance(filename, str) or not filename or "/" in filename or "\\" in filename:
            raise ValueError("{}: invalid cover filename".format(work_id))
        if not (root / "assets" / "covers" / filename).is_file():
            raise ValueError("{}: missing assets/covers/{}".format(work_id, filename))
    for work_id, entry in datasets["cover-overrides.json"].items():
        if not isinstance(entry, dict):
            raise ValueError("{}: crop settings must be an object".format(work_id))
        for key, low, high in (("x", 0, 100), ("y", 0, 100), ("zoom", 100, 155)):
            try:
                value = float(entry[key])
            except (KeyError, ValueError, TypeError):
                raise ValueError("{}: invalid crop {}".format(work_id, key))
            if not low <= value <= high:
                raise ValueError("{}: crop {} is out of range".format(work_id, key))

    for filename, data in datasets.items():
        target = root / filename
        if data != read_json(target):
            target.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    if exports:
        archive = root / "mapping-imported"
        archive.mkdir(exist_ok=True)
        for source in exports:
            target = archive / source.name
            counter = 1
            while target.exists():
                target = archive / (source.stem + "-" + str(counter) + source.suffix)
                counter += 1
            source.replace(target)
            print("[MERGED] " + source.name)
    print("[OK] Cover exports and changed images are ready.")


if __name__ == "__main__":
    try:
        prepare(Path(__file__).resolve().parents[1])
    except (ValueError, OSError, subprocess.CalledProcessError) as error:
        raise SystemExit("[ERROR] " + str(error))
