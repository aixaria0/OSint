"""Verify an exported local evidence manifest using independent stdlib SHA-256."""
import argparse
import hashlib
import json
import re
from datetime import date
from pathlib import Path

SCHEMA = "osint-evidence/v1"
FIELDS = {"id", "title", "kind", "observed_at", "source", "review", "notes"}
SCOPE = {"purpose", "collection", "boundaries"}
KINDS = {"observation", "document", "note"}
REVIEWS = {"unreviewed", "corroborated", "contradicted", "inconclusive"}
MAX = 1000
LIMIT = 3 * 1024 * 1024


def unique_pairs(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("Duplicate JSON field")
        result[key] = value
    return result


def canonical(obj):
    return json.dumps(obj, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def digest(obj):
    return hashlib.sha256(canonical(obj).encode("utf-8")).hexdigest()


def validate_text(value, limit, blank=False):
    if not isinstance(value, str) or len(value.encode("utf-16-le")) // 2 > limit:
        raise ValueError("Invalid field length or type")
    if not blank and not value.strip("\u0009\u000a\u000b\u000c\u000d\u0020\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff"):
        raise ValueError("Missing required value")
    if re.search(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", value):
        raise ValueError("Invalid control character")


def exact(value, fields):
    if not isinstance(value, dict) or set(value) != fields:
        raise ValueError("Unexpected or missing fields")


def verify(bundle):
    exact(bundle, {"schema", "scope", "records", "manifest"})
    if bundle["schema"] != SCHEMA:
        raise ValueError("Unsupported schema")
    context = bundle["scope"]
    exact(context, SCOPE)
    for name, bound in (("purpose", 300), ("collection", 300), ("boundaries", 1000)):
        validate_text(context[name], bound)
    records = bundle["records"]
    if not isinstance(records, list) or len(records) > MAX:
        raise ValueError("Invalid record list")
    previous = ""
    for record in records:
        exact(record, FIELDS)
        for field, limit in (("id", 64), ("title", 240), ("observed_at", 24),
                             ("source", 400), ("notes", 2000)):
            validate_text(record[field], limit, blank=field == "notes")
        identifier = record["id"]
        if re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]{0,63}", identifier) is None:
            raise ValueError("Invalid ID")
        if identifier <= previous:
            raise ValueError("Duplicate or noncanonical order")
        previous = identifier
        value = record["observed_at"]
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}", value, flags=re.ASCII) is None:
            raise ValueError("Invalid date")
        date.fromisoformat(value)
        if record["kind"] not in KINDS or record["review"] not in REVIEWS:
            raise ValueError("Invalid record kind or review")
    body = {"schema": SCHEMA, "scope": context, "records": records}
    expected = {"algorithm": "SHA-256", "record_count": len(records),
                "records": [{"id": r["id"], "sha256": digest(r)} for r in records],
                "sha256": digest(body)}
    if canonical(expected) != canonical(bundle["manifest"]):
        raise ValueError("Manifest mismatch")
    return expected


def verify_file(path):
    with Path(path).open("rb") as stream:
        raw = stream.read(LIMIT + 1)
    if len(raw) > LIMIT:
        raise ValueError("Bundle exceeds 3 MiB")
    return verify(json.loads(raw, object_pairs_hook=unique_pairs))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("bundle", type=Path)
    args = parser.parse_args()
    try:
        result = verify_file(args.bundle)
    except (OSError, ValueError, TypeError) as error:
        parser.exit(1, f"Invalid bundle: {error}\n")
    print(f"Verified {result['record_count']} records: {result['sha256']}")


if __name__ == "__main__":
    main()
