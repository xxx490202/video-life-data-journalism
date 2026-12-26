#!/usr/bin/env python3
"""生成「一条视频能热闹多久 · Video-life Data Journalism」分享二维码海报（1080×1440 设计稿，导出 2× PNG）。

版式与 video-lifespan 旧海报纸质手绘风区分开：头版式数据新闻排版——左对齐大标题、真实累计曲线作主图、
Baskerville 数字统计条、深色「扫码条」里放二维码与 15 个页码色块；不用手绘边框、云朵、旋转卡片和 Clawd。
数据直接读 analysis/out：t02_a_cumshare.csv（中位 / 四分位累计播放）、t03b_a_points.csv（半衰期）、t31_pca_tiers.csv（头部集中度）。
运行：python3 build_poster.py
"""
import base64
import pathlib
import re
import subprocess
import sys
import tempfile

import pandas as pd
import segno

HERE = pathlib.Path(__file__).resolve().parent          # h5/poster
ROOT = HERE.parent.parent                              # 数据新闻长图
BILI = ROOT.parent                                     # bili_lifecycle
OUT_CSV = BILI / "analysis" / "out"

FONT_SRC = pathlib.Path.home() / "Library/Fonts" / "BL-HanziPen-Bold.otf"
CAVEAT_SRC = ROOT / "assets" / "fonts" / "Caveat-400.woff2"
URL = "https://video-life-data-journalism.pages.dev"
DOMAIN = "video-life-data-journalism.pages.dev"
OUT_PNG = HERE / "qr-poster.png"

INK, INK2, MUTED, FAINT, RULE = "#1E2A38", "#333D47", "#6F6B64", "#9A958C", "#E4E1DA"
PAPER, CARD, RED, ORANGE, BLUE, BLUE2, BLUE3, AMBER, YELLOW, MINT = (
    "#FAF9F6", "#FFFEFA", "#E05252", "#F27144", "#497AB7", "#7EB6D5", "#BDE2ED", "#FCB567", "#FEEAA1", "#F0FAD9")
PAL = [BLUE, BLUE2, BLUE3, MINT, YELLOW, AMBER, ORANGE]

# ---------- 数据 ----------
cum = pd.read_csv(OUT_CSV / "t02_a_cumshare.csv")
cv = cum[cum["series"] == "view"].set_index("t")[["p25", "p50", "p75"]].astype(float)
pts = pd.read_csv(OUT_CSV / "t03b_a_points.csv")
hl = pts["hl"].dropna()
n_curve, med_hl = len(hl), float(hl.median())
tiers = pd.read_csv(OUT_CSV / "t31_pca_tiers.csv").set_index("heat_tier")
top = tiers.loc["90–100"]
n_top, share_top = int(top["n"]), float(top["view_share"]) * 100
p50_24 = float(cv.loc[24, "p50"]) * 100

# 曲线点：t02 的 10 个时点 + 第 13 小时（半衰期定义点：中位累计 50%，四分位在 8 与 16 小时之间线性取）
rows = []
for t in [0, 1, 2, 4, 8, 13, 16, 24, 48, 96, 168]:
    if t == 13:
        f = (13 - 8) / (16 - 8)
        p25 = cv.loc[8, "p25"] + f * (cv.loc[16, "p25"] - cv.loc[8, "p25"])
        p75 = cv.loc[8, "p75"] + f * (cv.loc[16, "p75"] - cv.loc[8, "p75"])
        p50 = 0.50
    else:
        p25, p50, p75 = cv.loc[t, "p25"], cv.loc[t, "p50"], cv.loc[t, "p75"]
    rows.append((t, p25 * 100, p50 * 100, p75 * 100))

# ---------- 主图 SVG ----------
W, H = 932, 312
ML, MR, MT, MB = 62, 20, 16, 52
PW, PH = W - ML - MR, H - MT - MB
AX = ML + PW                                   # 右端 x（168 小时）
AY = MT + PH                                   # 底轴 y（0%）


def X(h):
    return ML + h / 168 * PW


def Y(p):
    return MT + (1 - p / 100) * PH


band = " ".join(f"{X(t):.1f},{Y(a):.1f}" for t, a, _, _ in rows) + " " + \
       " ".join(f"{X(t):.1f},{Y(d):.1f}" for t, _, _, d in reversed(rows))
line = " ".join(f"{X(t):.1f},{Y(b):.1f}" for t, _, b, _ in rows)

svg = [f'<svg class="chart" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-label="中位累计播放曲线">']
# 坐标轴（只留左、下轴线，刻度朝外）
svg.append(f'<path d="M{ML} {MT} V{AY} H{AX}" fill="none" stroke="{INK}" stroke-width="2.2"/>')
for h in range(0, 169, 24):
    svg.append(f'<path d="M{X(h):.1f} {AY} v7" stroke="{INK}" stroke-width="2.2"/>')
    svg.append(f'<text class="tk" x="{X(h):.1f}" y="{AY + 30}" text-anchor="middle">{h}</text>')
svg.append(f'<text class="tk" x="{AX}" y="{AY + 30}" text-anchor="end"> </text>')
for p in (0, 25, 50, 75, 100):
    svg.append(f'<path d="M{ML} {Y(p):.1f} h-7" stroke="{INK}" stroke-width="2.2"/>')
    svg.append(f'<text class="tk" x="{ML - 14}" y="{Y(p) + 6.5:.1f}" text-anchor="end">{p}{"%" if p == 100 else ""}</text>')
svg.append(f'<text class="ax" x="{AX}" y="{AY + 50}" text-anchor="end">发布后小时</text>')
# 四分位带 + 中位线
svg.append(f'<polygon points="{band}" fill="{BLUE3}"/>')
svg.append(f'<polyline points="{line}" fill="none" stroke="{BLUE}" stroke-width="5.2" stroke-linejoin="round" stroke-linecap="round"/>')
# 13 小时标记与注释
x13, y13 = X(13), Y(50)
svg.append(f'<path d="M{x13 + 7:.1f} {y13 + 10:.1f} L{x13 + 20:.1f} {y13 + 54:.1f}" stroke="{BLUE}" stroke-width="2.6" stroke-linecap="round"/>')
svg.append(f'<circle cx="{x13:.1f}" cy="{y13:.1f}" r="9.5" fill="#FFFFFF" stroke="{BLUE}" stroke-width="5"/>')
svg.append(f'<text class="an" x="{x13 + 27:.1f}" y="{y13 + 80:.1f}">{med_hl:.1f} 小时 · 中位半衰期</text>')
# 24 小时标记与注释
x24, y24 = X(24), Y(p50_24)
svg.append(f'<circle cx="{x24:.1f}" cy="{y24:.1f}" r="6" fill="{BLUE}" stroke="{CARD}" stroke-width="2.4"/>')
svg.append(f'<text class="an" x="{x24 + 16:.1f}" y="{y24 - 16:.1f}">24 小时 · {p50_24:.1f}%</text>')
svg.append("</svg>")
SVG = "\n    ".join(svg)

# ---------- 15 个页码色块（按页码从冷到暖沿 PAL 连续取色） ----------
def hex2rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def mix(a, b, f):
    ra, rb = hex2rgb(a), hex2rgb(b)
    return "#%02X%02X%02X" % tuple(round(ra[i] + (rb[i] - ra[i]) * f) for i in range(3))


tiles = []
for i in range(15):
    pos = i / 14 * (len(PAL) - 1)
    k = min(int(pos), len(PAL) - 2)
    c = mix(PAL[k], PAL[k + 1], pos - k)
    r, g, b = hex2rgb(c)
    lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255
    tiles.append(f'<i style="background:{c};color:{"#FFFFFF" if lum < 0.58 else INK}">{i:02d}</i>')
TILES = "".join(tiles)

# ---------- 二维码 ----------
qr = segno.make(URL, error="h")
qr_svg = qr.svg_inline(dark=INK, light=None, border=0, omitsize=True, scale=1)
qr_svg = qr_svg.replace('class="segno"', 'class="segno" shape-rendering="crispEdges"')

# ---------- 字体子集 ----------
HANZI_TEXT = (
    "一条视频能热闹多久 条新视频 小时 万条弹幕 中位累计播放，占各自小时的总量 中位半衰期"
    " 扫码看 页交互长图 0123456789.,%· "
)
chars = "".join(sorted(set(HANZI_TEXT)))
hanzi_path = HERE / "HanziPenSC-poster.woff2"
with tempfile.NamedTemporaryFile("w", suffix=".txt", delete=False, encoding="utf-8") as f:
    f.write(chars); txt = f.name
subprocess.run([sys.executable, "-m", "fontTools.subset", str(FONT_SRC), f"--text-file={txt}",
                "--flavor=woff2", "--layout-features=*", "--desubroutinize",
                f"--output-file={hanzi_path}"], check=True)
b64 = lambda p: base64.b64encode(pathlib.Path(p).read_bytes()).decode()  # noqa: E731
FONT_HANZI = "data:font/woff2;base64," + b64(hanzi_path)
FONT_CAVEAT = "data:font/woff2;base64," + b64(CAVEAT_SRC)

HTML = r"""<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<style>
@font-face{font-family:'HanziPenSC';src:url(__FONT_HANZI__) format('woff2');font-weight:400 700;font-display:block}
@font-face{font-family:'Caveat';src:url(__FONT_CAVEAT__) format('woff2');font-weight:400 700;font-display:block}
:root{--ink:#1E2A38;--ink2:#333D47;--muted:#6F6B64;--faint:#9A958C;--rule:#E4E1DA;--paper:#FAF9F6;--card:#FFFEFA;
  --blue:#497AB7;--blue3:#BDE2ED;--amber:#FCB567;--orange:#F27144;--red:#E05252}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1080px;height:1440px;overflow:hidden}
body{font-family:'Songti SC','Helvetica Neue',sans-serif;color:var(--ink);background:var(--paper);-webkit-font-smoothing:antialiased}
.poster{position:relative;width:1080px;height:1440px;background:var(--paper);overflow:hidden}

/* 报头 */
.mast{position:absolute;left:64px;right:64px;top:56px;height:46px;display:flex;align-items:center;justify-content:space-between}
.mast .mk{display:flex;align-items:center;gap:12px;font:700 21px 'Helvetica Neue',sans-serif;letter-spacing:.2em;color:var(--ink2)}
.mast .mk i{width:20px;height:20px;border-radius:4px;background:var(--orange);flex:none}
.mast .no{font:700 20px 'Helvetica Neue',sans-serif;letter-spacing:.2em;color:var(--faint)}
.mast .no b{color:var(--orange);font-weight:700}
.headrule{position:absolute;left:64px;right:64px;top:120px;height:2px;background:var(--ink)}

/* 标题区 */
.pill{position:absolute;left:64px;top:150px;display:inline-flex;align-items:center;gap:11px;height:46px;padding:0 24px 0 18px;
  border-radius:999px;background:#FFEDE3;color:#BF4A22;font:600 23px 'PingFang SC','Helvetica Neue',sans-serif;letter-spacing:.16em}
.pill i{width:15px;height:15px;border-radius:3px;background:var(--orange);flex:none}
h1{position:absolute;left:60px;top:214px;font:400 142px/1.02 'HanziPenSC',serif;letter-spacing:.015em;color:var(--ink);white-space:nowrap}
h1 .hl{color:var(--red)}
.sub{position:absolute;left:64px;top:524px;font:400 40px/1.2 'HanziPenSC',serif;color:var(--ink2);letter-spacing:.03em;white-space:nowrap}
.sub i{font-style:normal;color:var(--red);margin:0 10px}

/* 主图卡片 */
.card{position:absolute;left:48px;top:600px;width:984px;height:396px;background:var(--card);border:1.5px solid #ECE8DF;border-radius:30px;padding:22px 26px 12px}
.chead{display:flex;align-items:baseline;gap:0;height:40px}
.chead .ct{font:400 30px 'HanziPenSC',serif;color:var(--ink);letter-spacing:.02em;flex:1 1 auto}
.lg{display:inline-flex;align-items:center;gap:8px;font:400 20px 'Songti SC',serif;color:var(--muted);margin-left:22px;white-space:nowrap}
.lg .sw{display:inline-block;flex:none}
.lg .band{width:24px;height:16px;border-radius:3px;background:var(--blue3)}
.lg .ln{width:24px;height:0;border-top:5px solid var(--blue);border-radius:3px}
.chart{display:block;margin-top:4px}
.chart .tk{font:700 19px 'Helvetica Neue',sans-serif;fill:var(--muted)}
.chart .ax{font:500 18px 'Helvetica Neue',sans-serif;fill:var(--faint);letter-spacing:.06em}
.chart .an{font:400 30px 'HanziPenSC',serif;fill:var(--ink);paint-order:stroke;stroke:var(--card);stroke-width:8px;stroke-linejoin:round}

/* 统计条 */
.stats{position:absolute;left:64px;right:64px;top:1016px;height:104px;display:flex}
.stat{flex:1 1 0;min-width:0;padding-left:26px;border-left:1.5px solid var(--rule)}
.stat:first-child{padding-left:0;border-left:none}
.stat .v{font:700 66px/1 'Baskerville','Times New Roman',serif;color:var(--ink);letter-spacing:-.01em;white-space:nowrap}
.stat .v small{font:400 25px 'Songti SC',serif;color:var(--ink2);margin-left:8px;letter-spacing:.02em}
.stat .c{margin-top:8px;font:400 21px/1.4 'Songti SC',serif;color:var(--muted);white-space:nowrap}

/* 扫码条 */
.band{position:absolute;left:0;right:0;top:1140px;height:300px;background:var(--ink)}
.qrbox{position:absolute;left:64px;top:1166px;width:240px;height:240px;border-radius:26px;background:#FFFFFF;padding:22px}
.qrbox .qr{width:100%;height:100%}
.qrbox svg{display:block;width:100%;height:100%}
.sc{position:absolute;left:352px;right:64px;top:1166px}
.sc h2{font:400 58px/1.06 'HanziPenSC',serif;color:#FFFFFF;letter-spacing:.03em;white-space:nowrap}
.sc h2 em{font-style:normal;color:var(--amber)}
.sc p{font:400 24px/1.3 'Songti SC',serif;color:rgba(255,255,255,.72);letter-spacing:.03em;margin-top:8px;white-space:nowrap}
.tiles{display:flex;gap:6px;margin-top:12px}
.tiles i{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:7px;font:700 12.5px 'Helvetica Neue',sans-serif;letter-spacing:.02em;font-style:normal}
.url{margin-top:6px;font:700 40px/1.12 'Caveat',cursive;color:var(--amber);letter-spacing:.02em;white-space:nowrap}
.bfoot{position:absolute;left:352px;right:64px;top:1366px;padding-top:12px;border-top:1.5px solid rgba(255,255,255,.16);display:flex;align-items:center;justify-content:space-between}
.bfoot .sm{font:400 21px 'Songti SC',serif;color:rgba(255,255,255,.58);letter-spacing:.04em;white-space:nowrap}
.sign{font:700 40px/1 'Caveat',cursive;color:#FFFFFF;letter-spacing:.02em;white-space:nowrap}
.sign b{color:#F4736B;font-weight:700}
</style></head>
<body>
<div class="poster">
  <div class="mast">
    <span class="mk"><i></i>VIDEO-LIFE DATA JOURNALISM</span>
    <span class="no">DATA STORY&nbsp;&nbsp;<b>No.01</b></span>
  </div>
  <div class="headrule"></div>

  <span class="pill"><i></i>一个视频的寿命</span>
  <h1>一条视频<br>能热闹<span class="hl">多久</span></h1>
  <p class="sub">3,624 条新视频<i>·</i>168 小时<i>·</i>1,097 万条弹幕</p>

  <div class="card">
    <div class="chead">
      <span class="ct">中位累计播放，占各自 168 小时的总量</span>
      <span class="lg"><i class="sw band"></i>中间一半视频 P25–P75</span>
      <span class="lg"><i class="sw ln"></i>中位视频</span>
    </div>
    __SVG__
  </div>

  <div class="stats">
    <div class="stat"><div class="v">__MEDHL__<small>小时</small></div><div class="c">中位半衰期 · 929 条完整曲线</div></div>
    <div class="stat"><div class="v">__P24__%</div><div class="c">24 小时中位累计播放</div></div>
    <div class="stat"><div class="v">__TOP__%</div><div class="c">播放被前 10% 的 __NTOP__ 条拿走</div></div>
  </div>

  <div class="band"></div>
  <div class="qrbox"><div class="qr">__QR__</div></div>
  <div class="sc">
    <h2>扫码看 · <em>15 页</em>交互长图</h2>
    <p>14 种翻页方式 · 30 条真实弹幕 · 带音效和配乐</p>
    <div class="tiles">__TILES__</div>
    <div class="url">__DOMAIN__</div>
  </div>
  <div class="bfoot">
    <span class="sm">3,624 条新视频 · 168 小时 · 929 条完整曲线</span>
    <span class="sign">xyc <b>design</b></span>
  </div>
</div>
</body></html>"""

html = (HTML.replace("__FONT_HANZI__", FONT_HANZI).replace("__FONT_CAVEAT__", FONT_CAVEAT)
            .replace("__SVG__", SVG).replace("__TILES__", TILES).replace("__QR__", qr_svg)
            .replace("__MEDHL__", f"{med_hl:.1f}").replace("__P24__", f"{p50_24:.1f}")
            .replace("__TOP__", f"{share_top:.1f}").replace("__NTOP__", str(n_top)).replace("__DOMAIN__", DOMAIN))
out_html = HERE / "poster.html"
out_html.write_text(html, encoding="utf-8")
print("wrote", out_html, f"{out_html.stat().st_size / 1024:.0f} KB",
      f"| n_curve={n_curve} med_hl={med_hl:.2f} p50@24={p50_24:.2f} top_share={share_top:.2f} n_top={n_top}")

from playwright.sync_api import sync_playwright  # noqa: E402

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 1080, "height": 1440}, device_scale_factor=2)
    pg = ctx.new_page()
    pg.goto(out_html.as_uri()); pg.wait_for_timeout(1200)
    pg.evaluate("document.fonts.ready")
    pg.wait_for_timeout(300)
    # 量一下文字有没有溢出/相撞
    boxes = pg.evaluate("""() => {
      const out = {};
      const q = (sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; };
      for (const s of ['h1', '.sub', '.pill', '.chead', '.card', '.chart', '.stats', '.qrbox', '.sc h2', '.sc p', '.tiles', '.url', '.bfoot', '.sm', '.sign']) out[s] = q(s);
      out.tw = [...document.querySelectorAll('.sc h2, .sc p, .url, .stat .c, .chead .ct, .sub, .bfoot .sm')].map(e => { const r = document.createRange(); r.selectNodeContents(e); const b = r.getBoundingClientRect(); return [e.textContent.slice(0,10), Math.round(b.left), Math.round(b.right), Math.round(b.top), Math.round(b.bottom)]; });
      return out;
    }""")
    for k, v in boxes.items():
        print(" ", k, v)
    pg.screenshot(path=str(OUT_PNG), clip={"x": 0, "y": 0, "width": 1080, "height": 1440})
    b.close()
print("wrote", OUT_PNG, f"{OUT_PNG.stat().st_size / 1024:.0f} KB")

# 用 OpenCV 解码校验二维码可扫（整图 + 二维码区域裁切各试一次）
import cv2  # noqa: E402
img = cv2.imread(str(OUT_PNG))
data, _, _ = cv2.QRCodeDetector().detectAndDecode(img)
crop = img[1166 * 2 - 20: (1166 + 240) * 2 + 20, 64 * 2 - 20: (64 + 240) * 2 + 20]
data2, _, _ = cv2.QRCodeDetector().detectAndDecode(crop)
print("QR decode full:", repr(data), "OK" if data == URL else "MISMATCH")
print("QR decode crop:", repr(data2), "OK" if data2 == URL else "MISMATCH")
