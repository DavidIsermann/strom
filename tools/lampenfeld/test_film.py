"""Rechnet film.py an Kunstdaten nach. Braucht nur numpy, keine Filme."""

import contextlib
import io
import re
import unittest

import numpy as np

import film

METRES = np.arange(300) * 0.28  # 30 km/h bei 30 Bildern je Sekunde.
PLACES = 12
DUSK = np.array([0.072, 0.088, 0.128])
LAMP = np.array([1.06, 0.59, 0.274])


def shot(light, dusk=1.0, places=PLACES):
    """ln(Rot/Blau) und ln(Helligkeit) wie aus measure(), mit Korn und Pflasterton je Ort."""
    random = np.random.default_rng(7)
    light = np.broadcast_to(light, len(METRES))[:, None, None]
    dusk = np.broadcast_to(dusk, len(METRES))[:, None, None]
    colour = np.broadcast_to(dusk * DUSK + light * LAMP, (len(METRES), places, 3))
    colour = colour * random.uniform(0.6, 1.4, (1, places, 1)) * random.normal(1, 0.02, colour.shape)
    warm = np.log(colour[..., 0] / colour[..., 2])
    return warm, np.log(colour @ [0.2126, 0.7152, 0.0722])


def step(a, b):
    return np.where(METRES < 40, a, b)


def ramp(a, b, length=10):
    return np.interp(METRES, [40, 40 + length], [a, b])


def judge(light, dusk=1.0, role="licht"):
    return film.judge(*shot(light, dusk), METRES, role, BASE)


def patchy(a, b, count, places=20):
    """Eine Fläche, auf der count Orte das Licht b haben und die übrigen a."""
    one, two = shot(a, places=places), shot(b, places=places)
    return tuple(np.hstack([y[:, :count], x[:, count:]]) for x, y in zip(one, two))


def run(surfaces, blind=None):
    """report() für [(Rolle, Oberfläche, (warm, luma))]: Rückgabewert und Ausdruck."""
    ends = np.cumsum([w.shape[1] for _, _, (w, _) in surfaces])
    groups = [slice(a, b) for a, b in zip([0, *ends], ends)]
    patches = [
        {"name": f"Laterne {n} m", "surface": surface, "role": role}
        for n, (role, surface, _) in enumerate(surfaces)
    ]
    warm, luma = (np.hstack([data[k] for *_, data in surfaces]) for k in (0, 1))
    out = io.StringIO()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
        try:
            code = film.report(patches, groups, ["neu.mp4"], [warm], [luma], METRES, blind)
        except SystemExit as stop:
            code = stop.code
    return code, out.getvalue()


def hidden(places=PLACES):
    return tuple(np.full((len(METRES), places), np.nan) for _ in range(2))


CONTROL = ("kontrolle", "boden", shot(0))
BASE = np.log(DUSK[0] / DUSK[2])


class Jumps(unittest.TestCase):
    def test_flags_every_sudden_change(self):
        for a, b in [(0, 1), (0.5, 1.5), (1, 2), (1, 0)]:
            with self.subTest(a=a, b=b):
                one = judge(step(a, b))
                self.assertIn("Sprung", one["faults"][0])
                self.assertIn("bei 40 m", one["faults"][0])
        # Umgebungslicht und Laterne gemeinsam doppelt so hell: Die Farbe bleibt gleich.
        both = judge(step(1, 2), step(1, 2))
        self.assertLess(abs(both["slow"]), 0.05)
        self.assertAlmostEqual(both["fast"], np.log(2), delta=0.05)
        self.assertIn("Sprung", both["faults"][0])

    def test_tells_a_slow_fade_from_a_jump(self):
        fade, hard = judge(ramp(0.2, 1, 15)), judge(step(0.2, 1))
        self.assertIn("Farbwechsel", fade["faults"][0])
        self.assertLess(abs(fade["fast"]), film.SUDDEN)
        self.assertGreater(abs(hard["fast"]), 3 * abs(fade["fast"]))
        self.assertEqual(judge(ramp(1, 2))["faults"], [])

    def test_ignores_steady_light_and_a_walker(self):
        self.assertEqual(judge(1)["faults"], [])
        light = np.ones(len(METRES))
        light[100:104] = 0
        self.assertEqual(judge(light)["faults"], [])

    def test_hints_at_a_jump_on_part_of_a_surface(self):
        for count, found in [(4, 0), (9, 2), (11, 1)]:
            with self.subTest(count=count):
                code, text = run([CONTROL, ("licht", "boden", patchy(1, step(0, 1), count))])
                self.assertEqual(code, found)
                hint = re.search(r"\? 45% der Orte springen bei (39|40) m", text)
                self.assertEqual(hint is not None, count == 9)

    def test_hints_at_a_flickering_lamp(self):
        for gone in (1, 2):
            with self.subTest(gone=gone):
                light = np.where(np.arange(len(METRES)) % 12 < gone, 0, 1)
                code, text = run([CONTROL, ("licht", "boden", shot(light))])
                self.assertEqual(code, 2)
                self.assertIn(f"Helligkeit in {25 * gone} Bildern kurz anders, zuerst Bild 0", text)


class Level(unittest.TestCase):
    def test_flags_a_lit_surface_that_stays_dark(self):
        code, text = run([CONTROL, ("licht", "boden", shot(0))])
        self.assertEqual(code, 1)
        self.assertIn("* kein Laternenlicht auf 100% der Orte", text)
        self.assertEqual(run([CONTROL, ("licht", "boden", shot(1))])[0], 0)

    def test_hints_at_a_partly_wrong_level(self):
        code, text = run([CONTROL, ("licht", "boden", patchy(1, 0, 6))])
        self.assertEqual(code, 2)
        self.assertIn("? kein Laternenlicht auf 30% der Orte", text)
        code, text = run([CONTROL, ("dunkel", "mauer", patchy(0, 0.8, 6))])
        self.assertEqual(code, 2)
        self.assertIn("? Laternenlicht von hinten auf 30% der Orte", text)

    def test_needs_a_control_of_the_same_surface(self):
        code, text = run([CONTROL, ("licht", "mauer", shot(1))])
        self.assertEqual(code, 2)
        self.assertIn("Niveau ungeprüft", text)


class Pose(unittest.TestCase):
    def misses(self, wrong=lambda m: False, gap=lambda m: False):
        frames = range(0, len(METRES), 5)
        return [(i, 7.0 if wrong(METRES[i]) else 0.9) for i in frames for _ in range(3) if not gap(METRES[i])]

    def test_finds_a_shift_in_a_part_of_the_ride(self):
        self.assertLess(film.pose(self.misses(), METRES)[0][0], film.POSE)
        late = self.misses(lambda m: m > 60)
        self.assertLess(np.median([miss for _, miss in late]), film.POSE)
        self.assertGreater(film.pose(late, METRES)[0][0], film.POSE)

    def test_names_sections_without_lamps(self):
        worst, blind = film.pose(self.misses(gap=lambda m: 27 < m < 60), METRES)
        self.assertLess(worst[0], film.POSE)
        self.assertEqual(blind, ["28 bis 42 m", "42 bis 56 m"])
        self.assertEqual(run([CONTROL, ("licht", "boden", shot(1))], [blind])[0], 2)
        self.assertIsNone(film.pose([], METRES)[0])


class Wall(unittest.TestCase):
    def test_flags_steady_light_only_where_none_can_arrive(self):
        self.assertEqual(judge(0, role="dunkel")["faults"], [])
        self.assertEqual(judge(0.8, role="dunkel")["faults"], ["Laternenlicht von hinten auf 100% der Orte"])
        self.assertEqual(judge(0.8)["faults"], [])


class Report(unittest.TestCase):
    def test_passes_only_with_enough_surfaces(self):
        lit = ("licht", "boden", shot(1))
        lost = ("licht", "boden", hidden())
        few = ("licht", "boden", shot(1, places=film.LEAST - 1))
        code, text = run([CONTROL, lit, lost])
        self.assertEqual(code, 0)
        self.assertIn("boden 1 von 2", text)
        code, text = run([CONTROL, lit, lost, few])
        self.assertEqual(code, 2)
        self.assertIn("boden 1 von 3", text)
        self.assertIn("Nicht oder zu kurz im Bild: 2 m boden, 3 m boden", text)
        # Die gut sichtbare Mauer gleicht den fehlenden Boden nicht aus.
        wall = ("dunkel", "mauer", shot(0))
        self.assertEqual(run([CONTROL, lit, lost, few, wall, wall, wall])[0], 2)

    def test_a_fault_counts_despite_low_coverage(self):
        lost = ("licht", "boden", hidden())
        code, text = run([CONTROL, ("licht", "boden", shot(step(1, 2))), lost, lost])
        self.assertEqual(code, 1)
        self.assertIn("auffällige Flächen: 1", text)
        self.assertEqual(run([CONTROL, ("dunkel", "mauer", shot(0.8))])[0], 1)

    def test_refuses_without_a_calm_control(self):
        lit = ("licht", "boden", shot(1))
        self.assertEqual(run([lit])[0], 2)
        restless = ("kontrolle", "boden", shot(0, step(1, 2)))
        code, text = run([restless, lit])
        self.assertEqual(code, 2)
        self.assertIn("belegen deshalb nichts", text)

    def test_shows_how_long_a_surface_is_in_view(self):
        brief = shot(step(1, 0))
        for values in brief:
            values[METRES > 12] = np.nan
        code, text = run([CONTROL, ("licht", "boden", brief)])
        self.assertEqual(code, 0)
        self.assertIn("Fahrt 0 bis 12 m, 14% der Bilder", text)


if __name__ == "__main__":
    unittest.main()
