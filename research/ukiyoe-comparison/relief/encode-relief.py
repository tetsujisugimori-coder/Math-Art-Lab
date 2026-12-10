import hashlib
import json
from datetime import datetime
from pathlib import Path
import subprocess
import sys
from time import perf_counter


def run(args, **options):
    return subprocess.run([str(arg) for arg in args], check=True, timeout=120, **options)


def readback(encoder, media, frame_index=None):
    command = [encoder, '-v', 'error', '-threads', '2', '-i', media]
    filters = 'scale=152:94,format=gray'
    if frame_index is not None:
        filters = f'select=eq(n\\,{frame_index}),' + filters
    command += ['-vf', filters, '-frames:v', '1', '-f', 'rawvideo', '-']
    return run(command, capture_output=True).stdout


def distance(a, b):
    if len(a) != len(b) or len(a) != 152 * 94:
        raise ValueError('Decoded frame dimensions differ')
    return sum(abs(x - y) for x, y in zip(a, b)) / len(a)


def file_record(path):
    data = path.read_bytes()
    return {'file': path.name, 'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()}


encoder_directory, frames, output = map(Path, sys.argv[1:])
output.mkdir()
encoder = encoder_directory.resolve() / 'ffmpeg.exe'
probe = encoder_directory.resolve() / 'ffprobe.exe'
sequence = sorted(frames.glob('wave-*.png'))
info = json.loads((frames / 'animation-measurements.json').read_text(encoding='utf-8'))
count, fps = info['frames'], info['fps']
if [file.name for file in sequence] != [f'wave-{i + 1:04}.png' for i in range(count)]:
    raise ValueError('PNG sequence missing or out of order')
sampled = [0, count // 2, count - 1]
references = [readback(encoder, sequence[index]) for index in sampled]
variants = [
    ('wave-relief-h264.mp4', ['-c:v', 'libx264', '-crf', '19', '-movflags', '+faststart']),
    ('wave-relief-vp8.webm', ['-c:v', 'libvpx', '-crf', '14', '-b:v', '950k']),
]
results = []
for filename, settings in variants:
    target = output / filename
    start = perf_counter()
    with (output / (filename + '.encode.log')).open('xb') as log:
        run([encoder, '-threads', '2', '-hide_banner', '-nostdin', '-n', '-framerate', fps,
             '-i', frames / 'wave-%04d.png', '-frames:v', count, '-an', '-pix_fmt', 'yuv420p', *settings,
             '-threads', '2', target], stdout=log, stderr=subprocess.STDOUT)
    elapsed = perf_counter() - start
    probe_data = json.loads(run([probe, '-v', 'error', '-select_streams', 'v:0', '-show_frames', '-show_streams',
                                 '-show_format', '-of', 'json', target], capture_output=True).stdout)
    stream = probe_data['streams'][0]
    timestamps = [float(frame['best_effort_timestamp_time']) for frame in probe_data['frames']]
    duration = float(probe_data['format']['duration'])
    if len(timestamps) != count or max(abs(pts - i / fps) for i, pts in enumerate(timestamps)) > .001:
        raise ValueError(f'Readback timebase mismatch in {filename}')
    if abs(duration - count / fps) > .001 or (stream['width'], stream['height']) != (456, 282):
        raise ValueError(f'Readback dimensions or duration mismatch in {filename}')
    measured = []
    for expected, index in enumerate(sampled):
        decoded = readback(encoder, target, index)
        distances = [distance(decoded, sample) for sample in references]
        if distances.index(min(distances)) != expected or distances[expected] > 8:
            raise ValueError(f'Readback visual order mismatch in {filename}, frame {index}')
        measured.append({'frame': index, 'mean_gray_error': distances[expected], 'other_sample_errors': [error for i, error in enumerate(distances) if i != expected]})
    result = {**file_record(target), 'codec': stream['codec_name'], 'duration_seconds': duration,
              'width': stream['width'], 'height': stream['height'], 'rate': stream['avg_frame_rate'],
              'time_base': stream['time_base'], 'pts_seconds': timestamps, 'elapsed_encode_seconds': elapsed,
              'pixel_order_samples': measured}
    results.append(result)
    print(json.dumps(result), flush=True)

evidence = {'generated_at': datetime.now().astimezone().isoformat(),
            'encoder': run([encoder, '-version'], capture_output=True, text=True).stdout.splitlines()[0],
            'probe': run([probe, '-version'], capture_output=True, text=True).stdout.splitlines()[0],
            'frame_map': 'time(frame_number) = (frame_number - 1) / fps for 1-based PNG filenames',
            'input_sequence': [file_record(file) for file in sequence],
            'input_measurement': info, 'videos': results}
(output / 'video-manifest.json').write_text(json.dumps(evidence, indent=2), encoding='utf-8')
