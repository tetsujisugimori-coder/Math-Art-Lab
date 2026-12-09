"""Record public file hashes and package a local research checkout without tool binaries."""
import argparse
from datetime import datetime, timezone
from hashlib import sha256
import json
from pathlib import Path
from subprocess import check_output
from zipfile import ZIP_DEFLATED, ZipFile

parser = argparse.ArgumentParser()
parser.add_argument('--verify', action='store_true')
parser.add_argument('--package', type=Path)
parser.add_argument('--originals', type=Path)
args = parser.parse_args()
studio = Path(__file__).resolve().parents[1]
repo = studio.parents[1]
relative = studio.relative_to(repo)
public_catalog = studio / 'evidence' / 'manifest.json'


def receipt(path, base):
    return {'path': path.relative_to(base).as_posix(), 'bytes': path.stat().st_size,
            'sha256': sha256(path.read_bytes()).hexdigest()}


def write_catalog(path, payload):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2)+'\n', encoding='utf-8', newline='\n')


if args.verify:
    payload = json.loads(public_catalog.read_text(encoding='utf-8'))
    for expected in payload['entries']:
        assert receipt(studio / expected['path'], studio) == expected, expected['path']
    print(f'PASS {len(payload["entries"])} public files')
else:
    names = check_output(['git','ls-files','-z','--cached','--others','--exclude-standard','--',relative.as_posix()], cwd=repo)
    files = sorted({repo / name for name in names.decode('utf-8').split('\x00') if name})
    entries = [receipt(path, studio) for path in files if path.is_file() and path != public_catalog]
    write_catalog(public_catalog, {'version': 1, 'scope': 'public research candidate',
                                  'generatedUtc': datetime.now(timezone.utc).isoformat(), 'entries': entries})
    print(f'Manifest: {len(entries)} files')
    if args.package:
        archive = args.package.resolve()
        archive.parent.mkdir(parents=True, exist_ok=True)
        with ZipFile(archive,'w',compression=ZIP_DEFLATED,compresslevel=3) as dest:
            for row in entries:
                dest.write(studio / row['path'], f'rendering-studio/{row["path"]}')
            dest.write(public_catalog, 'rendering-studio/evidence/manifest.json')
        with ZipFile(archive) as source:
            assert source.testzip() is None
            for row in entries:
                data = source.read(f'rendering-studio/{row["path"]}')
                assert len(data) == row['bytes'] and sha256(data).hexdigest() == row['sha256'], row['path']
        print(receipt(archive,archive.parent))
    if args.originals:
        original = args.originals.resolve()
        frames = sorted((original / 'frames').glob('????.png'))
        assert len(frames) == 160
        evidence = [*frames,*sorted(original.glob('*.jsonl')),*sorted(original.glob('*.mp4')),*sorted(original.glob('*.webm')),original/'aureole.blend']
        write_catalog(studio/'evidence'/'originals-index.json',{'scope':'local render originals',
                     'retention':'UNKNOWN','approvedCustody':'HOLD','independentReacquisition':'NOT_TESTED',
                     'entries':[receipt(path,original) for path in evidence]})
