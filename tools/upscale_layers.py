"""Make the 4K (3840x2160) versions of the wallpaper's image layers.

The art is 1920x1080, so on 2K / 4K screens the browser stretches it and the
lines look soft. This upscales it 2x and then re-sharpens every edge: each
pixel is pushed toward the darkest or brightest ORIGINAL pixel around it,
through a narrow ramp. For line art (a few flat colors with anti-aliased
edges) that gives clean, vector-like edges, and it can't create halos: no
pixel leaves the range of the original pixels next to it.

    python tools/upscale_layers.py            # writes images/4k/*.png
    python tools/upscale_layers.py --check    # how close each method gets
                                              # (shrinks the art and grows it back)

Needs numpy and Pillow.
"""

import argparse
import os
import sys

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LAYERS = ["suisei_layer_2.png", "planet.png", "suisei_line_red.png"]

# how far (in output pixels) to look for the colors on each side of an edge
RADIUS = 2
# half-width of the ramp, as a fraction of the contrast across the edge;
# smaller = crisper. 0.18 leaves about 1 pixel of anti-aliasing at 2x.
RAMP = 0.18
# contrast (0..1) below which nothing is sharpened (gradients, noise)
MIN_CONTRAST = 0.04


def running(a, size, fn):
    """min or max over a size x size window (edge pixels repeat)."""
    pad = size // 2
    p = np.pad(a, pad, mode="edge")
    out = p[:, 0 : a.shape[1]]
    for dx in range(1, size):
        out = fn(out, p[:, dx : dx + a.shape[1]])
    p = out
    out = p[0 : a.shape[0], :]
    for dy in range(1, size):
        out = fn(out, p[dy : dy + a.shape[0], :])
    return out


def sharpen(v, ref):
    """re-sharpen one upscaled channel (float 0..1). ref: the original pixels,
    blown up without interpolation, so the local darkest / brightest values are
    real colors of the art (bicubic overshoots past them next to edges)."""
    size = 2 * RADIUS + 1
    lo = running(ref, size, np.minimum)
    hi = running(ref, size, np.maximum)
    v = np.clip(v, lo, hi)
    span = hi - lo
    t = (v - lo) / np.maximum(span, 1e-6)
    t = np.clip((t - (0.5 - RAMP)) / (2 * RAMP), 0, 1)
    t = t * t * (3 - 2 * t)  # smoothstep
    sharp = lo + span * t
    # fade the effect in with the contrast, so flat areas stay untouched
    w = np.clip((span - MIN_CONTRAST) / MIN_CONTRAST, 0, 1)
    return v + (sharp - v) * w


def resize_channel(c, size, method):
    return np.asarray(Image.fromarray(c, mode="F").resize(size, method))


def upscale(rgba, factor=2, method="sharp"):
    """rgba: float32 HxWx4 straight alpha, 0..1. Returns the same, factor x bigger."""
    h, w = rgba.shape[:2]
    size = (w * factor, h * factor)
    a = rgba[..., 3]
    # work on premultiplied color, so transparent pixels' hidden color can't bleed in
    channels = [rgba[..., i] * a for i in range(3)] + [a]
    resample = Image.LANCZOS if method == "lanczos" else Image.BICUBIC
    out = []
    for c in channels:
        up = np.clip(resize_channel(c, size, resample), 0, 1)
        if method == "sharp":
            up = sharpen(up, np.repeat(np.repeat(c, factor, 0), factor, 1))
        out.append(up)
    a2 = out[3]
    rgb = np.stack(out[:3], -1) / np.maximum(a2, 1e-6)[..., None]
    rgb = np.where(a2[..., None] > 0, np.clip(rgb, 0, 1), 0)
    return np.dstack([rgb, a2]).astype(np.float32)


def load(path):
    return np.asarray(Image.open(path).convert("RGBA")).astype(np.float32) / 255


def to_image(rgba):
    return Image.fromarray(np.round(rgba * 255).astype(np.uint8), "RGBA")


def over_background(rgba, bg=(12, 15, 15)):
    """what the layer looks like on the wallpaper's background, 0..255"""
    b = np.array(bg, np.float32) / 255
    return (rgba[..., :3] * rgba[..., 3:] + b * (1 - rgba[..., 3:])) * 255


def check():
    """Shrink each layer to half size, grow it back with each method, and
    measure how close it gets to the real art (PSNR, higher is better)."""
    for name in LAYERS:
        real = load(os.path.join(ROOT, "images", name))
        h, w = real.shape[:2]
        # shrink in premultiplied space (like a camera / renderer would)
        pm = np.dstack([real[..., :3] * real[..., 3:], real[..., 3]])
        small = np.dstack(
            [resize_channel(pm[..., i], (w // 2, h // 2), Image.BOX) for i in range(4)]
        )
        small = np.dstack(
            [small[..., :3] / np.maximum(small[..., 3:], 1e-6), small[..., 3]]
        )
        small = np.where(small[..., 3:] > 0, np.clip(small, 0, 1), 0)
        target = over_background(real)
        edges = np.abs(np.diff(target.mean(-1), axis=1, append=0)) > 8
        line = []
        for method in ["bilinear", "bicubic", "lanczos", "sharp"]:
            if method == "bilinear":
                big = np.dstack(
                    [
                        resize_channel(np.ascontiguousarray(small[..., i]), (w, h), Image.BILINEAR)
                        for i in range(4)
                    ]
                )
            else:
                big = upscale(small, 2, method)
            err = over_background(np.clip(big, 0, 1)) - target
            psnr = 10 * np.log10(255**2 / np.mean(err**2))
            psnr_edges = 10 * np.log10(255**2 / np.mean(err[edges] ** 2))
            line.append(f"{method} {psnr:.2f} dB (edges {psnr_edges:.2f})")
        print(f"{name:22s} " + "  |  ".join(line))


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--check", action="store_true", help="compare methods on the real art")
    args = parser.parse_args()
    if args.check:
        check()
        return
    out_dir = os.path.join(ROOT, "images", "4k")
    os.makedirs(out_dir, exist_ok=True)
    for name in LAYERS:
        src = load(os.path.join(ROOT, "images", name))
        big = upscale(src, 2, "sharp")
        path = os.path.join(out_dir, name)
        to_image(big).save(path, optimize=True)
        print(f"{path}  {big.shape[1]}x{big.shape[0]}  {os.path.getsize(path) // 1024} KB")


if __name__ == "__main__":
    sys.exit(main())
