"""Verify the phase-one manifest directly from Git and install the five blind plates."""
from hashlib import sha256
import json
from pathlib import Path
from subprocess import check_output

head = 'c7b67ecac492a3590cc50c8476226bfbf3e6eadf'
prefix = 'research/rendering-lab'
root = Path(__file__).resolve().parents[1]
codes = {'C': 0, 'E': 1, 'B': 2, 'A': 3, 'D': 4}


def git(*args):
    return check_output(['git', *args], cwd=root)


def read(path):
    return git('cat-file', 'blob', f'{head}:{prefix}/{path}')


manifest = json.loads(read('evidence/manifest.json'))
verified = []
for item in manifest:
    raw = read(item['path'])
    observed = {'path': item['path'], 'bytes': len(raw), 'sha256': sha256(raw).hexdigest()}
    assert all(observed[key] == item[key] for key in observed), observed
    verified.append(observed)

output = root / 'media' / 'blind'
output.mkdir(parents=True, exist_ok=True)
for code, level in codes.items():
    (output / f'{code}.png').write_bytes(read(f'evidence/browser/canvas-l{level}.png'))
review = root / 'evidence'
review.mkdir(parents=True, exist_ok=True)
report = {'head': head, 'tree': git('rev-parse', f'{head}^{{tree}}').decode().strip(),
          'parent': git('rev-parse', f'{head}^').decode().strip(),
          'files': len(verified), 'totalBytes': sum(row['bytes'] for row in verified),
          'blenderPng': sum(row['path'].startswith('evidence/blender/') and row['path'].endswith('.png') for row in verified),
          'blendCount': sum(row['path'].endswith('.blend') for row in verified), 'verified': verified}
(review / 'phase-one.json').write_text(json.dumps(report, indent=2)+'\n', encoding='utf-8', newline='\n')
(review / 'blind-key.json').write_text(json.dumps({'protocol': 'STUDIO-U-01', 'sourceHead': head,
                                                  'plates': codes}, indent=2)+'\n', encoding='utf-8', newline='\n')
print({key: value for key, value in report.items() if key != 'verified'})
