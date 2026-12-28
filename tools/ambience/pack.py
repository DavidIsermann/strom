"""Pack the two original location-FX masters into one gapless, downsampled mono sound bank."""
from pathlib import Path
import subprocess
import sys
import numpy as np

# source, start, duration of the resulting loop, crossfade, high-pass corner
TAKES = {
    'table': (0, 1.1, 17, 1.5, 340),
    'bank': (0, 44.1, 14, 1.65, 130),
    'chain': (1, .8, 10, .75, 540),
    'hub': (1, 13.5, 8, .85, 460),
    'cafe': (1, 24.7, 10, 1.45, 205),
    'birds': (1, 43.8, 12, 1.65, 1100),
    'wetland': (0, 23.8, 16, 1.55, 350),
}
RATE = 24000
EDGE = RATE // 4

def decode(path, hz):
    raw = subprocess.check_output([
        'ffmpeg', '-v', 'error', '-i', str(path), '-af', f'highpass=f={hz}',
        '-ar', str(RATE), '-ac', '1', '-f', 'f32le', '-',
    ])
    return np.frombuffer(raw, '<f4')

def pack(masters, path):
    layers = []
    pos = 0
    for name, (source, start, seconds, overlap, hz) in TAKES.items():
        audio = decode(masters[source], hz)
        a, n, k = round(start * RATE), round(seconds * RATE), round(overlap * RATE)
        data = audio[a:a+n+k].astype('float64')
        assert len(data) == n+k and np.any(data)
        # Match the tail to the head across the first k samples. Start of the
        # resulting loop is a continuation of its last sample, including transients.
        angle = np.linspace(0, np.pi / 2, k)
        data[:k] = data[:k]*np.sin(angle) + data[n:]*np.cos(angle)
        clip = data[:n] - np.mean(data[:n])
        rms = np.sqrt(np.mean(clip**2))
        clip *= .118 / rms
        clip = .87*np.tanh(clip/.87)
        print(f'{name:>10} {pos+.25:5.2f}s {seconds:2d}s {20*np.log10(np.std(clip)):5.2f} dBFS')
        # Guards on both sides keep MP3 analysis windows away from adjacent takes.
        layers.extend((clip[-EDGE:], clip, clip[:EDGE]))
        pos += seconds + .5
    output = np.concatenate(layers)
    path.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run([
        'ffmpeg', '-v', 'error', '-y', '-ar', str(RATE), '-ac', '1',
        '-f', 'f32le', '-i', '-', '-codec:a', 'libmp3lame', '-b:a', '64k', str(path)
    ], input=output.astype('<f4').tobytes(), check=True)
    assert len(decode(path, 10)) == len(output)

if __name__ == '__main__':
    pack(sys.argv[1:3], Path('public/atmo/riverside.mp3'))
