"""Create a portable ZIP or audit a ZIP in place without extracting it."""

import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import shutil
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


def digest(stream):
    return hashlib.file_digest(stream, "sha256").hexdigest()


def pack(folder, destination):
    if not (folder / "START.cmd").is_file() or not (folder / "index.html").is_file():
        raise ValueError("The source must be the prepared studio folder.")
    if destination.resolve().is_relative_to(folder.resolve()):
        raise ValueError("The destination must be outside the prepared folder.")
    destination.parent.mkdir(parents=True, exist_ok=True)
    with ZipFile(destination, "x", compression=ZIP_DEFLATED) as archive:
        for path in sorted(folder.rglob("*")):
            if path.is_file() and not path.is_symlink():
                item = ZipInfo(path.relative_to(folder).as_posix(), (2026, 12, 10, 0, 0, 0))
                item.compress_type = ZIP_DEFLATED
                with path.open("rb") as source, archive.open(item, "w") as target:
                    shutil.copyfileobj(source, target)


def audit(destination):
    with destination.open("rb") as stream:
        archive_sha256 = digest(stream)
    with ZipFile(destination) as archive:
        if archive.testzip() is not None:
            raise ValueError("A ZIP entry failed its CRC check.")
        entries = []
        for item in archive.infolist():
            with archive.open(item) as stream:
                entries.append({
                    "name": item.filename,
                    "bytes": item.file_size,
                    "crc32": format(item.CRC, "08x"),
                    "sha256": digest(stream),
                })
    return {"archive": destination.name, "bytes": destination.stat().st_size,
            "sha256": archive_sha256, "crc": "PASS", "entries": entries}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--pack", type=Path)
    parser.add_argument("--report", type=Path)
    parser.add_argument("--edition", type=Path, help="Write an external edition manifest for an identified workshop ZIP.")
    parser.add_argument("--previous", help="Preceding edition ID retained as historical evidence.")
    args = parser.parse_args()
    if args.pack:
        pack(args.pack, args.archive)
    inspection = audit(args.archive)
    if args.edition:
        if not args.pack:
            parser.error("--edition requires --pack so the creation time is recorded during packaging")
        with ZipFile(args.archive) as archive:
            pin = json.loads(archive.read("edition-pin.json"))
        edition = {**pin, "zipSha256": inspection["sha256"], "zipBytes": inspection["bytes"],
                   "zipFile": args.archive.name, "createdAt": datetime.now(timezone.utc).isoformat(),
                   "previousEditionId": args.previous}
        with args.edition.open("x", encoding="utf-8", newline="\n") as stream:
            json.dump(edition, stream, ensure_ascii=False, indent=2)
            stream.write("\n")
    report = json.dumps(inspection, ensure_ascii=False, indent=2) + "\n"
    if args.report:
        args.report.parent.mkdir(parents=True, exist_ok=True)
        with args.report.open("x", encoding="utf-8", newline="\n") as stream:
            stream.write(report)
    else:
        print(report, end="")
