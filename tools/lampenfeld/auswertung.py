"""Löricker Abendfahrt. python3 auswertung.py orte.json aufnahme/

Die RGB-Schwellen bleiben die von film.py. Der zweite Test liest das isolierte
Lampenfeld auf der GPU direkt in Einheiten einer einzelnen Laterne.
"""

import gzip
import json
from pathlib import Path
import sys

import numpy as np

import film


def load(source, directory):
    ride = json.loads(Path(source).read_text())
    path = Path(directory)
    frames = json.loads((path / "kamera.json").read_text())
    points = json.loads((path / "punkte.json").read_text())
    count = sum(len(p["places"]) for p in ride["patches"])
    if len(points) != count or len(frames) != len(ride["metres"]) or len(frames) != 1440:
        raise ValueError("Unvollständige Aufnahme")
    if None in points:
        raise ValueError("Messort ohne Dreieck")
    with gzip.open(path / "werte.f32.gz") as f:
        data = np.frombuffer(f.read(), "<f4").reshape(len(frames), 3, count, 4)
    if not np.isfinite(data).all() or not (data[:, 0, :, 0] > 0).any():
        raise ValueError("Keine gültige Messung")
    return ride, frames, np.array(points), data


def visibility(frames, points, data, tags):
    """Reject foreign materials and depths outside one pixel on the triangle.

    Moving one pixel spans z/f metres across the ray. At grazing incidence
    the corresponding distance along the ray grows by z / plane distance.
    """
    depth = data[:, 0, :, 3]
    tag, z = data[:, 1, :, 2], data[:, 1, :, 3]
    ok = (depth > 4) & (tag == tags) & (data[:, 0, :, 1] == 0)
    for i, frame in enumerate(frames):
        camera = film.Camera(frame, (0, 0), 450)
        x, y, d = camera.project(points[:, :3])
        if np.max(abs(depth[i] - d)) > 0.001:
            raise ValueError(f"Tiefe passt nicht zur Kamera in Bild {i}")
        a = abs(((points[:, :3] - camera.eye) * points[:, 3:]).sum(axis=1))
        tolerance = 0.002 + d**2 / (2 * camera.focal * np.maximum(a, 0.01))
        ok[i] &= (x > 2) & (x < 797) & (y > 2) & (y < 447) & (abs(z[i] - d) <= tolerance)
    return ok


def peak(values, valid):
    """Largest step between successive frames of the same visible point."""
    delta = abs(np.diff(values, axis=0))
    pairs = valid[1:] & valid[:-1]
    if not pairs.any():
        return None
    return np.max(delta[pairs])


def colours(rgb):
    rgb = film.linear(rgb)
    warmth = np.log((rgb[..., 0] + 0.002) / (rgb[..., 2] + 0.002))
    luma = np.log(rgb @ [0.2126, 0.7152, 0.0722] + 1e-4)
    return warmth, luma


def controls(directory, frames, points, data, ok, part):
    """The eight places still in film.py at both ends of the reported 10 m."""
    from PIL import Image

    ids = np.array([59, 60, 65, 66, 69, 70, 71, 73])
    if part.stop - part.start != 74:
        raise ValueError("Andere Messorte bei 652 m")
    ids += part.start
    print("Sichtbar bei Bild 197:", ok[197, part].sum(), "von 74")
    print("Durchgehend sichtbar 185 bis 209:", ok[185:210, part].all(0).sum())
    if not ok[403:476, ids].all():
        raise ValueError("Mindestens einer der acht Messorte ist verdeckt")
    print("Spannweite je Ort 403 bis 475:", np.ptp(data[403:476, 0, ids, 0], axis=0))
    samples = np.rint(255 * data[403:476, 2, ids, :3])
    for name, values in zip(("ln(R/B)", "ln(Y)"), colours(samples)):
        steps = np.median(np.diff(values, axis=0), axis=1)
        print(f"Größter Schritt des Medians der Änderungen {name}: {max(abs(steps)):.4f}")
    times = (403, 439, 475)
    for name, row, channel in [
        ("Feld", 0, 0),
        ("Pixel", 1, 0),
        ("Blauglanz", 0, 2),
        ("Sonne", 1, 1),
        ("Kontakt", 2, 3),
    ]:
        print(name, [round(float(np.median(data[i, row, ids, channel])), 5) for i in times])
    for name in ("spiel", "ohne", "matt", "schattlos"):
        log = []
        for i in times:
            camera = film.Camera(frames[i], (0, 0), 450)
            x, y, _ = camera.project(points[ids, :3])
            with Image.open(Path(directory) / f"{i}-{name}.png") as image:
                pixels = np.asarray(image)[(y * 2).astype(int), (x * 2).astype(int), :3]
            if name == "spiel" and not np.array_equal(pixels, np.rint(255 * data[i, 2, ids, :3])):
                raise ValueError(f"Projektion stimmt in Bild {i} nicht mit der GPU überein")
            log.append(np.array(colours(pixels)))
        change = np.median(log[-1] - log[0], axis=1)
        print(f"{name}, 403 bis 475, Δ ln(R/B) {change[0]:+.3f}, Δ ln(Y) {change[1]:+.3f}")
    for ray in frames[197]["rays"]:
        print(f"Bild 197, Pixel ({ray['x']}, {ray['y']})", ray["hits"])


def report(directory, ride, frames, points, data):
    metres = np.array([f["s"] for f in frames])
    if not np.allclose(metres, ride["metres"], rtol=0, atol=1e-5):
        raise ValueError("Fahrt weicht ab")
    exposure = {f["exposure"] for f in frames}
    if len(exposure) != 1:
        raise ValueError(f"Belichtung wechselt: {min(exposure)} .. {max(exposure)}")
    print(f"{len(frames)} Bilder, {metres[0]:.2f} bis {metres[-1]:.2f} m, Belichtung {exposure.pop()}")
    for key in ["eye", "aim", "fov"]:
        error = np.max(np.abs([np.subtract(a[key], b[key]) for a, b in zip(frames, ride["frames"])]))
        print(f"Maximale Abweichung zur Vorgabe {key}: {error:.3g}")
    tags = np.array([-4 if p["surface"] == "boden" else -8 for p in ride["patches"] for _ in p["places"]])
    ok = visibility(frames, points, data, tags)
    exact, pixel = data[:, 0, :, 0], data[:, 1, :, 0]
    eyes = np.array([f["eye"] for f in frames])
    near = np.array([np.linalg.norm(points[:, :3] - e, axis=1) < 66 for e in eyes])
    field_fault = False
    for name, mask in [("Boden", tags == -4), ("Mauer", tags == -8)]:
        visible = ok & mask
        if not visible.any():
            raise ValueError(name + " nie sichtbar")
        print(name, "sichtbare Punktbilder", visible.sum(), "von", len(frames) * mask.sum())
        step = peak(exact, near & mask)
        field_fault |= step != 0
        print(
            "Nahbereich, größter Einzelschritt alle / sichtbar",
            step,
            peak(exact, near & visible),
        )
        print("Größter Schritt überall", peak(exact, np.broadcast_to(mask, exact.shape)))
        print("Höchstwert Welt / Pixel", exact[:, mask].max(), pixel[visible].max())
    groups = []
    focus = None
    warmth, luma = colours(np.rint(255 * data[:, 2, :, :3]))
    start = 0
    for p in ride["patches"]:
        part = slice(start, start + len(p["places"]))
        start = part.stop
        good = ok[:, part].copy()
        groups.append(part)
        if p["name"] == "Laterne 652 m" and p["surface"] == "boden":
            focus = part
        # Same minimum height as film.py at half the drawing buffer size.
        for i in np.flatnonzero(good.sum(axis=1) >= film.LEAST):
            camera = film.Camera(frames[i], (0, 0), 450)
            y = camera.project(points[part, :3][good[i]])[1]
            if np.ptp(np.rint(y)) < film.TALL:
                good[i] = False
        warmth[:, part][~good] = np.nan
        luma[:, part][~good] = np.nan
        if p["role"] == "kontrolle":
            check = film.judge(warmth[:, part], luma[:, part], metres, p["role"])
            if check and check["faults"]:
                print(p["name"], *check["faults"])
    if focus is None:
        raise ValueError("Laterne 652 m fehlt")
    controls(directory, frames, points, data, ok, focus)
    if field_fault:
        print("Lampenfeld im Nahbereich verändert", file=sys.stderr)
        return 1
    return film.report(ride["patches"], groups, ["GPU"], [warmth], [luma], metres)


if __name__ == "__main__":
    sys.exit(report(sys.argv[2], *load(*sys.argv[1:])))
