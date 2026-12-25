#!/usr/bin/env python3
"""
scripts/optimize_images.py — Badges, titres et fonds d'écran en WebP, à la taille utile.

Les badges livrés en PNG 2048 px pesaient jusqu'à 8 Mo pour un affichage de 80 px, les
fonds d'écran 6 Mo. Ce script convertit tout ce qui dépasse, et laisse le reste intact.

    python scripts/optimize_images.py            # convertit
    python scripts/optimize_images.py --dry-run  # montre sans écrire

Un PNG devient un .webp de même nom (le PNG est retiré : mettre à jour les chemins).
Un .webp trop lourd est réécrit sur place. Limites vérifiées par tests/image_weight.test.js.
Dépendance de dev : Pillow.
"""

import io
import os
import sys

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.realpath(__file__)))
# dossier : (largeur max, qualité, poids au-delà duquel un .webp est repris)
RULES = {
    "profile/badges/images": (512, 88, 250_000),
    "profile/Wallpaper": (1440, 82, 900_000),
    "profile/titles": (1400, 88, 300_000),
    "PersonaDLE_Update_Documentation/PersonaDLE 2.0": (1600, 85, 900_000),
}


def main():
    dry = "--dry-run" in sys.argv
    before = after = 0
    for folder, (width, quality, limit) in RULES.items():
        for base, _, files in os.walk(os.path.join(ROOT, folder)):
            for name in sorted(files):
                stem, ext = os.path.splitext(name)
                src = os.path.join(base, name)
                size = os.path.getsize(src)
                if ext.lower() != ".png" and not (ext.lower() == ".webp" and size > limit):
                    continue
                with Image.open(src) as im:
                    if getattr(im, "n_frames", 1) > 1:
                        print(f"  animé, ignoré : {name}")
                        continue
                    alpha = "A" in im.mode or "transparency" in im.info
                    im = im.convert("RGBA" if alpha else "RGB")
                    if im.width > width:
                        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
                    buf = io.BytesIO()
                    im.save(buf, "WEBP", quality=quality, method=6)
                data = buf.getvalue()
                before += size
                after += len(data)
                print(f"  {size / 1e3:7.0f} Ko → {len(data) / 1e3:4.0f} Ko  {name}")
                if not dry:
                    with open(os.path.join(base, stem + ".webp"), "wb") as f:
                        f.write(data)
                    if ext.lower() == ".png":
                        os.remove(src)
    print(f"Total : {before / 1e6:.1f} Mo → {after / 1e6:.1f} Mo")


if __name__ == "__main__":
    main()
