"""Fetch only CC0 core art into an external build directory. No program code."""
import argparse
from hashlib import sha256
from pathlib import Path
import shutil
import urllib.request

REVISION = "a8bc2d54ff0ac92e78ff71431b1023eda42bf482"
CORE = f"https://raw.githubusercontent.com/makehumancommunity/makehuman/{REVISION}/makehuman/data/"
PACK = "/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip"
PACK_HASH = "b542127a8e25547c7c29c19f2d1d2adb9a664c80396ecd694095dbc8028a0107"


def check(path, expected=None):
    if not path.is_file():
        return False
    if expected is None:
        return b'CC0' in path.read_bytes()[:1024]
    with path.open('rb') as file:
        digest = sha256()
        for block in iter(lambda: file.read(1 << 20), b''):
            digest.update(block)
    return digest.hexdigest() == expected


def fetch(urls, path, expected=None):
    if check(path, expected):
        return
    temp = path.with_suffix('.part')
    for url in urls:
        try:
            with urllib.request.urlopen(url, timeout=100) as response, temp.open("wb") as file:
                shutil.copyfileobj(response, file)
            if not check(temp, expected):
                raise ValueError(f'Unexpected asset or license at {url}')
            temp.replace(path)
            return
        except (OSError, ValueError) as error:
            print(error)
            temp.unlink(missing_ok=True)
    raise RuntimeError(f"Could not fetch {path.name}")


def prepare(folder):
    folder.mkdir(parents=True, exist_ok=True)
    paths = ["3dobjs/base.obj"]
    for group in ('african', 'asian', 'caucasian'):
        for form in ('male', 'female'):
            for age in ('young', 'old'):
                paths.append(f'targets/macrodetails/{group}-{form}-{age}.target')
    for name in ('oval', 'round', 'rectangular', 'square', 'fat-incr', 'fat-decr'):
        paths.append(f'targets/head/head-{name}.target')
    for name in ('eye-left-closure', 'eye-right-closure', 'mouth-corner-puller'):
        paths.append(f'targets/expression/units/caucasian/{name}.target')
    for path in paths:
        fetch([CORE + path], folder / Path(path).name)
    fetch([f"https://{host}.makehumancommunity.org{PACK}" for host in ('files','files1')],
          folder / 'system-cc0.zip', PACK_HASH)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument('folder', type=Path)
    prepare(parser.parse_args().folder)
