#!/usr/bin/env python3
"""第五轮：提示符 + 多颗星芒，换构图和风格。用法：python3 build4.py && rsvg-convert -w 3500 sheet4.svg -o sheet4.png"""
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
TRIO = star(40, 33, 12) + star(52.5, 18.5, 6) + star(53, 46.5, 4.2)
# (slug, 名称, 说明, 图形, 彩色版的 (底, 图形) 颜色)
MARKS = [
 ("3h-prompt-first", "H 提示符为主", "提示符放大居中，星芒缩成右上角的点缀",
  TILE + chev(17, 13, 6.5) + star(45.5, 20.5, 9) + star(54, 34.5, 4.2) + star(34, 13.5, 3.8), (MINT, DARK)),
 ("3i-tip-star", "I 尖端生星", "提示符的尖端直接长出大星，连成一个图形",
  TILE + '<path d="M11 19l15 13-15 13" ' + S + ' stroke-width="5.5"/>' + star(37, 32, 14) + star(52, 17.5, 5.5) + star(52.5, 47, 4), (MINT, DARK)),
 ("3j-sharp", "J 锐角", "提示符改成尖角，和星芒的锋利感统一",
  '<rect x="4" y="4" width="56" height="56" rx="11" fill="{t}"/><path d="M12.5 20.5l11.5 11.5-11.5 11.5" fill="none" stroke="{g}" stroke-width="6" stroke-linecap="butt" stroke-linejoin="miter"/>' + TRIO, (MINT, DARK)),
 ("3k-flare", "K 八芒", "大星加四条短斜芒，更像在闪",
  TILE + chev(14, 11) + star(40, 33, 12.5) + star(40, 33, 8, 45) + star(53, 18.5, 5.2) + star(53.5, 47, 3.8), (MINT, DARK)),
 ("3l-window", "L 窗口", "深色终端窗口描一圈薄荷绿边，内容在窗口里",
  '<rect x="5.5" y="5.5" width="53" height="53" rx="14" fill="{t}" stroke="{g}" stroke-width="3"/>' + chev(15.5, 9.5, 5) + star(38.5, 33, 10.5) + star(49.5, 20.5, 5) + star(50, 45, 3.6), ("#14201d", MINT)),
 ("3m-circle", "M 圆底", "圆形底，适合头像和徽章",
  '<circle cx="32" cy="32" r="28" fill="{t}"/>' + chev(14.5, 9.5, 5) + star(37.5, 33, 10.5) + star(48, 21, 5) + star(48, 44.5, 3.6), (MINT, DARK)),
 ("3n-deep", "N 深绿白字", "深一档的渐变绿底配白色图形，更沉稳",
  TILE + chev(14, 11) + TRIO, ("url(#deep)", "#f3fffb")),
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
open("sheet4.svg", "w").write("\n".join(o))
