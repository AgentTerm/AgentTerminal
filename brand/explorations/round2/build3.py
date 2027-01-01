#!/usr/bin/env python3
"""第四轮：提示符 + 多颗星芒（✨）。用法：python3 build3.py && rsvg-convert -w 3500 sheet3.svg -o sheet3.png"""
MINT, DARK, BG = "#75eac9", "#0d322a", "#121317"
S = 'fill="none" stroke="{g}" stroke-linecap="round" stroke-linejoin="round"'
TILE = '<rect x="4" y="4" width="56" height="56" rx="15" fill="{t}"/>'
def star(cx, cy, r, c="{g}", soft=0):
    a, b = r * .08, r * .31
    d = "M%g %gC%g %g %g %g %g %gC%g %g %g %g %g %gC%g %g %g %g %g %gC%g %g %g %g %g %gZ" % (
        cx, cy - r, cx + a, cy - b, cx + b, cy - a, cx + r, cy,
        cx + b, cy + a, cx + a, cy + b, cx, cy + r,
        cx - a, cy + b, cx - b, cy + a, cx - r, cy,
        cx - b, cy - a, cx - a, cy - b, cx, cy - r)
    extra = ' stroke="%s" stroke-width="%g" stroke-linejoin="round"' % (c, soft) if soft else ""
    return '<path d="%s" fill="%s"%s/>' % (d, c, extra)
def chev(x=14, w=5.5, h=11): return '<path d="M%g %gl%g %g-%g %g" %s stroke-width="%g"/>' % (x, 32 - h, h, h, h, h, S, w)
MARKS = [
 ("2a-classic", "A 经典", "一大两小，小的在右侧上下",
  TILE + chev() + star(40, 33, 12) + star(52.5, 18.5, 6) + star(53, 46.5, 4.2)),
 ("2b-diagonal", "B 对角", "表情符号的排布：小星在左上和右下",
  TILE + chev(12, 5.5, 10.5) + star(42, 33, 11.5) + star(31, 16.5, 5) + star(54, 47, 4.8)),
 ("2c-rising", "C 上升", "三颗由大到小，向右上飘出去",
  TILE + chev() + star(38, 38, 10.5) + star(50.5, 23.5, 6.5) + star(40.5, 16.5, 3.6)),
 ("2d-cursor", "D 光标冒星", "保留光标 _，星芒从光标上冒出来",
  TILE + chev() + '<path d="M33 43.5h13" ' + S + ' stroke-width="5.5"/>' + star(43, 25, 9) + star(52.5, 16, 4.5)),
 ("2e-soft", "E 圆润", "同 A 的排布，星角磨圆，更亲和",
  TILE + chev() + star(40, 33, 10.8, soft=2.4) + star(52.5, 18.5, 4.8, soft=2) + star(53, 46.5, 3.2, soft=1.8)),
 ("2f-twotone", "F 双色", "同 A 的排布，小星用浅一档的绿",
  TILE + chev() + star(40, 33, 12) + star(52.5, 18.5, 6, "{a}") + star(53, 46.5, 4.2, "{a}")),
 ("2g-dark", "G 深底", "同 A 的排布，深色底、薄荷绿图形",
  TILE + chev() + star(40, 33, 12) + star(52.5, 18.5, 6) + star(53, 46.5, 4.2)),
]
def body(m, t, g, a=None): return m.replace("{t}", t).replace("{g}", g).replace("{a}", a or g)
def color(slug, m): return body(m, "#16211f", MINT) if slug == "2g-dark" else body(m, MINT, DARK, "#1f8a70")
for slug, name, note, m in MARKS:
    open(slug + ".svg", "w").write(
        '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64" role="img" aria-label="AgentTerm"><title>AgentTerm</title>%s</svg>\n' % color(slug, m))
CW = 250; W, H = CW * len(MARKS), 560
o = ['<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d" font-family="PingFang SC, Helvetica, sans-serif">' % (W, H, W, H),
     '<rect width="%d" height="%d" fill="%s"/>' % (W, H, BG)]
for i, (slug, name, note, m) in enumerate(MARKS):
    x = i * CW; c = color(slug, m)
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
open("sheet3.svg", "w").write("\n".join(o))
