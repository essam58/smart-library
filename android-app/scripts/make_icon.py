"""يرسم أيقونة «مكتبتي الذكية» بثلاثة ألوان فقط: كحلي + بنفسجي + سماوي. الاستخدام: python3 make_icon.py <public_dir>"""
import sys
from PIL import Image, ImageDraw
NAVY, VIOLET, CYAN = (21, 26, 59, 255), (124, 108, 255, 255), (34, 211, 238, 255)
S = 2048

def art(scale=1.0, rounded=True):
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    if rounded: d.rounded_rectangle((0, 0, S, S), radius=int(S * .22), fill=NAVY)
    else: d.rectangle((0, 0, S, S), fill=NAVY)
    c = S / 2
    P = lambda x, y: (c + (x - 512) * 2 * scale, c + (y - 512) * 2 * scale)   # إحداثيات تصميم 1024
    R = lambda x0, y0, x1, y1: (*P(x0, y0), *P(x1, y1))
    rad = int(46 * 2 * scale)
    # ظهر المجلد + لسانه
    d.rounded_rectangle(R(190, 330, 834, 800), radius=rad, fill=VIOLET)
    d.rounded_rectangle(R(190, 270, 450, 400), radius=rad, fill=VIOLET)
    # بطاقة صورة بارزة (سماوي) مائلة قليلاً
    card = Image.new('RGBA', (S, S), (0, 0, 0, 0)); cd = ImageDraw.Draw(card)
    cd.rounded_rectangle(R(270, 200, 754, 600), radius=rad, fill=CYAN)
    cd.ellipse(R(570, 262, 662, 354), fill=NAVY)                       # شمس
    cd.polygon([P(270, 600), P(420, 400), P(520, 520), P(600, 440), P(754, 600)], fill=NAVY)  # جبال
    card = card.rotate(-6, center=(c, c), resample=Image.BICUBIC)
    # فاصل كحلي يعطي عمقاً بين البطاقة والواجهة
    im.alpha_composite(card)
    d = ImageDraw.Draw(im)
    d.rounded_rectangle(R(168, 462, 856, 832), radius=rad + 8, fill=NAVY)
    d.rounded_rectangle(R(190, 484, 834, 810), radius=rad, fill=VIOLET)
    # زر تشغيل سماوي على واجهة المجلد
    d.polygon([P(452, 560), P(452, 736), P(604, 648)], fill=CYAN)
    return im

def save(im, path, size):
    im.resize((size, size), Image.LANCZOS).save(path)

pub = sys.argv[1]
full = art(1.0, True)
for n, s in (('icon-512.png', 512), ('icon-192.png', 192)): save(full, f'{pub}/{n}', s)
sq = art(1.0, False)
save(sq, f'{pub}/apple-touch-icon.png', 180)
save(art(.74, False), f'{pub}/icon-maskable.png', 512)   # منطقة آمنة للأيقونات المقنَّعة
save(full, f'{pub}/favicon-48.png', 48)
