"""Create a deterministic, self-contained static evidence desk distribution."""
import argparse
import hashlib
import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FILES = (".nojekyll", "LICENSE", "index.html", "src/app.js", "src/evidence.js", "src/style.css")


def package(destination):
    destination = Path(destination).resolve()
    if destination == ROOT or ROOT not in destination.parents:
        raise ValueError("Destination must be a dedicated directory inside the repository")
    if destination.exists() and any(destination.iterdir()):
        raise ValueError("Destination must be empty")
    destination.mkdir(parents=True, exist_ok=True)
    entries = []
    for relative in FILES:
        source = ROOT / relative
        if not source.is_file() or source.is_symlink():
            raise ValueError(f"Missing regular file: {relative}")
        target = destination / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)
        entries.append({"path": relative, "sha256": hashlib.sha256(target.read_bytes()).hexdigest()})
    manifest = json.dumps(entries, sort_keys=True, separators=(",", ":")) + "\n"
    (destination / "manifest.json").write_text(manifest, encoding="utf-8")
    print(hashlib.sha256(manifest.encode()).hexdigest())


def verify(destination):
    destination = Path(destination).resolve()
    entries = json.loads((destination / "manifest.json").read_text(encoding="utf-8"))
    expected = [{"path": name, "sha256": hashlib.sha256((ROOT / name).read_bytes()).hexdigest()}
                for name in FILES]
    if entries != expected:
        raise ValueError("Distribution manifest differs from reviewed source")
    present = {path.relative_to(destination).as_posix() for path in destination.rglob("*")
               if path.is_file()}
    if present != set(FILES) | {"manifest.json"}:
        raise ValueError("Distribution inventory differs from allowlist")
    for item in expected:
        target = destination / item["path"]
        if target.is_symlink() or hashlib.sha256(target.read_bytes()).hexdigest() != item["sha256"]:
            raise ValueError("Distribution bytes differ from reviewed source")
    print("Verified static distribution inventory and bytes")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination", type=Path)
    parser.add_argument("--verify", action="store_true")
    args = parser.parse_args()
    (verify if args.verify else package)(args.destination)
