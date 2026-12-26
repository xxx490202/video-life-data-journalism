#!/usr/bin/env python3
"""生成「一条视频能热闹多久 · Video-life Data Journalism」分享二维码海报（1080×1440 设计稿，导出 2× PNG）。

版式直接沿用 H5 首页（00 封面）：白底、橙色 DATA STORY 胶囊、手写大标题、橙色圆点副题、
奶油色插画卡（插画 01 · 视频的日落 + Clawd reading + 「点我换动作」）、底部居中 xyc design 署名；
中间只多一行 H5 风格的扫码区（白底圆角二维码 + 标题 + 域名）。
运行：python3 build_poster.py
"""
import base64
import pathlib
import subprocess
import sys
import tempfile

import segno

HERE = pathlib.Path(__file__).resolve().parent          # h5/poster
ROOT = HERE.parent.parent                              # 数据新闻长图
sys.path.insert(0, str(ROOT / "build"))
from lf_common import clawd_svg  # noqa: E402

FONT_SRC = pathlib.Path.home() / "Library/Fonts" / "BL-HanziPen-Bold.otf"
CAVEAT_SRC = ROOT / "assets" / "fonts" / "Caveat-400.woff2"
ILLU01 = ROOT / "assets" / "illu01.png"
URL = "https://video-life-data-journalism.pages.dev"
DOMAIN = "video-life-data-journalism.pages.dev"
OUT_PNG = HERE / "qr-poster.png"

b64 = lambda p: base64.b64encode(pathlib.Path(p).read_bytes()).decode()  # noqa: E731

# ---------- 资源 ----------
qr = segno.make(URL, error="h")
qr_svg = qr.svg_inline(dark="#1E2A38", light=None, border=0, omitsize=True, scale=1)
qr_svg = qr_svg.replace('class="segno"', 'class="segno" shape-rendering="crispEdges"')
CLAWD_URI = clawd_svg("reading", 200, anim=False, pad=0.7)[0]
ILLU_URI = "data:image/png;base64," + b64(ILLU01)

# ---------- 字体子集 ----------
HANZI_TEXT = "一条视频能热闹多久 条新视频 小时 万条弹幕 扫码看 页交互长图 点我换动作 0123456789,.·"
chars = "".join(sorted(set(HANZI_TEXT)))
hanzi_path = HERE / "HanziPenSC-poster.woff2"
with tempfile.NamedTemporaryFile("w", suffix=".txt", delete=False, encoding="utf-8") as f:
    f.write(chars); txt = f.name
subprocess.run([sys.executable, "-m", "fontTools.subset", str(FONT_SRC), f"--text-file={txt}",
                "--flavor=woff2", "--layout-features=*", "--desubroutinize",
                f"--output-file={hanzi_path}"], check=True)
FONT_HANZI = "data:font/woff2;base64," + b64(hanzi_path)
FONT_CAVEAT = "data:font/woff2;base64," + b64(CAVEAT_SRC)

HTML = r"""<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<style>
@font-face{font-family:'HanziPenSC';src:url(__FONT_HANZI__) format('woff2');font-weight:400 700;font-display:block}
@font-face{font-family:'Caveat';src:url(__FONT_CAVEAT__) format('woff2');font-weight:400 700;font-display:block}
:root{--ink:#1E2A38;--ink2:#333D47;--muted:#6F6B64;--faint:#9A958C;--red:#E05252;--orange:#F27144;--cream:#FFF3E1;--cream-b:#F0DCC0}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1080px;height:1440px;overflow:hidden}
body{font-family:'Songti SC','Helvetica Neue',sans-serif;color:var(--ink);background:#FFFFFF;-webkit-font-smoothing:antialiased}
.poster{position:relative;width:1080px;height:1440px;background:#FFFFFF;overflow:hidden}

/* 封面头部：与 H5 00 封面一致 */
.ov{position:absolute;left:56px;top:58px;display:inline-flex;align-items:center;gap:13px;height:50px;padding:0 28px 0 21px;
  border-radius:999px;background:#FFEDE3;color:#BF4A22;font:600 25px 'PingFang SC','Helvetica Neue',sans-serif;letter-spacing:.18em;white-space:nowrap}
.ov i{width:16px;height:16px;border-radius:3px;background:var(--orange);flex:none}
h1{position:absolute;left:52px;top:128px;font:400 144px/1.07 'HanziPenSC',serif;letter-spacing:.02em;color:var(--ink);white-space:nowrap}
.dek{position:absolute;left:58px;top:458px;font:400 38px/1.2 'HanziPenSC',serif;letter-spacing:.05em;color:var(--ink);white-space:nowrap}
.dek i{font-style:normal;color:var(--orange);margin:0 16px}

/* 插画卡：奶油底 + 线稿 + Clawd reading */
.hero{position:absolute;left:56px;top:530px;width:968px;height:462px;background:var(--cream);border:1.5px solid var(--cream-b);border-radius:60px;overflow:hidden}
.hero-img{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;object-position:50% 0%;display:block}
.hero-clawd{position:absolute;right:40px;bottom:56px;display:flex;flex-direction:column;align-items:center}
.clawd-btn{padding:4px}
.clawd-btn img{display:block;height:200px;width:auto}
.clawd-tip{font:600 42px 'Caveat','HanziPenSC',cursive;color:var(--red);transform:rotate(-4deg);margin-top:-10px;margin-right:20px;white-space:nowrap}
.hero-cap{position:absolute;left:0;right:0;bottom:14px;text-align:center;font:500 21px 'Helvetica Neue','PingFang SC',sans-serif;color:var(--faint);letter-spacing:.05em}
.hero-cap span{display:inline-block;padding:5px 22px 6px;border-radius:999px;background:var(--cream)}

/* 扫码区：H5 卡片式圆角 */
.qrbox{position:absolute;left:56px;top:1024px;width:270px;height:270px;border-radius:44px;background:#FFFFFF;border:2px solid var(--cream-b);padding:22px}
.qrbox .qr{width:100%;height:100%}
.qrbox svg{display:block;width:100%;height:100%}
.sc{position:absolute;left:360px;right:56px;top:1030px}
.sc h2{font:400 58px/1.1 'HanziPenSC',serif;color:var(--ink);letter-spacing:.02em;white-space:nowrap}
.sc h2 em{font-style:normal;color:var(--orange)}
.sc .p{font:400 27px/1.4 'Songti SC',serif;color:#55606B;letter-spacing:.02em;margin-top:14px;white-space:nowrap}
.sc .p i{font-style:normal;color:var(--orange);margin:0 6px}
.sc .url{margin-top:18px;font:700 46px/1.1 'Caveat',cursive;color:var(--ink);letter-spacing:.015em;white-space:nowrap}

/* 署名 */
.sign{position:absolute;left:0;right:0;top:1318px;text-align:center}
.sign span{display:inline-block;font:700 64px/1 'Caveat',cursive;letter-spacing:.015em;color:var(--ink)}
.sign b{color:var(--red);font-weight:700;margin-left:.14em}
</style></head>
<body>
<div class="poster">
  <div class="ov"><i></i>DATA STORY · 一个视频的寿命</div>
  <h1>一条视频<br>能热闹多久</h1>
  <div class="dek">3,624 条新视频<i>·</i>168 小时<i>·</i>1,097 万条弹幕</div>

  <div class="hero">
    <img class="hero-img" src="__ILLU__" alt="">
    <div class="hero-clawd">
      <span class="clawd-btn"><img src="__CLAWD__" alt=""></span>
      <span class="clawd-tip">点我换动作</span>
    </div>
    <div class="hero-cap"><span>插画 01 · 视频的日落（原创线稿）</span></div>
  </div>

  <div class="qrbox"><div class="qr">__QR__</div></div>
  <div class="sc">
    <h2>扫码看 · <em>15 页</em>交互长图</h2>
    <div class="p">14 种翻页方式<i>·</i>30 条真实弹幕<i>·</i>带音效和配乐</div>
    <div class="url">__DOMAIN__</div>
  </div>

  <div class="sign"><span>xyc <b>design</b></span></div>
</div>
</body></html>"""

html = (HTML.replace("__FONT_HANZI__", FONT_HANZI).replace("__FONT_CAVEAT__", FONT_CAVEAT)
            .replace("__ILLU__", ILLU_URI).replace("__CLAWD__", CLAWD_URI).replace("__QR__", qr_svg)
            .replace("__DOMAIN__", DOMAIN))
out_html = HERE / "poster.html"
out_html.write_text(html, encoding="utf-8")
print("wrote", out_html, f"{out_html.stat().st_size / 1024:.0f} KB")

from playwright.sync_api import sync_playwright  # noqa: E402

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 1080, "height": 1440}, device_scale_factor=2)
    pg = ctx.new_page()
    pg.goto(out_html.as_uri()); pg.wait_for_timeout(1200)
    pg.evaluate("document.fonts.ready")
    pg.wait_for_timeout(300)
    info = pg.evaluate("""() => {
      const out = {};
      const q = (sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; };
      for (const s of ['h1', '.dek', '.ov', '.hero', '.clawd-btn img', '.clawd-tip', '.hero-cap', '.qrbox', '.sc h2', '.sc .p', '.sc .url', '.sign span']) out[s] = q(s);
      const tw = (sel) => { const e = document.querySelector(sel); const r = document.createRange(); r.selectNodeContents(e); const b = r.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.right)]; };
      out.textW = { dek: tw('.dek'), h2: tw('.sc h2'), p: tw('.sc .p'), url: tw('.sc .url'), sign: tw('.sign span') };
      return out;
    }""")
    for k, v in info.items():
        print(" ", k, v)
    pg.screenshot(path=str(OUT_PNG), clip={"x": 0, "y": 0, "width": 1080, "height": 1440})
    b.close()
print("wrote", OUT_PNG, f"{OUT_PNG.stat().st_size / 1024:.0f} KB")

# 用 OpenCV 解码校验二维码可扫（整图 + 二维码区域裁切各试一次）
import cv2  # noqa: E402
img = cv2.imread(str(OUT_PNG))
data, _, _ = cv2.QRCodeDetector().detectAndDecode(img)
crop = img[1024 * 2 - 20: (1024 + 270) * 2 + 20, 56 * 2 - 20: (56 + 270) * 2 + 20]
data2, _, _ = cv2.QRCodeDetector().detectAndDecode(crop)
print("QR decode full:", repr(data), "OK" if data == URL else "MISMATCH")
print("QR decode crop:", repr(data2), "OK" if data2 == URL else "MISMATCH")
