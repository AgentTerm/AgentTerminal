#!/usr/bin/env python3
"""第二轮标志草稿：生成各方向的 SVG 和一张对比图。用法：python3 build.py && rsvg-convert -w 2400 sheet.svg -o sheet.png"""
MINT, DARK, BG = "#75eac9", "#0d322a", "#121317"
RECT = '<rect x="4" y="4" width="56" height="56" rx="15" fill="{t}"/>'
S = 'fill="none" stroke="{g}" stroke-linecap="round" stroke-linejoin="round"'
CUR = ('<path d="M17 4H33a3 3 0 0 1 3 3V57a3 3 0 0 1-3 3H17a13 13 0 0 1-13-13V17a13 13 0 0 1 13-13Z" fill="{t}"/>'
       '<path d="M43 4H47a13 13 0 0 1 13 13V47a13 13 0 0 1-13 13H43a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3Z" fill="{t}" opacity=".72"/>'
       '<path d="M15 21l11 11-11 11M45.5 43h9" ' + S + ' stroke-width="5.5"/>')
MARKS = [
 ("0-current", "现用", "并排窗格里的提示符", CUR),
 ("1-spark", "① 星芒提示符", "提示符后面不是光标，是一颗星芒", RECT +
  '<path d="M14 21l11 11-11 11" ' + S + ' stroke-width="5.5"/>'
  '<path d="M43 19C44 28 47 31 56 32C47 33 44 36 43 45C42 36 39 33 30 32C39 31 42 28 43 19Z" fill="{g}"/>'),
 ("2-fanout", "② 分派", "一条提示符，分给三个助手", RECT +
  '<path d="M11 22l10 10-10 10" ' + S + ' stroke-width="5"/>'
  '<path d="M28 32h18M34 32C41 32 40 18 47 18M34 32C41 32 40 46 47 46" ' + S + ' stroke-width="3.5"/>'
  '<circle cx="50" cy="18" r="4.5" fill="{g}"/><circle cx="50" cy="32" r="4.5" fill="{g}"/><circle cx="50" cy="46" r="4.5" fill="{g}"/>'),
 ("3-bot", "③ 终端小机器人", "窗口是头，提示符和光标是眼睛",
  '<path d="M32 17V8" fill="none" stroke="{t}" stroke-width="4.5" stroke-linecap="round"/><circle cx="32" cy="7.5" r="4.5" fill="{t}"/>'
  '<rect x="6" y="16" width="52" height="43" rx="13" fill="{t}"/>'
  '<path d="M18 28l9 9-9 9" ' + S + ' stroke-width="5.5"/><rect x="36" y="28" width="9.5" height="18" rx="2.5" fill="{g}"/>'),
 ("4-bubble", "④ 对话气泡", "气泡里的一条提示符：能对话的终端",
  '<path d="M18 6H46a14 14 0 0 1 14 14V36a14 14 0 0 1-14 14H28L14 60V49.4A14 14 0 0 1 4 36V20A14 14 0 0 1 18 6Z" fill="{t}"/>'
  '<path d="M17 19l9 9-9 9M33 37h12" ' + S + ' stroke-width="5.5"/>'),
 ("5-loop", "⑤ 循环", "提示符外面一圈自己转的循环", RECT +
  '<path d="M42.5 13.8A21 21 0 1 1 21.5 13.8" ' + S + ' stroke-width="4.5"/>'
  '<path d="M18.4 22.3L21.5 13.8L12.6 12.2" ' + S + ' stroke-width="4.5"/>'
  '<path d="M27 24l8 8-8 8" ' + S + ' stroke-width="5.5"/>'),
]
def body(m, t, g): return m.replace("{t}", t).replace("{g}", g)
for slug, name, note, m in MARKS[1:]:
    open(slug + ".svg", "w").write(
        '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64" role="img" aria-label="AgentTerm"><title>AgentTerm</title>%s</svg>\n' % body(m, MINT, DARK))
W, H, CW = 1500, 560, 250
o = ['<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d" font-family="PingFang SC, Helvetica, sans-serif">' % (W, H, W, H),
     '<rect width="%d" height="%d" fill="%s"/>' % (W, H, BG)]
for i, (slug, name, note, m) in enumerate(MARKS):
    x = i * CW
    o.append('<text x="%d" y="44" fill="#fff" font-size="20" font-weight="600" text-anchor="middle">%s</text>' % (x + 125, name))
    o.append('<text x="%d" y="70" fill="#9aa0ab" font-size="12" text-anchor="middle">%s</text>' % (x + 125, note))
    o.append('<g transform="translate(%d 96) scale(2.5)">%s</g>' % (x + 45, body(m, MINT, DARK)))
    # 应用图标
    o.append('<rect x="%d" y="290" width="110" height="110" rx="25" fill="#24272e" stroke="#fff" stroke-opacity=".1"/>' % (x + 20))
    o.append('<g transform="translate(%d 311) scale(1.06)">%s</g>' % (x + 41, body(m, MINT, DARK)))
    # 浅底单色
    o.append('<rect x="%d" y="290" width="90" height="110" rx="10" fill="#f4f5f7"/>' % (x + 142))
    o.append('<g transform="translate(%d 316) scale(.9)">%s</g>' % (x + 158, body(m, "#16181d", "#f4f5f7")))
    # 小尺寸
    for size, sx in ((48, 30), (32, 100), (16, 152)):
        o.append('<g transform="translate(%d %d) scale(%g)">%s</g>' % (x + sx, 440 + (48 - size) / 2, size / 64, body(m, MINT, DARK)))
    o.append('<text x="%d" y="520" fill="#6b717c" font-size="11">48 · 32 · 16 px</text>' % (x + 30))
o.append('</svg>')
open("sheet.svg", "w").write("\n".join(o))
