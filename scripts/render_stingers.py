#!/usr/bin/env python3
"""
Streamvirtooz (Edição Medieval Rústica & Laranja Brasa)
1) Extrai o Brasão Virtooz com transparência limpa (assets/logo/virtooz_emblem.png)
2) Gera fundos medievais rústicos e cards E-CAN coerentes a partir das artes geradas
3) Renderiza as duas Transições Stinger animadas (.webm 1080p 60fps VP9 yuva420p + áudio):
   - assets/transitions/virtooz_stinger_main.webm (Portões de Ferro & Brasa, corte 750ms)
   - assets/transitions/virtooz_stinger_ecan.webm (Portas da Guilda E-CAN, corte 700ms)
"""

import math
import os
import random
import struct
import subprocess
import tempfile
import wave
from collections import deque
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
LOGO_RAW = ROOT / "assets" / "logo" / "virtooz_logo_raw.jpg"
LOGO_PNG = ROOT / "assets" / "logo" / "virtooz_emblem.png"
BG_DIR = ROOT / "assets" / "backgrounds"
ECAN_DIR = ROOT / "assets" / "ecan"
TRANSITIONS_DIR = ROOT / "assets" / "transitions"

W, H = 1920, 1080
FPS = 60

# Paleta Medieval Rústica & Laranja Brasa
C_IRON_DARK = (17, 13, 10)
C_IRON_MID = (32, 23, 17)
C_BRONZE = (168, 109, 52)
C_BRONZE_DARK = (98, 62, 30)
C_EMBER = (232, 93, 26)
C_EMBER_BRIGHT = (255, 138, 43)
C_PARCHMENT = (243, 231, 211)
C_PARCHMENT_MUTED = (195, 172, 145)


def extract_transparent_logo():
    """Flood-fill a partir das bordas preservando 100% do ferro escuro interno do brasão."""
    img = Image.open(LOGO_RAW).convert("RGBA")
    w, h = img.size
    px = img.load()

    visited = [[False] * w for _ in range(h)]
    bg = [[False] * w for _ in range(h)]
    q = deque()

    def is_bg_pixel(r, g, b):
        lum = 0.299 * r + 0.587 * g + 0.114 * b
        chroma = max(r, g, b) - min(r, g, b)
        return lum < 22 and chroma < 14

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

    mask = Image.new("L", (w, h), 255)
    mpx = mask.load()
    for y in range(h):
        for x in range(w):
            if bg[y][x]:
                mpx[x, y] = 0

    mask = mask.filter(ImageFilter.GaussianBlur(radius=1.0))
    r_ch, g_ch, b_ch, _ = img.split()
    out = Image.merge("RGBA", (r_ch, g_ch, b_ch, mask))

    bbox = out.getbbox()
    if bbox:
        cropped = out.crop(bbox)
        side = max(cropped.size) + 32
        canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
        canvas.paste(cropped, ((side - cropped.width) // 2, (side - cropped.height) // 2), cropped)
        out = canvas.resize((560, 560), Image.Resampling.LANCZOS)

    LOGO_PNG.parent.mkdir(parents=True, exist_ok=True)
    out.save(LOGO_PNG, "PNG")
    print(f"[OK] Brasão medieval transparente salvo em {LOGO_PNG}")
    return out


def add_sparks(canvas_rgba, seed=42, count=95, intensity=1.0):
    """Adiciona brasas/faíscas laranja orgânicas suaves com brilho."""
    rng = random.Random(seed)
    glow_layer = Image.new("RGBA", canvas_rgba.size, (0, 0, 0, 0))
    gdraw = ImageDraw.Draw(glow_layer)
    w, h = canvas_rgba.size
    for _ in range(count):
        x = rng.randint(0, w)
        y = rng.randint(int(h * 0.15), h)
        r = rng.uniform(1.5, 4.8)
        alpha = int(rng.randint(85, 225) * intensity)
        col = (255, rng.randint(95, 165), rng.randint(20, 55), min(255, alpha))
        gdraw.ellipse([x - r, y - r, x + r, y + r], fill=col)
    soft = glow_layer.filter(ImageFilter.GaussianBlur(radius=3.5))
    canvas_rgba.alpha_composite(soft)
    canvas_rgba.alpha_composite(glow_layer)


def add_rustic_vignette(canvas_rgba, center_dark=0.55, edge_dark=0.88):
    w, h = canvas_rgba.size
    vig = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(vig)
    # Faixas radiais aproximadas por elipses concêntricas + blur
    steps = 18
    for i in range(steps):
        frac = i / (steps - 1)
        a = int(255 * (edge_dark * (1 - frac) ** 1.6))
        margin_x = int(w * 0.55 * frac)
        margin_y = int(h * 0.55 * frac)
        draw.rectangle([0, 0, w, h], fill=(15, 10, 7, int(a * 0.16)))
        if margin_x > 0 and margin_y > 0:
            draw.ellipse([margin_x - 300, margin_y - 200, w - margin_x + 300, h - margin_y + 200], fill=(15, 10, 7, int(255 * center_dark * 0.04)))
    vig = vig.filter(ImageFilter.GaussianBlur(radius=40))
    canvas_rgba.alpha_composite(vig)


def draw_ornate_frame(draw, x0, y0, x1, y1, color_outer=C_BRONZE, color_inner=C_EMBER):
    draw.rectangle([x0, y0, x1, y1], outline=(*color_outer, 190), width=3)
    draw.rectangle([x0 + 8, y0 + 8, x1 - 8, y1 - 8], outline=(*color_inner, 110), width=1)
    # Cantos metálicos reforçados
    c = 28
    for (cx, cy, dx, dy) in [(x0, y0, 1, 1), (x1, y0, -1, 1), (x0, y1, 1, -1), (x1, y1, -1, -1)]:
        draw.line([(cx, cy), (cx + dx * c, cy)], fill=(*C_EMBER_BRIGHT, 230), width=4)
        draw.line([(cx, cy), (cx, cy + dy * c)], fill=(*C_EMBER_BRIGHT, 230), width=4)
        # Rebite rústico no canto
        rx, ry = cx + dx * 12, cy + dy * 12
        draw.ellipse([rx - 3, ry - 3, rx + 3, ry + 3], fill=(*C_BRONZE, 230))


def build_medieval_backgrounds_and_ecan(logo_rgba: Image.Image):
    """Cria bg_starting.jpg, bg_brb.jpg e os 3 cards E-CAN com estética medieval rústica & laranja coerente."""
    castle = Image.open(BG_DIR / "bg_ending.jpg").convert("RGB").resize((W, H), Image.Resampling.LANCZOS)

    # 1) bg_starting.jpg — Fortaleza em chamas/brasa quente com iluminação de tocha nas laterais
    st = ImageEnhance.Color(castle).enhance(1.22)
    st = ImageEnhance.Contrast(st).enhance(1.12)
    st = ImageEnhance.Brightness(st).enhance(0.72).convert("RGBA")
    # Clarão quente de forja vindo da base
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([W * 0.15, H * 0.62, W * 0.85, H * 1.25], fill=(232, 93, 26, 95))
    gd.ellipse([-250, -100, 420, H * 0.85], fill=(255, 112, 32, 60))
    gd.ellipse([W - 420, -100, W + 250, H * 0.85], fill=(255, 112, 32, 60))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=90))
    st.alpha_composite(glow)
    add_sparks(st, seed=101, count=140, intensity=0.95)
    st.convert("RGB").save(BG_DIR / "bg_starting.jpg", "JPEG", quality=92)
    print("[OK] Fundo medieval bg_starting.jpg criado")

    # 2) bg_brb.jpg — Clima quente de taverna/lareira (crop dramático da muralha com blur suave + brasas calmas)
    brb = castle.crop((220, 80, W - 120, H - 40)).resize((W, H), Image.Resampling.LANCZOS)
    brb = brb.filter(ImageFilter.GaussianBlur(radius=6))
    brb = ImageEnhance.Brightness(brb).enhance(0.55)
    brb = ImageEnhance.Color(brb).enhance(1.15).convert("RGBA")
    hearth = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    hd = ImageDraw.Draw(hearth)
    hd.ellipse([W * 0.2, H * 0.18, W * 0.8, H * 0.88], fill=(232, 93, 26, 70))
    hearth = hearth.filter(ImageFilter.GaussianBlur(radius=110))
    brb.alpha_composite(hearth)
    # Marca d'água sutil do brasão atrás do painel
    wm = logo_rgba.resize((680, 680), Image.Resampling.LANCZOS)
    r, g, b, a = wm.split()
    a = a.point(lambda v: int(v * 0.12))
    wm = Image.merge("RGBA", (r, g, b, a))
    brb.alpha_composite(wm, ((W - 680) // 2, (H - 680) // 2))
    add_sparks(brb, seed=202, count=75, intensity=0.75)
    brb.convert("RGB").save(BG_DIR / "bg_brb.jpg", "JPEG", quality=92)
    print("[OK] Fundo medieval bg_brb.jpg criado")

    # 3) Cards E-CAN (3 composições medievais distintas e ricas em detalhe)
    # Card 1: A Fortaleza & O Brasão (Apresentação E-CAN)
    c1 = castle.crop((0, 0, int(W * 0.88), int(H * 0.88))).resize((W, H), Image.Resampling.LANCZOS)
    c1 = ImageEnhance.Brightness(c1).enhance(0.68).convert("RGBA")
    g1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d1 = ImageDraw.Draw(g1)
    d1.ellipse([W * 0.25, H * 0.12, W * 0.75, H * 0.88], fill=(245, 108, 30, 88))
    g1 = g1.filter(ImageFilter.GaussianBlur(radius=100))
    c1.alpha_composite(g1)
    crest1 = logo_rgba.resize((480, 480), Image.Resampling.LANCZOS)
    c1.alpha_composite(crest1, ((W - 480) // 2, (H - 480) // 2 - 20))
    add_sparks(c1, seed=301, count=120, intensity=0.9)
    draw_ornate_frame(ImageDraw.Draw(c1), 36, 36, W - 36, H - 36)
    c1.convert("RGB").save(ECAN_DIR / "ecan_card_1.jpg", "JPEG", quality=92)

    # Card 2: A Forja Incandescente (Performance & Qualidade — abstrato ferro batido + anéis de brasa laranja)
    c2 = Image.new("RGBA", (W, H), (16, 11, 8, 255))
    # Textura quente a partir de crop ampliado do céu de fogo da muralha
    sky = castle.crop((0, 0, W // 2, H // 2)).resize((W, H), Image.Resampling.LANCZOS)
    sky = ImageEnhance.Color(sky).enhance(1.35)
    sky = ImageEnhance.Brightness(sky).enhance(0.55).convert("RGBA")
    c2.alpha_composite(sky)
    forge = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    fd = ImageDraw.Draw(forge)
    # Anéis rúnicos / forja concêntricos
    cx, cy = W // 2, H // 2
    for radius, width, col in [
        (360, 4, (168, 109, 52, 130)),
        (320, 2, (232, 93, 26, 180)),
        (250, 5, (255, 138, 43, 140)),
        (190, 2, (243, 231, 211, 90)),
    ]:
        fd.ellipse([cx - radius, cy - radius, cx + radius, cy + radius], outline=col, width=width)
    # Linhas diagonais de espada/forja
    for ang_deg in range(0, 360, 30):
        ang = math.radians(ang_deg)
        x1, y1 = cx + math.cos(ang) * 255, cy + math.sin(ang) * 255
        x2, y2 = cx + math.cos(ang) * 355, cy + math.sin(ang) * 355
        fd.line([(x1, y1), (x2, y2)], fill=(232, 93, 26, 140), width=2)
    fd.ellipse([cx - 210, cy - 210, cx + 210, cy + 210], fill=(232, 93, 26, 75))
    forge_glow = forge.filter(ImageFilter.GaussianBlur(radius=14))
    c2.alpha_composite(forge_glow)
    c2.alpha_composite(forge)
    crest2 = logo_rgba.resize((360, 360), Image.Resampling.LANCZOS)
    c2.alpha_composite(crest2, (cx - 180, cy - 180))
    add_sparks(c2, seed=302, count=170, intensity=1.0)
    draw_ornate_frame(ImageDraw.Draw(c2), 36, 36, W - 36, H - 36)
    c2.convert("RGB").save(ECAN_DIR / "ecan_card_2.jpg", "JPEG", quality=92)

    # Card 3: Estandarte da Guilda (Comunidade — vista panorâmica das torres com moldura rústica)
    c3 = castle.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    c3 = ImageEnhance.Contrast(c3).enhance(1.1)
    c3 = ImageEnhance.Brightness(c3).enhance(0.82).convert("RGBA")
    banner = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    bd = ImageDraw.Draw(banner)
    # Estandarte vertical rústico no centro-esquerdo
    bx0, bx1 = 150, 470
    bd.polygon([(bx0, 0), (bx1, 0), (bx1, 690), ((bx0 + bx1) // 2, 790), (bx0, 690)], fill=(22, 15, 11, 220))
    bd.line([(bx0 + 14, 0), (bx0 + 14, 680), ((bx0 + bx1) // 2, 772), (bx1 - 14, 680), (bx1 - 14, 0)], fill=(*C_BRONZE, 210), width=4)
    c3.alpha_composite(banner)
    crest3 = logo_rgba.resize((250, 250), Image.Resampling.LANCZOS)
    c3.alpha_composite(crest3, ((bx0 + bx1 - 250) // 2, 220))
    add_sparks(c3, seed=303, count=100, intensity=0.85)
    draw_ornate_frame(ImageDraw.Draw(c3), 36, 36, W - 36, H - 36)
    c3.convert("RGB").save(ECAN_DIR / "ecan_card_3.jpg", "JPEG", quality=92)
    print("[OK] 3 Cards medievais do espaço E-CAN gerados")


def ease_out_expo(t):
    return 1.0 if t >= 1.0 else 1.0 - pow(2.0, -10.0 * t)


def ease_in_out_cubic(t):
    t = max(0.0, min(1.0, t))
    return 4 * t * t * t if t < 0.5 else 1 - pow(-2 * t + 2, 3) / 2


def load_serif_font(size):
    candidates = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf",
        "/usr/share/fonts/truetype/freefont/FreeSerifBold.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    ]
    for path in candidates:
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def synth_forge_whoosh_wav(wav_path, duration_sec=1.5, peak_sec=0.75, base_hz=110.0):
    """Sintetiza impacto metálico de portão de ferro + sopro quente de fogo/forja."""
    sr = 48000
    n = int(sr * duration_sec)
    lp = 0.0
    seed = 987654
    samples = []
    for i in range(n):
        t = i / sr
        dist = (t - peak_sec) / (duration_sec * 0.25)
        env = math.exp(-0.5 * dist * dist)
        seed = (1103515245 * seed + 12345) & 0x7FFFFFFF
        noise = (seed / 0x3FFFFFFF) - 1.0
        alpha = 0.015 + 0.11 * env
        lp += alpha * (noise - lp)
        # Batida grave de portão medieval no pico
        boom_env = math.exp(-0.5 * ((t - peak_sec) / 0.13) ** 2)
        boom = (
            math.sin(2.0 * math.pi * base_hz * t) * 0.34
            + math.sin(2.0 * math.pi * (base_hz * 1.49) * t) * 0.12
        ) * boom_env
        val = (lp * 0.62 * env + boom) * 0.55
        samples.append(max(-32767, min(32767, int(val * 32767))))

    with wave.open(str(wav_path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        buf = bytearray()
        for s in samples:
            buf += struct.pack("<hh", s, s)
        wf.writeframes(buf)


def render_main_stinger(logo_rgba: Image.Image):
    """Portões de Ferro Forjado & Brasa Laranja se fechando + Brasão VIRTOOZ (90f @ 60fps, corte 750ms)."""
    total_frames = 90
    font_title = load_serif_font(62)
    font_sub = load_serif_font(22)

    out_webm = TRANSITIONS_DIR / "virtooz_stinger_main.webm"
    out_preview = TRANSITIONS_DIR / "preview_stinger_main.png"

    # Partículas determinísticas de brasa subindo
    rng = random.Random(777)
    sparks = [(rng.uniform(0.15, 0.85) * W, rng.uniform(0.25, 1.05) * H, rng.uniform(2.0, 5.5), rng.uniform(180, 420)) for _ in range(70)]

    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        wav_path = tmp_path / "forge_main.wav"
        synth_forge_whoosh_wav(wav_path, duration_sec=total_frames / FPS, peak_sec=0.75, base_hz=96.0)

        for f in range(total_frames):
            t = f / (total_frames - 1)
            img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            draw = ImageDraw.Draw(img)

            # Fecha portões (0..0.40), segura fechado (0.40..0.60), abre portões (0.60..1.0)
            if t <= 0.40:
                p = ease_out_expo(t / 0.40)
            elif t <= 0.60:
                p = 1.0
            else:
                p = 1.0 - ease_in_out_cubic((t - 0.60) / 0.40)

            gate_w = int((W // 2 + 24) * p)
            if gate_w > 0:
                # Portão Esquerdo (ferro batido escuro + listras verticais de tábua/ferro + borda bronze & brasa)
                draw.rectangle([0, 0, gate_w, H], fill=(*C_IRON_DARK, 255))
                for stripe_x in range(0, gate_w, 160):
                    draw.rectangle([stripe_x, 0, min(gate_w, stripe_x + 4), H], fill=(*C_IRON_MID, 255))
                # Moldura bronze e linha de fogo laranja na ponta do portão esquerdo
                if gate_w > 10:
                    draw.rectangle([max(0, gate_w - 28), 0, gate_w - 10, H], fill=(*C_BRONZE_DARK, 255))
                draw.rectangle([max(0, gate_w - 10), 0, gate_w, H], fill=(*C_EMBER, 255))

                # Portão Direito
                rx = W - gate_w
                draw.rectangle([rx, 0, W, H], fill=(*C_IRON_DARK, 255))
                for stripe_x in range(W, rx, -160):
                    draw.rectangle([max(rx, stripe_x - 4), 0, stripe_x, H], fill=(*C_IRON_MID, 255))
                if rx + 10 < W:
                    draw.rectangle([rx + 10, 0, min(W, rx + 28), H], fill=(*C_BRONZE_DARK, 255))
                draw.rectangle([rx, 0, min(W, rx + 10), H], fill=(*C_EMBER, 255))

                # Faixas horizontais rústicas de ferro nos portões
                if gate_w > 12:
                    for band_y in (180, H - 220):
                        draw.rectangle([0, band_y, gate_w - 10, band_y + 34], fill=(*C_IRON_MID, 255))
                        draw.rectangle([0, band_y, gate_w - 10, band_y + 3], fill=(*C_BRONZE_DARK, 255))
                        if rx + 10 < W:
                            draw.rectangle([rx + 10, band_y, W, band_y + 34], fill=(*C_IRON_MID, 255))
                            draw.rectangle([rx + 10, band_y, W, band_y + 3], fill=(*C_BRONZE_DARK, 255))

            # Brasão VIRTOOZ + Faíscas no clímax (0.18 -> 0.84)
            if 0.16 <= t <= 0.84:
                if t < 0.34:
                    lp = ease_out_expo((t - 0.16) / 0.18)
                    alpha = lp
                    scale = 0.80 + 0.20 * lp
                elif t <= 0.66:
                    alpha = 1.0
                    scale = 1.0 + 0.025 * math.sin(((t - 0.34) / 0.32) * math.pi)
                else:
                    lp = 1.0 - ease_in_out_cubic((t - 0.66) / 0.18)
                    alpha = lp
                    scale = 1.0 + 0.06 * (1.0 - lp)

                # Brasas subindo ao redor do escudo
                for sx, sy, sr, spd in sparks:
                    cy_s = sy - t * spd
                    if 0 <= cy_s <= H:
                        sa = int(220 * alpha)
                        draw.ellipse([sx - sr, cy_s - sr, sx + sr, cy_s + sr], fill=(255, 130, 35, sa))

                size = max(16, int(390 * scale))
                resized = logo_rgba.resize((size, size), Image.Resampling.LANCZOS)
                if alpha < 0.99:
                    r, g, b, a = resized.split()
                    a = a.point(lambda v: int(v * alpha))
                    resized = Image.merge("RGBA", (r, g, b, a))

                lx = (W - size) // 2
                ly = (H - size) // 2 - 54
                img.alpha_composite(resized, (lx, ly))

                ta = int(255 * alpha)
                title = "V I R T O O Z"
                tb = draw.textbbox((0, 0), title, font=font_title)
                tw = tb[2] - tb[0]
                draw.text(((W - tw) // 2, ly + size + 10), title, font=font_title, fill=(*C_PARCHMENT, ta))

                bar_w = int(260 * alpha)
                bar_y = ly + size + 88
                draw.rectangle([(W - bar_w) // 2, bar_y, (W + bar_w) // 2, bar_y + 4], fill=(*C_EMBER, ta))

                sub = "FORJA AO VIVO  •  TWITCH & YOUTUBE"
                sb = draw.textbbox((0, 0), sub, font=font_sub)
                sw = sb[2] - sb[0]
                draw.text(((W - sw) // 2, bar_y + 18), sub, font=font_sub, fill=(*C_BRONZE, ta))

            img.save(tmp_path / f"frame_{f:04d}.png", "PNG", compress_level=1)
            if f == 45:
                img.save(out_preview, "PNG")

        subprocess.run(
            [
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
            ],
            check=True,
        )
        print(f"[OK] Stinger principal medieval gerada: {out_webm} ({out_webm.stat().st_size // 1024} KB)")


def render_ecan_stinger(logo_rgba: Image.Image):
    """Portas horizontais de bronze/ferro rústico + selo E-CAN (84f @ 60fps, corte 700ms)."""
    total_frames = 84
    font_big = load_serif_font(66)
    font_tag = load_serif_font(22)

    out_webm = TRANSITIONS_DIR / "virtooz_stinger_ecan.webm"
    out_preview = TRANSITIONS_DIR / "preview_stinger_ecan.png"

    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        wav_path = tmp_path / "forge_ecan.wav"
        synth_forge_whoosh_wav(wav_path, duration_sec=total_frames / FPS, peak_sec=0.70, base_hz=125.0)
        small_logo = logo_rgba.resize((136, 136), Image.Resampling.LANCZOS)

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
                draw.rectangle([0, 0, W, panel_h], fill=(*C_IRON_DARK, 255))
                draw.rectangle([0, max(0, panel_h - 14), W, max(0, panel_h - 5)], fill=(*C_BRONZE_DARK, 255))
                draw.rectangle([0, max(0, panel_h - 5), W, panel_h], fill=(*C_EMBER, 255))

                bot_y = H - panel_h
                draw.rectangle([0, bot_y, W, H], fill=(22, 16, 12, 255))
                draw.rectangle([0, bot_y, W, min(H, bot_y + 5)], fill=(*C_EMBER, 255))
                draw.rectangle([0, min(H, bot_y + 5), W, min(H, bot_y + 14)], fill=(*C_BRONZE_DARK, 255))

            if 0.24 <= t <= 0.76:
                if t < 0.38:
                    ap = ease_out_expo((t - 0.24) / 0.14)
                elif t <= 0.62:
                    ap = 1.0
                else:
                    ap = 1.0 - ease_in_out_cubic((t - 0.62) / 0.14)

                ai = int(255 * ap)
                cw, ch = 680, 224
                cx, cy = (W - cw) // 2, (H - ch) // 2
                draw.rectangle([cx, cy, cx + cw, cy + ch], fill=(26, 19, 14, ai))
                draw.rectangle([cx, cy, cx + cw, cy + ch], outline=(*C_BRONZE, ai), width=3)
                draw.rectangle([cx, cy, cx + 10, cy + ch], fill=(*C_EMBER, ai))

                l_copy = small_logo.copy()
                if ap < 0.99:
                    r, g, b, a = l_copy.split()
                    a = a.point(lambda v: int(v * ap))
                    l_copy = Image.merge("RGBA", (r, g, b, a))
                img.alpha_composite(l_copy, (cx + 36, cy + (ch - 136) // 2))

                draw.text((cx + 202, cy + 52), "E - C A N", font=font_big, fill=(*C_PARCHMENT, ai))
                draw.text((cx + 206, cy + 138), "ESPAÇO DESTAQUE  •  VIRTOOZ", font=font_tag, fill=(*C_EMBER_BRIGHT, ai))

            img.save(tmp_path / f"frame_{f:04d}.png", "PNG", compress_level=1)
            if f == 42:
                img.save(out_preview, "PNG")

        subprocess.run(
            [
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
            ],
            check=True,
        )
        print(f"[OK] Stinger E-CAN medieval gerada: {out_webm} ({out_webm.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    TRANSITIONS_DIR.mkdir(parents=True, exist_ok=True)
    logo = extract_transparent_logo()
    build_medieval_backgrounds_and_ecan(logo)
    render_main_stinger(logo)
    render_ecan_stinger(logo)
    print("[SUCESSO] Identidade medieval completa renderizada!")
