#!/usr/bin/env python3
"""
Streamvirtooz — Processador de Logo Transparente e Gerador de Transições Stinger (.webm com Canal Alpha)
Gera:
  - assets/logo/virtooz_emblem.png (recortada com transparência limpa)
  - assets/transitions/virtooz_stinger_main.webm (1920x1080, 60fps, VP9 yuva420p, corte em 750ms)
  - assets/transitions/virtooz_stinger_ecan.webm (1920x1080, 60fps, VP9 yuva420p, corte em 700ms)
"""

import math
import os
import struct
import subprocess
import tempfile
import wave
from collections import deque
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
LOGO_RAW = ROOT / "assets" / "logo" / "virtooz_logo_raw.jpg"
LOGO_PNG = ROOT / "assets" / "logo" / "virtooz_emblem.png"
TRANSITIONS_DIR = ROOT / "assets" / "transitions"

W, H = 1920, 1080
FPS = 60


def extract_transparent_logo():
    """Remove o fundo preto externo via flood-fill preservando 100% do interior escuro da logo."""
    img = Image.open(LOGO_RAW).convert("RGBA")
    w, h = img.size
    px = img.load()

    # Flood-fill a partir das bordas onde luminância é baixa (fundo escuro)
    visited = [[False] * w for _ in range(h)]
    bg = [[False] * w for _ in range(h)]
    q = deque()

    def is_bg_pixel(r, g, b):
        # Fundo preto/cinza-escuro neutro sem brilho dourado
        lum = 0.299 * r + 0.587 * g + 0.114 * b
        chroma = max(r, g, b) - min(r, g, b)
        return lum < 30 and chroma < 16

    for x in range(w):
        for y in (0, h - 1):
            r, g, b, _ = px[x, y]
            if is_bg_pixel(r, g, b) and not visited[y][x]:
                visited[y][x] = True
                bg[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            r, g, b, _ = px[x, y]
            if is_bg_pixel(r, g, b) and not visited[y][x]:
                visited[y][x] = True
                bg[y][x] = True
                q.append((x, y))

    while q:
        cx, cy = q.popleft()
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                visited[ny][nx] = True
                r, g, b, _ = px[nx, ny]
                if is_bg_pixel(r, g, b):
                    bg[ny][nx] = True
                    q.append((nx, ny))

    # Cria máscara alpha e suaviza levemente para bordas anti-aliased
    mask = Image.new("L", (w, h), 255)
    mpx = mask.load()
    for y in range(h):
        for x in range(w):
            if bg[y][x]:
                mpx[x, y] = 0

    # Suavização sutil da borda para evitar serrilhado mantendo brilho externo
    mask = mask.filter(ImageFilter.GaussianBlur(radius=1.2))

    # Aplica máscara
    r_ch, g_ch, b_ch, _ = img.split()
    out = Image.merge("RGBA", (r_ch, g_ch, b_ch, mask))

    # Recorta margem vazia mantendo aspecto quadrado centralizado
    bbox = out.getbbox()
    if bbox:
        cropped = out.crop(bbox)
        side = max(cropped.size) + 40
        canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
        canvas.paste(cropped, ((side - cropped.width) // 2, (side - cropped.height) // 2), cropped)
        out = canvas.resize((512, 512), Image.Resampling.LANCZOS)

    LOGO_PNG.parent.mkdir(parents=True, exist_ok=True)
    out.save(LOGO_PNG, "PNG")
    print(f"[OK] Logo transparente salva em {LOGO_PNG}")
    return out


def ease_out_expo(t):
    return 1.0 if t >= 1.0 else 1.0 - pow(2.0, -10.0 * t)


def ease_in_expo(t):
    return 0.0 if t <= 0.0 else pow(2.0, 10.0 * t - 10.0)


def ease_in_out_cubic(t):
    t = max(0.0, min(1.0, t))
    return 4 * t * t * t if t < 0.5 else 1 - pow(-2 * t + 2, 3) / 2


def clamp01(v):
    return max(0.0, min(1.0, v))


def load_font(size):
    candidates = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
        "/usr/share/fonts/truetype/freefont/FreeSansBold.ttf",
    ]
    for path in candidates:
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def synth_whoosh_wav(wav_path, duration_sec=1.5, peak_sec=0.75, pitch_hz=190.0):
    """Sintetiza um whoosh limpo e suave de broadcast (sem depender de arquivos externos)."""
    sr = 48000
    n = int(sr * duration_sec)
    # Filtro passa-baixa simples sobre ruído + sub-bass tonal suave
    lp = 0.0
    seed = 1234567
    samples = []
    for i in range(n):
        t = i / sr
        # Envelope gaussiano centrado em peak_sec
        dist = (t - peak_sec) / (duration_sec * 0.24)
        env = math.exp(-0.5 * dist * dist)
        # Pseudo-random branco determinístico
        seed = (1103515245 * seed + 12345) & 0x7FFFFFFF
        noise = (seed / 0x3FFFFFFF) - 1.0
        # Frequência de corte acompanha o envelope (efeito sweep)
        alpha = 0.02 + 0.14 * env
        lp += alpha * (noise - lp)
        # Toque grave suave de impacto no centro
        sub_env = math.exp(-0.5 * ((t - peak_sec) / 0.11) ** 2)
        sub = math.sin(2.0 * math.pi * (pitch_hz * (0.65 + 0.35 * (1.0 - t / duration_sec))) * t) * sub_env * 0.28
        val = (lp * 0.65 * env + sub) * 0.55
        s16 = max(-32767, min(32767, int(val * 32767)))
        samples.append(s16)

    with wave.open(str(wav_path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        frames = bytearray()
        for s in samples:
            frames += struct.pack("<hh", s, s)
        wf.writeframes(frames)


def draw_slanted_band(draw, x_left, x_right, skew, fill):
    poly = [
        (x_left + skew, 0),
        (x_right + skew, 0),
        (x_right - skew, H),
        (x_left - skew, H),
    ]
    draw.polygon(poly, fill=fill)


def render_main_stinger(logo_rgba: Image.Image):
    """Transição Stinger Principal Virtooz — 90 frames (1.50s @ 60fps), ponto de corte em 750ms."""
    total_frames = 90
    skew = 260
    font_title = load_font(56)
    font_sub = load_font(22)

    out_webm = TRANSITIONS_DIR / "virtooz_stinger_main.webm"
    out_preview = TRANSITIONS_DIR / "preview_stinger_main.png"

    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        wav_path = tmp_path / "whoosh.wav"
        synth_whoosh_wav(wav_path, duration_sec=total_frames / FPS, peak_sec=0.75, pitch_hz=155.0)

        for f in range(total_frames):
            t = f / (total_frames - 1)  # 0..1
            img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            draw = ImageDraw.Draw(img)

            # Fase entrada: 0.00 -> 0.42 | Hold (cobertura 100%): 0.42 -> 0.58 | Saída: 0.58 -> 1.00
            if t <= 0.42:
                p = ease_out_expo(t / 0.42)
                # Entra pela esquerda até cobrir tudo
                head = -skew * 2 + p * (W + skew * 4 + 120)
                tail = -skew * 2 - 200
            elif t <= 0.58:
                head = W + skew * 2 + 120
                tail = -skew * 2 - 200
            else:
                p = ease_in_out_cubic((t - 0.58) / 0.42)
                head = W + skew * 2 + 120
                tail = -skew * 2 - 200 + p * (W + skew * 4 + 340)

            # Lâmina líder âmbar dourada (Solar Amber #F5A623)
            amber_w = 54
            if head > tail:
                draw_slanted_band(draw, head - amber_w, head + 22, skew, (245, 166, 35, 255))
                # Lâmina secundária titânio claro
                draw_slanted_band(draw, head - amber_w - 28, head - amber_w, skew, (226, 232, 240, 255))
                # Bloco principal Obsidian Carbon (#0B0D10)
                main_right = head - amber_w - 28
                if main_right > tail:
                    draw_slanted_band(draw, tail, main_right, skew, (11, 13, 16, 255))
                    # Faixa interna cinza carbono sutil para profundidade
                    mid_band_l = max(tail, W * 0.25)
                    mid_band_r = min(main_right, W * 0.75)
                    if mid_band_r > mid_band_l:
                        draw_slanted_band(draw, mid_band_l, mid_band_r, skew, (19, 22, 27, 255))
                # Lâmina de cauda âmbar na saída
                if t > 0.55:
                    draw_slanted_band(draw, tail - 18, tail + 24, skew, (245, 166, 35, 255))

            # Logo + tipografia central durante o clímax (0.18 -> 0.82)
            if 0.16 <= t <= 0.84:
                if t < 0.34:
                    lp = ease_out_expo((t - 0.16) / 0.18)
                    alpha_logo = lp
                    scale = 0.78 + 0.22 * lp
                elif t <= 0.66:
                    alpha_logo = 1.0
                    # Micro-pulso suave no hold
                    scale = 1.0 + 0.03 * math.sin(((t - 0.34) / 0.32) * math.pi)
                else:
                    lp = 1.0 - ease_in_out_cubic((t - 0.66) / 0.18)
                    alpha_logo = lp
                    scale = 1.0 + 0.08 * (1.0 - lp)

                size = max(16, int(330 * scale))
                resized = logo_rgba.resize((size, size), Image.Resampling.LANCZOS)
                if alpha_logo < 0.99:
                    r, g, b, a = resized.split()
                    a = a.point(lambda v: int(v * alpha_logo))
                    resized = Image.merge("RGBA", (r, g, b, a))

                lx = (W - size) // 2
                ly = (H - size) // 2 - 42
                img.alpha_composite(resized, (lx, ly))

                # Nome VIRTOOZ abaixo da logo
                txt_alpha = int(255 * alpha_logo)
                title = "V I R T O O Z"
                tb = draw.textbbox((0, 0), title, font=font_title)
                tw = tb[2] - tb[0]
                draw.text(((W - tw) // 2, ly + size + 16), title, font=font_title, fill=(244, 246, 248, txt_alpha))

                # Barra âmbar fina abaixo do nome
                bar_w = int(220 * alpha_logo)
                bar_y = ly + size + 88
                draw.rectangle([(W - bar_w) // 2, bar_y, (W + bar_w) // 2, bar_y + 4], fill=(245, 166, 35, txt_alpha))

                sub = "LIVE BROADCAST"
                sb = draw.textbbox((0, 0), sub, font=font_sub)
                sw = sb[2] - sb[0]
                draw.text(((W - sw) // 2, bar_y + 16), sub, font=font_sub, fill=(139, 149, 165, txt_alpha))

            frame_file = tmp_path / f"frame_{f:04d}.png"
            img.save(frame_file, "PNG", compress_level=1)
            if f == 45:
                img.save(out_preview, "PNG")

        # Encoda WebM VP9 com canal alpha real (yuva420p) + áudio Opus
        cmd = [
            "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
            "-framerate", str(FPS),
            "-i", str(tmp_path / "frame_%04d.png"),
            "-i", str(wav_path),
            "-c:v", "libvpx-vp9",
            "-pix_fmt", "yuva420p",
            "-b:v", "4M",
            "-crf", "24",
            "-auto-alt-ref", "0",
            "-c:a", "libopus",
            "-b:a", "128k",
            str(out_webm),
        ]
        subprocess.run(cmd, check=True)
        print(f"[OK] Stinger principal gerada: {out_webm} ({out_webm.stat().st_size // 1024} KB)")


def render_ecan_stinger(logo_rgba: Image.Image):
    """Transição Stinger E-CAN — 84 frames (1.40s @ 60fps), corte em 700ms (portas horizontais)."""
    total_frames = 84
    font_big = load_font(68)
    font_tag = load_font(24)

    out_webm = TRANSITIONS_DIR / "virtooz_stinger_ecan.webm"
    out_preview = TRANSITIONS_DIR / "preview_stinger_ecan.png"

    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        wav_path = tmp_path / "whoosh_ecan.wav"
        synth_whoosh_wav(wav_path, duration_sec=total_frames / FPS, peak_sec=0.70, pitch_hz=210.0)

        small_logo = logo_rgba.resize((120, 120), Image.Resampling.LANCZOS)

        for f in range(total_frames):
            t = f / (total_frames - 1)
            img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            draw = ImageDraw.Draw(img)

            if t <= 0.40:
                p = ease_out_expo(t / 0.40)
            elif t <= 0.60:
                p = 1.0
            else:
                p = 1.0 - ease_in_out_cubic((t - 0.60) / 0.40)

            panel_h = int((H // 2 + 12) * p)
            if panel_h > 0:
                # Painel superior
                draw.rectangle([0, 0, W, panel_h], fill=(11, 13, 16, 255))
                draw.rectangle([0, max(0, panel_h - 8), W, panel_h], fill=(245, 166, 35, 255))
                # Painel inferior
                bot_y = H - panel_h
                draw.rectangle([0, bot_y, W, H], fill=(15, 18, 23, 255))
                draw.rectangle([0, bot_y, W, min(H, bot_y + 8)], fill=(245, 166, 35, 255))

            if 0.24 <= t <= 0.76:
                if t < 0.38:
                    ap = ease_out_expo((t - 0.24) / 0.14)
                elif t <= 0.62:
                    ap = 1.0
                else:
                    ap = 1.0 - ease_in_out_cubic((t - 0.62) / 0.14)

                alpha_i = int(255 * ap)
                # Cartão central E-CAN
                cw, ch = 640, 220
                cx, cy = (W - cw) // 2, (H - ch) // 2
                draw.rectangle([cx, cy, cx + cw, cy + ch], fill=(19, 22, 27, alpha_i))
                draw.rectangle([cx, cy, cx + 10, cy + ch], fill=(245, 166, 35, alpha_i))

                # Mini emblema Virtooz à esquerda
                l_copy = small_logo.copy()
                if ap < 0.99:
                    r, g, b, a = l_copy.split()
                    a = a.point(lambda v: int(v * ap))
                    l_copy = Image.merge("RGBA", (r, g, b, a))
                img.alpha_composite(l_copy, (cx + 42, cy + (ch - 120) // 2))

                draw.text((cx + 195, cy + 54), "E - C A N", font=font_big, fill=(244, 246, 248, alpha_i))
                draw.text((cx + 198, cy + 136), "ESPAÇO DESTAQUE  //  VIRTOOZ", font=font_tag, fill=(245, 166, 35, alpha_i))

            frame_file = tmp_path / f"frame_{f:04d}.png"
            img.save(frame_file, "PNG", compress_level=1)
            if f == 42:
                img.save(out_preview, "PNG")

        cmd = [
            "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
            "-framerate", str(FPS),
            "-i", str(tmp_path / "frame_%04d.png"),
            "-i", str(wav_path),
            "-c:v", "libvpx-vp9",
            "-pix_fmt", "yuva420p",
            "-b:v", "3.5M",
            "-crf", "24",
            "-auto-alt-ref", "0",
            "-c:a", "libopus",
            "-b:a", "128k",
            str(out_webm),
        ]
        subprocess.run(cmd, check=True)
        print(f"[OK] Stinger E-CAN gerada: {out_webm} ({out_webm.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    TRANSITIONS_DIR.mkdir(parents=True, exist_ok=True)
    logo = extract_transparent_logo()
    render_main_stinger(logo)
    render_ecan_stinger(logo)
    print("[SUCESSO] Logo e transições Stinger prontas!")
