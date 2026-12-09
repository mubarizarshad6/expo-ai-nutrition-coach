"""Builds the README images from the end-to-end screenshots and the recorded demo frames.

    npm run web:build && npm run screenshots          # writes docs/screenshots/*.png
    node scripts/serve-web.mjs & node scripts/record-demo.mjs   # writes docs/media/frames/
    python3 scripts/readme_media.py                  # needs Pillow; fonts come from node_modules

Writes docs/media/banner.png, screens-1.png, screens-2.png, screens-3.png and demo.gif.
"""

import json
import shutil
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
SHOTS = ROOT / "docs" / "screenshots"
OUT = ROOT / "docs" / "media"
FONTS = ROOT / "node_modules" / "@expo-google-fonts"

AUBERGINE = (43, 24, 48)
LINEN = (242, 241, 238)
SAFFRON = (217, 154, 30)
WHITE = (255, 255, 255)


def franklin(weight: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(FONTS / "libre-franklin" / weight / f"LibreFranklin_{weight}.ttf"), size)


def newsreader(size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(FONTS / "newsreader" / "400Regular_Italic" / "Newsreader_400Regular_Italic.ttf"), size)


def phone(name: str, width: int) -> Image.Image:
    """A screenshot in a thin aubergine frame with iPhone-like corners."""
    shot = Image.open(SHOTS / f"{name}.png").convert("RGB")
    height = round(shot.height * width / shot.width)
    shot = shot.resize((width, height), Image.LANCZOS)
    radius, bezel = round(width * 0.12), max(6, round(width * 0.024))
    framed = Image.new("RGBA", (width + 2 * bezel, height + 2 * bezel), (0, 0, 0, 0))
    ImageDraw.Draw(framed).rounded_rectangle([0, 0, framed.width - 1, framed.height - 1], radius=radius + bezel, fill=(26, 14, 30, 255))
    mask = Image.new("L", (width, height), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, width - 1, height - 1], radius=radius, fill=255)
    framed.paste(shot, (bezel, bezel), mask)
    return framed


def place(canvas: Image.Image, item: Image.Image, xy, blur: int = 28, alpha: int = 90) -> None:
    shadow = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    shadow.paste(Image.new("RGBA", item.size, (20, 8, 24, alpha)), (xy[0], xy[1] + blur // 2), item)
    canvas.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(blur)))
    canvas.alpha_composite(item, xy)


def banner() -> None:
    W, H = 2400, 1000
    img = Image.new("RGBA", (W, H), AUBERGINE + (255,))
    d = ImageDraw.Draw(img)
    x = 150
    d.text((x, 210), "Plateful", font=franklin("900Black", 190), fill=WHITE)
    d.rectangle([x, 440, x + 760, 458], fill=WHITE)  # the label's heavy rule
    d.text((x, 500), "AI nutrition coach for iOS and Android", font=franklin("600SemiBold", 54), fill=WHITE)
    d.text((x, 580), "Photo meal scan you can correct, a coach that", font=newsreader(46), fill=(226, 218, 228))
    d.text((x, 640), "knows your day, plans, trends and reminders.", font=newsreader(46), fill=(226, 218, 228))
    chips = ["Expo", "React Native", "TypeScript", "Supabase", "Edge Functions", "RevenueCat"]
    cx, cy = x, 760
    f = franklin("700Bold", 32)
    for c in chips:
        w = d.textlength(c, font=f) + 44
        if cx + w > 1150:
            cx, cy = x, cy + 70
        d.rounded_rectangle([cx, cy, cx + w, cy + 54], radius=27, outline=(255, 255, 255, 140), width=3)
        d.text((cx + 22, cy + 9), c, font=f, fill=WHITE)
        cx += w + 14
    back = phone("today", 400)
    front = phone("review", 440)
    place(img, back, (1290, 120), alpha=140)
    place(img, front, (1760, 70), alpha=160)
    img.convert("RGB").save(OUT / "banner.png", optimize=True)


def strip(names: list[str], captions: list[str], out: str) -> None:
    W = 2400
    width = 500
    gap = (W - 4 * (width + 24)) // 5
    phones = [phone(n, width) for n in names]
    H = phones[0].height + 230
    img = Image.new("RGBA", (W, H), LINEN + (255,))
    d = ImageDraw.Draw(img)
    f = franklin("700Bold", 38)
    for i, (p, cap) in enumerate(zip(phones, captions)):
        x = gap + i * (p.width + gap)
        place(img, p, (x, 70), alpha=70)
        tw = d.textlength(cap, font=f)
        d.text((x + (p.width - tw) / 2, 70 + p.height + 46), cap, font=f, fill=AUBERGINE)
    img.convert("RGB").save(OUT / out, optimize=True)


def gif() -> None:
    frames_dir = OUT / "frames"
    meta = json.loads((frames_dir / "frames.json").read_text())
    images, durations = [], []
    for f in meta:
        im = Image.open(frames_dir / f["file"]).convert("RGB")
        im = im.resize((360, round(im.height * 360 / im.width)), Image.LANCZOS)
        images.append(im)
        durations.append(max(60, min(int(f["ms"]), 3000)))
    # Each frame gets its own palette: food photos posterize badly with a shared one.
    quantized = [im.quantize(colors=256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG) for im in images]
    quantized[0].save(OUT / "demo.gif", save_all=True, append_images=quantized[1:], duration=durations, loop=0, optimize=True)
    shutil.rmtree(frames_dir)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    banner()
    strip(["today", "camera", "review", "today-over"], ["Today", "Scan a meal", "Fix the estimate", "Logged, honestly"], "screens-1.png")
    strip(["coach", "progress", "plan", "paywall"], ["Coach", "Weight trend", "7-day plan", "Plateful Pro"], "screens-2.png")
    strip(["welcome", "targets", "barcode", "shopping"], ["Welcome", "Safe targets", "Barcode", "Shopping list"], "screens-3.png")
    if (OUT / "frames" / "frames.json").exists():
        gif()
