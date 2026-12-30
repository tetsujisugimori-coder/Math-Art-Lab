"""Summarize local evidence while preserving individual browser and renderer observations."""
import json
from pathlib import Path
from statistics import median

studio = Path(__file__).resolve().parents[1]
evidence = studio / 'evidence'


def jsonlines(path):
    return [json.loads(line) for line in path.read_text(encoding='utf-8').splitlines()]


out = {'browser': {}, 'duration': {}, 'blender': {}}
for path in sorted((evidence / 'browser-bench').glob('*.jsonl')):
    rows = jsonlines(path)
    identity = next(row for row in rows if row.get('event') == 'identity')
    results = {}
    for phase in ('one', 'two'):
        samples = [row for row in rows if row.get('phase') == phase and row.get('event') == 'benchmark']
        results[phase] = {}
        for renderer in dict.fromkeys(row['renderer'] for row in samples):
            by_renderer = [row for row in samples if row['renderer'] == renderer]
            first = by_renderer[0]
            results[phase][renderer] = {'firstDrawMs': first.get('firstPaintMs', first.get('first')),
                'frameMedianOfRunMedianMs': median(row['frame']['median'] for row in by_renderer),
                'frameMedianOfRunP95Ms': median(row['frame']['p95'] for row in by_renderer),
                'frameMedianOfRunP99Ms': median(row['frame']['p99'] for row in by_renderer),
                'over50Total': sum(row['frame']['over50'] for row in by_renderer),
                'over250Total': sum(row['frame']['over250'] for row in by_renderer), 'runs': len(by_renderer)}
    out['browser'][path.stem] = {'version': identity['browser'], 'webgl': identity['identity']['webgl'], **results}

for engine in ('canvas', 'webgl'):
    rows = jsonlines(evidence / 'long-02' / f'{engine}.jsonl')
    out['duration'][engine] = {'first': rows[0], 'checkpoints': [row for row in rows if row['phase'] == 'checkpoint'], 'last': rows[-1]}
gpu = [list(map(float, row['nvidia'].split(','))) for row in jsonlines(evidence / 'long-02' / 'machine-gpu.jsonl') if 'nvidia' in row]
out['duration']['nvidiaMachine'] = {'samples': len(gpu), **{field: [min(column), max(column)] for field,column in zip(['gpuPct','vramMiB','tempC','powerW'],zip(*gpu))}}

for path in sorted((evidence / 'blender').glob('bench-*.jsonl')):
    out['blender'][path.stem] = [row['seconds'] for row in jsonlines(path)]
frames = jsonlines(evidence / 'blender' / 'render-OPTIX.jsonl')
out['blender']['filmRender'] = {'frames': len(frames), 'medianSeconds': median(row['seconds'] for row in frames),
                              'totalSeconds': sum(row['seconds'] for row in frames)}
(evidence/'metrics-summary.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n',encoding='utf-8',newline='\n')
