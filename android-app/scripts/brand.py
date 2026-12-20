"""يضبط أيقونة التطبيق ولون الخلفية داخل مشروع أندرويد المُولَّد. الاستخدام: python3 brand.py <res_dir> <icon_512.png>"""
import sys, os
from PIL import Image, ImageDraw
res, src = sys.argv[1], sys.argv[2]
icon = Image.open(src).convert('RGBA')
LEG = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}
FG = {'mdpi': 108, 'hdpi': 162, 'xhdpi': 216, 'xxhdpi': 324, 'xxxhdpi': 432}
for d, s in LEG.items():
    out = os.path.join(res, 'mipmap-' + d); os.makedirs(out, exist_ok=True)
    im = icon.resize((s, s), Image.LANCZOS)
    im.save(os.path.join(out, 'ic_launcher.png'))
    mask = Image.new('L', (s * 4, s * 4), 0); ImageDraw.Draw(mask).ellipse([0, 0, s * 4 - 1, s * 4 - 1], fill=255)
    rd = im.copy(); rd.putalpha(mask.resize((s, s), Image.LANCZOS)); rd.save(os.path.join(out, 'ic_launcher_round.png'))
for d, s in FG.items():
    out = os.path.join(res, 'mipmap-' + d); os.makedirs(out, exist_ok=True)
    inner = int(s * 0.62)
    canvas = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    canvas.paste(icon.resize((inner, inner), Image.LANCZOS), ((s - inner) // 2, (s - inner) // 2))
    canvas.save(os.path.join(out, 'ic_launcher_foreground.png'))
vals = os.path.join(res, 'values'); os.makedirs(vals, exist_ok=True)
open(os.path.join(vals, 'ic_launcher_background.xml'), 'w', encoding='utf-8').write(
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0B0D17</color>\n</resources>\n')
print('branding done')
