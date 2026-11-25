#!/usr/bin/env python3
"""Canonical, reproducible artifact digest for the pinned integrated candidate.

Usage:
  python3 scripts/juara/w01_integrated_artifact_digest.py write <dir>   # create manifest + digest
  python3 scripts/juara/w01_integrated_artifact_digest.py verify <dir>  # check declared files

Declared paths: .next/server/app and .next/static only. Canonical manifest is JSON with sorted keys,
compact separators, UTF-8, and files ordered by POSIX relative path. Digest is SHA256 of those exact
manifest bytes. The previous ad-hoc digest (path + newline + per-file sha) is retained separately as
historical evidence, never silently overwritten.
"""
import argparse
import hashlib
import json
import pathlib
import sys

DECLARED = [".next/server/app", ".next/static"]
OLD_AD_HOC = "40423924e28c2ccfa20abbbd0bcceaec9b787eefd5a3c1ed5ea5a838b21c2fa2"
GENERATOR_VERSION = "w01-integrated-artifact-digest-v1"


def sha256(b: bytes) -> str:
    return hashlib.sha256(b).hexdigest()


def collect(root: pathlib.Path):
    files = []
    for declared in DECLARED:
        base = root / declared
        if not base.is_dir():
            raise SystemExit(f"DECLARED_PATH_MISSING {declared}")
        for p in sorted(base.rglob("*"), key=lambda x: x.relative_to(root).as_posix()):
            if p.is_file():
                data = p.read_bytes()
                files.append({
                    "path": p.relative_to(root).as_posix(),
                    "sha256": sha256(data),
                    "size": len(data),
                })
    return files


def canonical_bytes(files):
    manifest = {
        "generator_version": GENERATOR_VERSION,
        "declared_paths": DECLARED,
        "file_count": len(files),
        "files": files,
    }
    return json.dumps(manifest, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["write", "verify"])
    ap.add_argument("root", nargs="?", default=".")
    args = ap.parse_args()
    root = pathlib.Path(args.root).resolve()
    out = root / "docs/execution/rehearsals/pinned-journey"
    files = collect(root)
    blob = canonical_bytes(files)
    digest = sha256(blob)

    if args.mode == "write":
        out.mkdir(parents=True, exist_ok=True)
        (out / "artifact_manifest.json").write_bytes(blob)
        (out / "digest.json").write_text(json.dumps({
            "canonical_digest_sha256": digest,
            "manifest_sha256": digest,
            "file_count": len(files),
            "generator_version": GENERATOR_VERSION,
            "generator_sha256": sha256(pathlib.Path(__file__).read_bytes()),
            "previous_ad_hoc_digest_sha256": OLD_AD_HOC,
            "note": "Old ad-hoc digest used unsorted 'path\\nsha' lines without sizes/manifest; it is retained as history, not replaced silently. Mutable .next/cache, BUILD_ID and runtime logs are outside declared paths and excluded.",
        }, indent=2, sort_keys=True) + "\n")
        print(json.dumps({"action": "written", "canonical_digest": digest, "file_count": len(files)}))
        return

    record = json.loads((out / "digest.json").read_text())
    expected = record["canonical_digest_sha256"]
    manifest_bytes = (out / "artifact_manifest.json").read_bytes()
    manifest_ok = (sha256(manifest_bytes) == record["manifest_sha256"] == expected)
    generator_ok = sha256(pathlib.Path(__file__).read_bytes()) == record["generator_sha256"]
    files_ok = digest == expected
    ok = manifest_ok and generator_ok and files_ok
    print(json.dumps({"action": "verify", "ok": ok, "digest": digest, "file_count": len(files),
        "manifest_bytes_ok": manifest_ok, "generator_ok": generator_ok, "files_ok": files_ok}))
    if not ok:
        sys.exit(1)


if __name__ == "__main__":
    main()
