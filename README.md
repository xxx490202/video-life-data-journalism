# 一条视频能热闹多久 · Video-life Data Journalism

15 页分页式交互数据新闻：跟着 3,624 条 B 站新发布视频走完 168 小时，看热度怎样涨起来、又怎样散掉。

- 线上地址（Cloudflare Pages）：https://video-life-data-journalism.pages.dev
- 二维码海报：[poster/qr-poster.png](poster/qr-poster.png)（2160×2880，白底，H5 首页封面样式）
- 镜像（GitHub Pages）：https://xxx490202.github.io/video-life-data-journalism/
- 仓库：https://github.com/xxx490202/video-life-data-journalism

## 怎么玩

每一页都滚到最底部，用这一页自己的动作翻到下一页，一共 14 种：

| 页 | 这一页讲什么 | 翻页动作 |
|---|---|---|
| 00 封面 | 一个视频的寿命 | 在弹幕框里发一条弹幕 |
| 01 半衰期 | 929 条完整曲线 | 投币 |
| 02 时间线 | 十一个时间点 | 按住太阳往右拖（同时是 168 小时天色） |
| 03 主角视频 | 一条真实视频 | 关注 UP 主 |
| 04 24 小时 | 四个指标走到哪 | 点赞 |
| 05 弹幕先到顶 | 同批 50 条 | 打开评论区，滑完 30 条真实弹幕再进下一节 |
| 06 分层 | 播放分层 | 收藏 |
| 07 怎么用 | 四层样本六类数据 | 把「下一层」标签滑过去 |
| 08 热闹是谁的 | 头部与长尾 | 打开弹幕开关 |
| 09 播放集中度 | 前 10% 拿走 93.0% | 在评论框里发一条评论 |
| 10 开口的人 | 谁在说话 | 长按 1 秒给数据充电 |
| 11 常客网络 | 跨视频常客 | 上滑 |
| 12 话题 | LDA 八个话题 | 把进度条拖到底 |
| 13 分区 | 不同分区的半衰期 | 再发一条弹幕 |
| 14 一眼看完 | 收尾 | 从头再看一遍 |

## 声音

WebAudio 实时合成，没有任何音频文件，首次触摸屏幕后开始：

- 音效 17 种：发弹幕、投币、点赞、收藏、关注、发评论、长按蓄力、拖太阳、开关、翻页（左/右/上/下、缩放、淡入）等，木琴和三角波短音，C 大调五声音阶。
- 背景音乐：112 BPM，8 小节循环（C–Am–F–G ×2），木琴拨音旋律 + 圆润低音 + 沙锤 + 轻底鼓，音量低于音效；标签页隐藏时自动暂停，回来继续。
- 右上角喇叭按钮一键开关（音效和配乐一起），开关状态记在 localStorage 的 `lf_h5_snd`。

## 文件

```
h5/
├── index.html          # 构建产物，单文件自包含（样式、脚本、数据、字体、插画全部内嵌），部署的就是它
├── src/
│   ├── body.html       # 15 页结构与顶栏
│   ├── style.css       # 样式、转场、动效
│   └── app.js          # 分页引擎、14 个交互、图表、声音模块
├── build_h5.py         # 把 src 与数据、字体子集、Clawd 合成 index.html
├── fonts/              # HanziPenSC 手写体子集（构建生成）
└── poster/
    ├── build_poster.py # 生成二维码海报（沿用 H5 首页 00 封面的白底样式：胶囊、手写标题 + 右侧工作的 Clawd、纯线稿插画卡）
    ├── poster.html     # 海报 HTML（1080×1440）
    └── qr-poster.png   # 海报成品（2160×2880）
```

## 重新生成

```bash
python3 build_h5.py            # 重新生成 index.html（读取 ../../analysis/out/*.csv 与 ../../data/bili.db 只读）
python3 poster/build_poster.py # 重新生成海报与二维码
```

## 部署

- Cloudflare Pages：项目 `video-life-data-journalism`，把 `index.html` 放到一个空目录后
  `wrangler pages deploy <目录> --project-name video-life-data-journalism --branch main`
- GitHub Pages：仓库 `main` 分支根目录直接发布 `index.html`。

## 说明

- 成品无任何外部请求，图片、字体、数据都在 HTML 里。
- 数字口径来自 `analysis/out/t*.csv`，与长图、报告同源。
- 海报二维码指向 Cloudflare 地址，纠错等级 H，导出后已用 OpenCV 解码核对。
- 声音只在无头 Chromium 里用 WebAudio 计数器验证过（各交互都会发声、静音后调音台与振荡器不再新建、取消静音后配乐恢复），没有真人听感测试。
