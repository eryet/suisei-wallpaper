"""Make the glow layers that the music turns up over the art (images/glow/).

Each layer is the light of one part of the line art, blurred into a soft
glow: Suisei's figure, the planets and the comet, the rim of the horizon, and
the ripples on the water in four rings around her (lit one after the other,
a beat travels outward over the water). index.html stacks them over the art
and javascript/visualizer.js sets how bright each one is, which costs next to
nothing: the browser only blends ready-made pictures.

    python tools/make_glow.py     # writes images/glow/*.webp and prints the
                                  # <img> tags for index.html (place and size)

The glows are blurry, so they are stored at half size. Needs numpy and Pillow.
"""

import os

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "images", "glow")
HALF = 2  # the layers are stored 1/2 size

# Suisei's blues: a deep one for wide glows, a pale one for the hot middle
DEEP = (58, 142, 255)
PALE = (196, 234, 255)
# the water's lines are more violet
WATER_DEEP = (78, 112, 255)
WATER_PALE = (176, 204, 255)

# the ripples are circles on the water around her, seen from the side:
# ellipses around this point, this much flatter than wide
RIPPLE_X, RIPPLE_Y, RIPPLE_FLAT = 960, 1050, 0.145
RING_CENTERS = [300, 580, 860, 1140]  # the four rings' distance from her
RING_STEP = 280

# the comet in planet.png: from its head to the end of its tail
COMET = ((721, 282), (1345, 0))


def load(name):
    path = os.path.join(ROOT, "images", name)
    return np.asarray(Image.open(path).convert("RGBA")).astype(np.float32) / 255


def shrink(a):
    """to half size, averaging"""
    h, w = a.shape
    return a.reshape(h // HALF, HALF, w // HALF, HALF).mean((1, 3))


def blur(a, sigma):
    """gaussian blur (sigma in pixels of a), edge pixels repeat"""
    r = max(1, int(sigma * 3 + 0.5))
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2).astype(np.float32)
    k /= k.sum()
    p = np.pad(a, ((0, 0), (r, r)), mode="edge")
    out = sum(k[i] * p[:, i : i + a.shape[1]] for i in range(2 * r + 1))
    p = np.pad(out, ((r, r), (0, 0)), mode="edge")
    return sum(k[i] * p[i : i + a.shape[0], :] for i in range(2 * r + 1))


def capped(x, cap):
    """x for small x, never more than cap: dense hatching glows as much as a
    few lines do, and the lines under the glow stay readable"""
    return cap * (1 - np.exp(-x / cap))


def glow(light, tight, wide, tight_gain, wide_gain, pale_cap=0.28, deep_cap=0.5):
    """light (0..1, half size) -> (alpha of the pale middle, alpha of the deep
    halo)"""
    pale = capped(tight_gain * blur(light, tight), pale_cap)
    deep = capped(wide_gain * blur(light, wide), deep_cap)
    return pale, deep


def layer(pale, deep, pale_color, deep_color):
    """the pale glow over the deep one -> float RGBA, straight alpha"""
    alpha = 1 - (1 - pale) * (1 - deep)
    rgb = np.zeros(pale.shape + (3,), np.float32)
    for i in range(3):
        premultiplied = deep * (1 - pale) * deep_color[i] + pale * pale_color[i]
        rgb[..., i] = np.where(alpha > 1e-4, premultiplied / np.maximum(alpha, 1e-4), deep_color[i])
    return np.dstack([rgb / 255, alpha])


def save(name, rgba):
    """crops to where there is light, saves, returns (left, top, width, height)
    in the art's pixels"""
    alpha = rgba[..., 3]
    ys, xs = np.nonzero(alpha > 1.5 / 255)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    crop = rgba[y0:y1, x0:x1]
    image = Image.fromarray(np.round(np.clip(crop, 0, 1) * 255).astype(np.uint8), "RGBA")
    path = os.path.join(OUT, name + ".webp")
    image.save(path, "WEBP", quality=84, method=6)
    box = tuple(int(v) * HALF for v in (x0, y0, x1 - x0, y1 - y0))
    print(f"  {name}.webp  {image.size[0]}x{image.size[1]}  {os.path.getsize(path) // 1024} KB  max alpha {alpha.max():.2f}")
    return box


def main():
    os.makedirs(OUT, exist_ok=True)
    art = load("suisei_layer_2.png")  # Suisei and the water, opaque where drawn
    lines = load("suisei_line_red.png")  # only her figure's lines
    planets = load("planet.png")
    h, w = art.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    boxes = {}

    # HER FIGURE: its lines
    figure = shrink(lines[..., 3])
    boxes["figure"] = save("figure", layer(*glow(figure, 2.2, 11, 5, 9), PALE, DEEP))

    # THE WATER: every bright line of the art that is not one of hers
    brightness = (0.3 * art[..., 0] + 0.59 * art[..., 1] + 0.11 * art[..., 2]) * art[..., 3]
    water = np.clip((brightness - 0.08) / 0.5, 0, 1)
    near_her = np.clip(blur(shrink(lines[..., 3]), 1.5) * 10, 0, 1)
    water = shrink(water) * (1 - near_her)
    # how far from her each point of the water is, along the water
    distance = shrink(np.hypot(xx - RIPPLE_X, (yy - RIPPLE_Y) / RIPPLE_FLAT))
    pale, deep = glow(water, 1.6, 7, 4.5, 8, 0.4, 0.62)
    for n, center in enumerate(RING_CENTERS):
        weight = np.clip(1 - np.abs(distance - center) / RING_STEP, 0, 1)
        if n == 0:
            weight = np.where(distance < center, 1, weight)
        if n == len(RING_CENTERS) - 1:
            weight = np.where(distance > center, 1, weight)
        name = f"water{n + 1}"
        boxes[name] = save(name, layer(pale * weight, deep * weight, WATER_PALE, WATER_DEEP))

    # THE HORIZON: a line of light along the top edge of the water. In each
    # column the edge is the first opaque pixel going down, except where her
    # figure is in the way (opaque from further up).
    rim = np.zeros((h, w), np.float32)
    opaque = art[..., 3] > 0.5
    for x in range(w):
        if opaque[800, x]:
            continue
        y = 800 + int(np.argmax(opaque[800:, x]))
        if 840 < y < 1000:
            rim[y - 1 : y + 2, x] = 1
    # no rim close to her, fading in over 80 pixels
    columns = np.nonzero(lines[..., 3].max(0) > 0.1)[0]
    away = np.clip((np.minimum(np.abs(xx - columns[0]), np.abs(xx - columns[-1])) - 10) / 80, 0, 1)
    away = np.where((xx > columns[0]) & (xx < columns[-1]), 0, away)
    rim = shrink(rim * away)
    boxes["rim"] = save("rim", layer(*glow(rim, 1.3, 9, 3.2, 5.5, 0.8, 0.8), PALE, DEEP))

    # THE PLANETS AND THE COMET: a halo around them, only a little light on
    # them (they are bright already, and their lines should stay crisp)
    solid = planets[..., 3]
    # the comet is thin: count it three times, or it would hardly glow
    (ax, ay), (bx, by) = COMET
    t = np.clip(((xx - ax) * (bx - ax) + (yy - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2), 0, 1)
    off_comet = np.hypot(xx - (ax + t * (bx - ax)), yy - (ay + t * (by - ay)))
    light = shrink(solid * np.where(off_comet < 45, 3, 1))
    solid = blur(shrink(solid), 1)
    pale = (1 - np.exp(-2.2 * blur(light, 4))) * (1 - 0.9 * solid)
    deep = (1 - np.exp(-2.6 * blur(light, 16))) * (1 - 0.82 * solid)
    boxes["planets"] = save("planets", layer(pale * 0.55, deep * 0.9, PALE, DEEP))

    # A STAR FLARE: a glint with four long rays and four short ones
    n = 256
    y, x = (np.mgrid[0:n, 0:n].astype(np.float32) - (n - 1) / 2)
    r = np.hypot(x, y)
    u, v = (x + y) / np.sqrt(2), (x - y) / np.sqrt(2)
    ray = lambda along, across, length, width: np.exp(-((across / width) ** 2)) * np.exp(-np.abs(along) / length)
    flare = (
        np.exp(-((r / 7) ** 2))
        + 0.45 * np.exp(-r / 20)
        + 0.9 * (ray(x, y, 30, 1.5) + ray(y, x, 30, 1.5))
        + 0.4 * (ray(u, v, 13, 1.3) + ray(v, u, 13, 1.3))
    ) * np.clip((n / 2 - r) / 24, 0, 1)
    flare = np.clip(flare, 0, 1)
    white = np.clip(flare * 1.6 - 0.6, 0, 1)[..., None]
    rgb = (np.array(PALE) * (1 - white) + 255 * white) / 255
    image = Image.fromarray(np.round(np.dstack([rgb, flare]) * 255).astype(np.uint8), "RGBA")
    image.save(os.path.join(OUT, "flare.webp"), "WEBP", quality=90, method=6)
    print(f"  flare.webp  {n}x{n}  {os.path.getsize(os.path.join(OUT, 'flare.webp')) // 1024} KB")

    print("\nfor index.html (left, top, width, height in the art's 1920x1080 pixels):")
    for name, (left, top, width, height) in boxes.items():
        print(
            f'<img class="glow" id="glow-{name}" src="images/glow/{name}.webp" '
            f'style="left: {left}px; top: {top}px; width: {width}px; height: {height}px" />'
        )


if __name__ == "__main__":
    main()
