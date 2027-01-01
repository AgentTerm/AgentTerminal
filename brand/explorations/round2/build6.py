#!/usr/bin/env python3
"""第七轮：深绿白字配色下，加一点 AI / 拟人。用法：python3 build6.py && rsvg-convert -w 3500 sheet6.svg -o sheet6.png"""
BG = "#121317"
S = 'fill="none" stroke="{g}" stroke-linecap="round" stroke-linejoin="round"'
TILE = '<rect x="4" y="4" width="56" height="56" rx="15" fill="{t}"/>'
def star(cx, cy, r, a=.08, b=.31):
    a, b = r * a, r * b
    d = "M%g %gC%g %g %g %g %g %gC%g %g %g %g %g %gC%g %g %g %g %g %gC%g %g %g %g %g %gZ" % (
        cx, cy - r, cx + a, cy - b, cx + b, cy - a, cx + r, cy,
        cx + b, cy + a, cx + a, cy + b, cx, cy + r,
        cx - a, cy + b, cx - b, cy + a, cx - r, cy,
        cx - b, cy - a, cx - a, cy - b, cx, cy - r)
    return '<path d="%s" fill="{g}"/>' % d
def chev(x, h, w=5.5, y=32): return '<path d="M%g %gl%g %g-%g %g" %s stroke-width="%g"/>' % (x, y - h, h, h, h, h, S, w)
def line(d, w=5.5): return '<path d="%s" %s stroke-width="%g"/>' % (d, S, w)
def dot(x, y, r, c="{g}"): return '<circle cx="%g" cy="%g" r="%g" fill="%s"/>' % (x, y, r, c)
C = chev(14, 11)
MARKS = [
 ("5a-reference", "V（参照）", "上一轮选中的方案",
  TILE + C + line("M32.5 43.5h14") + star(42.5, 24.5, 9.5) + star(52.5, 15.5, 4.5)),
 ("5b-smile", "① 微笑光标", "光标弯成一道微笑，其余不变",
  TILE + C + line("M32 41.5q7.5 6.5 15 0") + star(42.5, 24, 9.5) + star(52.5, 15.5, 4.5)),
 ("5c-wink", "② 眨眼", "提示符和星芒是一双眼睛，光标是嘴",
  TILE + chev(15.5, 8.5, 5.5, 25.5) + star(43.5, 25.5, 10.5) + line("M23 46h18")),
 ("5d-star-eyes", "③ 星星眼", "提示符后面一张脸：两颗星是眼睛",
  TILE + chev(11.5, 10, 5.2) + star(35.5, 26, 7) + star(51, 26, 7) + line("M37 41q6.2 5.5 12.5 0", 4.6)),
 ("5e-cursor-eyes", "④ 睁眼的光标", "块光标长出眼睛，头顶冒一颗星",
  TILE + C + '<rect x="32" y="23.5" width="20" height="23.5" rx="5.5" fill="{g}"/>' + dot(38.4, 33.5, 2.7, "{k}") + dot(45.6, 33.5, 2.7, "{k}") + star(53, 14.5, 4.6)),
 ("5f-star-buddy", "⑤ 小星人", "大星自己有眼睛，站在光标上",
  TILE + C + line("M33 47h14") + star(40, 27, 13.5, .16, .46) + dot(36.6, 26.5, 2, "{k}") + dot(43.4, 26.5, 2, "{k}")),
 ("5g-thinking", "⑥ 思考中", "光标换成三个点：正在思考、正在输入",
  TILE + C + dot(33.5, 43.5, 3) + dot(42, 43.5, 3) + dot(50.5, 43.5, 3) + star(42.5, 24, 9.5) + star(52.5, 15.5, 4.5)),
 ("5h-bot", "⑦ 星天线机器人", "机器人的脸是 >_，天线顶着一颗星",
  TILE + star(32, 13, 7) + '<rect x="11" y="23" width="42" height="30" rx="9.5" fill="{g}"/>'
  + '<path d="M20.5 31.5l6.5 6.5-6.5 6.5M33 44.5h10.5" fill="none" stroke="{k}" stroke-width="4.8" stroke-linecap="round" stroke-linejoin="round"/>'),
]
DEFS = '<defs><linearGradient id="deep" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#3fb898"/><stop offset="1" stop-color="#0b6b55"/></linearGradient></defs>'
def body(m, t, g, k): return m.replace("{t}", t).replace("{g}", g).replace("{k}", k)
def color(m): return body(m, "url(#deep)", "#f3fffb", "#158168")
for slug, name, note, m in MARKS:
    open(slug + ".svg", "w").write(
        '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64" role="img" aria-label="AgentTerm"><title>AgentTerm</title>%s%s</svg>\n' % (DEFS, color(m)))
CW = 250; W, H = CW * len(MARKS), 560
o = ['<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d" font-family="PingFang SC, Helvetica, sans-serif">' % (W, H, W, H), DEFS,
     '<rect width="%d" height="%d" fill="%s"/>' % (W, H, BG)]
for i, (slug, name, note, m) in enumerate(MARKS):
    x = i * CW; c = color(m)
    o.append('<text x="%d" y="44" fill="#fff" font-size="20" font-weight="600" text-anchor="middle">%s</text>' % (x + 125, name))
    o.append('<text x="%d" y="70" fill="#9aa0ab" font-size="12" text-anchor="middle">%s</text>' % (x + 125, note))
    o.append('<g transform="translate(%d 96) scale(2.5)">%s</g>' % (x + 45, c))
    o.append('<rect x="%d" y="290" width="110" height="110" rx="25" fill="#24272e" stroke="#fff" stroke-opacity=".1"/>' % (x + 20))
    o.append('<g transform="translate(%d 311) scale(1.06)">%s</g>' % (x + 41, c))
    o.append('<rect x="%d" y="290" width="90" height="110" rx="10" fill="#f4f5f7"/>' % (x + 142))
    o.append('<g transform="translate(%d 316) scale(.9)">%s</g>' % (x + 158, body(m, "#16181d", "#f4f5f7", "#16181d")))
    for size, sx in ((48, 30), (32, 100), (16, 152)):
        o.append('<g transform="translate(%d %d) scale(%g)">%s</g>' % (x + sx, 440 + (48 - size) / 2, size / 64, c))
    o.append('<text x="%d" y="520" fill="#6b717c" font-size="11">48 · 32 · 16 px</text>' % (x + 30))
o.append('</svg>')
open("sheet6.svg", "w").write("\n".join(o))
