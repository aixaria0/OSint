# OSint — Evidence Desk

**A local workspace for making evidence collections reviewable, scoped and reproducible.**

OSint Evidence Desk helps you organize evidence you already possess, record review judgments, filter a collection, and export a portable evidence bundle with deterministic integrity hashes. It is a defensive review instrument, not a collection or live investigation service.

## Use the desk

1. Open index.html in a modern browser. The synthetic example demonstrates the workflow; everything runs locally.
2. Import your own JSON or CSV file and define the review purpose, collection and boundaries.
3. Search and filter records, select one, and record your review judgment and notes.
4. Export all evidence or the visible subset. The result includes the scope, records, per-record SHA-256 digests and a whole-bundle digest.

The import limit is 3 MiB and 1,000 records. CSV requires the exact header shown in the interface. JSON accepts an array of records, a scope-and-records object or an exported bundle with a valid manifest. Imported text is rendered as text; source labels are not opened or fetched. Reloading the tab discards its in-memory collection.

## Evidence contract

The documented export format is osint-evidence/v1. Records are sorted by stable ASCII IDs; canonical JSON sorts object keys, preserves array order, uses UTF-8 and omits insignificant whitespace. SHA-256 identifies the scoped record data and each record. It does not establish source authenticity, truth, independence or authorization. Review status belongs to the person performing the review.

The independent Python standard-library verifier checks the exported bundle without loading the browser interface:

    python tools/verify_bundle.py osint-evidence-all.json

## Development and verification

The application has no network calls, runtime packages or build requirement. Development verification uses Node.js and Python:

    node --test tests/*.test.cjs
    python -m unittest discover -s tests -v
    python tools/package_site.py dist

The packaging step copies only the static application, license and branch-publishing marker, recording deterministic file hashes in dist/manifest.json. Hosted CI additionally runs pinned Ruff, a real offline browser interaction test, and uploads and independently reads back the portable artifact. No deployment is performed by that workflow. The existing GitHub Pages branch-source setup publishes the root of main when an approved change is merged; this repository does not require Pages to run locally.

## Architecture

- index.html and src/style.css: portable interface
- src/evidence.js: validated import, canonical records, filtering and SHA-256
- src/app.js: in-memory review workflow and export
- tools/verify_bundle.py: independent Python manifest verifier
- tools/package_site.py: deterministic distribution manifest
- tests/: synthetic, negative and offline controls

## Scope of this revision

This revision intentionally replaces the earlier live-service architecture. Historical source and commits remain in the repository history; the active product is local evidence review. The release artifact contains no live data collection, provider integration or credential workflow.

Created by Aria Fani. Licensed under Apache-2.0; see LICENSE.
