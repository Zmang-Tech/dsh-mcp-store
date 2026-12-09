#!/usr/bin/env python3
"""Build the uploadable plugin zip with POSIX paths and regular-file modes.

The release artifact is named ``dist/dsh-mcp-manager-v<version>.zip`` and
expands to a single package root ``dsh-mcp-manager-<version>/`` containing the
same files npm packages (``package.json`` ``files``) plus the bilingual docs.
Windows' Compress-Archive writes backslash entry names, which DSH and plugin
markets reject as unsafe paths, so this builder always writes ``/`` names,
explicit directory entries, and Unix mode bits; it runs on Linux CI too.
"""

import json
import os
import time
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VERSION = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"]
FOLDER = f"dsh-mcp-manager-{VERSION}"
OUTPUT = ROOT / "dist" / f"dsh-mcp-manager-v{VERSION}.zip"

ROOT_FILES = [
    "index.js",
    "client.js",
    "cordis.patch.yml",
    "icon.svg",
    "package.json",
    "README.md",
    "README.zh.md",
    "CHANGELOG.md",
    "LICENSE",
]
ROOT_DIRS = ["lib", "locale", "docs"]

REQUIRED = [
    "package.json",
    "index.js",
    "client.js",
    "cordis.patch.yml",
    "icon.svg",
    "lib/routes.js",
    "lib/state.js",
    "lib/market.js",
    "lib/modelscope.js",
    "locale/en.json",
    "locale/zh.json",
    "docs/DETAIL.md",
    "docs/DETAIL.zh.md",
    "docs/MARKET.md",
    "docs/MARKET.zh.md",
    "docs/preview.svg",
]


def add_directory(archive: zipfile.ZipFile, source: Path, arcname: str) -> None:
    info = zipfile.ZipInfo.from_file(source, arcname + "/")
    info.create_system = 3
    info.external_attr = (0o40755 << 16) | 0x10
    archive.writestr(info, b"")


def add_file(archive: zipfile.ZipFile, source: Path, arcname: str) -> None:
    info = zipfile.ZipInfo.from_file(source, arcname)
    info.create_system = 3
    info.compress_type = zipfile.ZIP_DEFLATED
    info.external_attr = 0o100644 << 16
    archive.writestr(info, source.read_bytes())


def build() -> Path:
    missing = [name for name in ROOT_FILES if not (ROOT / name).is_file()]
    missing += [name for name in ROOT_DIRS if not (ROOT / name).is_dir()]
    if missing:
        raise SystemExit("missing release inputs: " + ", ".join(missing))
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    if OUTPUT.exists():
        OUTPUT.unlink()
    with zipfile.ZipFile(OUTPUT, "w", zipfile.ZIP_DEFLATED) as archive:
        root_info = zipfile.ZipInfo(FOLDER + "/", time.localtime()[:6])
        root_info.create_system = 3
        root_info.external_attr = (0o40755 << 16) | 0x10
        archive.writestr(root_info, b"")
        for name in ROOT_FILES:
            add_file(archive, ROOT / name, f"{FOLDER}/{name}")
        for directory in ROOT_DIRS:
            base = ROOT / directory
            for current, dirnames, filenames in os.walk(base):
                dirnames.sort()
                current_path = Path(current)
                relative = current_path.relative_to(ROOT).as_posix()
                arc_dir = f"{FOLDER}/{relative}"
                if relative != directory:
                    add_directory(archive, current_path, arc_dir)
                for filename in sorted(filenames):
                    add_file(archive, current_path / filename, f"{arc_dir}/{filename}")
    return OUTPUT


def validate(archive_path: Path) -> None:
    with zipfile.ZipFile(archive_path) as archive:
        infos = archive.infolist()
        names = {info.filename for info in infos}
        for info in infos:
            name = info.filename
            assert "\\" not in name, f"backslash entry: {name}"
            assert not name.startswith("/"), f"absolute entry: {name}"
            assert ".." not in name.split("/"), f"parent entry: {name}"
            kind = (info.external_attr >> 16) & 0o170000
            assert kind in (0o100000, 0o040000), (
                f"not a regular file or directory: {name} (mode {oct(kind)})"
            )
        for wanted in REQUIRED:
            assert f"{FOLDER}/{wanted}" in names, f"missing required entry: {wanted}"
        for forbidden in ("tests/", "scripts/", ".github/", "dist/", "node_modules/"):
            assert not any(name.startswith(f"{FOLDER}/{forbidden}") for name in names), (
                f"release zip must not contain {forbidden}"
            )
        assert f"{FOLDER}/package.json" in names, "package.json missing"
        print(
            f"validated {len(infos)} entries: POSIX paths, regular files, "
            f"package root {FOLDER}/"
        )


def main() -> None:
    output = build()
    validate(output)
    print(f"wrote {output} ({output.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
