#!/usr/bin/env python3
"""Trennt Flimmern von Bewegung in fertigen Filmen der Jafféstraße.

    python3 flimmern.py kamera.json film.mjpg [--abstand 2] [--start 15]
        [--schritt 30] [--ausgabe ordner]

kamera.json schreibt kamera.test.ts aus dem Protokoll der Aufnahme. Der Film
wird nur gelesen. Braucht numpy, scipy und Pillow. Verfahren und Grenzen
stehen in der README.
"""

import argparse
import io
import json
import mmap
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import (
    binary_dilation,
    gaussian_filter,
    map_coordinates,
    maximum_filter,
    minimum_filter,
    spline_filter,
    zoom,
)

WIDTH, HEIGHT = 1600, 900
ROWS = slice(100, 700)  # Darüber Himmel, darunter Fahrbahn und Schatten.
COLS = slice(700, 1600)  # Vom Fluchtpunkt der Straße bis zum rechten Rand.
SHAPE = ROWS.stop - ROWS.start, COLS.stop - COLS.start
CUT = 75  # Kantenlänge der vergrößerten Ausschnitte in Pixeln.
FIELD = 50  # Kantenlänge der Felder in Pixeln, nach denen Fundstellen sortiert werden.
RIDER = 0.32, 1.65, 0.6  # Halbe Breite, Höhe und halbe Länge von Rad und Fahrer in Metern.
SOFT = 0.7  # Weichzeichner in Pixeln gegen JPEG-Rauschen und Fehler beim Verschieben.
BLINK = 12  # Ab so vielen Stufen von 255 zählt ein kurzer Wechsel.
NEAREST = 4.0  # Kleinste gesuchte Entfernung in Metern.
LEVELS = 36
DOTS = 4  # Ab so vielen Stufen Ausschlag zählt ein feststehendes Punktraster.
FAR = 200.0  # Bis zu dieser Entfernung in Metern werden Zaun, Bewuchs und Drähte zugeordnet.
WIDE = 12.0  # Weichzeichner in Pixeln für weiträumige Helligkeitswechsel.
LIGHT = 3  # Ab so vielen Stufen zählt ein weiträumiger Wechsel.
LUMA = np.array([0.299, 0.587, 0.114], np.float32)


class Camera:
    def __init__(self, ride, index):
        frame = ride["frames"][index]
        self.eye = np.array(frame["eye"])
        ahead = np.array(frame["aim"]) - self.eye
        ahead /= np.linalg.norm(ahead)
        right = np.cross(ahead, [0, 1, 0])
        right /= np.linalg.norm(right)
        self.axes = np.array([right, np.cross(ahead, right), ahead])  # Rechts, unten, voraus.
        self.focal = HEIGHT / 2 / np.tan(np.radians(frame["fov"] / 2))
        self.centre = WIDTH * (0.5 - frame["shift"][0]), HEIGHT * (0.5 - frame["shift"][1])

    def project(self, points):
        """Bildort und Tiefe von Punkten der Welt, im Ausschnitt gemessen."""
        v = (points - self.eye) @ self.axes.T
        depth = v[..., 2]
        with np.errstate(divide="ignore", invalid="ignore"):
            x = self.centre[0] + self.focal * v[..., 0] / depth - COLS.start
            y = self.centre[1] + self.focal * v[..., 1] / depth - ROWS.start
        return x, y, depth

    def rays(self, half):
        """Strahlen durch das Bild mit Tiefe 1, in Weltrichtung."""
        k = 2 if half else 1
        y, x = np.mgrid[ROWS.start : ROWS.stop : k, COLS.start : COLS.stop : k].astype(np.float32)
        x, y = (x - self.centre[0]) / self.focal, (y - self.centre[1]) / self.focal
        return np.stack([x, y, np.ones_like(x)], -1) @ self.axes.astype(np.float32)

    def place(self, rays, near, eye, half):
        """Bildort des Strahls von eye bei Kehrwert der Tiefe near."""
        k = 2 if half else 1
        v = rays @ self.axes.T.astype(np.float32)
        t = (self.axes @ (eye - self.eye)).astype(np.float32)
        depth = v[..., 2] + near * t[2]
        x = self.centre[0] + self.focal * (v[..., 0] + near * t[0]) / depth
        y = self.centre[1] + self.focal * (v[..., 1] + near * t[1]) / depth
        return [(y - ROWS.start) / k, (x - COLS.start) / k]


def sample(image, at, order=1):
    return map_coordinates(image, at, order=order, mode="nearest", output=np.float32)


def distances(grey, cameras):
    """Kehrwert der Tiefe je Pixel in halber Auflösung. Die Szene steht, die
    Kamera ist bekannt, also bleibt je Pixel nur die Entfernung offen."""
    small = [gaussian_filter(v, 0.8)[::2, ::2] for v in grey]
    # Ohne örtliche Grundhelligkeit. Sonst sucht sich ein aufblinkendes Pixel
    # eine falsche Entfernung, in der es zufällig passt.
    small = [v - gaussian_filter(v, 6.0, truncate=2.0) for v in small]
    rays = cameras[1].rays(True)

    def cost(near):
        miss = 0
        for k in (0, 2):
            at = cameras[k].place(rays, near, cameras[1].eye, True)
            miss = miss + np.minimum(abs(small[1] - sample(small[k], at)), 40)
        return gaussian_filter(miss, 2.0, truncate=2.0)

    levels = np.linspace(0, 1, LEVELS) ** 1.5 / NEAREST
    best, near = np.full(small[0].shape, np.inf, np.float32), np.zeros_like(small[0])
    gap = np.zeros_like(near)
    for i, level in enumerate(levels):
        c = cost(np.float32(level))
        better = c < best
        best[better], near[better] = c[better], level
        gap[better] = levels[min(i + 1, LEVELS - 1)] - levels[max(i - 1, 0)]
    gap /= 4
    for _ in range(3):  # Zwischenstufen.
        for sign in (-1, 1):
            trial = np.maximum(near + sign * gap, 0)
            c = cost(trial)
            better = c < best
            best, near = np.where(better, c, best), np.where(better, trial, near)
        gap /= 2
    return near


def compare(frames, cameras):
    """Je Pixel: kurzer Wechsel der Helligkeit (mit Vorzeichen) und der Farbe,
    roher Bildunterschied, Rest nach Abzug der Bewegung mit Vorzeichen."""
    rgb = [gaussian_filter(v.astype(np.float32), (SOFT, SOFT, 0)) for v in frames]
    grey = [v @ LUMA for v in rgb]
    near = distances(grey, cameras)
    rays = cameras[1].rays(False)
    # An Rändern gehört ein Pixel mal zum Laub, mal zum Hintergrund. Gezählt
    # wird nur, was mit keiner Entfernung aus der Nachbarschaft zu erklären ist.
    choices = [zoom(v, 2, order=1) for v in (near, maximum_filter(near, 7), minimum_filter(near, 7))]

    def pulse(channel):
        """Kleinere Abweichung von beiden Nachbarn, wenn beide gleich gerichtet
        sind. Eine Verdeckung passt zu einem der Nachbarn und fällt so heraus."""
        curves = [spline_filter(channel[k], 3, np.float32) for k in (0, 2)]
        value, rest = np.full(near.size * 4, np.inf, np.float32), None
        sign = np.zeros_like(value)
        open_ = np.arange(value.size)
        for near_ in choices:
            r, w, now = rays.reshape(-1, 3)[open_], near_.ravel()[open_], channel[1].ravel()[open_]
            a, b = (
                now - map_coordinates(v, at, prefilter=False, mode="nearest")
                for v, at in zip(curves, (cameras[k].place(r, w, cameras[1].eye, False) for k in (0, 2)))
            )
            rest = a if rest is None else rest
            sign[open_] = np.sign(a)
            value[open_] = np.minimum(value[open_], np.where(a * b > 0, np.minimum(abs(a), abs(b)), 0))
            open_ = open_[value[open_] > BLINK / 2]
        return (value * sign).reshape(channel[1].shape), rest.reshape(channel[1].shape)

    light, rest = pulse(grey)
    colour = np.maximum(*(abs(pulse([v[..., k] - g for v, g in zip(rgb, grey)])[0]) for k in (0, 2)))
    return light, colour, abs(grey[1] - grey[0]), rest


def raster(frames):
    """Punktmuster mit zwei Pixeln Abstand, das am Bildschirm klebt. So blendet
    die Grafikkarte Bäume über. Eine Entfernung im Unendlichen erklärt es, als
    Blinken zählt es deshalb nicht."""
    # Nur der schräge Anteil zählt. Waagrechte und senkrechte Kanten haben keinen.
    y, x = np.ogrid[: SHAPE[0], : SHAPE[1]]
    wave = (1 - 2 * ((x + y) % 2)).astype(np.float32)
    parts = [gaussian_filter((v.astype(np.float32) @ LUMA) * wave, 2.5, mode="mirror") for v in frames]
    return (np.minimum.reduce(parts) > DOTS) | (np.maximum.reduce(parts) < -DOTS)


def regions(ride, index, camera, image):
    """Flächen im Bild aus der Geometrie des Spiels. Blätter sind im Spiel aus
    Rechtecken ausgeschnitten, dort entscheidet zusätzlich die Farbe."""
    kinds = {"rail": 1, "wire": 2, "fence": 3, "scrub": 4, "grass": 5, "hedge": 6}
    solid, leaves = (Image.new("L", (SHAPE[1], SHAPE[0])) for _ in range(2))
    pens = ImageDraw.Draw(solid), ImageDraw.Draw(leaves)
    faces = []
    for name, kind in kinds.items():
        x, y, depth = camera.project(np.array(ride["quads"][name]).reshape(-1, 4, 3))
        seen = (depth.min(1) > 1) & (depth.min(1) < FAR)
        x, y, depth = x[seen], y[seen], depth[seen]
        seen = (x.max(1) > 0) & (x.min(1) < SHAPE[1]) & (y.max(1) > 0) & (y.min(1) < SHAPE[0])
        corners = np.stack([x[seen], y[seen]], -1).reshape(-1, 8)
        faces += [(d, kind, c) for d, c in zip(depth[seen].mean(1), corners.tolist())]
    for _, kind, corners in sorted(faces, key=lambda v: -v[0]):  # Nahes überdeckt Fernes.
        if kind < 4:
            pens[0].polygon(corners, fill=kind)
        if kind > 2:
            pens[1].polygon(corners, fill=kind if kind > 3 else 0)
    solid, leaves = np.array(solid), np.array(leaves)

    r, g, b = np.moveaxis(image.astype(int), -1, 0)
    leaf = binary_dilation((g - b > 22) & (g >= r - 14), iterations=2)
    frame = ride["frames"][index]
    along, (wide, high, long) = np.array([frame["along"][0], 0, frame["along"][1]]), RIDER
    across = np.array([-along[2], 0, along[0]])
    box = [
        frame["rider"] + a * wide * across + b * long * along + np.array([0, c, 0])
        for a in (-1, 1) for b in (-1, 1) for c in (-0.1, high)
    ]
    x, y, _ = camera.project(np.array(box))
    v, u = np.ogrid[: SHAPE[0], : SHAPE[1]]
    rider = (u > x.min()) & (u < x.max()) & (v > y.min()) & (v < y.max())
    # Fuß des Zauns. Links davon liegt die Straße.
    x, y, depth = camera.project(np.array(ride["line"]))
    ahead = (depth > 4) & (depth < FAR)
    order = np.argsort(x[ahead])
    foot = np.interp(np.arange(SHAPE[1]), x[ahead][order], y[ahead][order], left=np.nan)
    paved = np.isfinite(foot) & (v > foot)

    areas = {
        "Rad und Fahrer": rider,
        "Oberleitung": binary_dilation(solid == 2),
        "Gras am Zaunfuß": (leaves == 5) & leaf,
        "Gestrüpp am Zaun": (leaves == 4) & leaf,
        "Gebüsch an den Gleisen": (leaves == 6) & leaf,
        "Gehweg und Bordstein": paved,
        "Zaun": binary_dilation(solid == 3),
        "Bäume": leaf,
        "Gleise": solid == 1,
        "Himmel, Häuser, Gelände": np.isfinite(foot),
        "Straße und Ferne": np.ones(SHAPE, bool),
    }
    free = np.ones(SHAPE, bool)
    for name, area in areas.items():  # Jedes Pixel zählt einmal, die erste Fläche gilt.
        areas[name] = area & free
        free &= ~area
    return areas


class Film:
    """Einzelne JPEG aus einem MJPEG-Film, ohne den Rest zu entpacken."""

    def __init__(self, path):
        with open(path, "rb") as f:
            self.data = mmap.mmap(f.fileno(), 0, access=mmap.ACCESS_READ)
        starts = [m.start() for m in re.finditer(b"\xff\xd8\xff", self.data)]
        self.parts = list(zip(starts, starts[1:] + [len(self.data)]))

    def __len__(self):
        return len(self.parts)

    def open(self, index):
        return Image.open(io.BytesIO(self.data[slice(*self.parts[index])]))

    def crop(self, index):
        image = np.asarray(self.open(index).convert("RGB"))
        assert image.shape[:2] == (HEIGHT, WIDTH), image.shape
        return image[ROWS, COLS]

    def brightness(self):
        """Mittlere Helligkeit je Bild für Himmel, Mitte und Fahrbahn."""
        rows = []
        for index in range(len(self)):
            small = self.open(index)
            small.draft("L", (WIDTH // 8, HEIGHT // 8))
            v = np.asarray(small.convert("L"), np.float32)
            rows.append([part.mean() for part in np.array_split(v, 3)])
        return np.array(rows)


def daylight(film):
    """Helligkeit des ganzen Bilds, getrennt vom Blinken einzelner Kanten."""
    v = film.brightness()
    result = {}
    for name, c in zip(("oben", "Mitte", "unten"), v.T):
        pulse = c[1:-1] - (c[:-2] + c[2:]) / 2  # Wechsel für nur ein Bild.
        step = np.diff(c)
        result[name] = {
            "von": float(c.min()),
            "bis": float(c.max()),
            "sprung": float(abs(step).max()),
            "sprungBild": int(abs(step).argmax() + 1),
            "puls": float(abs(pulse).max()),
            "pulsBild": int(abs(pulse).argmax() + 1),
        }
    return result


# Wie viele Fundstellen je Fläche die Karte zeigt.
SHOWN = {"alle Flächen": 2, "Zaun": 1, "Oberleitung": 1, "Gestrüpp am Zaun": 1, "Gras am Zaunfuß": 1, "Bäume": 1}
COLUMNS = "pixel", "roh", "rest", "blinken", "heller", "farbe", "licht", "raster"


def measure(path, ride, gap, start, step, folder):
    film = Film(path)
    if len(film) != len(ride["frames"]):
        sys.exit(f"{path}: {len(film)} Bilder, aber {len(ride['frames'])} Kameras")
    samples, spots, marks, probe = [], [], {}, np.zeros(2, int)
    hits = {"Blinken": np.zeros(SHAPE, np.uint16), "Raster": np.zeros(SHAPE, np.uint16)}
    for count, index in enumerate(range(max(start, gap), len(film) - gap, step)):
        cameras = [Camera(ride, index + k) for k in (-gap, 0, gap)]
        frames = [film.crop(index + k) for k in (-gap, 0, gap)]
        light, colour, raw, rest = compare(frames, cameras)
        blink = abs(light) > BLINK
        broad = abs(gaussian_filter(np.clip(rest, -40, 40), WIDE, truncate=2)) > LIGHT
        dots = raster(frames)
        areas = regions(ride, index, cameras[1], frames[1])
        masks = raw > BLINK, abs(rest) > BLINK, blink, blink & (light > 0), colour > BLINK, broad, dots
        table = {k: [int(v.sum()), *(int(m[v].sum()) for m in masks)] for k, v in areas.items()}
        samples.append({"bild": index, "meter": ride["frames"][index]["metres"], "flaechen": table})
        still = ~areas["Rad und Fahrer"]
        hits["Blinken"] += blink & still
        hits["Raster"] += dots & still
        for kind, name in [*(("Blinken", v) for v in areas if v != "Rad und Fahrer"), ("Raster", "alle Flächen")]:
            mask = blink & areas[name] if kind == "Blinken" else dots & still
            fields = mask.reshape(-1, FIELD, SHAPE[1] // FIELD, FIELD).sum((1, 3))
            r, c = np.unravel_index(fields.argmax(), fields.shape)
            x, y = (int(v) for v in (c * FIELD + FIELD // 2 + COLS.start, r * FIELD + FIELD // 2 + ROWS.start))
            spots.append({"art": kind, "flaeche": name, "pixel": int(fields[r, c]), "bild": index, "x": x, "y": y})
            marks[kind, name, index, x, y] = mask[cut(x, y)]
        if count % 5 == 0:  # Gegenprobe mit eingesetzten Flecken.
            y, x = np.indices(SHAPE) % 20
            spot = (y < 6) & (x < 6)
            fake = frames[1].astype(np.float32) + 30 * spot[..., None]
            found = abs(compare([frames[0], fake, frames[2]], cameras)[0]) > BLINK
            spot &= ~areas["Rad und Fahrer"]
            probe += spot.sum(), (found & spot).sum()
    if not samples:
        sys.exit(f"{path}: keine Bilder")
    spots.sort(key=lambda v: -v["pixel"])
    result = {
        "film": str(path), "abstand": gap, "schritt": step, "gegenprobe": float(probe[1] / probe[0]),
        "spalten": COLUMNS, "stichproben": samples, "fundstellen": spots, "helligkeit": daylight(film),
    }
    report(result, ride["fps"])
    if folder:
        folder.mkdir(parents=True, exist_ok=True)
        name = f"{Path(path).stem}-abstand{gap}"
        (folder / f"{name}.json").write_text(json.dumps(result))
        chart(film, spots, marks, hits, gap, ride["fps"]).save(folder / f"{name}.jpg", quality=92)


def report(result, fps):
    samples = result["stichproben"]
    print(f"{result['film']}: {len(samples)} Stichproben, Abstand {result['abstand']}")
    print(f"Anteil der Pixel über {BLINK} Stufen in Prozent. ± ist der Standardfehler über die Stichproben.")
    print(f"{'Fläche':25}{'Pixel':>8}{'roh':>7}{'Rest':>7}{'Blinken':>15}{'heller':>8}{'Farbe':>7}{'Licht':>7}{'Raster':>8}{'Bild max':>10}")
    for name in samples[0]["flaechen"]:
        v = np.array([s["flaechen"][name] for s in samples], float)
        if not v[:, 0].sum():
            continue
        share = 100 * v.sum(0) / v[:, 0].sum()
        spread = 100 * (v[:, 3] - share[3] / 100 * v[:, 0]).std() / v[:, 0].mean() / np.sqrt(len(v))
        print(
            f"{name:25}{v[:, 0].mean():8.0f}{share[1]:7.1f}{share[2]:7.2f}{share[3]:8.3f} ±{spread:5.3f}"
            f"{share[4]:8.3f}{share[5]:7.3f}{share[6]:7.2f}{share[7]:8.2f}{samples[int(v[:, 3].argmax())]['bild']:10}"
        )
    print(f"Gegenprobe: {100 * result['gegenprobe']:.0f} % der eingesetzten Flecken (6 Pixel, 30 Stufen) gefunden")
    print(f"Stärkste Felder ohne Fahrer, {FIELD} × {FIELD} Pixel:")
    for kind, name in dict.fromkeys((v["art"], v["flaeche"]) for v in result["fundstellen"]):
        some = [v for v in result["fundstellen"] if (v["art"], v["flaeche"]) == (kind, name)][:3]
        text = (f"Bild {v['bild']:3} ({v['bild'] / fps:5.2f} s) x {v['x']:4} y {v['y']} {v['pixel']:4} Pixel" for v in some)
        print(f"  {kind} {name:24}" + "   ".join(text))
    dots = [(sum(v[7] for v in s["flaechen"].values()), s["bild"]) for s in samples]
    print(f"Punktraster je Bild: im Mittel {np.mean([v[0] for v in dots]):.0f} Pixel, höchstens {max(dots)[0]} (Bild {max(dots)[1]})")
    print("Helligkeit des ganzen Bilds, alle Bilder, in Stufen:")
    for name, v in result["helligkeit"].items():
        print(
            f"  {name:6}{v['von']:6.1f} bis {v['bis']:5.1f}, größter Sprung {v['sprung']:.2f} (Bild {v['sprungBild']}),"
            f" größter Puls {v['puls']:.2f} (Bild {v['pulsBild']})"
        )


def cut(x, y):
    """Umgebung einer Fundstelle im Ausschnitt."""
    left = min(max(x - COLS.start - CUT // 2, 0), SHAPE[1] - CUT)
    up = min(max(y - ROWS.start - CUT // 2, 0), SHAPE[0] - CUT)
    return slice(up, up + CUT), slice(left, left + CUT)


def chart(film, spots, marks, hits, gap, fps):
    """Karte: Häufung über die Fahrt, darunter die stärksten Stellen im Bild
    davor, im Bild selbst, danach und mit den Treffern, vergrößert. Blinken gelb, Punktraster lila."""
    font = ImageFont.truetype("DejaVuSans.ttf", 14)
    paint, chosen = {"Blinken": [255, 220, 0], "Raster": [255, 0, 255]}, []
    for name in SHOWN:
        some = []
        for v in spots:
            apart = all(abs(v["bild"] - w["bild"]) > fps for w in some)
            if v["flaeche"] == name and v["pixel"] and len(some) < SHOWN[name] and apart:
                some.append(v)
        chosen += some
    size = 4 * CUT
    view = Image.new("RGB", (max(SHAPE[1], 4 * size + 30), SHAPE[0] + len(chosen) * (size + 22)), "white")
    ground = film.crop(chosen[0]["bild"]) * 0.45
    for kind, count in hits.items():
        heat = np.minimum(1, maximum_filter(count, 3 if kind == "Blinken" else 1) / 5)[..., None]
        ground = ground * (1 - heat) + heat * paint[kind]
    view.paste(Image.fromarray(ground.astype(np.uint8)), (0, 0))
    pen = ImageDraw.Draw(view)
    for n, v in enumerate(chosen):
        x, y, top = v["x"] - COLS.start, v["y"] - ROWS.start, SHAPE[0] + n * (size + 22)
        pen.rectangle([x - 25, y - 25, x + 25, y + 25], outline="red", width=2)
        pen.text((x - 22, y - 24), str(n + 1), fill="white", font=font)
        text = f"{n + 1}: {v['art']}, {v['flaeche']}, Bild {v['bild']} ({v['bild'] / fps:.2f} s), x {v['x']}, y {v['y']}, {v['pixel']} Pixel"
        pen.text((4, top + 2), text + f"   Bilder {v['bild'] - gap}, {v['bild']}, {v['bild'] + gap}", fill="black", font=font)
        parts = [film.crop(v["bild"] + k * gap)[cut(v["x"], v["y"])] for k in (-1, 0, 1)]
        parts.append((parts[1] * 0.4).astype(np.uint8))
        parts[3][marks[v["art"], v["flaeche"], v["bild"], v["x"], v["y"]]] = paint[v["art"]]
        for k, part in enumerate(parts):
            view.paste(Image.fromarray(part).resize((size, size), Image.NEAREST), (k * (size + 10), top + 22))
    return view


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("kamera")
    parser.add_argument("film")
    parser.add_argument("--abstand", type=int, default=1, help="Abstand der verglichenen Bilder")
    parser.add_argument("--start", type=int, default=15, help="erstes geprüftes Bild")
    parser.add_argument("--schritt", type=int, default=30, help="jedes wievielte Bild geprüft wird")
    parser.add_argument("--ausgabe", type=Path, help="Ordner für Karte und Messwerte")
    args = parser.parse_args()
    ride = json.loads(Path(args.kamera).read_text())
    if ride["viewport"] != {"width": WIDTH, "height": HEIGHT}:
        sys.exit(f"Nur für {WIDTH} × {HEIGHT} Pixel")
    measure(args.film, ride, args.abstand, args.start, args.schritt, args.ausgabe)
