# Genera el icono y la pantalla de inicio de RiftPocket (requiere: pip install cairocffi pillow)
import cairocffi as cairo, math, os, glob
from PIL import Image
RES = 'android/app/src/main/res'
GOLD = (0.784, 0.667, 0.431); GOLD_HI = (0.94, 0.90, 0.82); RIFT = (0.04, 0.78, 0.725)

def bg(ctx, w, h):
    g = cairo.RadialGradient(w/2, h*0.45, 0, w/2, h*0.45, max(w, h)*0.75)
    g.add_color_stop_rgb(0, 0.05, 0.20, 0.24); g.add_color_stop_rgb(0.5, 0.03, 0.07, 0.12); g.add_color_stop_rgb(1, 0.016, 0.027, 0.05)
    ctx.set_source(g); ctx.paint()

def diamond(ctx, cx, cy, r):
    ctx.move_to(cx, cy-r); ctx.line_to(cx+r, cy); ctx.line_to(cx, cy+r); ctx.line_to(cx-r, cy); ctx.close_path()

def sigil(ctx, cx, cy, s):
    # halo cian
    g = cairo.RadialGradient(cx, cy, 0, cx, cy, s*0.9)
    g.add_color_stop_rgba(0, *RIFT, 0.45); g.add_color_stop_rgba(1, *RIFT, 0)
    ctx.set_source(g); ctx.arc(cx, cy, s*0.9, 0, 2*math.pi); ctx.fill()
    # marco dorado exterior
    lg = cairo.LinearGradient(cx, cy-s, cx, cy+s)
    lg.add_color_stop_rgb(0, *GOLD_HI); lg.add_color_stop_rgb(0.5, *GOLD); lg.add_color_stop_rgb(1, 0.47, 0.35, 0.16)
    ctx.set_source(lg); ctx.set_line_width(s*0.07); diamond(ctx, cx, cy, s*0.78); ctx.stroke()
    ctx.set_line_width(s*0.025); diamond(ctx, cx, cy, s*0.64); ctx.stroke()
    # gema central
    gg = cairo.LinearGradient(cx-s*0.3, cy-s*0.3, cx+s*0.3, cy+s*0.3)
    gg.add_color_stop_rgb(0, 0.62, 0.99, 0.95); gg.add_color_stop_rgb(0.5, *RIFT); gg.add_color_stop_rgb(1, 0.02, 0.35, 0.45)
    ctx.set_source(gg); diamond(ctx, cx, cy, s*0.40); ctx.fill()
    # grieta
    ctx.set_source_rgba(0.02, 0.05, 0.09, 0.9); ctx.set_line_width(s*0.035)
    ctx.move_to(cx-s*0.06, cy-s*0.36); ctx.line_to(cx+s*0.07, cy-s*0.08); ctx.line_to(cx-s*0.05, cy+s*0.06); ctx.line_to(cx+s*0.05, cy+s*0.36); ctx.stroke()
    # puntas
    ctx.set_source(lg)
    for dx, dy in ((0, -1), (1, 0), (0, 1), (-1, 0)):
        diamond(ctx, cx+dx*s*0.92, cy+dy*s*0.92, s*0.06); ctx.fill()

def render(path, w, h, scale, with_bg=True, round_=False, text=False):
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, w, h); ctx = cairo.Context(surf)
    if round_:
        ctx.arc(w/2, h/2, w/2, 0, 2*math.pi); ctx.clip()
    if with_bg: bg(ctx, w, h)
    cy = h*0.44 if text else h/2
    sigil(ctx, w/2, cy, min(w, h)*scale)
    if text:
        ctx.select_font_face('serif', cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
        ctx.set_font_size(min(w, h)*0.085)
        t = 'RIFTPOCKET'; xb, _, tw, _, _, _ = ctx.text_extents(t)
        ctx.move_to(w/2 - tw/2 - xb, cy + min(w, h)*0.36)
        ctx.set_source_rgb(*GOLD_HI); ctx.show_text(t)
    surf.write_to_png(path)

sizes = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}
for d, px in sizes.items():
    render(f'{RES}/mipmap-{d}/ic_launcher.png', px, px, 0.40)
    render(f'{RES}/mipmap-{d}/ic_launcher_round.png', px, px, 0.38, round_=True)
    fg = int(px * 2.25)
    render(f'{RES}/mipmap-{d}/ic_launcher_foreground.png', fg, fg, 0.26, with_bg=False)
for f in glob.glob(f'{RES}/drawable*/splash.png'):
    w, h = Image.open(f).size
    render(f, w, h, 0.16, text=True)
    Image.open(f).convert('RGB').save(f)
render('www/img/icon-512.png', 512, 512, 0.40)
print('Iconos y splash generados')
