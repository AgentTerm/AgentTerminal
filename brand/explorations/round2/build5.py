#!/usr/bin/env python3
"""第六轮：光标冒星（提示符 + 光标 + 星芒）的变体。用法：python3 build5.py && rsvg-convert -w 3500 sheet5.svg -o sheet5.png"""
MINT, DARK, BG = "#75eac9", "#0d322a", "#121317"
S = 'fill="none" stroke="{g}" stroke-linecap="round" stroke-linejoin="round"'
TILE = '<rect x="4" y="4" width="56" height="56" rx="15" fill="{t}"/>'
def star(cx, cy, r, rot=0):
    a, b = r * .08, r * .31
    d = "M%g %gC%g %g %g %g %g %gC%g %g %g %g %g %gC%g %g %g %g %g %gC%g %g %g %g %g %gZ" % (
        cx, cy - r, cx + a, cy - b, cx + b, cy - a, cx + r, cy,
        cx + b, cy + a, cx + a, cy + b, cx, cy + r,
        cx - a, cy + b, cx - b, cy + a, cx - r, cy,
        cx - b, cy - a, cx - a, cy - b, cx, cy - r)
    t = ' transform="rotate(%g %g %g)"' % (rot, cx, cy) if rot else ""
    return '<path d="%s" fill="{g}"%s/>' % (d, t)
def chev(x, h, w=5.5, y=32): return '<path d="M%g %gl%g %g-%g %g" %s stroke-width="%g"/>' % (x, y - h, h, h, h, h, S, w)
US = '<path d="M%g %gh%g" ' + S + ' stroke-width="5.5"/>'
C = chev(14, 11)
P = C + US % (32.5, 43.5, 14) + star(42.5, 24.5, 9.5) + star(52.5, 15.5, 4.5)
MARKS = [
 ("4p-balanced", "P 均衡", "原方案细修：光标加长，星芒放大",
  TILE + P, (MINT, DARK)),
 ("4q-trio", "Q 三星", "光标上方一大两小，完整的多星芒",
  TILE + C + US % (32.5, 43.5, 14) + star(40, 25.5, 9) + star(52, 15.5, 4.6) + star(53.5, 31, 3.4), (MINT, DARK)),
 ("4r-standing", "R 星立光标", "大星正立在光标中央，像一簇火花",
  TILE + C + US % (33, 44.5, 14) + star(40, 26.5, 11.5) + star(52.5, 15.5, 4.5), (MINT, DARK)),
 ("4s-block", "S 块光标", "换成块光标，星芒从右上角冒出",
  TILE + C + '<rect x="32.5" y="26" width="10.5" height="20" rx="2.6" fill="{g}"/>' + star(51, 21, 7) + star(41, 15, 3.8) + star(54, 35, 3.2), (MINT, DARK)),
 ("4t-rising", "T 飘升", "三颗星由大到小，从光标向右上飘走",
  TILE + C + US % (32.5, 44, 13) + star(37.5, 30, 7.5) + star(47.5, 20.5, 5.6) + star(52.5, 15, 3.4), (MINT, DARK)),
 ("4u-dark", "U 深底", "P 的图形，深色底配薄荷绿",
  TILE + P, ("#14201d", MINT)),
 ("4v-deep", "V 深绿白字", "P 的图形，渐变深绿底配白色",
  TILE + P, ("url(#deep)", "#f3fffb")),
]
DEFS = '<defs><linearGradient id="deep" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#3fb898"/><stop offset="1" stop-color="#0b6b55"/></linearGradient></defs>'
def body(m, t, g): return m.replace("{t}", t).replace("{g}", g)
for slug, name, note, m, (t, g) in MARKS:
    open(slug + ".svg", "w").write(
        '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64" role="img" aria-label="AgentTerm"><title>AgentTerm</title>%s%s</svg>\n' % (DEFS if "url" in t else "", body(m, t, g)))
CW = 250; W, H = CW * len(MARKS), 560
o = ['<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d" font-family="PingFang SC, Helvetica, sans-serif">' % (W, H, W, H), DEFS,
     '<rect width="%d" height="%d" fill="%s"/>' % (W, H, BG)]
for i, (slug, name, note, m, (t, g)) in enumerate(MARKS):
    x = i * CW; c = body(m, t, g)
    o.append('<text x="%d" y="44" fill="#fff" font-size="20" font-weight="600" text-anchor="middle">%s</text>' % (x + 125, name))
    o.append('<text x="%d" y="70" fill="#9aa0ab" font-size="12" text-anchor="middle">%s</text>' % (x + 125, note))
    o.append('<g transform="translate(%d 96) scale(2.5)">%s</g>' % (x + 45, c))
    o.append('<rect x="%d" y="290" width="110" height="110" rx="25" fill="#24272e" stroke="#fff" stroke-opacity=".1"/>' % (x + 20))
    o.append('<g transform="translate(%d 311) scale(1.06)">%s</g>' % (x + 41, c))
    o.append('<rect x="%d" y="290" width="90" height="110" rx="10" fill="#f4f5f7"/>' % (x + 142))
    o.append('<g transform="translate(%d 316) scale(.9)">%s</g>' % (x + 158, body(m, "#16181d", "#f4f5f7")))
    for size, sx in ((48, 30), (32, 100), (16, 152)):
        o.append('<g transform="translate(%d %d) scale(%g)">%s</g>' % (x + sx, 440 + (48 - size) / 2, size / 64, c))
    o.append('<text x="%d" y="520" fill="#6b717c" font-size="11">48 · 32 · 16 px</text>' % (x + 30))
o.append('</svg>')
open("sheet5.svg", "w").write("\n".join(o))
