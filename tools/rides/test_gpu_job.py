"""CPU-only tests for the shared rendering budget."""

import fcntl
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import gpu_job


class GraphicsBudget(unittest.TestCase):
    def test_cache_replacement_does_not_open_a_second_graphics_slot(self):
        with TemporaryDirectory() as root, \
                patch.object(gpu_job, 'host_memory', return_value={'availableMiB': 8192}):
            home = Path(root)
            old_lock = home / '.cache/strom-review/gpu.lock'
            with gpu_job.render_slot(home, 0):
                with old_lock.open('a') as other, self.assertRaises(BlockingIOError):
                    fcntl.flock(other, fcntl.LOCK_EX | fcntl.LOCK_NB)
                # The live renderer must remain the only one even after the cache is moved.
                old_lock.parent.rename(home / 'original-cache')
                with self.assertRaisesRegex(SystemExit, 'already active'):
                    with gpu_job.render_slot(home, 0):
                        self.fail('second render started')
            with gpu_job.render_slot(home, 0):
                self.assertTrue(old_lock.exists())

    def test_still_respects_runs_from_older_releases(self):
        with TemporaryDirectory() as root, \
                patch.object(gpu_job, 'host_memory', return_value={'availableMiB': 8192}):
            home = Path(root)
            old_lock = home / '.cache/strom-review/gpu.lock'
            old_lock.parent.mkdir(parents=True)
            with old_lock.open('a') as other:
                fcntl.flock(other, fcntl.LOCK_EX | fcntl.LOCK_NB)
                with self.assertRaisesRegex(SystemExit, 'already active'):
                    with gpu_job.render_slot(home, 0):
                        self.fail('did not respect the legacy lock')
            with gpu_job.render_slot(home, 0):
                self.assertTrue(old_lock.exists())

    def test_uses_available_pages_and_the_short_full_stall_average(self):
        with TemporaryDirectory() as root:
            proc = Path(root)
            (proc / 'pressure').mkdir()
            (proc / 'meminfo').write_text('MemFree:  890 kB\nMemAvailable:  5120100 kB\n')
            (proc / 'pressure/memory').write_text(
                'some avg10=97.50 avg60=2.1 avg300=0.1 total=333\n'
                'full avg10=4.52 avg60=32.0 avg300=19.3 total=127\n')
            self.assertEqual(gpu_job.host_memory(proc), {'availableMiB': 5000, 'stallPct': 4.52})

    def test_memory_reserve_applies_without_pressure_support(self):
        with TemporaryDirectory() as root:
            proc = Path(root)
            (proc / 'meminfo').write_text('MemAvailable: 1024000 kB\n')
            self.assertEqual(gpu_job.host_memory(proc), {'availableMiB': 1000})
            self.assertIn('RAM', gpu_job.memory_limit(gpu_job.host_memory(proc)))

    def test_room_to_start_and_lower_stop_threshold_while_in_progress(self):
        self.assertTrue(gpu_job.memory_limit({'availableMiB': 3400}, starting=True))
        self.assertFalse(gpu_job.memory_limit({'availableMiB': 3400}))
        self.assertTrue(gpu_job.memory_limit({'availableMiB': 4096, 'stallPct': 48}))
        self.assertTrue(gpu_job.memory_limit({'availableMiB': 8200, 'stallPct': 6}, starting=True))
        self.assertFalse(gpu_job.memory_limit({'availableMiB': 8200, 'stallPct': 6}))
        self.assertFalse(gpu_job.memory_limit({'availableMiB': 8400, 'stallPct': 0}, starting=True))

    def test_waiting_for_memory_leaves_lock_free_and_recovers(self):
        with TemporaryDirectory() as root, (Path(root) / 'gpu.lock').open('a') as lock:
            with (Path(root) / 'gpu.lock').open('a') as other:
                def ensure_free(_seconds):
                    fcntl.flock(other, fcntl.LOCK_EX | fcntl.LOCK_NB)
                    fcntl.flock(other, fcntl.LOCK_UN)
                budgets = [{'availableMiB': 950}, {'availableMiB': 9200}]
                with patch.object(gpu_job, 'host_memory', side_effect=budgets), \
                     patch.object(gpu_job.time, 'sleep', side_effect=ensure_free) as wait:
                    gpu_job.acquire(lock, 90)
                wait.assert_called_once()
                with self.assertRaises(BlockingIOError):
                    fcntl.flock(other, fcntl.LOCK_EX | fcntl.LOCK_NB)

    def test_immediate_refusal_leaves_gpu_free(self):
        with TemporaryDirectory() as root, (Path(root) / 'gpu.lock').open('a') as lock:
            with patch.object(gpu_job, 'host_memory', return_value={'availableMiB': 1000}), \
                 self.assertRaisesRegex(SystemExit, 'RAM'):
                gpu_job.acquire(lock, 0)
            with (Path(root) / 'gpu.lock').open('a') as other:
                fcntl.flock(other, fcntl.LOCK_EX | fcntl.LOCK_NB)

    def test_gpu_and_system_memory_are_both_checked(self):
        card = {'total': 2048, 'used': 900, 'temp': 60, 'availableMiB': 4500}
        self.assertFalse(gpu_job.reject(card))
        self.assertIn('memory', gpu_job.reject(dict(card, used=1900)))
        self.assertIn('thermal', gpu_job.reject(dict(card, temp=81)))
        self.assertIn('RAM', gpu_job.reject(dict(card, availableMiB=1000)))
        self.assertIn('pressure', gpu_job.reject(dict(card, stallPct=50)))


if __name__ == '__main__':
    unittest.main()
