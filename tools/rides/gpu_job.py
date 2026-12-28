#!/usr/bin/env python3
"""Profile one local Linux render job with nvidia-smi, leaving headroom on Linux."""

import argparse
from contextlib import contextmanager
import fcntl
import json
import os
from pathlib import Path
import signal
import subprocess
import sys
import time

# Conservative budgets for offline tests, not the hardware's rated limits.
MAX_MEMORY = 0.88
MAX_C = 80
COLUMNS = 'memory.used,memory.total,utilization.gpu,temperature.gpu,clocks.current.graphics,power.draw'


def host_memory(proc=Path('/proc')):
    # Available includes reclaimable caches. MemFree alone would make a healthy
    # machine that has read a few large terrain files look dangerously full.
    info = (proc / 'meminfo').read_text()
    available = next(int(row.split()[1]) for row in info.splitlines()
                     if row.startswith('MemAvailable:'))
    sample = dict(availableMiB=available // 1024)
    try:
        pressure = (proc / 'pressure/memory').read_text()
    except FileNotFoundError:
        return sample  # Linux kernels built without PSI
    for row in pressure.splitlines():
        if row.startswith('full '):
            fields = dict(pair.split('=', 1) for pair in row.split()[1:])
            sample['stallPct'] = float(fields['avg10'])
    return sample


def memory_limit(sample, starting=False):
    # Allow for Chrome, ANGLE and Vite together. Once the scene is loaded,
    # avoid bouncing around the launch threshold as their allocations grow.
    if sample['availableMiB'] < (5120 if starting else 1536):
        return 'system RAM budget'
    if sample.get('stallPct', 0) >= (5 if starting else 15):
        return 'system memory pressure'
    return ''


@contextmanager
def render_slot(home, wait):
    # The cache can move independently of an active run. Keep its old lock
    # for compatibility with older launchers, but never rely on it alone.
    state = home / '.local/state/strom'
    cache = home / '.cache/strom-review'
    for folder in (state, cache):
        folder.mkdir(mode=0o700, exist_ok=True, parents=True)
    with (state / 'gpu.lock').open('a') as lock, (cache / 'gpu.lock').open('a') as legacy:
        acquire(lock, wait, legacy)
        yield


def acquire(lock, wait, legacy=None):
    # Keep one deadline across contention for the GPU and for ordinary RAM.
    # Do not keep the GPU locked while waiting for unrelated work to finish.
    def wait_expired(_signum, _frame):
        raise SystemExit('Timed out waiting for graphics or system memory')

    previous = signal.signal(signal.SIGALRM, wait_expired)
    try:
        signal.alarm(wait)
        while True:
            mode = fcntl.LOCK_EX if wait else fcntl.LOCK_EX | fcntl.LOCK_NB
            fcntl.flock(lock, mode)
            if legacy is not None:
                fcntl.flock(legacy, mode)
            reason = memory_limit(host_memory(), starting=True)
            if not reason:
                return
            if legacy is not None:
                fcntl.flock(legacy, fcntl.LOCK_UN)
            fcntl.flock(lock, fcntl.LOCK_UN)
            if not wait:
                raise SystemExit('Not starting: ' + reason)
            time.sleep(2)
    except BlockingIOError:
        raise SystemExit('A Strom graphics job is already active')
    finally:
        signal.alarm(0)
        signal.signal(signal.SIGALRM, previous)


def read_card():
    values = subprocess.check_output([
        'nvidia-smi', '-i', '0', '--query-gpu=' + COLUMNS,
        '--format=csv,nounits,noheader',
    ], timeout=5, text=True).strip().split(',')
    used, total, load, temp, clock = map(int, values[:5])
    try:
        watts = float(values[5])
    except ValueError:
        watts = None
    return dict(at=time.time(), used=used, total=total, load=load, temp=temp, clock=clock, watts=watts,
                **host_memory())


def reject(card):
    if card['temp'] >= MAX_C:
        return 'thermal budget'
    if card['used'] >= card['total'] * MAX_MEMORY:
        return 'memory budget'
    return memory_limit(card)


def stop_child(job):
    # Only the foreground test and its private process group. Never touch the
    # sign-in session, the compositor or someone else's browser.
    for sig in (signal.SIGINT, signal.SIGTERM, signal.SIGKILL):
        if job.poll() is not None:
            return
        try:
            os.killpg(job.pid, sig)
            job.wait(timeout=6)
        except subprocess.TimeoutExpired:
            continue
        except ProcessLookupError:
            return


def run(args):
    with args.output.open('x') as out:
        first = read_card()
        print(json.dumps(first), file=out, flush=True)
        reason = reject(first) or memory_limit(first, starting=True)
        if reason:
            raise SystemExit('Not starting: ' + reason)
        start = time.monotonic()
        job = subprocess.Popen(args.command, start_new_session=True)
        peak = first['used']
        warm = first['temp']
        busy = 0
        count = 0
        try:
            while True:
                reading = read_card()
                print(json.dumps(reading), file=out, flush=True)
                peak = max(peak, reading['used'])
                warm = max(warm, reading['temp'])
                busy = max(busy, reading['load'])
                count += 1
                if reject(reading):
                    raise SystemExit('Stopping render: ' + reject(reading))
                if time.monotonic() - start > args.seconds:
                    raise SystemExit('Stopping render: time budget')
                try:
                    return job.wait(timeout=0.75)
                except subprocess.TimeoutExpired:
                    pass
        finally:
            stop_child(job)
            print(json.dumps(dict(samples=count, peakMiB=peak, peakC=warm, peakGPU=busy,
                                  elapsed=round(time.monotonic() - start, 2))), flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--seconds', default=600, type=int)
    parser.add_argument('--wait', default=0, type=int, help='Seconds to wait for GPU access and free memory')
    parser.add_argument('output', type=Path, help='Fresh JSONL log outside the repository')
    parser.add_argument('command', nargs=argparse.REMAINDER, help='Program and arguments')
    args = parser.parse_args()
    if not args.command or args.seconds <= 0 or args.wait < 0:
        parser.error('A command, positive timeout and non-negative wait time are required')
    args.output.parent.mkdir(exist_ok=True, parents=True)
    with render_slot(Path.home(), args.wait):
        return run(args)


if __name__ == '__main__':
    def interrupted(signum, _frame):
        raise SystemExit(128 + signum)

    signal.signal(signal.SIGTERM, interrupted)
    signal.signal(signal.SIGHUP, interrupted)
    sys.exit(main())
