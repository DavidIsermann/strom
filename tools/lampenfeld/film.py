#!/usr/bin/env python3
"""Verfolgt das Laternenlicht in fertigen Filmen an festen Orten.

    python3 film.py orte.json alt.mp4 [neu.mp4]

orte.json schreibt film.test.ts. Die Filme werden nur gelesen. Braucht numpy
und ffmpeg. Erklärung und Grenzen stehen in der README.

Rückgabewert zum letzten Film: 0 ohne Befund, 1 Befund, 2 keine Aussage.
Vergleicht Filme. Ersetzt keine Sichtprüfung und ist keine Freigabe.
"""

import json
import subprocess
import sys

import numpy as np

WIDTH = 800  # Halbe Filmbreite. Mittelt Korn und Blockgrenzen.
WINDOW = 10.0  # Meter Fahrt, über die ein Farbwechsel gemessen wird.
SHORT = 1.5  # Meter Fahrt, in denen eine Änderung als plötzlich gilt.
SMOOTH = 9  # Bilder im gleitenden Median, gegen kurz verdeckte Orte.
LEAST = 8  # Sichtbare Orte je Fläche und Bild.
TALL = 3.0  # Mindesthöhe einer Fläche im Bild in Pixeln. Darunter mischt sie sich mit der Umgebung.
# Sprung in ln(Rot/Blau). Liegt zwischen den Kontrollflächen und dem alten Fehler.
SWITCH = 0.35
SUDDEN = 0.28  # Dasselbe in SHORT, auch für ln(Helligkeit).
GLOW = -0.2  # Ab diesem ln(Rot/Blau) liegt Laternenlicht auf der Mauer.
LACK = 0.5  # So viel ln(Rot/Blau) muss eine beleuchtete Fläche mindestens über den Kontrollflächen liegen.
PART = 0.3  # Anteil gemeinsam springender Orte für einen Hinweis. Ruhige Flächen erreichen 0,25.
STAIN = 0.2  # Dasselbe für Orte mit falschem Niveau.
COVER = 0.5  # Anteil der Flächen im Bild, ab dem ein Film als unauffällig gelten kann.
POSE = 3.0  # Erlaubter mittlerer Abstand der Laternenköpfe in Pixeln, je Abschnitt.
SECTION = 15.0  # Meter Fahrt je Abschnitt der Kameraprüfung.
HEADS = 5  # Laternenköpfe, ab denen ein Abschnitt als geprüft gilt.
SIGHT = 110.0  # Meter, bis zu denen Laternenköpfe zählen.


class Camera:
    def __init__(self, frame, shift, height):
        self.eye = np.array(frame["eye"])
        ahead = np.array(frame["aim"]) - self.eye
        self.ahead = ahead / np.linalg.norm(ahead)
        right = np.cross(self.ahead, [0, 1, 0])
        self.right = right / np.linalg.norm(right)
        self.up = np.cross(self.right, self.ahead)
        self.focal = height / 2 / np.tan(np.radians(frame["fov"] / 2))
        self.centre = WIDTH * (0.5 - shift[0]), height * (0.5 - shift[1])

    def project(self, points):
        v = points - self.eye
        depth = v @ self.ahead
        safe = np.where(depth > 0.1, depth, np.nan)
        x = self.centre[0] + self.focal * (v @ self.right) / safe
        y = self.centre[1] - self.focal * (v @ self.up) / safe
        return x, y, depth


def visible(camera, frame, points, height):
    """Pixel jedes Orts. Fahrer und Scheinwerferkegel sind ausgenommen."""
    x, y, depth = camera.project(points)
    ok = (depth > 4) & (x > 2) & (x < WIDTH - 3) & (y > 2) & (y < height - 3)
    px, py, pz, dx, dz = frame["rider"]
    box = np.array(
        [
            [px - dz * r + dx * f, py + h, pz + dx * r + dz * f]
            for r in (-0.4, 0.4)
            for f in (-1.1, 1.1)
            for h in (0, 1.8)
        ]
    )
    bx, by, _ = camera.project(box)
    ok &= ~((x > bx.min() - 4) & (x < bx.max() + 4) & (y > by.min() - 4) & (y < by.max() + 4))
    vx, vz = points[:, 0] - px, points[:, 2] - pz
    forward, across = vx * dx + vz * dz, np.abs(vz * dx - vx * dz)
    ok &= ~((forward > 0) & (forward < 18) & (across < 0.4 + 0.27 * forward))
    return np.rint(np.where(ok, x, 0)).astype(int), np.rint(np.where(ok, y, 0)).astype(int), ok


def linear(rgb):
    v = rgb.astype(np.float32) / 255
    return np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)


def measure(path, ride, height):
    """ln(Rot/Blau) und ln(Helligkeit) je Bild und Ort, dazu die Kameralage."""
    points = np.array([p for patch in ride["patches"] for p in patch["places"]])
    lenses = np.array(ride["lenses"])
    ends = np.cumsum([len(patch["places"]) for patch in ride["patches"]])
    groups = [slice(a, b) for a, b in zip([0, *ends], ends)]
    count = len(ride["frames"])
    warm = np.full((count, len(points)), np.nan, np.float32)
    luma = warm.copy()
    misses = []
    raw = ["-f", "mjpeg", "-framerate", str(ride["fps"])] if path.endswith(".mjpg") else []
    command = ["ffmpeg", "-v", "error", "-threads", "1", *raw, "-i", path]
    command += ["-vf", f"scale={WIDTH}:{height}:flags=area", "-pix_fmt", "rgb24"]
    command += ["-threads", "1", "-f", "rawvideo", "-"]
    size = WIDTH * height * 3
    with subprocess.Popen(command, stdout=subprocess.PIPE) as film:
        for i, frame in enumerate(ride["frames"]):
            data = film.stdout.read(size)
            if len(data) < size:
                refuse(f"{path}: nur {i} statt {count} Bilder.")
            image = np.frombuffer(data, np.uint8).reshape(height, WIDTH, 3)
            camera = Camera(frame, ride["shift"], height)
            x, y, ok = visible(camera, frame, points, height)
            for part in groups:
                if ok[part].any() and np.ptp(y[part][ok[part]]) < TALL:
                    ok[part] = False
            colour = linear(image[y[ok], x[ok]])
            warm[i, ok] = np.log((colour[:, 0] + 0.002) / (colour[:, 2] + 0.002))
            luma[i, ok] = np.log(colour @ [0.2126, 0.7152, 0.0722] + 1e-4)
            if i % 5 == 0:
                misses += [(i, miss) for miss in heads(image, *camera.project(lenses))]
        if film.stdout.read(1):
            refuse(f"{path}: mehr als {count} Bilder.")
    return warm, luma, misses, groups


def heads(image, x, y, depth):
    """Abstand der berechneten Laternenköpfe zum hellsten Punkt der Umgebung."""
    height = len(image)
    grey = image.astype(np.float32).mean(2)
    out = []
    for a, b, d in zip(x, y, depth):
        if not (10 < d < SIGHT and 14 < a < WIDTH * 0.6 and 14 < b < height - 14):
            continue
        a0, b0 = int(a) - 12, int(b) - 12
        area = grey[b0 : b0 + 25, a0 : a0 + 25]
        if area.max() < 200:
            continue  # Verdeckt.
        rows, columns = np.nonzero(area > area.max() - 6)
        out.append(float(np.hypot(columns.mean() + a0 - a, rows.mean() + b0 - b)))
    return out


def pose(misses, metres):
    """Größter Abstand eines Abschnitts mit seiner Lage, dazu die Abschnitte ohne genug Laternen."""
    count = max(1, round((metres[-1] - metres[0]) / SECTION))
    edges = np.linspace(metres[0], metres[-1], count + 1)
    parts = [[] for _ in range(count)]
    for i, miss in misses:
        parts[np.searchsorted(edges[1:-1], metres[i], side="right")].append(miss)
    names = [f"{a:.0f} bis {b:.0f} m" for a, b in zip(edges, edges[1:])]
    worst = max(((float(np.median(p)), n) for p, n in zip(parts, names) if len(p) >= HEADS), default=None)
    return worst, [n for p, n in zip(parts, names) if len(p) < HEADS]


def middle(values):
    """Median über die erste Achse ohne Lücken. Schneller als nanmedian."""
    order = np.sort(values, axis=0)  # NaN steht hinten.
    count = np.isfinite(values).sum(0)
    pick = lambda k: np.take_along_axis(order, np.maximum(k, 0)[None], 0)[0]
    return (pick((count - 1) // 2) + pick(count // 2)) / 2, count


def steady(values):
    """Gleitender Median je Ort. Vorbeigehende verdecken ihn nur kurz."""
    half = SMOOTH // 2
    out = np.full_like(values, np.nan)
    for i in range(len(values)):
        part = values[max(0, i - half) : i + half + 1]
        centre, count = middle(part)
        out[i] = np.where(count > half, centre, np.nan)
    return out


def medians(values):
    """Median über die Orte einer Fläche, sofern genug davon sichtbar sind."""
    enough = np.isfinite(values).sum(1) >= LEAST
    return np.nanmedian(values[enough], axis=1) if enough.any() else np.empty(0)


def jump(values, metres, window, limit):
    """Größte Änderung derselben Orte über window Meter: Wert, Bild in der Mitte, erstes, letztes Bild.

    Dazu der größte Anteil der Orte, die gemeinsam um mehr als limit springen, und sein Bild.
    """
    ends = np.searchsorted(metres, metres + window)
    best, most, seen = (0.0, 0), (0.0, 0), []
    for i, j in enumerate(ends):
        if j == len(values):
            break
        change = values[j] - values[i]
        change = change[np.isfinite(change)]
        if len(change) < LEAST:
            continue
        seen += [i, int(j)]
        at = (i + int(j)) // 2
        best = max(best, (float(np.median(change)), at), key=lambda b: abs(b[0]))
        share = max(np.mean(change > limit), np.mean(change < -limit))
        most = max(most, (float(share), at), key=lambda m: m[0])
    return (*best, seen[0], max(seen), *most) if seen else None


def levels(warm):
    """ln(Rot/Blau) je Ort im Median über die Fahrt."""
    level, count = middle(warm)
    return level[count > 0]


def flicker(luma, calm):
    """Bilder, in denen eine Fläche kurz aus ihrer ruhigen Helligkeit fällt."""
    change = luma - calm
    frames = np.flatnonzero(np.isfinite(change).sum(1) >= LEAST)
    return [int(i) for i in frames if abs(np.nanmedian(change[i])) > SUDDEN]


def judge(warm, luma, metres, role, base=None):
    """Eine Fläche in einem Film. None, wenn sie nie lange genug im Bild ist.

    base ist das ln(Rot/Blau) der Kontrollflächen derselben Oberfläche. Ein Befund
    gilt für die Fläche im Ganzen, ein Hinweis für einen Teil der Orte oder Bilder.
    """
    raw, warm, luma = luma, steady(warm), steady(luma)
    slow = jump(warm, metres, WINDOW, SWITCH)
    quick = [jump(values, metres, SHORT, SUDDEN) for values in (warm, luma)]
    if slow is None or None in quick:
        return None
    fast = max(quick, key=lambda j: abs(j[0]))
    faults, hints = [], []
    if abs(fast[0]) > SUDDEN:
        faults.append(f"Sprung bei {metres[fast[1]]:.0f} m, Bild {fast[1]}")
    elif abs(slow[0]) > SWITCH:
        faults.append(f"Farbwechsel bei {metres[slow[1]]:.0f} m, Bild {slow[1]}")
    share, at = max((j[4:] for j in (*quick, slow)), key=lambda m: m[0])
    if share > PART:
        hints.append(f"{share:.0%} der Orte springen bei {metres[at]:.0f} m, Bild {at}")
    if role == "licht" and base is None:
        hints.append("Niveau ungeprüft, keine Kontrollfläche")
    elif role != "kontrolle":
        level = levels(warm)
        wrong = np.mean(level > GLOW if role == "dunkel" else level < base + LACK)
        text = f"{'Laternenlicht von hinten' if role == 'dunkel' else 'kein Laternenlicht'} auf {wrong:.0%} der Orte"
        if wrong > 0.5:
            faults.append(text)
        elif wrong > STAIN:
            hints.append(text)
    if short := flicker(raw, luma):
        hints.append(f"Helligkeit in {len(short)} Bildern kurz anders, zuerst Bild {short[0]}")
    return {
        "slow": slow[0],
        "fast": fast[0],
        "glow": float(np.median(medians(warm))),
        "span": slow[2:4],
        "seen": float(np.mean(np.isfinite(warm).sum(1) >= LEAST)),
        "faults": faults,
        "hints": [] if faults else hints,
    }


def verdict(tally, faults, hints=0):
    """Rückgabewert und Satz. tally: Oberfläche -> (im Bild, vorhanden)."""
    if faults:
        return 1, f"auffällige Flächen: {faults}"
    thin = [name for name, (seen, total) in tally.items() if seen < COVER * total]
    reasons = [f"Zu wenige Flächen im Bild ({', '.join(thin)})"] if thin or not tally else []
    if hints:
        reasons.append(f"Hinweise: {hints}")
    if reasons:
        return 2, f"kein Befund, aber keine Aussage. {'. '.join(reasons)}. Sichtprüfung nötig"
    return 0, "kein Befund auf den Flächen im Bild. Verdeckungen sind nicht geprüft"


def refuse(reason):
    print(f"{reason} Keine Aussage.", file=sys.stderr)
    sys.exit(2)


def report(patches, groups, films, warmth, bright, metres, blind=None):
    """Druckt die Bewertung und liefert den Rückgabewert zum letzten Film.

    blind nennt je Film die Abschnitte, in denen die Kameralage ungeprüft ist.
    """
    # Erst je Ort vergleichen, dann mitteln: Pflaster und feste Schatten fallen heraus.
    pair = steady(bright[1]) - steady(bright[0]) if len(films) == 2 else None
    blind = blind or [[] for _ in films]

    def rate(patch, part, base):
        return [
            judge(w[:, part], b[:, part], metres, patch["role"], base[n].get(patch["surface"]))
            for n, (w, b) in enumerate(zip(warmth, bright))
        ]

    noise, dark = [], [{} for _ in films]
    for patch, part in zip(patches, groups):
        if patch["role"] != "kontrolle":
            continue
        found = rate(patch, part, [{}] * len(films))
        if None in found:
            continue
        noise += found
        for n, one in enumerate(found):
            dark[n].setdefault(patch["surface"], []).append(one["glow"])
    if not noise:
        refuse("Keine Kontrollfläche im Bild.")
    base = [{surface: float(np.median(all)) for surface, all in one.items()} for one in dark]

    lines, missed, tally = [], [], {}
    faults, hints = [0] * len(films), [len(parts) for parts in blind]
    for patch, part in zip(patches, groups):
        role, surface = patch["role"], patch["surface"]
        if role == "kontrolle":
            continue
        found = rate(patch, part, base)
        rated = None not in found
        seen, total = tally.get(surface, (0, 0))
        tally[surface] = seen + rated, total + 1
        if not rated:
            missed.append(f"{patch['name'].removeprefix('Laterne ')} {surface}")
            continue
        first, last = metres[found[0]["span"][0]], metres[found[0]["span"][1]]
        both = medians(pair[:, part]) if pair is not None else np.empty(0)
        ratio = f", Helligkeit neu/alt {np.exp(np.median(both)):.1f}-fach" if len(both) else ""
        span = f"Fahrt {first:.0f} bis {last:.0f} m, {found[0]['seen']:.0%} der Bilder"
        lines.append(f"{patch['name']} {surface} ({role}), {span}{ratio}")
        for n, (path, one) in enumerate(zip(films, found)):
            faults[n] += bool(one["faults"])
            hints[n] += len(one["hints"])
            mark = "  * " + ", ".join(one["faults"]) if one["faults"] else ""
            mark += "  ? " + ", ".join(one["hints"]) if one["hints"] else ""
            values = f"10 m {one['slow']:+.2f}, kurz {one['fast']:+.2f}, Rot/Blau {one['glow']:+.2f}"
            lines.append(f"  {path}: {values}{mark}")
    slow, fast = (max(abs(one[key]) for one in noise) for key in ("slow", "fast"))
    print(f"Kontrollflächen: {len(noise) // len(films)}, höchstens {slow:.2f} über 10 m, {fast:.2f} kurz")
    print(f"10 m: ln(Rot/Blau), Schwelle {SWITCH}. kurz: Rot/Blau oder Helligkeit in {SHORT} m, Schwelle {SUDDEN}.")
    for path, one in zip(films, base):
        print(f"{path}: Rot/Blau ohne Laterne " + ", ".join(f"{k} {v:+.2f}" for k, v in one.items()))
    print("* Befund, ? Hinweis für die Sichtprüfung")
    print("\n".join(["", *lines, ""]))
    print("Im Bild: " + ", ".join(f"{name} {seen} von {total}" for name, (seen, total) in tally.items()))
    if missed:
        print("Nicht oder zu kurz im Bild: " + ", ".join(missed))
    for path, parts in zip(films, blind):
        if parts:
            print(f"{path}: Kameralage ungeprüft bei {', '.join(parts)}")
    if slow > SWITCH or fast > SUDDEN:
        refuse("Die Kontrollflächen springen selbst. Die Werte oben belegen deshalb nichts.")
    for path, n, m in zip(films, faults, hints):
        code, text = verdict(tally, n, m)
        print(f"{path}: {text}")
    return code


def main():
    if len(sys.argv) not in (3, 4):
        sys.exit(__doc__)
    with open(sys.argv[1]) as file:
        ride = json.load(file)
    height = round(WIDTH / ride["aspect"])
    films = sys.argv[2:]
    metres = np.array(ride["metres"])
    warmth, bright, blind = [], [], []
    for path in films:
        warm, luma, misses, groups = measure(path, ride, height)
        worst, unchecked = pose(misses, metres)
        if worst is None:
            refuse(f"{path}: Kameralage nicht prüfbar, zu wenige Laternenköpfe.")
        if worst[0] > POSE:
            refuse(f"{path}: Kameralage passt nicht ({worst[0]:.1f} px bei {worst[1]}).")
        print(f"{path}: Laternenköpfe je Abschnitt höchstens {worst[0]:.1f} px daneben ({len(misses)} geprüft)")
        warmth.append(warm)
        bright.append(luma)
        blind.append(unchecked)
    names = [path.rsplit("/", 1)[-1] for path in films]
    sys.exit(report(ride["patches"], groups, names, warmth, bright, metres, blind))


if __name__ == "__main__":
    main()
