# -*- coding: utf-8 -*-
"""生成交互式 H5（单文件、自包含）：数据来自 analysis/out 与交互网页/build/networks.json，
字体按本页用字子集化后内嵌，插图与 Clawd 角色内嵌。用法：python3 build_h5.py"""
import base64
import io
import json
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
import pandas as pd

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent                      # 数据新闻长图
BILI = ROOT.parent                      # bili_lifecycle
sys.path.insert(0, str(ROOT / "build"))
from lf_common import ASSETS, OUT, clawd_svg  # noqa: E402

SRC = HERE / "src"
FDIR = HERE / "fonts"
FONT_SRC = BILI / "analysis" / "fonts" / "BL-HanziPen-Bold.otf"
NETS = BILI / "交互网页" / "build" / "networks.json"
TH = [0, 1, 2, 4, 8, 16, 24, 48, 96, 168]


# ---------------------------------------------------------------- 资源
def img_uri(path, width=None, quality_png=True):
    from PIL import Image
    im = Image.open(path).convert("RGBA")
    if width and im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, "PNG", optimize=quality_png)
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()


def font_uri(p):
    return "data:font/woff2;base64," + base64.b64encode(Path(p).read_bytes()).decode()


def subset_hanzi(text):
    FDIR.mkdir(exist_ok=True)
    out = FDIR / "HanziPenSC-h5.woff2"
    with tempfile.NamedTemporaryFile("w", suffix=".txt", delete=False, encoding="utf-8") as f:
        f.write("".join(sorted(set(text))))
        txt = f.name
    subprocess.run([sys.executable, "-m", "fontTools.subset", str(FONT_SRC), f"--text-file={txt}",
                    "--flavor=woff2", "--layout-features=*", "--desubroutinize",
                    f"--output-file={out}"], check=True)
    return out


def font_css(hanzi_path):
    return "".join([
        "@font-face{font-family:'Zilla Slab';font-style:normal;font-weight:400;font-display:swap;src:url(" + font_uri(ASSETS / "fonts" / "ZillaSlab-400.woff2") + ") format('woff2')}",
        "@font-face{font-family:'Zilla Slab';font-style:normal;font-weight:600 700;font-display:swap;src:url(" + font_uri(ASSETS / "fonts" / "ZillaSlab-600.woff2") + ") format('woff2')}",
        "@font-face{font-family:'Caveat';font-style:normal;font-weight:400 700;font-display:swap;src:url(" + font_uri(ASSETS / "fonts" / "Caveat-400.woff2") + ") format('woff2')}",
        "@font-face{font-family:'HanziPenSC';font-style:normal;font-weight:400 700;font-display:swap;src:url(" + font_uri(hanzi_path) + ") format('woff2')}",
    ])


# ---------------------------------------------------------------- 数据
def r(x, d=2):
    return round(float(x), d)


def build_data():
    t02 = pd.read_csv(OUT / "t02_a_cumshare.csv")
    t19 = pd.read_csv(OUT / "t19_view_tier_mix.csv")
    t17 = pd.read_csv(OUT / "t17_a_paired_dm_view.csv")
    t25 = pd.read_csv(OUT / "t25_sources.csv")
    t31 = pd.read_csv(OUT / "t31_pca_tiers.csv")
    t20d = pd.read_csv(OUT / "t20_dm_clock_day.csv")
    pts = pd.read_csv(OUT / "t03b_a_points.csv")
    pts = pts[pts["hl"].notna()].sort_values("hl").reset_index(drop=True)
    hl = [float(v) for v in pts["hl"].values]
    n_hlamount = len(hl)

    # ---- 01 半衰期
    data_hl = {"vals": hl, "n": n_hlamount, "median": 13.0,
               "p25": r(np.quantile(pts["hl"], .25), 1), "p75": r(np.quantile(pts["hl"], .75), 1),
               "max": r(pts["hl"].max(), 1)}

    # ---- 02 十一个时间点
    c02 = t02.pivot(index="t", columns="series", values="p50")
    c02q = t02.pivot(index="t", columns="series", values="p25")
    c02u = t02.pivot(index="t", columns="series", values="p75")
    t19p = t19.pivot(index="t", columns="tier", values="share")
    t19n = t19.pivot(index="t", columns="tier", values="n")
    title_tag = {
        0: ("上线", "起点"), 1: ("多数还没被点开", ""), 2: ("还在起跑", ""), 4: ("第一批观众", ""),
        8: ("分水岭", "分水岭"), 13: ("走完一半", "半衰期"), 16: ("弹幕先到", ""), 24: ("一天之后", ""),
        48: ("剩下的尾巴", ""), 96: ("第四天", ""), 168: ("七天走完", "终点"),
    }
    notes = {
        0: "12 月 6 日深夜到 7 日上午，3,624 条新视频陆续发布。所有时间按「发布后第几小时」对齐，0 小时是每条视频的起点。",
        1: "上线 1 小时，64.8% 的视频播放仍是 0；中位视频只走了自己 7 天播放量的 2.1%。大多数视频还没被看见。",
        2: f"中位累计播放 {c02.loc[2, 'view'] * 100:.1f}%，{t19p.loc[2, '0 次'] * 100:.1f}% 的视频仍是零播放。",
        4: f"中位累计走到 {c02.loc[4, 'view'] * 100:.1f}%，四分位区间从 {c02q.loc[4, 'view'] * 100:.1f}% 拉到 {c02u.loc[4, 'view'] * 100:.1f}%。播放开始分层，但大多数人仍停在个位数。",
        8: f"第 8 小时，{t19p.loc[8, '≥1,000'] * 100:.1f}% 的视频越过 1,000 次播放；中位累计 {c02.loc[8, 'view'] * 100:.1f}%。到第 24 小时，越过 1,000 次的只再多 1.8 个百分点。",
        13: f"中位半衰期 13.0 小时：一半视频的累计播放已经走到自己 7 天总量的一半。四分位区间 {np.quantile(pts['hl'], .25):.1f} 至 {np.quantile(pts['hl'], .75):.1f} 小时。",
        16: f"弹幕中位累计 {c02.loc[16, 'danmaku'] * 100:.1f}%，首次超过播放的 {c02.loc[16, 'view'] * 100:.1f}%。",
        24: f"24 小时，中位累计播放 {c02.loc[24, 'view'] * 100:.1f}%，弹幕 {c02.loc[24, 'danmaku'] * 100:.1f}%，点赞 {c02.loc[24, 'like'] * 100:.1f}%，收藏 {c02.loc[24, 'favorite'] * 100:.1f}%。七成以上的热度已经发生，后面还有六天。",
        48: f"中位累计 {c02.loc[48, 'view'] * 100:.1f}%。从第 24 小时到第 48 小时，累计占比只增加 {(c02.loc[48, 'view'] - c02.loc[24, 'view']) * 100:.1f} 个百分点，热度进入长尾。",
        96: f"累计 {c02.loc[96, 'view'] * 100:.1f}%，距离终点只剩 {(1 - c02.loc[96, 'view']) * 100:.1f} 个百分点。从第 4 天到第 7 天，曲线几乎贴着终点走。",
        168: "中位播放 11 次，19.7% 的视频仍是 0，94.4% 的视频一条弹幕都没有。播放最高的 10% 拿走了 93.0% 的播放。",
    }
    stops = []
    for t in [0, 1, 2, 4, 8, 13, 16, 24, 48, 96, 168]:
        title, tag = title_tag[t]
        st = {"t": t, "title": title, "tag": tag, "note": notes[t]}
        if t == 13:
            st.update({"view": 50.0, "dm": None, "zero": None, "ge": None})
        elif t == 0:
            st.update({"view": 0.0, "dm": 0.0, "zero": None, "ge": None})
        else:
            st.update({"view": r(c02.loc[t, "view"] * 100, 4), "dm": r(c02.loc[t, "danmaku"] * 100, 4),
                       "zero": r(t19p.loc[t, "0 次"] * 100, 4), "ge": r(t19p.loc[t, "≥1,000"] * 100, 4)})
        stops.append(st)

    # ---- 03 主角视频
    import sqlite3
    conn = sqlite3.connect(f"file:{BILI / 'analysis' / 'analysis.db'}?mode=ro", uri=True)
    wide = pd.read_sql("select * from snap_a_wide", conn)
    conn.close()
    row = wide[wide["bvid"] == "BV1DzCGzjEqz"].iloc[0]
    v = [float(row[f"view_{h}"]) for h in TH]
    d = [float(row[f"danmaku_{h}"]) for h in TH]
    hero = {"h": TH, "v": v, "d": d, "vp": [r(x / v[-1] * 100, 4) for x in v], "dp": [r(x / d[-1] * 100, 4) for x in d],
            "tv": int(v[-1]), "td": int(d[-1])}

    # ---- 04 24 小时四个指标
    m24 = t02[t02["t"] == 24].set_index("series")
    h24 = [{"k": k, "label": lab, "p50": r(m24.loc[k, "p50"] * 100, 4), "n": int(m24.loc[k, "n"]), "col": col}
           for k, lab, col in (("danmaku", "弹幕", "#F27144"), ("view", "播放", "#497AB7"),
                               ("like", "点赞", "#7EB6D5"), ("favorite", "收藏", "#BDE2ED"))]

    # ---- 05 弹幕先到顶（同批 50 条）
    paired = {"t": [0] + t17["t"].astype(int).tolist(),
              "dm": [0.0] + [r(x * 100, 4) for x in t17["med_dm"]],
              "view": [0.0] + [r(x * 100, 4) for x in t17["med_view"]],
              "n": [0] + t17["n"].astype(int).tolist(),
              "gt": [0] + t17["n_dm_gt_view"].astype(int).tolist(),
              "p": [r(x, 3) for x in t17["p_binom"].tolist()], "p24": r(float(t17[t17["t"] == 24]["p_binom"].iloc[0]), 3)}

    # ---- 06 分层
    order = ["0 次", "1–9", "10–99", "100–999", "≥1,000"]
    tiers = {"order": order, "cols": ["#E2DED6", "#BDE2ED", "#7EB6D5", "#497AB7", "#F27144"], "data": {}}
    for t in (1, 24, 168):
        tiers["data"][str(t)] = [{"tier": k, "share": r(t19p.loc[t, k] * 100, 4), "n": int(t19n.loc[t, k])} for k in order]

    # ---- 08 样本与数据
    samples = [
        {"k": "A", "name": "实时队列", "n": 3624, "col": "#497AB7", "sub": "12 月 6–7 日随机新发布 · 3,341 条有 168 小时快照"},
        {"k": "B", "name": "长尾", "n": 31139, "col": "#7EB6D5", "sub": "长尾样本 · 30,361 对有效两时点"},
        {"k": "H", "name": "头部", "n": 1724, "col": "#F27144", "sub": "头部样本 · 714 条 XML 完整，191,753 条弹幕"},
        {"k": "D", "name": "密集层", "n": 2500, "col": "#BDE2ED", "sub": "密集层 · 2,500 条多时点快照"},
    ]
    scol = {"弹幕": "#497AB7", "评论": "#7EB6D5", "投稿流": "#BDE2ED", "状态快照": "#D9D5CC", "排行榜": "#C2BDB2", "UP 主": "#F27144"}
    s = t25.set_index("source")
    sources = [{"name": k, "n": int(s.loc[k, "n"]), "share": r(s.loc[k, "share"] * 100, 4), "col": scol[k]}
               for k in ["弹幕", "评论", "投稿流", "状态快照", "排行榜", "UP 主"]]

    # ---- 09 播放集中度
    wa = t31.set_index("heat_tier")
    waffle = [{"tier": k, "n": int(wa.loc[k, "n"]), "share": r(wa.loc[k, "view_share"] * 100, 4), "med": float(wa.loc[k, "view_med"])}
              for k in ["90–100", "75–90", "50–75", "0–50"]]

    # ---- 10 发言转化 + 发布后天数
    t12 = pd.read_csv(OUT / "t12_speakers.csv").set_index("group")
    speak = {
        "B": {"p50": r(t12.loc["B", "conv_p50"], 4), "p25": r(t12.loc["B", "conv_p25"], 4), "p75": r(t12.loc["B", "conv_p75"], 4),
              "n": int(t12.loc["B", "conv_n"]), "per": r(t12.loc["B", "percap_p50"], 4)},
        "H": {"p50": r(t12.loc["H", "conv_p50"], 4), "p25": r(t12.loc["H", "conv_p25"], 4), "p75": r(t12.loc["H", "conv_p75"], 4),
              "n": int(t12.loc["H", "conv_n"]), "per": r(t12.loc["H", "percap_p50"], 4)},
        "ratio": r(t12.loc["B", "conv_p50"] / t12.loc["H", "conv_p50"], 1),
    }
    days = {"B": [r(x * 100, 4) for x in t20d[t20d["group"] == "B"]["share"]],
            "H": [r(x * 100, 4) for x in t20d[t20d["group"] == "H"]["share"]]}

    # ---- 11 常客网络（交互网页同源 networks.json；坐标 ×1000 取整）
    net = json.loads(NETS.read_text(encoding="utf-8"))
    hub, isl = net["hub"], net["islands"]

    def q(a):
        return [int(round(x * 1000)) for x in a]

    edges_h, edges_i = [], []
    for a, b in hub["edges"]:
        edges_h += [a, b]
    for a, b in isl["edges"]:
        edges_i += [a, b]
    netdata = {
        "hub": {"videos": [q(v[:2]) + [v[2], v[3], v[4], v[5]] for v in hub["videos"]],
                "senders": [q(s[:2]) + [s[2], s[3]] for s in hub["senders"]],
                "edges": edges_h, "regions": hub["regions"], "top": hub["top"]},
        "islands": {"videos": [q(v[:2]) + [v[2], v[3]] for v in isl["videos"]],
                    "senders": [q(s[:2]) + [s[2]] for s in isl["senders"]],
                    "edges": edges_i},
    }

    # ---- 12 话题
    docs = pd.read_csv(OUT / "t30_dm_lda_docs.csv")
    tp = pd.read_csv(OUT / "t30_dm_lda_topics.csv")
    labels = tp.drop_duplicates("topic").set_index("topic")["label"].to_dict()
    low = docs[docs["tier"] == "低热"][[f"topic_{i}" for i in range(8)]].mean() * 100
    high = docs[docs["tier"] == "高热"][[f"topic_{i}" for i in range(8)]].mean() * 100
    topics = [{"k": i, "label": labels[i], "lo": r(low[f"topic_{i}"], 4), "hi": r(high[f"topic_{i}"], 4),
               "d": r(high[f"topic_{i}"] - low[f"topic_{i}"], 4)} for i in range(8)]

    # ---- 13 分区
    pts_all = pd.read_csv(OUT / "t03b_a_points.csv")
    g = pts_all.groupby("region").agg(n=("view_168", "size"), med=("view_168", "median"))
    g = g[g["n"] >= 125].sort_values("med", ascending=False, kind="stable")
    regv = [{"region": k, "n": int(row["n"]), "med": float(row["med"])} for k, row in g.iterrows()]
    rg = pd.read_csv(OUT / "t04_a_by_region.csv").sort_values("med_hl", ascending=False)
    regh = [{"region": row["region"], "n": int(row["n"]), "med": r(row["med_hl"], 4), "lo": r(row["hl_lo"], 4),
             "hi": r(row["hl_hi"], 4)} for _, row in rg.iterrows()]

    # ---- 评论区：主角视频的 30 条真实弹幕（data/bili.db，只读；小时 = 发送时刻 − 发布时刻）
    import sqlite3
    con = sqlite3.connect(f"file:{BILI / 'data' / 'bili.db'}?mode=ro", uri=True)
    PUB_TS = 1796578581                   # 12 月 6 日 01 时发布，与长图引用的第 0.4 / 5.5 / 12.4 / 21.6 小时一致
    dm_rows = con.execute("select ctime, content from danmaku where video_bvid='BV1DzCGzjEqz' order by ctime, dmid").fetchall()
    con.close()
    danmaku = [{"h": r((c - PUB_TS) / 3600, 1), "t": t} for c, t in dm_rows]

    return {"hl": data_hl, "tl": {"stops": stops}, "hero": hero, "h24": h24, "paired": paired, "tiers": tiers,
            "samples": samples, "sources": sources, "waffle": waffle, "speak": speak, "days": days,
            "net": netdata, "topics": topics, "regv": regv, "regh": regh, "danmaku": danmaku}


def main():
    body = (SRC / "body.html").read_text(encoding="utf-8")
    css = (SRC / "style.css").read_text(encoding="utf-8")
    js = (SRC / "app.js").read_text(encoding="utf-8")
    data = build_data()

    # ---- 字体子集（源码文本 + 注入的数据文本，评论弹幕等动态文字也算在内）
    hanzi = subset_hanzi(body + js + json.dumps(data, ensure_ascii=False))
    fcss = font_css(hanzi)

    # ---- 图片与 Clawd
    illu = {
        "__ILLU01__": img_uri(ASSETS / "illu01.png", 720),
        "__ILLU05__": img_uri(ASSETS / "illu05.png", 760),
        "__ILLU07__": img_uri(ASSETS / "illu07.png", 420),
        "__ILLU08__": img_uri(ASSETS / "illu08.png", 480),
        "__ICON_CLOCK__": img_uri(ASSETS / "icon-clock.png", 128),
        "__ICON_LIGHTBULB__": img_uri(ASSETS / "icon-lightbulb.png", 128),
        "__ICON_SYMMETRIC__": img_uri(ASSETS / "icon-symmetric.png", 128),
    }
    poses = {}
    for k in ("reading", "groove", "wizard", "juggling", "thinking", "typing", "shades"):
        poses[k] = clawd_svg(k, 120, anim=True, pad=1.0)[0]
    for k, uri in poses.items():
        body = body.replace("__CLAWD_" + k.upper() + "__", uri)
    for k, uri in illu.items():
        body = body.replace(k, uri)

    js = js.replace("/*__CLAWD_JS__*/null", json.dumps(poses, separators=(",", ":")))
    js = js.replace("/*__DATA__*/null", json.dumps(data, separators=(",", ":"), ensure_ascii=False))

    html = ("<!DOCTYPE html>\n<html lang=\"zh-CN\">\n<head>\n<meta charset=\"utf-8\">\n"
            "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1,viewport-fit=cover,user-scalable=no\">\n"
            "<meta name=\"theme-color\" content=\"#FFFFFF\">\n"
            "<meta name=\"description\" content=\"Video-life Data Journalism · 一条视频能热闹多久：3,624 条 B 站新视频跟 168 小时，15 页可交互数据新闻长图。\">\n"
            "<meta property=\"og:title\" content=\"一条视频能热闹多久 · Video-life Data Journalism\">\n"
            "<meta property=\"og:description\" content=\"929 条完整曲线里，一半在 13 小时内走完一半；24 小时之后，七成以上的播放和弹幕已经发生。\">\n"
            "<title>一条视频能热闹多久 · Video-life Data Journalism</title>\n<style>\n" + fcss + "\n" + css + "\n</style>\n</head>\n<body>\n"
            + body + "\n<script>\n" + js + "\n</script>\n</body>\n</html>\n")
    out = HERE / "index.html"
    out.write_text(html, encoding="utf-8")
    import re as _re
    left = sorted(set(_re.findall(r"__(?:ILLU|ICON|CLAWD|FONT|CSS|DATA)[A-Z0-9_]*__|/\*__[A-Z_]+__\*/null", html)))
    print(f"wrote {out} ({out.stat().st_size / 1024:.0f} KB); hanzi subset {hanzi.stat().st_size / 1024:.0f} KB; unreplaced: {left or 'none'}")


if __name__ == "__main__":
    main()
