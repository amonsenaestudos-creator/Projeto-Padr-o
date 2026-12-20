#!/usr/bin/env python3
"""Gera os ícones PNG da Central de Rotina a partir do mesmo desenho do icon.svg.

Desenho: mostrador de dia (anel aberto + ponteiro). Sem dependências externas:
rasteriza por supersampling e escreve PNG com zlib, para o repositório não
depender de biblioteca gráfica.

Uso: python3 scripts/generate-icons.py
"""
from __future__ import annotations

import math
import struct
import zlib
from pathlib import Path

INK = (13, 20, 17)
ACCENT = (125, 219, 180)
LIGHT = (241, 247, 244)

CX, CY = 32.0, 34.0
RING_R = 18.2
RING_W = 5.4
HAND_END = (45.0, 21.0)
HAND_W = 4.8
DOT_R = 4.0
VISIBLE_DEG = 360.0 * 87.7 / (87.7 + 27.8)  # mesmo dasharray do SVG


def dist_segment(px: float, py: float, ax: float, ay: float, bx: float, by: float) -> float:
    vx, vy = bx - ax, by - ay
    wx, wy = px - ax, py - ay
    length2 = vx * vx + vy * vy
    t = 0.0 if length2 == 0 else max(0.0, min(1.0, (wx * vx + wy * vy) / length2))
    return math.hypot(px - (ax + t * vx), py - (ay + t * vy))


def sample(x: float, y: float) -> tuple[int, int, int]:
    """Cor do desenho em coordenadas 0..64 (espaço do SVG)."""
    # Marcas (anel, ponteiro e pontos) em relação ao centro.
    dx, dy = x - CX, y - CY
    d = math.hypot(dx, dy)
    if d <= DOT_R:
        return LIGHT
    if math.hypot(x - HAND_END[0], y - HAND_END[1]) <= DOT_R:
        return ACCENT
    if dist_segment(x, y, CX, CY, *HAND_END) <= HAND_W / 2:
        return ACCENT
    if abs(d - RING_R) <= RING_W / 2:
        angle = math.degrees(math.atan2(dy, dx)) % 360.0
        if angle <= VISIBLE_DEG:
            return ACCENT
    return INK


def render(size: int, supesample: int = 3) -> bytes:
    scale = 64.0 / size
    rows = []
    for py in range(size):
        row = bytearray()
        for px in range(size):
            r = g = b = 0
            for sy in range(supesample):
                for sx in range(supesample):
                    x = (px + (sx + 0.5) / supesample) * scale
                    y = (py + (sy + 0.5) / supesample) * scale
                    cr, cg, cb = sample(x, y)
                    r += cr
                    g += cg
                    b += cb
            n = supesample * supesample
            row += bytes((r // n, g // n, b // n, 255))
        rows.append(bytes(row))
    raw = b"".join(b"\x00" + row for row in rows)

    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")


def main() -> None:
    out = Path(__file__).resolve().parent.parent / "public"
    for name, size, ss in (("favicon-32.png", 32, 4), ("icon-180.png", 180, 3), ("icon-192.png", 192, 3), ("icon-512.png", 512, 2)):
        (out / name).write_bytes(render(size, ss))
        print(f"{name}: {size}x{size}")


if __name__ == "__main__":
    main()
