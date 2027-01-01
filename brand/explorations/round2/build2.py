#!/usr/bin/env python3
"""第三轮：保留「提示符 + 符号」的构图，把星芒换成更能代表 AI agent 的符号。
用法：python3 build2.py && rsvg-convert -w 3400 sheet2.svg -o sheet2.png"""
MINT, DARK, BG = "#75eac9", "#0d322a", "#121317"
S = 'fill="none" stroke="{g}" stroke-linecap="round" stroke-linejoin="round"'
BASE = '<rect x="4" y="4" width="56" height="56" rx="15" fill="{t}"/><path d="M14 21l11 11-11 11" ' + S + ' stroke-width="5.5"/>'
MARKS = [
 ("1-spark", "① 星芒（参照）", "通用的 AI 符号",
  '<path d="M43 19C44 28 47 31 56 32C47 33 44 36 43 45C42 36 39 33 30 32C39 31 42 28 43 19Z" fill="{g}"/>'),
 ("1a-cursor-eyes", "A 睁眼的光标", "块光标长了一双眼睛：光标自己会干活",
  '<rect x="33" y="19" width="20" height="26" rx="5.5" fill="{g}"/><circle cx="39.3" cy="29.5" r="2.7" fill="{t}"/><circle cx="46.7" cy="29.5" r="2.7" fill="{t}"/>'),
 ("1b-bot", "B 机器人头", "提示符后面坐着一个小机器人",
  '<path d="M43 25V18.5" ' + S + ' stroke-width="3.5"/><circle cx="43" cy="17.5" r="3.2" fill="{g}"/>'
  '<rect x="31" y="24" width="24" height="20" rx="6.5" fill="{g}"/><circle cx="38.6" cy="34" r="2.7" fill="{t}"/><circle cx="47.4" cy="34" r="2.7" fill="{t}"/>'),
 ("1c-nodes", "C 节点", "三个相连的节点：协作的多个助手",
  '<path d="M43 21L33 42H53Z" ' + S + ' stroke-width="3.5"/><circle cx="43" cy="21" r="5" fill="{g}"/><circle cx="33" cy="42" r="5" fill="{g}"/><circle cx="53" cy="42" r="5" fill="{g}"/>'),
 ("1d-loop", "D 循环", "自己转的执行循环",
  '<path d="M49 22.6A11 11 0 1 1 37.5 22.5" ' + S + ' stroke-width="4.5"/><path d="M35.6 29.4L37.5 22.5L30.8 21.5" ' + S + ' stroke-width="4.5"/>'),
 ("1e-orbit", "E 轨道", "一个核心和环绕它的轨道",
  '<ellipse cx="43" cy="32" rx="13.5" ry="6" transform="rotate(-32 43 32)" ' + S + ' stroke-width="3.2"/><circle cx="43" cy="32" r="4.6" fill="{g}"/>'),
 ("1f-pointer", "F 指针", "会动手操作的助手",
  '<path d="M34 20L54 30.5L45.2 33.6L50 43.6L45.4 45.8L40.6 35.8L34.6 42Z" fill="{g}" stroke="{g}" stroke-width="2.5" stroke-linejoin="round"/>'),
]
def body(m, t, g): return (BASE + m).replace("{t}", t).replace("{g}", g)
for slug, name, note, m in MARKS[1:]:
    open(slug + ".svg", "w").write(
        '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64" role="img" aria-label="AgentTerm"><title>AgentTerm</title>%s</svg>\n' % body(m, MINT, DARK))
CW = 250; W, H = CW * len(MARKS), 560
o = ['<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d" font-family="PingFang SC, Helvetica, sans-serif">' % (W, H, W, H),
     '<rect width="%d" height="%d" fill="%s"/>' % (W, H, BG)]
for i, (slug, name, note, m) in enumerate(MARKS):
    x = i * CW
    o.append('<text x="%d" y="44" fill="#fff" font-size="20" font-weight="600" text-anchor="middle">%s</text>' % (x + 125, name))
    o.append('<text x="%d" y="70" fill="#9aa0ab" font-size="12" text-anchor="middle">%s</text>' % (x + 125, note))
    o.append('<g transform="translate(%d 96) scale(2.5)">%s</g>' % (x + 45, body(m, MINT, DARK)))
    o.append('<rect x="%d" y="290" width="110" height="110" rx="25" fill="#24272e" stroke="#fff" stroke-opacity=".1"/>' % (x + 20))
    o.append('<g transform="translate(%d 311) scale(1.06)">%s</g>' % (x + 41, body(m, MINT, DARK)))
    o.append('<rect x="%d" y="290" width="90" height="110" rx="10" fill="#f4f5f7"/>' % (x + 142))
    o.append('<g transform="translate(%d 316) scale(.9)">%s</g>' % (x + 158, body(m, "#16181d", "#f4f5f7")))
    for size, sx in ((48, 30), (32, 100), (16, 152)):
        o.append('<g transform="translate(%d %d) scale(%g)">%s</g>' % (x + sx, 440 + (48 - size) / 2, size / 64, body(m, MINT, DARK)))
    o.append('<text x="%d" y="520" fill="#6b717c" font-size="11">48 · 32 · 16 px</text>' % (x + 30))
o.append('</svg>')
open("sheet2.svg", "w").write("\n".join(o))
