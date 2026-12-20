"""Builds the two small images the Earth scene samples its points from.

Run once (needs Pillow): python3 scripts/build_earth_data.py <lights.png> <land.geojson>

Inputs
  lights.png    NASA night-lights map, 2048x1024, equirectangular
                (three.js examples/textures/planets/earth_lights_2048.png, from NASA imagery).
  land.geojson  Natural Earth 1:50m land polygons (public domain).

Outputs (src/assets/data/)
  earth.png     1024x512, whole globe. Red = night lights (0-255), green = land (0/255).
  india.png     The India window, lon 60-100 E, lat 0-40 N, used when the camera is close.
                1024x1024: red = night lights at the source's full resolution (upscaled),
                green = land from the coastline polygons, so the shore stays crisp.
                Only land and lights: no borders are drawn anywhere.
"""
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parent.parent / "src" / "assets" / "data"
INDIA = (60.0, 100.0, 0.0, 40.0)  # lon0, lon1, lat0, lat1


def rasterize_land(features, size, bounds):
    w, h = size
    lon0, lon1, lat0, lat1 = bounds
    img = Image.new("L", size, 0)
    draw = ImageDraw.Draw(img)

    def px(lon, lat):
        return ((lon - lon0) / (lon1 - lon0) * w, (lat1 - lat) / (lat1 - lat0) * h)

    for feature in features:
        geom = feature["geometry"]
        polys = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
        for poly in polys:
            outer, *holes = poly
            draw.polygon([px(*p) for p in outer], fill=255)
            for hole in holes:
                draw.polygon([px(*p) for p in hole], fill=0)
    return img


def main(lights_path, land_path):
    OUT.mkdir(parents=True, exist_ok=True)
    features = json.loads(Path(land_path).read_text())["features"]

    src = Image.open(lights_path).convert("L").resize((2048, 1024), Image.LANCZOS)
    # The source has a faint grey wash over land; keep only real lights, in 32 levels
    # (plenty for point brightness, and it compresses far better).
    src = src.point(lambda v: 0 if v < 18 else min(255, int((v - 18) * 1.25)) & 0xF8)
    empty = Image.new("L", (1024, 512), 0)

    lights = src.resize((1024, 512), Image.BOX)
    land = rasterize_land(features, (1024, 512), (-180.0, 180.0, -90.0, 90.0))
    Image.merge("RGB", (lights, land, empty)).save(OUT / "earth.png", optimize=True)

    lon0, lon1, lat0, lat1 = INDIA
    box = (int((lon0 + 180) / 360 * 2048), int((90 - lat1) / 180 * 1024),
           int((lon1 + 180) / 360 * 2048), int((90 - lat0) / 180 * 1024))
    india_lights = src.crop(box).resize((1024, 1024), Image.BICUBIC).point(lambda v: v & 0xF8)
    india_land = rasterize_land(features, (1024, 1024), INDIA)
    india_land = india_land.filter(ImageFilter.GaussianBlur(0.6)).point(lambda v: 255 if v > 127 else 0)
    empty = Image.new("L", (1024, 1024), 0)
    Image.merge("RGB", (india_lights, india_land, empty)).save(OUT / "india.png", optimize=True)
    for name in ("earth.png", "india.png"):
        print(name, (OUT / name).stat().st_size, "bytes")


if __name__ == "__main__":
    main(*sys.argv[1:3])
