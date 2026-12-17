#!/usr/bin/env python3
"""Local publication triage. Prints categories and locations, never matched values."""
import argparse
import collections
import json
import pathlib
import re
import struct
import subprocess


def git(*args):
    return subprocess.check_output(["git", *args])


PATTERNS = {
    "token-format": rb"(?i)\b(?:sk-(?:proj-|ant-|live-|test-)?[a-z0-9_-]{20,}|gh[pousr]_[a-z0-9]{25,}|github_pat_[a-z0-9_]{30,}|AKIA[A-Z0-9]{16}|xox[baprs]-[a-z0-9-]{15,})",
    "private-key": rb"-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----",
    "credential-assignment": rb"""(?i)\b(?:api[_-]?key|access[_-]?token|password|secret|authorization|encryption[_-]?key)\b["']?\s*[:=]\s*["']([^"'\r\n]{8,})["']""",
    "bearer": rb"(?i)\bBearer\s+[a-z0-9_.-]{16,}",
    "personal-path": rb"/(?:Users|home)/[a-zA-Z0-9._-]+/[^\s\"'<>)]*",
    "local-address": rb"(?i)https?://(?:localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+|[a-z0-9.-]+\.(?:internal|local|lan))(?=[:/\s\"']|$)",
    "email": rb"\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b",
    "environment-key": rb"(?m)^\s*(?:CIRCUITS_PROVIDER_KEY|OPENAI_API_KEY|AWS_SECRET_ACCESS_KEY)\s*=\s*[^\s#]+",
}
REGEX = {name: re.compile(pattern) for name, pattern in PATTERNS.items()}


def png_metadata(data):
    if not data.startswith(b"\x89PNG\r\n\x1a\n"):
        return []
    found, offset = [], 8
    while offset + 12 <= len(data):
        size = struct.unpack_from(">I", data, offset)[0]
        kind = data[offset + 4:offset + 8]
        if offset + 12 + size > len(data):
            found.append("invalid-png")
            break
        if kind in (b"tEXt", b"zTXt", b"iTXt", b"eXIf", b"tIME", b"caBX"):
            found.append(kind.decode("ascii"))
        offset += size + 12
    return found


def inspect(data):
    if data.startswith(b"\x89PNG"):
        return {"png-metadata": png_metadata(data)} if png_metadata(data) else {}
    if b"\0" in data[:8192]:
        return {}
    return {name: [data.count(b"\n", 0, m.start()) + 1 for m in pattern.finditer(data)]
            for name, pattern in REGEX.items() if pattern.search(data)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ref", default="main")
    parser.add_argument("--all-refs", action="store_true")
    parser.add_argument("--worktree", action="store_true")
    parser.add_argument("--index", action="store_true")
    args = parser.parse_args()
    scope = ["--all"] if args.all_refs else [args.ref]
    records, count = [], 0
    batch = subprocess.Popen(["git", "cat-file", "--batch"], stdin=subprocess.PIPE, stdout=subprocess.PIPE)
    assert batch.stdin and batch.stdout
    for line in git("rev-list", "--objects", *scope).splitlines():
        if b" " not in line:
            continue
        oid, path = line.split(b" ", 1)
        batch.stdin.write(oid + b"\n")
        batch.stdin.flush()
        header = batch.stdout.readline().split()
        data = batch.stdout.read(int(header[2]))
        batch.stdout.read(1)
        if header[1] != b"blob":
            continue
        count += 1
        hits = inspect(data)
        if hits:
            records.append({"path": path.decode("utf8", "replace"), "object": oid.decode(), "matches": hits})
    batch.stdin.close()
    batch.wait()
    commits = git("log", *scope, "--format=%ae%x00%ce").decode("utf8", "replace").splitlines()
    local_identity = sum(any(x.endswith((".local", "@localhost")) for x in line.split("\0")) for line in commits)
    result = {"scope": "all refs" if args.all_refs else args.ref, "historical_blobs": count,
              "commits": len(commits), "commits_with_local_identity": local_identity, "history_findings": records}
    if args.index:
        findings = []
        for raw in git("ls-files", "-s", "-z").split(b"\0"):
            if not raw:
                continue
            meta, path = raw.split(b"\t", 1)
            oid, stage = meta.split()[1:3]
            if stage != b"0":
                findings.append({"path": path.decode("utf8", "replace"), "unmerged_stage": stage.decode()})
                continue
            hits = inspect(git("cat-file", "blob", oid.decode()))
            if hits:
                findings.append({"path": path.decode("utf8", "replace"), "matches": hits})
        result["index_findings"] = findings
    if args.worktree:
        findings = []
        for raw in git("ls-files", "-z", "--cached", "--others", "--exclude-standard").split(b"\0"):
            if not raw:
                continue
            path = pathlib.Path(raw.decode("utf8", "surrogateescape"))
            if path.is_file() and not path.is_symlink():
                hits = inspect(path.read_bytes())
                if hits:
                    findings.append({"path": str(path), "matches": hits})
        result["worktree_findings"] = findings
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
