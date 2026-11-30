"""Turns a small or blurry line drawing into clean, sharp black lines ("redraw it exactly"): upscale, threshold, then
trace the shapes into smooth curves with potrace (pip install potracer) and render them at the target size.
Usage: python3 trace.py <in.png> <out.png> [height=640]   (also writes <out>.svg)
It keeps the exact shapes of the input; it cannot add detail that is not in the input."""
import sys
import numpy as np
from PIL import Image, ImageFilter
import potrace


def trace(img, height=640):
    g = img.convert('L')
    k = max(1, round(height / g.height))
    big = g.resize((g.width * k * 2, g.height * k * 2), Image.LANCZOS).filter(ImageFilter.GaussianBlur(k * 0.6))
    ink = np.array(big) < 150                     # True = line (potracer traces the False pixels, hence ~ink below)
    path = potrace.Bitmap(~ink).trace(turdsize=k * 4, alphamax=1.0, opticurve=True, opttolerance=0.3)
    W, H = big.size
    parts = []
    for curve in path:
        sp = curve.start_point; d = [f'M{sp.x:.1f},{sp.y:.1f}']
        for seg in curve.segments:
            if seg.is_corner: d.append(f'L{seg.c.x:.1f},{seg.c.y:.1f}L{seg.end_point.x:.1f},{seg.end_point.y:.1f}')
            else: d.append(f'C{seg.c1.x:.1f},{seg.c1.y:.1f} {seg.c2.x:.1f},{seg.c2.y:.1f} {seg.end_point.x:.1f},{seg.end_point.y:.1f}')
        parts.append(''.join(d) + 'Z')
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}"><rect width="{W}" height="{H}" fill="#fff"/>'
           f'<path fill="#000" fill-rule="evenodd" d="{" ".join(parts)}"/></svg>')
    return svg, (W, H)


if __name__ == '__main__':
    src, out = sys.argv[1], sys.argv[2]
    h = int(sys.argv[3]) if len(sys.argv) > 3 else 640
    svg, _ = trace(Image.open(src), h)
    open(out + '.svg', 'w').write(svg)
    print('wrote', out + '.svg')
