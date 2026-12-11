"""Encode a 12 fps fixed-frame preview and verify its frame structure."""

from datetime import datetime
from hashlib import sha256
import json
from pathlib import Path
from subprocess import run
import sys
from time import perf_counter


def identify(file):
    payload = file.read_bytes()
    return {'name': file.name, 'bytes': len(payload), 'sha256': sha256(payload).hexdigest()}


tools, sheet, frames_dir, output = [Path(value).resolve() for value in sys.argv[1:]]
frames = sorted(frames_dir.glob('frame-*.png'))
assert [frame.name for frame in frames] == [f'frame-{i:04d}.png' for i in range(1, 37)]
output.mkdir()
ffmpeg, ffprobe = tools / 'ffmpeg.exe', tools / 'ffprobe.exe'
report = {'at': datetime.now().astimezone().isoformat(), 'inputBlend': identify(sheet),
          'fps': 12, 'expectedFrames': 36, 'duration': 3, 'frames': [identify(frame) for frame in frames],
          'blender': json.loads((frames_dir / 'measurements.json').read_text(encoding='utf-8'))}
report['tools'] = {exe.stem: run([exe, '-version'], capture_output=True, check=True, text=True, timeout=10)
                   .stdout.splitlines()[0] for exe in [ffmpeg, ffprobe]}
report['movies'] = {}
for filename, options in (
    ('wave-paper-h264.mp4', ['-c:v', 'libx264', '-crf', '18', '-movflags', '+faststart']),
    ('wave-paper-vp8.webm', ['-c:v', 'libvpx', '-b:v', '900k', '-deadline', 'good', '-cpu-used', '3']),
):
    target = output / filename
    start = perf_counter()
    run([ffmpeg, '-v', 'error', '-n', '-framerate', '12', '-start_number', '1',
         '-i', frames_dir / 'frame-%04d.png', '-frames:v', '36', '-an',
         *options, '-pix_fmt', 'yuv420p', '-threads', '4', target], check=True, timeout=50)
    elapsed = round(perf_counter() - start, 4)
    live = run([ffprobe, '-v', 'error', '-select_streams', 'v:0', '-show_frames', '-show_format', '-show_streams',
                '-show_entries', 'frame=best_effort_timestamp_time:stream=codec_name,width,height,r_frame_rate:format=duration',
                '-of', 'json', target], check=True, capture_output=True, text=True, timeout=35)
    proof = json.loads(live.stdout)
    stream, = proof['streams']
    assert (stream['width'], stream['height'], stream['r_frame_rate']) == (384, 238, '12/1')
    assert abs(float(proof['format']['duration']) - 3) < 1e-8
    timestamps = [float(frame['best_effort_timestamp_time']) for frame in proof['frames']]
    assert len(timestamps) == 36 and all(abs(time - index / 12) <= .001 for index, time in enumerate(timestamps))
    for index in (0, 17, 35):
        assert frames[index].stat().st_size > 0
    report['movies'][filename] = {'file': identify(target), 'settings': options, 'encodingSeconds': elapsed,
                                  'stream': stream, 'timestamps': timestamps, 'quality': 'lossy YUV 4:2:0'}
with (output / 'manifest.json').open('x', encoding='utf-8') as file:
    json.dump(report, file, indent=2)
    file.write('\n')
print(json.dumps({name: value['file'] for name, value in report['movies'].items()}))
