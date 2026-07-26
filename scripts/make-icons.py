#!/usr/bin/env python3
"""Generate build/icon.png (256, app/installer icon) and resources/tray.png (32).

Pure-stdlib PNG writer so no Pillow dependency is needed. Draws a rounded
dark tile with a white controller "pill" (stick circle + face-button dots).
"""
import os
import struct
import zlib


def make_png(size, pixel_fn):
    raw = bytearray()
    for y in range(size):
        raw.append(0)  # filter: none
        for x in range(size):
            raw.extend(pixel_fn(x, y))

    def chunk(tag, data):
        return (
            struct.pack('>I', len(data))
            + tag
            + data
            + struct.pack('>I', zlib.crc32(tag + data) & 0xFFFFFFFF)
        )

    return (
        b'\x89PNG\r\n\x1a\n'
        + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0))
        + chunk(b'IDAT', zlib.compress(bytes(raw), 9))
        + chunk(b'IEND', b'')
    )


def in_rounded_rect(x, y, x0, y0, x1, y1, r):
    if x < x0 or x > x1 or y < y0 or y > y1:
        return False
    cx = min(max(x, x0 + r), x1 - r)
    cy = min(max(y, y0 + r), y1 - r)
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r


def icon_pixel(size):
    margin = size * 0.06
    corner = size * 0.22
    body_w, body_h = size * 0.64, size * 0.30
    bx0 = (size - body_w) / 2
    by0 = (size - body_h) / 2
    bx1, by1 = bx0 + body_w, by0 + body_h
    body_r = body_h / 2

    dot_r = max(size * 0.022, 1.2)
    dots = [  # face-button diamond on the right
        (bx1 - body_h * 0.50, size / 2 - body_h * 0.22),
        (bx1 - body_h * 0.50, size / 2 + body_h * 0.22),
        (bx1 - body_h * 0.28, size / 2),
        (bx1 - body_h * 0.72, size / 2),
    ]
    stick = (bx0 + body_h * 0.5, size / 2)
    stick_r = body_h * 0.18

    def px(x, y):
        if not in_rounded_rect(x, y, margin, margin, size - margin, size - margin, corner):
            return (0, 0, 0, 0)
        t = y / size  # vertical gradient
        bg = (int(24 + (10 - 24) * t), int(34 + (13 - 34) * t), int(54 + (20 - 54) * t))
        if in_rounded_rect(x, y, bx0, by0, bx1, by1, body_r):
            for cx, cy in dots:
                if (x - cx) ** 2 + (y - cy) ** 2 <= dot_r ** 2:
                    return (*bg, 255)
            if (x - stick[0]) ** 2 + (y - stick[1]) ** 2 <= stick_r ** 2:
                return (*bg, 255)
            return (240, 244, 250, 255)
        return (*bg, 255)

    return px


def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    for size, rel in [(256, 'build/icon.png'), (32, 'resources/tray.png')]:
        out = os.path.join(root, rel)
        os.makedirs(os.path.dirname(out), exist_ok=True)
        with open(out, 'wb') as f:
            f.write(make_png(size, icon_pixel(size)))
        print('wrote', rel)


if __name__ == '__main__':
    main()
