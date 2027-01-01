#!/usr/bin/env python3
"""像素章鱼方案：按用户选定的参考图重画成规整网格的矢量图。
用法：python3 build7.py && rsvg-convert -w 2600 sheet7.svg -o sheet7.png"""
BG = "#121317"
# 28 列 × 26 行的半格网格。# 身体，o 脸上镂空的 >_，. 空
ROWS = """
........############........
........############........
......################......
......################......
....####################....
....####################....
..########################..
..######oo################..
..######ooo###############..
..########ooo#############..
..#########ooo############..
..########ooo#############..
..######ooo####oooooo#####..
..######oo#####oooooo#####..
..########################..
..########################..
....####################....
....####################....
..########################..
..########################..
#######..####..####..#######
#######..####..####..#######
####.....####..####.....####
####.....####..####.....####
.......####......####.......
.......####......####.......
""".split()
def outline(rows, cell, ox, oy):
    """把网格里的实心格合并成一条路径（外轮廓加镂空），避免格子之间出现缝。"""
    fill = {(x, y) for y, r in enumerate(rows) for x, ch in enumerate(r) if ch == "#"}
    edges = {}
    for x, y in fill:  # 顺时针的有向边，去掉相邻格共用的边
        for a, b, n in (((x, y), (x + 1, y), (x, y - 1)), ((x + 1, y), (x + 1, y + 1), (x + 1, y)),
                        ((x + 1, y + 1), (x, y + 1), (x, y + 1)), ((x, y + 1), (x, y), (x - 1, y))):
            if n not in fill: edges.setdefault(a, []).append(b)
    d = []
    while edges:
        start = next(iter(edges)); p = start; pts = [p]; prev = None
        while True:
            outs = edges[p]
            q = outs[0]
            if len(outs) > 1 and prev:  # 对角相接处优先右转，保持各自成环
                dx, dy = p[0] - prev[0], p[1] - prev[1]
                right = (p[0] - dy, p[1] + dx)
                q = right if right in outs else outs[0]
            outs.remove(q)
            if not outs: del edges[p]
            prev, p = p, q
            if p == start: break
            pts.append(p)
        keep = [pt for i, pt in enumerate(pts)  # 去掉共线的中间点
                if (pts[i - 1][0] - pt[0]) * (pts[(i + 1) % len(pts)][1] - pt[1]) != (pts[i - 1][1] - pt[1]) * (pts[(i + 1) % len(pts)][0] - pt[0])]
        d.append("M" + "L".join("%g %g" % (ox + x * cell, oy + y * cell) for x, y in keep) + "Z")
    return "".join(d)
CELL = 1.6
D = outline(ROWS, CELL, 32 - 14 * CELL, 32 - 13 * CELL + .4)
def mark(t, g, rx=15): return '<rect x="4" y="4" width="56" height="56" rx="%g" fill="%s"/><path d="%s" fill="%s" fill-rule="evenodd"/>' % (rx, t, D, g)
def bare(g): return '<path d="%s" fill="%s" fill-rule="evenodd"/>' % (outline(ROWS, 2.2, 32 - 14 * 2.2, 32 - 13 * 2.2), g)
TEAL, MINT = "#061f25", "#50f9c0"
open("6-pixel-octopus.svg", "w").write(
    '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64" role="img" aria-label="AgentTerm"><title>AgentTerm</title>%s</svg>\n' % mark(TEAL, MINT))
VARS = [
 ("原配色", "深青底 + 亮薄荷绿，取自你给的图", mark(TEAL, MINT)),
 ("品牌薄荷绿", "换成现有品牌色 #75eac9", mark("#0d322a", "#75eac9")),
 ("反色", "薄荷绿底 + 深色图形", mark("#75eac9", "#0d322a")),
 ("无底", "只有图形，用在网页页眉等处", bare(MINT)),
 ("单色 · 浅底", "黑白印刷、浅色页面", None),
]
CW = 250; W, H = CW * len(VARS), 560
o = ['<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d" font-family="PingFang SC, Helvetica, sans-serif">' % (W, H, W, H),
     '<rect width="%d" height="%d" fill="%s"/>' % (W, H, BG)]
for i, (name, note, c) in enumerate(VARS):
    x = i * CW
    o.append('<text x="%d" y="44" fill="#fff" font-size="20" font-weight="600" text-anchor="middle">%s</text>' % (x + 125, name))
    o.append('<text x="%d" y="70" fill="#9aa0ab" font-size="12" text-anchor="middle">%s</text>' % (x + 125, note))
    if c is None:
        o.append('<rect x="%d" y="96" width="160" height="160" rx="16" fill="#f4f5f7"/>' % (x + 45))
        c = bare("#16181d")
    o.append('<g transform="translate(%d 96) scale(2.5)">%s</g>' % (x + 45, c))
    o.append('<rect x="%d" y="290" width="110" height="110" rx="25" fill="#24272e" stroke="#fff" stroke-opacity=".1"/>' % (x + 20))
    o.append('<g transform="translate(%d 311) scale(1.06)">%s</g>' % (x + 41, c))
    o.append('<rect x="%d" y="290" width="90" height="110" rx="10" fill="#f4f5f7"/>' % (x + 142))
    o.append('<g transform="translate(%d 316) scale(.9)">%s</g>' % (x + 158, c))
    for size, sx in ((48, 30), (32, 100), (16, 152)):
        o.append('<g transform="translate(%d %d) scale(%g)">%s</g>' % (x + sx, 440 + (48 - size) / 2, size / 64, c))
    o.append('<text x="%d" y="520" fill="#6b717c" font-size="11">48 · 32 · 16 px</text>' % (x + 30))
o.append('</svg>')
open("sheet7.svg", "w").write("\n".join(o))
