"""Build the small WebP atlas used while the full planet textures load."""

from pathlib import Path

from PIL import Image

source = Path(__file__).resolve().parent.parent / "ORBIT" / "assets" / "planet-textures"
names = ("sun", "mercury", "venus", "earth", "mars", "jupiter", "saturn", "uranus", "neptune")
width, height = 256, 128
atlas = Image.new("RGB", (width * 3, height * 3))
for index, name in enumerate(names):
    with Image.open(source / f"{name}.webp") as original:
        reduced = original.convert("RGB").resize((width, height), Image.Resampling.LANCZOS)
        atlas.paste(reduced, (index % 3 * width, index // 3 * height))
atlas.save(source / "preview-atlas.webp", quality=73, method=6)
