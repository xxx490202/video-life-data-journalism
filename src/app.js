/* 交互式 H5 · 一条视频能热闹多久 —— 图表、点按与滚动动效（数据注入见 build_h5.py） */
(function () {
  'use strict';
  var D = /*__DATA__*/null;
  var POSES = /*__CLAWD_JS__*/null;
  var RM = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var INK = '#1E2A38', MUTED = '#6F6B64', FAINT = '#9A958C', RULE = '#E4E1DA', GRID = '#ECE9E2';
  var BLUE = '#497AB7', BLUE2 = '#7EB6D5', BLUE3 = '#BDE2ED', AMBER = '#FCB567', ORANGE = '#F27144', YELLOW = '#FEEAA1';
  var F_LAT = "'Helvetica Neue',Arial,sans-serif";
  var F_DISP = "'HanziPenSC','Baskerville','Times New Roman',serif";
  var F_NUM = "'Baskerville','Times New Roman',serif";

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function fmt(n, d) { return Number(n).toLocaleString('en-US', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function tx(x, y, s, o) {
    o = o || {};
    return '<text x="' + x + '" y="' + y + '" font-size="' + (o.size || 10) + '" fill="' + (o.fill || MUTED) + '" text-anchor="' + (o.anchor || 'start') + '" font-weight="' + (o.weight || 400) + '" font-family="' + (o.font || F_LAT) + '"' + (o.cls ? ' class="' + o.cls + '"' : '') + '>' + s + '</text>';
  }
  function scrub(svg, onPos) {
    var drag = false, pid = null;
    function pos(e) { var r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal; return (e.clientX - r.left) / r.width * vb.width; }
    svg.addEventListener('pointerdown', function (e) { drag = true; pid = e.pointerId; try { svg.setPointerCapture(pid); } catch (_) { } onPos(pos(e)); });
    svg.addEventListener('pointermove', function (e) { if (drag) onPos(pos(e)); });
    function end(e) { if (drag && (e.pointerId === pid || e.type === 'pointercancel')) { drag = false; try { svg.releasePointerCapture(pid); } catch (_) { } if (e.type === 'pointerup') { try { svg.blur(); } catch (_) { } } } }
    svg.addEventListener('pointerup', end);
    svg.addEventListener('pointercancel', end);
  }
  function spread(ys, gap, lo, hi) {
    ys = ys.slice();
    var idx = ys.map(function (v, i) { return i; }).sort(function (a, b) { return ys[a] - ys[b]; });
    for (var it = 0; it < 300; it++) {
      var moved = false;
      for (var k = 0; k < idx.length - 1; k++) {
        var a = idx[k], b = idx[k + 1], d = gap - (ys[b] - ys[a]);
        if (d > 0.01) { ys[a] -= d / 2; ys[b] += d / 2; moved = true; }
      }
      for (var j = 0; j < ys.length; j++) ys[j] = clamp(ys[j], lo, hi);
      if (!moved) break;
    }
    return ys;
  }

  /* ---------------- 声音：WebAudio 实时合成（无音频文件）——轻快的木琴音效 + 112 BPM 五声音阶小配乐 ---------------- */
  var SND = (function () {
    var ctx = null, master = null, mbus = null, muted = false, noiseBuf = null;
    var STEP = 60 / 112 / 2, mTimer = 0, mStep = 0, mNext = 0, mOn = false, mWanted = false;
    try { muted = localStorage.getItem('lf_h5_snd') === '0'; } catch (e) {}
    function ensure() {
      if (ctx) { if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} } return ctx; }
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
      master = ctx.createGain(); master.gain.value = muted ? 0 : 1;
      if (ctx.createDynamicsCompressor) {
        var comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -14; comp.knee.value = 16; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.18;
        master.connect(comp); comp.connect(ctx.destination);
      } else master.connect(ctx.destination);
      mbus = ctx.createGain(); mbus.gain.value = 0.6; mbus.connect(master);
      var len = Math.floor(ctx.sampleRate * 0.6), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0), i;
      for (i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      noiseBuf = buf;
      return ctx;
    }
    function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
    function tone(f, t, dur, type, vol, f2, attack, bus) {
      var o = ctx.createOscillator(), g = ctx.createGain(), a = attack || 0.008;
      o.type = type || 'sine'; o.frequency.setValueAtTime(f, t);
      if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + a + dur);
      env(g, t, a, vol, dur);
      o.connect(g); g.connect(bus || master); o.start(t); o.stop(t + a + dur + 0.06);
    }
    function noise(t, dur, vol, f0, f1, q, type) {
      var s = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noiseBuf; s.loop = true;
      bp.type = type || 'bandpass'; bp.Q.value = q || 0.9;
      bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(f1, t + dur);
      env(g, t, 0.02, vol, dur);
      s.connect(bp); bp.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.1);
    }
    /* C 大调五声音阶（C D E G A）的短音，明亮不刺耳 */
    var K = {
      send: function (t) { noise(t, 0.22, 0.27, 700, 2600, 1.2); tone(1318.5, t + 0.02, 0.09, 'triangle', 0.28); tone(1760, t + 0.09, 0.14, 'triangle', 0.28); },
      coin: function (t) { tone(1568, t, 0.09, 'triangle', 0.33); tone(2093, t + 0.075, 0.22, 'triangle', 0.29); tone(4186, t + 0.075, 0.1, 'sine', 0.07); },
      like: function (t) { tone(880, t, 0.08, 'sine', 0.31, 1174.7); tone(1318.5, t + 0.08, 0.16, 'sine', 0.31); },
      fav: function (t) { [1046.5, 1318.5, 1568, 2093].forEach(function (f, i) { tone(f, t + i * 0.055, 0.14, 'triangle', 0.25); }); },
      follow: function (t) { tone(659.25, t, 0.1, 'triangle', 0.28, 880); tone(1568, t + 0.1, 0.2, 'triangle', 0.28); },
      post: function (t) { tone(880, t, 0.07, 'triangle', 0.28); tone(1174.7, t + 0.06, 0.07, 'triangle', 0.28); tone(1568, t + 0.12, 0.18, 'triangle', 0.31); },
      hold: function (t) { tone(392, t, 0.34, 'sine', 0.11, 659.25, 0.05); },
      charge: function (t) { [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568].forEach(function (f, i) { tone(f, t + i * 0.055, 0.16, 'triangle', 0.26); }); noise(t + 0.3, 0.3, 0.09, 3000, 8000, 0.7, 'highpass'); },
      sun: function (t) { tone(523.25, t, 0.3, 'sine', 0.18, 1568, 0.04); tone(1568, t + 0.3, 0.2, 'triangle', 0.18); },
      toggle: function (t) { tone(1046.5, t, 0.04, 'square', 0.07); tone(1568, t + 0.045, 0.12, 'triangle', 0.23); },
      open: function (t) { noise(t, 0.24, 0.16, 500, 1800, 0.8); tone(783.99, t + 0.1, 0.1, 'sine', 0.13, 1046.5); },
      tick: function (t) { tone(1900, t, 0.025, 'triangle', 0.13); },
      swipe: function (t) { noise(t, 0.26, 0.2, 2400, 500, 0.7); },
      flip: function (t) { noise(t, 0.3, 0.12, 900, 2600, 0.6); },
      zoom: function (t) { tone(392, t, 0.2, 'sine', 0.11, 784, 0.03); },
      soft: function (t) { tone(783.99, t, 0.18, 'sine', 0.1, 659.25, 0.03); },
      boing: function (t) { tone(330, t, 0.15, 'sine', 0.2, 660, 0.02); tone(660, t + 0.1, 0.1, 'sine', 0.11, 520); }
    };
    function play(kind) {
      if (muted) return;
      var c = ensure(); if (!c || !K[kind]) return;
      try { K[kind](c.currentTime + 0.005); } catch (e) {}
    }
    /* ---- 背景音乐：112 BPM，4/8 拍一小节，8 小节循环（C–Am–F–G ×2），木琴拨音 + 圆润低音 + 沙锤 ---- */
    function midi(m) { return 440 * Math.pow(2, (m - 69) / 12); }
    var CH = [48, 45, 41, 43, 48, 45, 41, 43];
    var MEL = [
      [[0, 76], [2, 79], [3, 81], [4, 79], [6, 76], [7, 74]],
      [[0, 72], [2, 74], [3, 76], [4, 79], [6, 76], [7, 74]],
      [[0, 72], [2, 74], [3, 76], [4, 74], [6, 72], [7, 69]],
      [[0, 74], [2, 76], [3, 79], [4, 81], [5, 79], [6, 76], [7, 74]],
      [[0, 72], [1, 76], [2, 79], [4, 81], [5, 79], [6, 76]],
      [[0, 76], [2, 74], [3, 72], [4, 69], [6, 72], [7, 74]],
      [[0, 76], [2, 79], [3, 81], [4, 79], [6, 76], [7, 74]],
      [[0, 74], [2, 76], [4, 79], [5, 76], [6, 74], [7, 72]]
    ];
    function marimba(f, t, vol) {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
      o.connect(g); g.connect(mbus); o.start(t); o.stop(t + 0.5);
      var o2 = ctx.createOscillator(), g2 = ctx.createGain();
      o2.type = 'sine'; o2.frequency.setValueAtTime(f * 4, t);
      g2.gain.setValueAtTime(0.0001, t); g2.gain.exponentialRampToValueAtTime(vol * 0.26, t + 0.004); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      o2.connect(g2); g2.connect(mbus); o2.start(t); o2.stop(t + 0.2);
    }
    function bass(f, t, dur, vol) {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(mbus); o.start(t); o.stop(t + dur + 0.06);
      var o2 = ctx.createOscillator(), g2 = ctx.createGain();
      o2.type = 'triangle'; o2.frequency.setValueAtTime(f, t);
      g2.gain.setValueAtTime(0.0001, t); g2.gain.exponentialRampToValueAtTime(vol * 0.35, t + 0.02); g2.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.7);
      o2.connect(g2); g2.connect(mbus); o2.start(t); o2.stop(t + dur + 0.06);
    }
    function shaker(t, vol) {
      var s = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noiseBuf; s.loop = true;
      hp.type = 'highpass'; hp.frequency.value = 5200;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
      s.connect(hp); hp.connect(g); g.connect(mbus); s.start(t); s.stop(t + 0.1);
    }
    function kick(t, vol) {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(52, t + 0.09);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
      o.connect(g); g.connect(mbus); o.start(t); o.stop(t + 0.2);
    }
    function musicStep(i, t) {
      var bar = Math.floor(i / 8) % 8, st = i % 8, s;
      for (s = 0; s < MEL[bar].length; s++) if (MEL[bar][s][0] === st) marimba(midi(MEL[bar][s][1]), t, 0.2);
      if (st === 0) { bass(midi(CH[bar]), t, STEP * 3.6, 0.17); kick(t, 0.13); }
      else if (st === 4) { bass(midi(CH[bar] + 7), t, STEP * 2.6, 0.12); kick(t, 0.07); }
      if (st % 2 === 1) shaker(t, 0.05);
      else if (st === 2 || st === 6) shaker(t, 0.022);
    }
    function sched() {
      if (!ctx || !mOn) return;
      var now = ctx.currentTime;
      if (mNext < now - 0.2) mNext = now + 0.05;
      while (mNext < now + 0.22) {
        try { musicStep(mStep, mNext); } catch (e) {}
        mStep = (mStep + 1) % 64; mNext += STEP;
      }
    }
    function musicStart() {
      if (mOn || muted) return;
      var c = ensure(); if (!c) return;
      mWanted = true; mOn = true; mNext = c.currentTime + 0.15;
      clearInterval(mTimer); mTimer = setInterval(sched, 45); sched();
    }
    function musicPause() { mOn = false; clearInterval(mTimer); mTimer = 0; }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) musicPause();
      else if (mWanted && !muted) musicStart();
    });
    function setMuted(m) {
      muted = !!m;
      try { localStorage.setItem('lf_h5_snd', m ? '0' : '1'); } catch (e) {}
      if (master && ctx) { try { master.gain.setTargetAtTime(m ? 0 : 1, ctx.currentTime, 0.02); } catch (e) {} }
      if (muted) musicPause(); else musicStart();
    }
    /* 第一次触点解锁 AudioContext（iOS 需要在手势里创建 / 恢复），同时开始背景音乐 */
    function unlock() {
      if (muted) return;
      var c = ensure(); if (!c) return;
      if (c.state === 'suspended') { try { c.resume(); } catch (e) {} }
      if (!mOn) musicStart();
    }
    return { play: play, setMuted: setMuted, isMuted: function () { return muted; }, unlock: unlock };
  })();
  function initSnd() {
    var b = $('#tbSnd'); if (!b) return;
    function paint() {
      var m = SND.isMuted();
      b.setAttribute('aria-pressed', m ? 'false' : 'true');
      b.setAttribute('aria-label', m ? '开启声音' : '关闭声音');
    }
    paint();
    b.addEventListener('click', function () {
      var m = !SND.isMuted();
      SND.setMuted(m); paint();
      if (!m) SND.play('toggle');
      toast(m ? '声音已关闭' : '声音已开启');
    });
    /* 第一次触点就解锁 AudioContext（iOS 需要手势里创建 / 恢复） */
    document.addEventListener('pointerdown', function () { SND.unlock(); }, true);
  }

  /* ---------------- 小人物：点一下换一个动作 ---------------- */
  function initClawd() {
    $$('.clawd-btn').forEach(function (btn) {
      var list = (btn.dataset.poses || 'reading').split(',');
      var i = 0;
      btn.addEventListener('click', function () {
        i = (i + 1) % list.length;
        var img = btn.querySelector('img');
        if (img) img.src = POSES[list[i]];
        SND.play('boing');
        btn.classList.remove('hop'); void btn.offsetWidth; btn.classList.add('hop');
      });
      btn.addEventListener('animationend', function () { btn.classList.remove('hop'); });
    });
  }

  /* ---------------- 出现与计数 ---------------- */
  function runCounts(el) {
    $$('.cnt', el).forEach(function (c) {
      if (c._done) return; c._done = true;
      var to = parseFloat(c.dataset.to), dec = +(c.dataset.dec || 0);
      if (RM) { c.textContent = fmt(to, dec); return; }
      var t0 = performance.now(), dur = 1100;
      (function tick(now) {
        var p = clamp((now - t0) / dur, 0, 1);
        c.textContent = fmt(to * easeOut(p), dec);
        if (p < 1) requestAnimationFrame(tick); else c.textContent = fmt(to, dec);
      })(t0);
    });
  }
  /* ---------------- 分页：舞台、翻页方式、每页底部的触发控件 ---------------- */
  var PAGES = [], curPage = 0, navBusy = false, fwd = [];
  var TR = {
    left: ['et-l', 'ef-r'], right: ['et-r', 'ef-l'], up: ['et-u', 'ef-u'], down: ['et-d', 'ef-d'],
    zoom: ['et-z', 'ef-z'], zoomback: ['et-zo', 'ef-zo'], fade: ['et-f', 'ef-f']
  };
  var TR_REV = { left: 'right', right: 'left', up: 'down', down: 'up', zoom: 'zoomback', zoomback: 'zoom', fade: 'fade' };
  var IC = {
    heart: '<svg viewBox="0 0 24 24" width="100%" height="100%"><path d="M12 20.6 C 4.6 15.4, 2.4 10.6, 5.7 7.2 C 8.2 4.8, 10.9 6.3, 12 8.6 C 13.1 6.3, 15.8 4.8, 18.3 7.2 C 21.6 10.6, 19.4 15.4, 12 20.6 Z" fill="currentColor"/></svg>',
    coin: '<svg viewBox="0 0 24 24" width="100%" height="100%"><circle cx="12" cy="12" r="9.6" fill="currentColor"/><rect x="8.7" y="8.7" width="6.6" height="6.6" rx="1.1" fill="#fff"/></svg>',
    star: '<svg viewBox="0 0 24 24" width="100%" height="100%"><path d="M12 2.8 L15.2 9.2 L22.2 10.2 L17.1 15.2 L18.3 22.2 L12 18.9 L5.7 22.2 L6.9 15.2 L1.8 10.2 L8.8 9.2 Z" fill="currentColor"/></svg>'
  };
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function toast(msg) {
    var el = $('#toast'); if (!el) return;
    el.textContent = msg; el.classList.add('on');
    clearTimeout(el._t); el._t = setTimeout(function () { el.classList.remove('on'); }, 1500);
  }
  function spawnDM(text, o) {
    o = o || {};
    var fx = $('#fx'); if (!fx) return;
    var el = document.createElement('span');
    el.className = 'fx-dm' + (o.cls ? ' ' + o.cls : '');
    el.textContent = text;
    var lanes = [0.17, 0.3, 0.43, 0.56, 0.68, 0.8];
    var lane = o.y != null ? o.y : lanes[Math.floor(Math.random() * lanes.length)];
    el.style.top = Math.round(fx.clientHeight * lane) + 'px';
    el.style.fontSize = (o.size || 24) + 'px';
    var dur = o.dur || (3.2 + Math.random() * 1.2);
    el.style.animationDuration = dur + 's';
    if (o.delay) el.style.animationDelay = o.delay + 's';
    fx.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, (dur + (o.delay || 0)) * 1000 + 200);
  }
  function spawnParticles(btn, cls, svg, n, spreadX) {
    var fx = $('#fx'); if (!fx) return;
    var r = btn.getBoundingClientRect(), fr = fx.getBoundingClientRect();
    var px = r.left - fr.left + r.width / 2, py = r.top - fr.top + r.height / 2;
    for (var i = 0; i < n; i++) (function (i) {
      var el = document.createElement('span'); el.className = cls; el.innerHTML = svg;
      var sz = cls === 'fx-coin' ? 22 : (12 + Math.round(Math.random() * 9));
      el.style.left = Math.round(px - sz / 2 + (Math.random() - 0.5) * (spreadX || 26)) + 'px';
      el.style.top = Math.round(py - sz / 2) + 'px';
      el.style.width = sz + 'px'; el.style.height = sz + 'px';
      el.style.setProperty('--dx', Math.round((Math.random() - 0.5) * 70) + 'px');
      el.style.setProperty('--dy', Math.round(-30 - Math.random() * 40) + 'px');
      el.style.setProperty('--rot', Math.round((Math.random() - 0.5) * 50) + 'deg');
      el.style.animationDelay = (i * 0.06) + 's';
      fx.appendChild(el);
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 1500 + i * 70);
    })(i);
  }

  function prepPage(pg) {
    $$('.rv, [data-draw]', pg).forEach(function (el) { el.classList.remove('in', 'draw'); });
    $$('.cnt', pg).forEach(function (c) { if (c._done) c.textContent = fmt(parseFloat(c.dataset.to), +(c.dataset.dec || 0)); });
  }
  function runPage(pg) {
    setTimeout(function () {
      if (PAGES[curPage] !== pg) return;
      $$('.rv, [data-draw]', pg).forEach(function (el) { el.classList.add('in', 'draw'); runCounts(el); });
      $$('[data-draw]', pg).forEach(function (el) { if (el._onDraw) el._onDraw(); });
      if (pg._onShow) pg._onShow();
      var d = $('.dock', pg); if (d && d._enter) d._enter();
    }, 140);
  }
  function updateBar() {
    var pg = PAGES[curPage], bar = $('#tbBar'); if (!pg || !bar) return;
    var h = pg.scrollHeight - pg.clientHeight;
    var f = h > 0 ? clamp(pg.scrollTop / h, 0, 1) : 0;
    bar.style.width = ((curPage + f) / PAGES.length * 100).toFixed(2) + '%';
  }
  function updateTop() {
    var pg = PAGES[curPage]; if (!pg) return;
    var no = $('#tbNo'), ti = $('#tbTitle'), cnt = $('#tbCount'), back = $('#tbBack');
    if (no) no.textContent = pg.dataset.no || '';
    if (ti) ti.textContent = pg.dataset.title || '';
    if (cnt) cnt.textContent = (pg.dataset.no || '') + ' / ' + (PAGES[PAGES.length - 1].dataset.no || '');
    if (back) back.hidden = curPage === 0;
    updateBar();
  }
  function go(i, mode, opt) {
    opt = opt || {};
    if (navBusy) return false;
    i = clamp(i, 0, PAGES.length - 1);
    if (i === curPage) return false;
    var from = PAGES[curPage], to = PAGES[i];
    var pair = TR[mode] || TR.fade;
    navBusy = true;
    SND.play((mode === 'left' || mode === 'right' || mode === 'up' || mode === 'down') ? 'flip' : (mode === 'zoom' || mode === 'zoomback') ? 'zoom' : 'soft');
    var d0 = from && $('.dock', from); if (d0 && d0._leave) d0._leave();
    if (from && from._onHide) from._onHide();
    PAGES.forEach(function (p) { if (p !== from && p !== to) p.className = 'page'; });
    prepPage(to);
    to.scrollTop = 0;
    to.className = 'page show ' + pair[1];
    void to.offsetWidth;
    requestAnimationFrame(function () { requestAnimationFrame(function () { to.classList.add('on'); }); });
    if (from) from.className = 'page show ' + pair[0];
    setTimeout(function () { if (from && from !== PAGES[curPage]) from.className = 'page'; }, 640);
    if (i > curPage) fwd[i] = mode || 'fade';
    curPage = i;
    updateTop();
    runPage(to);
    setTimeout(function () { navBusy = false; }, opt.fast ? 460 : 600);
    return true;
  }
  function back() {
    if (curPage <= 0 || navBusy) return;
    go(curPage - 1, TR_REV[fwd[curPage]] || 'fade');
  }

  /* ---- 00/13 发弹幕 ---- */
  function dockDM() {
    $$('.dock[data-dock="dm"]').forEach(function (dock) {
      var form = $('.dmbar', dock), inp = $('.dm-in', dock), len = $('.dm-len', dock), lenB = $('b', len);
      var def = inp.value;
      function upd() { var n = inp.value.length; lenB.textContent = n; len.classList.toggle('full', n >= 30); }
      inp.addEventListener('input', upd); upd();
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (navBusy) return;
        var txt = inp.value.trim();
        if (!txt) { form.classList.remove('nope'); void form.offsetWidth; form.classList.add('nope'); inp.focus(); toast('先写一句弹幕'); return; }
        SND.play('send');
        spawnDM(txt, { y: 0.42, dur: 2.6, size: 26 });
        toast('弹幕已发送');
        inp.blur();
        var tgt = curPage + 1;
        setTimeout(function () { go(tgt, 'left'); }, 280);
      });
      dock._enter = function () { inp.value = def; upd(); };
    });
  }
  /* ---- 01 投币 ---- */
  function dockCoin() {
    $$('.dock[data-dock="coin"]').forEach(function (dock) {
      var btn = $('.pill-act', dock), lbl = $('span', btn);
      dock._enter = function () { btn.classList.remove('on'); lbl.textContent = '投币'; };
      btn.addEventListener('click', function () {
        if (btn.classList.contains('on') || navBusy) return;
        btn.classList.add('on'); lbl.textContent = '已投 1 枚';
        SND.play('coin');
        spawnParticles(btn, 'fx-coin', IC.coin, 1, 4);
        toast('投币成功');
        var tgt = curPage + 1;
        setTimeout(function () { go(tgt, 'zoom'); }, 640);
      });
    });
  }
  /* ---- 04 点赞（主角视频真实点赞数 1,786） ---- */
  function dockLike() {
    $$('.dock[data-dock="like"]').forEach(function (dock) {
      var btn = $('.pill-act', dock), num = $('.pill-n', btn), n0 = num.textContent;
      dock._enter = function () { btn.classList.remove('on'); num.textContent = n0; };
      btn.addEventListener('click', function () {
        if (btn.classList.contains('on') || navBusy) return;
        btn.classList.add('on'); num.textContent = fmt(1787, 0);
        SND.play('like');
        num.classList.remove('bump'); void num.offsetWidth; num.classList.add('bump');
        spawnParticles(btn, 'fx-heart', IC.heart, 6, 40);
        toast('点赞成功');
        var tgt = curPage + 1;
        setTimeout(function () { go(tgt, 'fade'); }, 700);
      });
    });
  }
  /* ---- 06 收藏 ---- */
  function dockFav() {
    $$('.dock[data-dock="fav"]').forEach(function (dock) {
      var btn = $('.pill-act', dock), lbl = $('span', btn);
      dock._enter = function () { btn.classList.remove('on'); lbl.textContent = '收藏'; };
      btn.addEventListener('click', function () {
        if (btn.classList.contains('on') || navBusy) return;
        btn.classList.add('on'); lbl.textContent = '已收藏';
        SND.play('fav');
        spawnParticles(btn, 'fx-star', IC.star, 5, 36);
        toast('已收藏');
        var tgt = curPage + 1;
        setTimeout(function () { go(tgt, 'zoom'); }, 660);
      });
    });
  }
  /* ---- 03 关注 ---- */
  function dockFollow() {
    $$('.dock[data-dock="follow"]').forEach(function (dock) {
      var btn = $('.upbtn', dock);
      dock._enter = function () { btn.classList.remove('on'); btn.textContent = '＋ 关注'; btn.setAttribute('aria-pressed', 'false'); };
      btn.addEventListener('click', function () {
        if (btn.classList.contains('on') || navBusy) return;
        btn.classList.add('on'); btn.textContent = '已关注'; btn.setAttribute('aria-pressed', 'true');
        SND.play('follow');
        spawnParticles(btn, 'fx-heart', IC.heart, 3, 18);
        toast('已关注');
        var tgt = curPage + 1;
        setTimeout(function () { go(tgt, 'zoom'); }, 640);
      });
    });
  }
  /* ---- 05 评论区（30 条真实弹幕） ---- */
  function initSheet() {
    var sheet = $('#cmtSheet'), list = $('#cmtList'), openBtn = $('#cmtOpen'), goBtn = $('#cmtGo');
    if (!sheet) return;
    var tints = ['#E3F0F8', '#FFE9DA', '#EAF4FA', '#F3EFE5', '#FFEEE3'];
    list.innerHTML = (D.danmaku || []).map(function (d, i) {
      return '<div class="cmt-i"><span class="cmt-av" style="--c:' + tints[i % tints.length] + '">' + esc(d.t.charAt(0)) + '</span>' +
        '<div class="cmt-b"><div class="cmt-t">第 ' + d.h.toFixed(1) + ' 小时 · 主角视频弹幕</div><div class="cmt-x">' + esc(d.t) + '</div></div></div>';
    }).join('');
    function openSheet() { SND.play('open'); sheet.classList.add('on'); sheet.setAttribute('aria-hidden', 'false'); list.scrollTop = 0; }
    function closeSheet() { sheet.classList.remove('on'); sheet.setAttribute('aria-hidden', 'true'); }
    sheet._close = closeSheet;
    if (openBtn) openBtn.addEventListener('click', openSheet);
    $$('[data-close]', sheet).forEach(function (el) { el.addEventListener('click', closeSheet); });
    goBtn.addEventListener('click', function () {
      closeSheet();
      var tgt = curPage + 1;
      setTimeout(function () { go(tgt, 'up'); }, 260);
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && sheet.classList.contains('on')) closeSheet(); });
  }
  /* ---- 07 左滑翻页 ---- */
  function dockSlide() {
    $$('.dock[data-dock="slide"]').forEach(function (dock) {
      var tab = $('.nexttab', dock), sx = 0, dx = 0, drag = false, moved = false;
      tab.addEventListener('pointerdown', function (e) {
        if (navBusy) return;
        drag = true; moved = false; sx = e.clientX; dx = 0; tab.classList.add('drag');
        try { tab.setPointerCapture(e.pointerId); } catch (err) {}
      });
      tab.addEventListener('pointermove', function (e) {
        if (!drag) return;
        dx = Math.min(0, Math.max(-170, e.clientX - sx));
        if (dx < -6) moved = true;
        tab.style.transform = 'translateX(' + (dx * 0.55).toFixed(1) + 'px)';
      });
      function end(e, cancel) {
        if (!drag) return; drag = false; tab.classList.remove('drag');
        try { tab.releasePointerCapture(e.pointerId); } catch (err) {}
        tab.style.transform = '';
        if (cancel) return;
        var commit = moved ? dx < -56 : true;      // 点按 = 直接翻
        if (commit) { SND.play('swipe'); var tgt = curPage + 1; setTimeout(function () { go(tgt, 'left'); }, 60); }
      }
      tab.addEventListener('pointerup', function (e) { end(e, false); });
      tab.addEventListener('pointercancel', function (e) { end(e, true); });
      tab.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(curPage + 1, 'left'); } });
    });
  }
  /* ---- 08 弹幕开关：打开后真实弹幕飞过 ---- */
  function dockDmsw() {
    $$('.dock[data-dock="dmsw"]').forEach(function (dock) {
      var sw = $('.dmsw', dock), gone = false;
      dock._enter = function () { sw.setAttribute('aria-checked', 'false'); gone = false; };
      sw.addEventListener('click', function () {
        if (gone || navBusy) return; gone = true;
        sw.setAttribute('aria-checked', 'true');
        SND.play('toggle');
        toast('弹幕已开启');
        var dm = D.danmaku || [];
        var idx = [0, 14, 3, 15, 21, 10, 23, 28];
        var lanes = [0.13, 0.25, 0.37, 0.49, 0.61, 0.73, 0.31, 0.55];
        var cls = ['', 'c2', 'c3', ''];
        idx.forEach(function (k, i) {
          if (!dm[k]) return;
          setTimeout(function () { spawnDM(dm[k].t, { y: lanes[i], dur: 2.4 + (i % 3) * 0.35, cls: cls[i % 3], size: 21 + (i % 3) * 2 }); }, i * 140);
        });
        var tgt = curPage + 1;
        setTimeout(function () { go(tgt, 'left'); }, 1250);
      });
    });
  }
  /* ---- 09 写评论并发布 ---- */
  function dockPost() {
    $$('.dock[data-dock="post"]').forEach(function (dock) {
      var form = $('.cbar', dock), inp = $('.c-in', dock);
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (navBusy) return;
        var txt = inp.value.trim();
        if (!txt) { form.classList.remove('nope'); void form.offsetWidth; form.classList.add('nope'); inp.focus(); toast('先写一句评论'); return; }
        var fx = $('#fx'), card = document.createElement('div');
        card.className = 'fx-cmt'; card.textContent = '你：' + txt;
        fx.appendChild(card);
        setTimeout(function () { if (card.parentNode) card.parentNode.removeChild(card); }, 1300);
        SND.play('post');
        toast('评论已发布');
        inp.blur();
        var tgt = curPage + 1;
        setTimeout(function () { go(tgt, 'up'); }, 560);
      });
    });
  }
  /* ---- 10 长按 1 秒充电 ---- */
  function dockHold() {
    $$('.dock[data-dock="hold"]').forEach(function (dock) {
      var btn = $('.hold-btn', dock), lb = $('#holdLb', dock), timer = 0, done = false;
      var def = lb.textContent;
      function reset() { clearTimeout(timer); timer = 0; done = false; btn.classList.remove('holding', 'done'); lb.textContent = def; lb.classList.remove('ok'); }
      function start() {
        if (done || navBusy || timer) return;
        btn.classList.add('holding'); lb.textContent = '按住别松手…';
        SND.play('hold');
        timer = setTimeout(function () {
          done = true; timer = 0; btn.classList.remove('holding'); btn.classList.add('done');
          lb.textContent = '充电成功'; lb.classList.add('ok');
          SND.play('charge');
          spawnParticles(btn, 'fx-star', IC.star, 5, 44);
          toast('充电成功');
          var tgt = curPage + 1;
          setTimeout(function () { go(tgt, 'zoom'); }, 560);
        }, 1000);
      }
      function cancel() { if (done) return; clearTimeout(timer); timer = 0; btn.classList.remove('holding'); if (lb.textContent === '按住别松手…') lb.textContent = def; }
      btn.addEventListener('pointerdown', function (e) { e.preventDefault(); start(); });
      btn.addEventListener('pointerup', cancel);
      btn.addEventListener('pointercancel', cancel);
      btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      btn.addEventListener('keydown', function (e) { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); start(); } });
      btn.addEventListener('keyup', cancel);
      dock._enter = reset; dock._leave = cancel;
    });
  }
  /* ---- 12 拖进度条到最后一小时 ---- */
  function dockScrub() {
    $$('.dock[data-dock="scrub"]').forEach(function (dock) {
      var root = $('.scrub', dock), track = $('.sc-track', root), fill = $('#scFill', root), knob = $('#scKnob', root), curEl = $('#scCur', root);
      var v = 0, drag = false, done = false, lastHr = -1;
      function apply(val) {
        v = clamp(val, 0, 100);
        var w = track.clientWidth;
        fill.style.width = (v / 100 * w).toFixed(1) + 'px';
        knob.style.left = (v / 100 * w).toFixed(1) + 'px';
        var hr = Math.round(v / 100 * 168);
        if (hr !== lastHr) { if (lastHr >= 0) SND.play('tick'); lastHr = hr; }
        curEl.textContent = '第 ' + hr + ' 小时';
        root.setAttribute('aria-valuenow', hr);
        root.setAttribute('aria-valuetext', '第 ' + hr + ' 小时');
        root.classList.toggle('full', v >= 99);
      }
      function fromX(x) { var r = track.getBoundingClientRect(); return (x - r.left) / r.width * 100; }
      function finish() {
        if (done) return; done = true; drag = false; apply(100);
        toast('进度条走完了');
        var tgt = curPage + 1;
        setTimeout(function () { go(tgt, 'left'); }, 440);
      }
      root.addEventListener('pointerdown', function (e) {
        if (navBusy || done) return;
        drag = true; try { root.setPointerCapture(e.pointerId); } catch (err) {}
        apply(fromX(e.clientX));
      });
      root.addEventListener('pointermove', function (e) { if (drag) apply(fromX(e.clientX)); });
      function up(e) {
        if (!drag) return; drag = false;
        try { root.releasePointerCapture(e.pointerId); } catch (err) {}
        if (v >= 96) finish(); else apply(v);
      }
      root.addEventListener('pointerup', up);
      root.addEventListener('pointercancel', function () { drag = false; });
      root.addEventListener('keydown', function (e) {
        if (done) return;
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { apply(v + 4); e.preventDefault(); if (v >= 96) finish(); }
        else if (e.key === 'End') { finish(); e.preventDefault(); }
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { apply(v - 4); e.preventDefault(); }
      });
      dock._enter = function () { done = false; drag = false; lastHr = -1; root.classList.remove('full'); apply(0); };
    });
  }
  /* ---- 02 拖太阳拨时间（天色取 video-lifespan 的 SKY_KEYS，发布时刻 01:00） ---- */
  var SKY = [[0, '#1B2740'], [4.7, '#1B2740'], [5.5, '#6E678F'], [6.2, '#F2B48F'], [7.2, '#BFE3F1'], [9, '#CFEBF5'], [15.6, '#CFEBF5'], [17.1, '#F7C08F'], [18.1, '#E0785E'], [19.1, '#3A4468'], [20.2, '#1B2740'], [24, '#1B2740']];
  function hex2rgb(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
  function mixHex(a, b, t) { var A = hex2rgb(a), B = hex2rgb(b); return 'rgb(' + Math.round(A[0] + (B[0] - A[0]) * t) + ',' + Math.round(A[1] + (B[1] - A[1]) * t) + ',' + Math.round(A[2] + (B[2] - A[2]) * t) + ')'; }
  function skyColor(h) {
    for (var i = 1; i < SKY.length; i++) if (h <= SKY[i][0]) { var a = SKY[i - 1], b = SKY[i]; return mixHex(a[1], b[1], (h - a[0]) / (b[0] - a[0])); }
    return SKY[SKY.length - 1][1];
  }
  function dayF(h) { return h <= 5.3 ? 0 : h < 7.2 ? (h - 5.3) / 1.9 : h <= 16.6 ? 1 : h < 19.1 ? (19.1 - h) / 2.5 : 0; }
  function dockSun() {
    $$('.dock[data-dock="sun"]').forEach(function (dock) {
      var win = $('#sunWin', dock), svg = $('#sunSvg', dock), sky = $('#sunSky', dock), stars = $('#sunStars', dock), hills = $('#sunHills', dock),
        knob = $('#sunKnob', dock), rays = $('#sunRays', dock), clock = $('#sunClock', dock), hint = $('#sunHint', dock);
      if (!win) return;
      var knobC = knob.querySelector('circle'), tl = $('#cTl');
      var st = '', i;
      for (i = 0; i < 26; i++) st += '<circle cx="' + ((i * 89 + 23) % 340 + 5) + '" cy="' + ((i * 37 + 11) % 46 + 5) + '" r="' + (i % 4 === 0 ? 1.3 : 0.9) + '" fill="#FFF3D1" opacity="' + (0.45 + (i % 3) * 0.2) + '"/>';
      stars.innerHTML = st;
      var tv = 0, drag = false, finished = false, syncing = false, lastStop = -1;
      var STOPS = D.tl.stops;
      function nearest(t) { var b = 0; for (var k = 1; k < STOPS.length; k++) if (Math.abs(STOPS[k].t - t) < Math.abs(STOPS[b].t - t)) b = k; return b; }
      function setT(t, fromChart) {
        t = clamp(t, 0, 168); tv = t;
        knob.setAttribute('transform', 'translate(' + (26 + t / 168 * 298).toFixed(1) + ',54)');
        var hh = (1 + t) % 24;
        sky.setAttribute('fill', skyColor(hh));
        var d = dayF(hh);
        hills.setAttribute('fill', mixHex('#22314A', '#C9E2EA', d));
        stars.setAttribute('opacity', ((1 - d) * 0.95).toFixed(2));
        var isDay = hh >= 5.5 && hh < 18.55;
        knobC.setAttribute('fill', isDay ? '#FEEAA1' : '#FFF3D1');
        rays.setAttribute('display', isDay ? 'inline' : 'none');
        var minsTot = Math.round(t * 60) + 60;
        var dIdx = Math.floor(minsTot / 1440), rem = minsTot - dIdx * 1440;
        clock.textContent = '第 ' + Math.round(t) + ' 小时 · 12 月 ' + (6 + dIdx) + ' 日 ' + pad2(Math.floor(rem / 60) % 24) + ':' + pad2(rem % 60);
        var ok = t >= 150;
        hint.classList.toggle('ok', ok);
        hint.textContent = ok ? '松手，进下一节' : (t > 0.5 ? '拖到最右边' : '按住太阳往右拖');
        win.setAttribute('aria-valuenow', Math.round(t));
        win.setAttribute('aria-valuetext', '第 ' + Math.round(t) + ' 小时');
        var bi = nearest(t);
        if (bi !== lastStop) { if (lastStop >= 0) SND.play('tick'); lastStop = bi; }
        if (!fromChart && tl && tl._set) { syncing = true; tl._set(bi); syncing = false; }
      }
      function move(x) { var r = win.getBoundingClientRect(); setT(clamp((x - r.left) / r.width, 0, 1) * 168); }
      function complete() {
        if (finished) return; finished = true; drag = false; win.classList.remove('drag');
        setT(168); SND.play('sun'); toast('时间拨到了第 168 小时');
        var tgt = curPage + 1;
        setTimeout(function () { go(tgt, 'fade'); }, 560);
      }
      win.addEventListener('pointerdown', function (e) {
        if (navBusy || finished) return;
        drag = true; win.classList.add('drag');
        try { win.setPointerCapture(e.pointerId); } catch (err) {}
        move(e.clientX);
      });
      win.addEventListener('pointermove', function (e) { if (drag) move(e.clientX); });
      function up(e) {
        if (!drag) return; drag = false; win.classList.remove('drag');
        try { win.releasePointerCapture(e.pointerId); } catch (err) {}
        if (tv >= 150) complete();
        else { var b = nearest(tv); setT(STOPS[b].t); }
      }
      win.addEventListener('pointerup', up);
      win.addEventListener('pointercancel', function () { drag = false; win.classList.remove('drag'); setT(STOPS[nearest(tv)].t); });
      win.addEventListener('keydown', function (e) {
        if (finished) return;
        if (e.key === 'ArrowRight') { var b = nearest(tv) + 1; if (tv !== STOPS[b - 1].t) b = b - 1; if (b >= STOPS.length - 1) complete(); else setT(STOPS[b].t); e.preventDefault(); }
        else if (e.key === 'ArrowLeft') { var a = nearest(tv); if (STOPS[a].t >= tv && a > 0) a--; setT(STOPS[a].t); e.preventDefault(); }
        else if (e.key === 'End') { complete(); e.preventDefault(); }
      });
      dock._enter = function () {
        finished = false; drag = false; win.classList.remove('drag'); lastStop = -1;
        setT(0, true);
        if (tl) tl._onSet = function (t) { if (!drag && !syncing) setT(t, true); };
        if (tl && tl._set) { syncing = true; tl._set(0); syncing = false; }
      };
      dock._leave = function () { if (tl) tl._onSet = null; };
    });
  }
  /* ---- 11 上滑 ---- */
  function dockUp() {
    $$('.dock[data-dock="up"]').forEach(function (dock) {
      var bar = $('#upBar i', dock), sy = 0, dy = 0, drag = false, moved = false;
      dock.addEventListener('pointerdown', function (e) {
        if (navBusy) return;
        drag = true; moved = false; sy = e.clientY; dy = 0; dock.classList.add('drag');
        try { dock.setPointerCapture(e.pointerId); } catch (err) {}
      });
      dock.addEventListener('pointermove', function (e) {
        if (!drag) return;
        dy = Math.min(0, e.clientY - sy);
        if (dy < -6) moved = true;
        var k = clamp(-dy / 70, 0, 1);
        bar.style.transform = 'translateY(' + (-dy * 0.45).toFixed(1) + 'px) scaleX(' + (1 + k * 0.5).toFixed(2) + ')';
      });
      function end(e, cancel) {
        if (!drag) return; drag = false; dock.classList.remove('drag');
        try { dock.releasePointerCapture(e.pointerId); } catch (err) {}
        bar.style.transform = '';
        var commit = !cancel && (moved ? dy < -34 : true);
        if (commit) { SND.play('swipe'); var tgt = curPage + 1; setTimeout(function () { go(tgt, 'up'); }, 50); }
      }
      dock.addEventListener('pointerup', function (e) { end(e, false); });
      dock.addEventListener('pointercancel', function (e) { end(e, true); });
    });
  }
  /* ---- 尾页：再看一遍 ---- */
  function initReplay() {
    var b = $('#replayBtn'); if (!b) return;
    b.addEventListener('click', function () { fwd = []; var sh = $('#cmtSheet'); if (sh && sh._close) sh._close(); go(0, 'fade', { fast: true }); });
  }
  function initDeck() {
    PAGES = $$('.page');
    curPage = 0;
    /* 每一页最下面都带署名（尾页已有大号署名，不重复） */
    PAGES.forEach(function (pg) {
      if (pg.dataset.k === 'end') return;
      var pgi = $('.pgi', pg); if (!pgi) return;
      var s = document.createElement('div');
      s.className = 'sign-sm rv';
      s.innerHTML = '<span>xyc <b>design</b></span>';
      pgi.appendChild(s);
    });
    PAGES.forEach(function (pg) {
      pg.addEventListener('scroll', function () { if (PAGES[curPage] === pg) updateBar(); }, { passive: true });
    });
    var bk = $('#tbBack'); if (bk) bk.addEventListener('click', back);
    initSnd();
    dockDM(); dockCoin(); dockLike(); dockFav(); dockFollow(); initSheet(); dockSlide(); dockDmsw(); dockPost(); dockHold(); dockScrub(); dockSun(); dockUp(); initReplay();
    window.addEventListener('resize', function () { updateBar(); });
    updateTop();
    runPage(PAGES[0]);
  }

  /* ---------------- 01 半衰期分布（可拖动） ---------------- */
  function chartHL() {
    var root = $('#cHl'); if (!root) return;
    var V = D.hl.vals, N = V.length, W = 320, H = 200, x0 = 10, x1 = 310, yt = 16, yb = 150;
    function X(h) { return x0 + h / 168 * (x1 - x0); }
    var edges = [0], h;
    for (h = 1; h <= 24; h++) edges.push(h);
    for (h = 26; h <= 48; h += 2) edges.push(h);
    for (h = 52; h <= 96; h += 4) edges.push(h);
    for (h = 102; h <= 168; h += 6) edges.push(h);
    var nb = edges.length - 1, cnt = [], cen = [], i, j;
    for (i = 0; i < nb; i++) { cnt.push(0); cen.push((edges[i] + edges[i + 1]) / 2); }
    for (i = 0; i < N; i++) { var v = V[i], bi = nb - 1; for (j = 1; j <= nb; j++) { if (v <= edges[j]) { bi = j - 1; break; } } cnt[bi]++; }
    var mx = Math.max.apply(null, cnt), bars = '';
    for (i = 0; i < nb; i++) {
      var a = X(edges[i]) + 0.5, b = X(edges[i + 1]) - 0.5, bw = Math.max(1.2, b - a), bh = cnt[i] / mx * (yb - yt);
      bars += '<rect class="vbar" data-i="' + i + '" x="' + a.toFixed(1) + '" y="' + (yb - bh).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + bh.toFixed(1) + '" fill="' + BLUE3 + '" style="transform-origin:' + a.toFixed(1) + 'px ' + yb + 'px;--d:' + (i * 12) + 'ms"/>';
    }
    var ticks = '';
    [0, 13, 24, 48, 96, 168].forEach(function (t) {
      var xx = X(t).toFixed(1), hot = t === 13;
      ticks += '<line x1="' + xx + '" y1="' + yb + '" x2="' + xx + '" y2="' + (yb + 4) + '" stroke="' + (hot ? ORANGE : FAINT) + '" stroke-width="1"/>' + tx(xx, yb + 17, t, { size: 9, anchor: 'middle', fill: hot ? ORANGE : MUTED, weight: hot ? 700 : 400 });
    });
    root.innerHTML = '<div class="hl-read"><div class="hl-main"><b id="hlH">13</b><span>小时</span><i>→</i><b class="hl-pct" id="hlP">50%</b></div><div class="hl-sub" id="hlSub"></div></div>' +
      '<svg viewBox="0 0 ' + W + ' ' + H + '" role="slider" tabindex="0" aria-label="半衰期分布：拖动查看在某个小时之前走完一半的视频占比" aria-valuemin="0" aria-valuemax="168" aria-valuenow="13" style="touch-action:pan-y">' +
      '<line x1="' + x0 + '" y1="' + yb + '" x2="' + x1 + '" y2="' + yb + '" stroke="' + INK + '" stroke-width="1"/>' + bars + ticks +
      '<line id="hlLine" x1="' + X(13) + '" y1="' + (yt - 2) + '" x2="' + X(13) + '" y2="' + yb + '" stroke="' + ORANGE + '" stroke-width="1.5" stroke-dasharray="4 4"/>' +
      '<circle id="hlKnob" class="pop" cx="' + X(13) + '" cy="' + (yt - 2) + '" r="6" fill="' + ORANGE + '" stroke="#fff" stroke-width="2.5"/></svg>' +
      '<div class="drag-hint">拖动或点按图表 →</div>';
    var svgEl = $('svg', root), line = $('#hlLine', root), knob = $('#hlKnob', root), hH = $('#hlH', root), hP = $('#hlP', root), hSub = $('#hlSub', root), rects = $$('.vbar', root);
    var sel = 13;
    function upper(hv) { var lo = 0, hi = N; while (lo < hi) { var m = (lo + hi) >> 1; if (V[m] <= hv) lo = m + 1; else hi = m; } return lo; }
    function set(hv) {
      hv = clamp(Math.round(hv), 0, 168); sel = hv;
      var xx = X(hv); line.setAttribute('x1', xx); line.setAttribute('x2', xx); knob.setAttribute('cx', xx);
      var c = upper(hv), share = c / N;
      var p = hv === 13 ? '50%' : (share >= 0.9995 ? '100%' : (share * 100).toFixed(1) + '%');
      hH.textContent = hv; hP.textContent = p;
      hSub.textContent = '929 条里 ' + c + ' 条已经走完一半（累计播放走到自己 7 天总量的一半）';
      rects.forEach(function (r) { r.setAttribute('fill', cen[+r.dataset.i] <= hv ? BLUE : BLUE3); });
      svgEl.setAttribute('aria-valuenow', hv); svgEl.setAttribute('aria-valuetext', hv + ' 小时，' + p + ' 的视频已经走完一半');
    }
    set(13);
    scrub(svgEl, function (px) { set((px - x0) / (x1 - x0) * 168); });
    svgEl.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { set(sel - 1); e.preventDefault(); }
      else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { set(sel + 1); e.preventDefault(); }
    });
  }

  /* ---------------- 02 时间线（十一个时点） ---------------- */
  function chartTL() {
    var root = $('#cTl'); if (!root) return;
    var S = D.tl.stops, n = S.length, W = 320, H = 176, x0 = 26, x1 = 306, yt = 24, yb = 116;
    function X(i) { return x0 + i * (x1 - x0) / (n - 1); }
    function Y(v) { return yb - v / 100 * (yb - yt); }
    var grid = '', ticks = '', dots = '', i;
    [0, 25, 50, 75, 100].forEach(function (v) {
      grid += '<line x1="' + (x0 - 2) + '" y1="' + Y(v).toFixed(1) + '" x2="' + (x1 + 2) + '" y2="' + Y(v).toFixed(1) + '" stroke="' + GRID + '" stroke-width=".8"/>' + tx(x0 - 5, Y(v) + 3.2, v + '%', { size: 8, anchor: 'end', fill: FAINT });
    });
    var d = 'M' + S.map(function (s, k) { return X(k).toFixed(1) + ',' + Y(s.view).toFixed(1); }).join(' L');
    for (i = 0; i < n; i++) {
      var hot = S[i].t === 13;
      ticks += '<line x1="' + X(i).toFixed(1) + '" y1="' + yb + '" x2="' + X(i).toFixed(1) + '" y2="' + (yb + 4) + '" stroke="' + (hot ? ORANGE : '#B9B4A9') + '" stroke-width="1"/>' + tx(X(i), yb + 17, S[i].t, { size: 9, anchor: 'middle', fill: hot ? ORANGE : (S[i].t === 24 ? INK : MUTED), weight: hot || S[i].t === 24 ? 700 : 400 });
      dots += '<circle class="pop" style="--d:' + (300 + i * 60) + 'ms" cx="' + X(i).toFixed(1) + '" cy="' + Y(S[i].view).toFixed(1) + '" r="3.2" fill="#fff" stroke="' + BLUE + '" stroke-width="1.8"/>';
    }
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="slider" tabindex="0" aria-label="时间线：中位累计播放曲线，点按或拖动查看各时点" aria-valuemin="0" aria-valuemax="' + (n - 1) + '" aria-valuenow="6" style="touch-action:pan-y">' + grid +
      '<path d="' + d + ' L' + X(n - 1).toFixed(1) + ',' + yb + ' L' + x0 + ',' + yb + ' Z" fill="' + BLUE3 + '" opacity=".3" class="fade" style="--d:.5s"/>' +
      '<path class="ln" pathLength="1" d="' + d + '" fill="none" stroke="' + BLUE + '" stroke-width="2.2" stroke-linejoin="round"/>' +
      '<line x1="' + x0 + '" y1="' + yb + '" x2="' + x1 + '" y2="' + yb + '" stroke="' + INK + '" stroke-width="1"/>' + ticks + dots +
      '<line id="tlGuide" y1="' + (yt - 4) + '" y2="' + yb + '" stroke="' + ORANGE + '" stroke-width="1.2" stroke-dasharray="3 3"/>' +
      '<circle id="tlDot" r="5.5" fill="' + ORANGE + '" stroke="#fff" stroke-width="2"/></svg>';
    root.innerHTML = svg + '<div class="tl-read"><div class="tl-r1"><b id="tlH"></b><span class="tl-tag" id="tlTag"></span></div><div class="tl-grid" id="tlGrid"></div><p class="tl-note" id="tlNote"></p></div>';
    var svgEl = $('svg', root), guide = $('#tlGuide', root), dot = $('#tlDot', root), hEl = $('#tlH', root), tagEl = $('#tlTag', root), gridEl = $('#tlGrid', root), noteEl = $('#tlNote', root);
    var sel = 6;
    function set(i) {
      i = clamp(Math.round(i), 0, n - 1); sel = i;
      var s = S[i], xx = X(i), yy = Y(s.view);
      guide.setAttribute('x1', xx); guide.setAttribute('x2', xx); dot.setAttribute('cx', xx); dot.setAttribute('cy', yy);
      hEl.textContent = '第 ' + s.t + ' 小时';
      tagEl.textContent = s.tag || ''; tagEl.className = 'tl-tag' + (s.t === 13 ? ' hot' : '');
      var cells = [];
      if (s.view != null) cells.push([s.view, s.t === 13 ? '中位半衰期时的累计播放' : '中位累计播放']);
      if (s.dm != null) cells.push([s.dm, '中位累计弹幕']);
      if (s.zero != null) cells.push([s.zero, '零播放']);
      if (s.ge != null) cells.push([s.ge, '播放 ≥1,000']);
      gridEl.style.gridTemplateColumns = 'repeat(' + cells.length + ',1fr)';
      gridEl.innerHTML = cells.map(function (c) { return '<div><b>' + c[0].toFixed(1) + '<em>%</em></b><span>' + c[1] + '</span></div>'; }).join('');
      noteEl.textContent = s.note; noteEl.className = 'tl-note' + (s.t === 13 ? ' hot' : '');
      svgEl.setAttribute('aria-valuenow', i); svgEl.setAttribute('aria-valuetext', '第 ' + s.t + ' 小时，中位累计播放 ' + s.view + '%');
      if (root._onSet) root._onSet(s.t);
    }
    root._set = set;
    set(6);
    scrub(svgEl, function (px) { set((px - x0) / (x1 - x0) * (n - 1)); });
    svgEl.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { set(sel - 1); e.preventDefault(); }
      else if (e.key === 'ArrowRight') { set(sel + 1); e.preventDefault(); }
    });
  }

  /* ---------------- 03 主角视频（点按看时点） ---------------- */
  function chartHero() {
    var root = $('#cHero'); if (!root) return;
    var H0 = D.hero, hrs = H0.h, n = hrs.length, W = 320, H = 196, x0 = 34, x1 = 302, yt = 22, yb = 148;
    function X(i) { return x0 + i * (x1 - x0) / (n - 1); }
    function Y(v) { return yb - v / 100 * (yb - yt); }
    var grid = '', ticks = '', dots = '', i;
    [0, 25, 50, 75, 100].forEach(function (v) {
      grid += '<line x1="' + x0 + '" y1="' + Y(v).toFixed(1) + '" x2="' + x1 + '" y2="' + Y(v).toFixed(1) + '" stroke="' + GRID + '" stroke-width=".8"/>' + tx(x0 - 6, Y(v) + 3.2, v + '%', { size: 9, anchor: 'end', fill: FAINT });
    });
    for (i = 0; i < n; i++) {
      ticks += '<line x1="' + X(i).toFixed(1) + '" y1="' + yb + '" x2="' + X(i).toFixed(1) + '" y2="' + (yb + 4) + '" stroke="#B9B4A9" stroke-width="1"/>' + tx(X(i), yb + 17, i === 0 ? '0' : hrs[i] + 'h', { size: 8.5, anchor: 'middle', fill: i === 6 ? INK : MUTED, weight: i === 6 ? 700 : 400 });
    }
    var pv = 'M' + H0.vp.map(function (v, k) { return X(k).toFixed(1) + ',' + Y(v).toFixed(1); }).join(' L');
    var pd = 'M' + H0.dp.map(function (v, k) { return X(k).toFixed(1) + ',' + Y(v).toFixed(1); }).join(' L');
    for (i = 0; i < n; i++) {
      dots += '<circle class="pop" style="--d:' + (380 + i * 55) + 'ms" cx="' + X(i).toFixed(1) + '" cy="' + Y(H0.vp[i]).toFixed(1) + '" r="2.8" fill="#fff" stroke="' + BLUE + '" stroke-width="1.7"/>';
      dots += '<circle class="pop" style="--d:' + (440 + i * 55) + 'ms" cx="' + X(i).toFixed(1) + '" cy="' + Y(H0.dp[i]).toFixed(1) + '" r="2.8" fill="#fff" stroke="' + ORANGE + '" stroke-width="1.7"/>';
    }
    root.innerHTML = '<div class="lg-row"><span><i style="background:' + BLUE + '"></i>播放</span><span><i style="background:' + ORANGE + '"></i>弹幕</span></div>' +
      '<svg viewBox="0 0 ' + W + ' ' + H + '" role="slider" tabindex="0" aria-label="主角视频播放与弹幕的相对累计曲线，点按查看各时点" aria-valuemin="0" aria-valuemax="' + (n - 1) + '" aria-valuenow="6" style="touch-action:pan-y">' + grid +
      '<path d="' + pv + ' L' + X(n - 1).toFixed(1) + ',' + yb + ' L' + x0 + ',' + yb + ' Z" fill="' + BLUE3 + '" opacity=".22" class="fade" style="--d:.5s"/>' +
      '<path class="ln" pathLength="1" d="' + pv + '" fill="none" stroke="' + BLUE + '" stroke-width="2.4" stroke-linejoin="round"/>' +
      '<path class="ln" pathLength="1" style="transition-delay:.35s" d="' + pd + '" fill="none" stroke="' + ORANGE + '" stroke-width="2.4" stroke-linejoin="round"/>' +
      '<line x1="' + x0 + '" y1="' + yb + '" x2="' + x1 + '" y2="' + yb + '" stroke="' + INK + '" stroke-width="1"/>' + ticks + dots +
      '<line id="hvGuide" stroke="' + INK + '" stroke-width=".8" stroke-dasharray="2 3" opacity=".5"/>' +
      '<circle id="hvDotV" r="4.6" fill="' + BLUE + '" stroke="#fff" stroke-width="2"/><circle id="hvDotD" r="4.6" fill="' + ORANGE + '" stroke="#fff" stroke-width="2"/>' +
      '<text id="hvLabV" font-size="10.5" font-weight="700" font-family="' + F_DISP + '" fill="' + BLUE + '"></text><text id="hvLabD" font-size="10.5" font-weight="700" font-family="' + F_DISP + '" fill="' + ORANGE + '"></text></svg>' +
      '<div class="ins-read" id="heroRead"></div>';
    var svgEl = $('svg', root), gEl = $('#hvGuide', root), dV = $('#hvDotV', root), dD = $('#hvDotD', root), lV = $('#hvLabV', root), lD = $('#hvLabD', root), rd = $('#heroRead', root);
    var sel = 6;
    function set(i) {
      i = clamp(Math.round(i), 0, n - 1); sel = i;
      var xx = X(i), yV = Y(H0.vp[i]), yD = Y(H0.dp[i]);
      gEl.setAttribute('x1', xx); gEl.setAttribute('x2', xx); gEl.setAttribute('y1', yt - 4); gEl.setAttribute('y2', yb);
      dV.setAttribute('cx', xx); dV.setAttribute('cy', yV); dD.setAttribute('cx', xx); dD.setAttribute('cy', yD);
      var right = i >= n - 2, close = Math.abs(yV - yD) < 14;
      var ax, ay, dx, dy;
      if (i === 0) { lV.setAttribute('text-anchor', 'start'); ax = xx + 7; ay = yV - 22; lD.setAttribute('text-anchor', 'start'); dx = xx + 7; dy = yD - 36; }
      else if (right) { lV.setAttribute('text-anchor', 'end'); ax = xx - 7; ay = yV + 16; lD.setAttribute('text-anchor', 'end'); dx = xx - 7; dy = close ? yD + 31 : yD - 8; }
      else if (close) { lV.setAttribute('text-anchor', 'start'); ax = xx + 7; ay = yV + 16; lD.setAttribute('text-anchor', 'start'); dx = xx + 7; dy = yD - 10; }
      else { lV.setAttribute('text-anchor', 'start'); ax = xx + 7; ay = yV + 16; lD.setAttribute('text-anchor', 'end'); dx = xx - 7; dy = yD - 8; }
      lV.setAttribute('x', ax); lV.setAttribute('y', ay); lV.textContent = '播放 ' + H0.vp[i].toFixed(1) + '%';
      lD.setAttribute('x', dx); lD.setAttribute('y', dy); lD.textContent = '弹幕 ' + H0.dp[i].toFixed(1) + '%';
      rd.innerHTML = '<b>第 ' + hrs[i] + ' 小时</b> · 播放 <span class="c-b num">' + H0.vp[i].toFixed(1) + '%</span>（' + fmt(H0.v[i]) + ' 次） · 弹幕 <span class="c-o num">' + H0.dp[i].toFixed(1) + '%</span>（' + fmt(H0.d[i]) + ' 条）';
      svgEl.setAttribute('aria-valuenow', i);
    }
    set(6);
    scrub(svgEl, function (px) { set((px - x0) / (x1 - x0) * (n - 1)); });
    svgEl.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { set(sel - 1); e.preventDefault(); }
      else if (e.key === 'ArrowRight') { set(sel + 1); e.preventDefault(); }
    });
  }

  /* ---------------- 04 24 小时四个指标 ---------------- */
  function chartH24() {
    var root = $('#cH24'); if (!root) return;
    var rows = D.h24.map(function (r, i) {
      return '<button type="button" class="h24-row" data-i="' + i + '" aria-pressed="' + (i === 0) + '"><span class="h24-lab">' + r.label + '</span><span class="h24-track"><i class="h24-fill" style="width:' + r.p50 + '%;--c:' + r.col + ';--d:' + (i * 0.12 + 0.1) + 's"></i></span><b class="h24-val">' + r.p50.toFixed(1) + '%</b></button>';
    }).join('');
    root.innerHTML = '<div class="h24">' + rows + '</div><div class="read" id="h24Det"></div>';
    var det = $('#h24Det', root), names = { danmaku: '弹幕', view: '播放', like: '点赞', favorite: '收藏' };
    function set(i) {
      D.h24.forEach(function (r, k) { $('.h24-row[data-i="' + k + '"]', root).setAttribute('aria-pressed', k === i ? 'true' : 'false'); });
      var r = D.h24[i];
      det.innerHTML = '<b>' + r.label + '</b> · 24 小时中位累计 <span class="num">' + r.p50.toFixed(1) + '%</span> · n = ' + fmt(r.n) + ' 条（168 小时' + names[r.k] + ' ≥10）';
    }
    $$('.h24-row', root).forEach(function (b) { b.addEventListener('click', function () { set(+b.dataset.i); }); });
    set(0);
  }

  /* ---------------- 05 弹幕先到顶（同批 50 条） ---------------- */
  function chartPair() {
    var root = $('#cPair'); if (!root) return;
    var P = D.paired, n = P.t.length, W = 320, H = 196, x0 = 34, x1 = 302, yt = 22, yb = 148;
    function X(i) { return x0 + i * (x1 - x0) / (n - 1); }
    function Y(v) { return yb - v / 100 * (yb - yt); }
    var grid = '', ticks = '', dots = '', i, i24 = P.t.indexOf(24);
    [0, 25, 50, 75, 100].forEach(function (v) {
      grid += '<line x1="' + x0 + '" y1="' + Y(v).toFixed(1) + '" x2="' + x1 + '" y2="' + Y(v).toFixed(1) + '" stroke="' + GRID + '" stroke-width=".8"/>' + tx(x0 - 6, Y(v) + 3.2, v + '%', { size: 9, anchor: 'end', fill: FAINT });
    });
    for (i = 0; i < n; i++) {
      ticks += '<line x1="' + X(i).toFixed(1) + '" y1="' + yb + '" x2="' + X(i).toFixed(1) + '" y2="' + (yb + 4) + '" stroke="#B9B4A9" stroke-width="1"/>' + tx(X(i), yb + 17, i === 0 ? '0' : P.t[i] + 'h', { size: 8.5, anchor: 'middle', fill: i === i24 ? INK : MUTED, weight: i === i24 ? 700 : 400 });
      dots += '<circle class="pop s-dm-dot" style="--d:' + (380 + i * 55) + 'ms" cx="' + X(i).toFixed(1) + '" cy="' + Y(P.dm[i]).toFixed(1) + '" r="2.8" fill="#fff" stroke="' + ORANGE + '" stroke-width="1.7"/>';
      dots += '<circle class="pop s-view-dot" style="--d:' + (440 + i * 55) + 'ms" cx="' + X(i).toFixed(1) + '" cy="' + Y(P.view[i]).toFixed(1) + '" r="2.8" fill="#fff" stroke="' + BLUE + '" stroke-width="1.7"/>';
    }
    var pdm = 'M' + P.dm.map(function (v, k) { return X(k).toFixed(1) + ',' + Y(v).toFixed(1); }).join(' L');
    var pvw = 'M' + P.view.map(function (v, k) { return X(k).toFixed(1) + ',' + Y(v).toFixed(1); }).join(' L');
    var bandY = Math.min(Y(P.dm[i24]), Y(P.view[i24])), bandH = Math.abs(Y(P.dm[i24]) - Y(P.view[i24]));
    root.innerHTML = '<div class="lg-btns"><button type="button" class="lg-btn" data-e="dm" aria-pressed="false" style="--c:' + ORANGE + '"><i></i>弹幕</button><button type="button" class="lg-btn" data-e="view" aria-pressed="false" style="--c:' + BLUE + '"><i></i>播放</button></div>' +
      '<svg viewBox="0 0 ' + W + ' ' + H + '" role="slider" tabindex="0" aria-label="同批 50 条视频的弹幕与播放相对累计曲线，点按查看时点" aria-valuemin="0" aria-valuemax="' + (n - 1) + '" aria-valuenow="' + i24 + '" style="touch-action:pan-y">' + grid +
      '<rect x="' + (X(i24) - 11).toFixed(1) + '" y="' + (bandY - 6).toFixed(1) + '" width="22" height="' + (bandH + 12).toFixed(1) + '" rx="2" fill="' + YELLOW + '" opacity=".38" class="fade" style="--d:.9s"/>' +
      '<path class="ln s-view" pathLength="1" d="' + pvw + '" fill="none" stroke="' + BLUE + '" stroke-width="2.4" stroke-linejoin="round"/>' +
      '<path class="ln s-dm" pathLength="1" style="transition-delay:.3s" d="' + pdm + '" fill="none" stroke="' + ORANGE + '" stroke-width="2.4" stroke-linejoin="round"/>' +
      '<line x1="' + x0 + '" y1="' + yb + '" x2="' + x1 + '" y2="' + yb + '" stroke="' + INK + '" stroke-width="1"/>' + ticks + dots +
      '<line id="prGuide" stroke="' + INK + '" stroke-width=".8" stroke-dasharray="2 3" opacity=".5"/>' +
      '<circle id="prDotD" r="4.6" fill="' + ORANGE + '" stroke="#fff" stroke-width="2"/><circle id="prDotV" r="4.6" fill="' + BLUE + '" stroke="#fff" stroke-width="2"/></svg>' +
      '<div class="read" id="prRead"></div>';
    var svgEl = $('svg', root), gEl = $('#prGuide', root), dD = $('#prDotD', root), dV = $('#prDotV', root), rd = $('#prRead', root);
    var sel = i24, emph = '';
    function set(i) {
      i = clamp(Math.round(i), 0, n - 1); sel = i;
      var xx = X(i);
      gEl.setAttribute('x1', xx); gEl.setAttribute('x2', xx); gEl.setAttribute('y1', yt - 4); gEl.setAttribute('y2', yb);
      dD.setAttribute('cx', xx); dD.setAttribute('cy', Y(P.dm[i])); dV.setAttribute('cx', xx); dV.setAttribute('cy', Y(P.view[i]));
      if (i === 0) rd.innerHTML = '<b>第 0 小时</b> · 两条曲线都从 0 出发';
      else rd.innerHTML = '<b>第 ' + P.t[i] + ' 小时</b> · 弹幕 <span class="c-o num">' + P.dm[i].toFixed(1) + '%</span> · 播放 <span class="c-b num">' + P.view[i].toFixed(1) + '%</span> · ' + P.n[i] + ' 条里 ' + P.gt[i] + ' 条弹幕占比更高';
      svgEl.setAttribute('aria-valuenow', i);
    }
    $$('.lg-btn', root).forEach(function (b) {
      b.addEventListener('click', function () {
        emph = (emph === b.dataset.e) ? '' : b.dataset.e;
        $$('.lg-btn', root).forEach(function (x) { x.setAttribute('aria-pressed', x.dataset.e === emph ? 'true' : 'false'); });
        root.classList.toggle('dim-dm', emph === 'view');
        root.classList.toggle('dim-view', emph === 'dm');
      });
    });
    set(i24);
    scrub(svgEl, function (px) { set((px - x0) / (x1 - x0) * (n - 1)); });
    svgEl.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { set(sel - 1); e.preventDefault(); }
      else if (e.key === 'ArrowRight') { set(sel + 1); e.preventDefault(); }
    });
  }

  /* ---------------- 06 分层（切换时点） ---------------- */
  function chartTiers() {
    var root = $('#cTiers'); if (!root) return;
    var T = D.tiers;
    root.innerHTML = '<div class="seg" role="group" aria-label="选择时点"><button type="button" data-t="1" aria-pressed="true">第 1 小时</button><button type="button" data-t="24" aria-pressed="false">第 24 小时</button><button type="button" data-t="168" aria-pressed="false">第 7 天</button></div>' +
      '<div class="tier-bar" id="tierBar">' + T.order.map(function (k, i) { return '<span data-i="' + i + '" style="width:0%;background:' + T.cols[i] + '"></span>'; }).join('') + '</div>' +
      '<div class="tier-leg" id="tierLeg">' + T.order.map(function (k, i) { return '<div class="tier-row" data-i="' + i + '"><i style="--c:' + T.cols[i] + '"></i><span class="nm">' + k + '</span><b></b></div>'; }).join('') + '</div>';
    var bar = $$('#tierBar span', root), rows = $$('.tier-row', root), btns = $$('.seg button', root);
    function set(t) {
      btns.forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.t === String(t) ? 'true' : 'false'); });
      var arr = T.data[String(t)];
      arr.forEach(function (d, i) {
        var s = bar[i];
        s.style.width = d.share + '%';
        s.textContent = d.share >= 8 ? d.share.toFixed(1) + '%' : '';
        s.className = i === 3 ? 'dk' : '';
        rows[i].querySelector('b').innerHTML = d.share.toFixed(1) + '%<small>' + fmt(d.n) + ' 条</small>';
      });
    }
    btns.forEach(function (b) { b.addEventListener('click', function () { set(b.dataset.t); }); });
    root._onDraw = function () { set('1'); };
  }

  /* ---------------- 09 样本与来源 ---------------- */
  function chartSamples() {
    var root = $('#cSamples'); if (!root) return;
    var mx = Math.max.apply(null, D.samples.map(function (s) { return s.n; }));
    root.innerHTML = D.samples.map(function (s, i) {
      return '<div class="smp" style="--c:' + s.col + '"><span class="k">' + s.k + '</span><span class="nm">' + s.name + '</span><span class="tr"><i class="bar" style="width:' + (s.n / mx * 76).toFixed(1) + '%;--d:' + (0.15 + i * 0.12) + 's"></i><b class="v">' + fmt(s.n) + '</b></span><span class="sub">' + s.sub + '</span></div>';
    }).join('');
  }
  function chartSources() {
    var root = $('#cSources'); if (!root) return;
    var S = D.sources;
    var strip = S.map(function (s, i) { return '<i style="width:' + s.share + '%;background:' + s.col + ';--d:' + (0.1 + i * 0.08) + 's"></i>'; }).join('');
    var rows = S.map(function (s) {
      var p = s.share >= 1 ? s.share.toFixed(1) : s.share.toFixed(2);
      return '<div class="src-row" style="--c:' + s.col + '"><i></i><span class="nm">' + s.name + '</span><b>' + p + '%</b><small>' + fmt(s.n) + ' 条</small></div>';
    }).join('');
    root.innerHTML = '<div class="src-strip" role="img" aria-label="六类数据来源按记录条数：弹幕 94.1%，评论 3.3%，投稿流 1.2%，状态快照 1.2%，排行榜 0.12%，UP 主 0.03%">' + strip + '<span class="cap fade" style="--d:.7s">弹幕 94.1% · 10,966,973 条</span></div><div class="src-rows">' + rows + '</div>';
  }

  /* ---------------- 10 播放集中度 ---------------- */
  function chartWaffle() {
    var root = $('#cWaffle'); if (!root) return;
    var Wt = D.waffle, cells = '', k;
    for (k = 0; k < 100; k++) {
      cells += '<span class="cell" style="--d:calc(' + k + ' * 11ms);--c:' + (k < 93 ? BLUE : '#F8E1D6') + '"></span>';
    }
    var cols = [ORANGE, BLUE, BLUE2, BLUE3];
    var rows = Wt.map(function (t, i) {
      return '<button type="button" class="wa-row" data-i="' + i + '" aria-pressed="' + (i === 0) + '" style="--c:' + cols[i] + '"><span class="nm">' + t.tier + ' 分位</span><span class="tr"><i style="width:' + Math.max(t.share, 0.8) + '%;--d:' + (0.2 + i * 0.1) + 's"></i></span><b>' + t.share.toFixed(1) + '%</b></button>';
    }).join('');
    root.innerHTML = '<div class="waffle" role="img" aria-label="每格代表 1% 的播放：93 格属于前 10% 的 334 条视频，7 格属于其余 90%">' + cells + '</div><div class="wa-cap">每格 = 1% 的播放 · 蓝色 93 格属前 10%，其余 7 格属另外 90%</div><div class="wa-rows">' + rows + '</div><div class="read" id="waDet"></div>';
    var det = $('#waDet', root), names = ['前 10%（90–100 分位）', '75–90 分位', '50–75 分位', '后 50%（0–50 分位）'];
    function set(i) {
      Wt.forEach(function (t, k2) { $('.wa-row[data-i="' + k2 + '"]', root).setAttribute('aria-pressed', k2 === i ? 'true' : 'false'); });
      var t = Wt[i];
      det.innerHTML = '<b>' + names[i] + '</b> · ' + fmt(t.n) + ' 条 · 播放中位 <span class="num">' + fmt(t.med, Number.isInteger(t.med) ? 0 : 1) + '</span> 次 · 拿走 <span class="num">' + t.share.toFixed(1) + '%</span> 的播放';
    }
    $$('.wa-row', root).forEach(function (b) { b.addEventListener('click', function () { set(+b.dataset.i); }); });
    set(0);
  }

  /* ---------------- 11 发言转化 + 发布后天数 ---------------- */
  function chartSpeak() {
    var root = $('#cSpeak'); if (!root) return;
    var S = D.speak;
    root.innerHTML =
      '<button type="button" class="spk" data-k="B" aria-pressed="true" style="--d:.15s"><span class="spk-l"><span>长尾 B · n = ' + fmt(S.B.n) + '</span><span class="spk-x">' + S.ratio.toFixed(1) + '×</span></span><b><span class="cnt" data-to="' + S.B.p50 + '" data-dec="2">0.00</span></b><span class="spk-u">人 / 千次播放（P25 ' + S.B.p25.toFixed(2) + '，P75 ' + S.B.p75.toFixed(2) + '）</span><span class="spk-bar"><i></i></span></button>' +
      '<button type="button" class="spk hot" data-k="H" aria-pressed="false" style="--d:.3s"><span class="spk-l"><span>头部 H · n = ' + fmt(S.H.n) + '</span><span class="spk-x">1×</span></span><b><span class="cnt" data-to="' + S.H.p50 + '" data-dec="2">0.00</span></b><span class="spk-u">人 / 千次播放（P25 ' + S.H.p25.toFixed(2) + '，P75 ' + S.H.p75.toFixed(2) + '）</span><span class="spk-bar"><i style="width:' + (S.H.p50 / S.B.p50 * 100).toFixed(1) + '%"></i></span></button>';
    var det = document.createElement('div');
    det.className = 'read'; det.id = 'spkDet';
    root.parentNode.insertBefore(det, root.nextSibling);
    function set(k) {
      $$('.spk', root).forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.k === k ? 'true' : 'false'); });
      var s = S[k];
      det.innerHTML = '<b>' + (k === 'B' ? '长尾 B' : '头部 H') + '</b> · ' + fmt(s.n) + ' 条视频 · 发言转化中位 <span class="num">' + s.p50.toFixed(2) + '</span> 人 / 千次播放（P25 ' + s.p25.toFixed(2) + '，P75 ' + s.p75.toFixed(2) + '）· 开过口的人平均发言 ' + s.per.toFixed(2) + ' 条';
    }
    $$('.spk', root).forEach(function (b) { b.addEventListener('click', function () { set(b.dataset.k); }); });
    set('B');
  }
  function chartDays() {
    var root = $('#cDays'); if (!root) return;
    var B = D.days.B, Hh = D.days.H, n = 7, W = 320, H = 182, x0 = 34, x1 = 306, yt = 20, yb = 132, gw = (x1 - x0) / n;
    var grid = '', bars = '', ticks = '', d, j;
    [0, 20, 40, 60].forEach(function (v) {
      var y = yb - v / 60 * (yb - yt);
      grid += '<line x1="' + x0 + '" y1="' + y + '" x2="' + x1 + '" y2="' + y + '" stroke="' + GRID + '" stroke-width=".8"/>' + tx(x0 - 6, y + 3.2, v + '%', { size: 9, anchor: 'end', fill: FAINT });
    });
    for (d = 0; d < n; d++) {
      var cx = x0 + gw * (d + 0.5);
      [[B[d], BLUE2, -19], [Hh[d], ORANGE, 2]].forEach(function (it, k) {
        var hgt = it[0] / 60 * (yb - yt);
        bars += '<rect class="vbar" data-d="' + d + '" x="' + (cx + it[2]) + '" y="' + (yb - hgt).toFixed(1) + '" width="17" height="' + hgt.toFixed(1) + '" fill="' + it[1] + '" style="transform-origin:' + (cx + it[2]) + 'px ' + yb + 'px;--d:' + (d * 50 + k * 30) + 'ms"/>';
      });
      ticks += tx(cx, yb + 17, '第 ' + (d + 1) + ' 天', { size: 9.5, anchor: 'middle', fill: MUTED });
    }
    root.innerHTML = '<div class="lg-row"><span><i style="background:' + BLUE2 + '"></i>长尾 B</span><span><i style="background:' + ORANGE + '"></i>头部 H</span></div>' +
      '<svg viewBox="0 0 ' + W + ' ' + H + '" role="slider" tabindex="0" aria-label="发布后第 1 至 7 天的弹幕份额：长尾与头部对比，点按查看某一天" aria-valuemin="1" aria-valuemax="7" aria-valuenow="1" style="touch-action:pan-y">' + grid +
      '<rect id="dyBand" y="' + (yt - 6) + '" width="' + (gw - 4).toFixed(1) + '" height="' + (yb - yt + 10) + '" rx="6" fill="' + YELLOW + '" opacity=".3"/>' +
      '<line x1="' + x0 + '" y1="' + yb + '" x2="' + x1 + '" y2="' + yb + '" stroke="' + INK + '" stroke-width="1"/>' + bars + ticks +
      '<text id="dyLabB" font-size="9.5" font-weight="700" font-family="' + F_LAT + '" fill="#2F5C93" text-anchor="middle"></text><text id="dyLabH" font-size="9.5" font-weight="700" font-family="' + F_LAT + '" fill="#E2582B" text-anchor="middle"></text></svg>' +
      '<div class="read" id="dyRead"></div>';
    var svgEl = $('svg', root), band = $('#dyBand', root), lb = $('#dyLabB', root), lh = $('#dyLabH', root), rd = $('#dyRead', root);
    function set(k) {
      k = clamp(Math.round(k), 0, n - 1);
      band.setAttribute('x', (x0 + gw * k + 2).toFixed(1));
      var cx = x0 + gw * (k + 0.5);
      lb.setAttribute('x', cx - 10.5); lb.setAttribute('y', yb - B[k] / 60 * (yb - yt) - 5); lb.textContent = B[k].toFixed(1);
      lh.setAttribute('x', cx + 10.5); lh.setAttribute('y', yb - Hh[k] / 60 * (yb - yt) - 5); lh.textContent = Hh[k].toFixed(1);
      rd.innerHTML = '<b>第 ' + (k + 1) + ' 天</b> · 长尾 B <span class="c-b num">' + B[k].toFixed(1) + '%</span> · 头部 H <span class="c-o num">' + Hh[k].toFixed(1) + '%</span>';
      svgEl.setAttribute('aria-valuenow', k + 1);
    }
    set(0);
    scrub(svgEl, function (px) { set(Math.floor((px - x0) / gw)); });
    svgEl.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { set(+svgEl.getAttribute('aria-valuenow') - 2); e.preventDefault(); }
      else if (e.key === 'ArrowRight') { set(+svgEl.getAttribute('aria-valuenow')); e.preventDefault(); }
    });
  }

  /* ---------------- 12 常客网络（canvas） ---------------- */
  function chartNet() {
    var root = $('#cNet'); if (!root) return;
    var cv = $('#netCv', root), ctx = cv.getContext('2d'), W = 680, H = 680;
    var tipEl = $('#netTip', root), statsEl = $('#netStats', root), btns = $$('.net-seg button', root);
    var BG = '#FAF9F6';
    var raf = 0, t0 = 0, sel = null, visible = false, cur = null, started = false;

    function drawHub(o, t) {
      var d = o.d, cx = o.cx, cy = o.cy, R = o.R, NV = o.NV, NS = o.NS, E = o.E, NE = o.NE, vx = o.vx, vy = o.vy, sx = o.sx, sy = o.sy, byS = o.byS, byV = o.byV;
      ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = '#BDE2ED'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.2832); ctx.stroke();
      ctx.strokeStyle = '#D6E9F1'; ctx.lineWidth = 1.2; ctx.setLineDash([3, 8]); ctx.beginPath(); ctx.arc(cx, cy, R * 0.83, 0, 6.2832); ctx.stroke(); ctx.setLineDash([]);
      var eA = easeOut(clamp((t - 0.55) / 0.6, 0, 1)), sweep = clamp((t - 0.45) / 1.55, 0, 1), k;
      ctx.lineWidth = 0.7; ctx.strokeStyle = 'rgba(73,122,183,' + (0.075 * eA).toFixed(3) + ')'; ctx.beginPath();
      for (k = 0; k < NE; k++) {
        var p = clamp((sweep - o.eT[k]) / 0.22, 0, 1); if (p <= 0) continue;
        var s = E[2 * k], v = E[2 * k + 1];
        ctx.moveTo(vx[v], vy[v]); ctx.lineTo(vx[v] + (sx[s] - vx[v]) * p, vy[v] + (sy[s] - vy[v]) * p);
      }
      ctx.stroke();
      var sIn = clamp((t - 0.25) / 1.15, 0, 1), i;
      ctx.fillStyle = 'rgba(126,182,213,' + (0.55 * clamp(t / 0.5, 0, 1)).toFixed(3) + ')'; ctx.beginPath();
      for (i = 0; i < NS; i++) { if (d.senders[i][2] >= 10 || i / NS > sIn) continue; ctx.moveTo(sx[i] + 1.1, sy[i]); ctx.arc(sx[i], sy[i], 1.1, 0, 6.2832); }
      ctx.fill();
      ctx.fillStyle = '#FCB567'; ctx.beginPath();
      for (k = 0; k < o.bigS.length; k++) { i = o.bigS[k]; if (i / NS > sIn) continue; ctx.moveTo(sx[i] + 2.5, sy[i]); ctx.arc(sx[i], sy[i], 2.5, 0, 6.2832); }
      ctx.fill();
      var rIn = clamp(t / 0.5, 0, 1), any = false;
      ctx.fillStyle = '#497AB7'; ctx.beginPath();
      for (i = 0; i < NV; i++) { if (i / NV > rIn || d.videos[i][3] === 0) continue; ctx.moveTo(vx[i] + 2.0, vy[i]); ctx.arc(vx[i], vy[i], 2.0, 0, 6.2832); any = true; }
      if (any) ctx.fill();
      ctx.fillStyle = '#BDE2ED'; ctx.beginPath();
      for (i = 0; i < NV; i++) { if (i / NV > rIn || d.videos[i][3] !== 0) continue; ctx.moveTo(vx[i] + 2.3, vy[i]); ctx.arc(vx[i], vy[i], 2.3, 0, 6.2832); }
      ctx.fill();
      var hA = easeOut(clamp((t - 2.05) / 0.85, 0, 1));
      if (hA > 0) {
        d.top.forEach(function (si) {
          ctx.strokeStyle = 'rgba(252,181,103,' + (0.30 * hA).toFixed(3) + ')'; ctx.lineWidth = 1.0; ctx.beginPath();
          byS[si].forEach(function (vi) { ctx.moveTo(vx[vi], vy[vi]); ctx.lineTo(sx[si], sy[si]); }); ctx.stroke();
        });
        if (hA >= 1 && !RM) {
          d.top.forEach(function (si, k2) {
            var vs = byS[si], nn = Math.min(vs.length, 22), j;
            for (j = 0; j < nn; j++) {
              var vi = vs[(j * 37 + k2 * 11) % vs.length], ph = ((t * 0.24 + j * 0.137 + k2 * 0.29) % 1), pp = 1 - ph;
              var x = vx[vi] + (sx[si] - vx[vi]) * pp, y = vy[vi] + (sy[si] - vy[vi]) * pp;
              ctx.fillStyle = 'rgba(242,113,68,' + (Math.sin(ph * Math.PI) * 0.9).toFixed(3) + ')';
              ctx.beginPath(); ctx.arc(x, y, 1.8, 0, 6.2832); ctx.fill();
            }
          });
        }
        ctx.fillStyle = '#F27144'; ctx.beginPath();
        d.top.forEach(function (si) { ctx.moveTo(sx[si] + 3.4, sy[si]); ctx.arc(sx[si], sy[si], 3.4, 0, 6.2832); });
        ctx.fill();
      }
      if (sel) {
        if (sel.type === 'v') {
          var vv = sel.i;
          ctx.strokeStyle = 'rgba(242,113,68,.68)'; ctx.lineWidth = 1.25; ctx.beginPath();
          byV[vv].forEach(function (si2) { ctx.moveTo(vx[vv], vy[vv]); ctx.lineTo(sx[si2], sy[si2]); }); ctx.stroke();
          ctx.fillStyle = '#F27144'; ctx.beginPath();
          byV[vv].forEach(function (si2) { ctx.moveTo(sx[si2] + 2.5, sy[si2]); ctx.arc(sx[si2], sy[si2], 2.5, 0, 6.2832); }); ctx.fill();
          ctx.beginPath(); ctx.arc(vx[vv], vy[vv], 4.8, 0, 6.2832); ctx.fill();
        } else {
          var ss = sel.i;
          ctx.strokeStyle = 'rgba(242,113,68,.72)'; ctx.lineWidth = 1.3; ctx.beginPath();
          byS[ss].forEach(function (vi2) { ctx.moveTo(vx[vi2], vy[vi2]); ctx.lineTo(sx[ss], sy[ss]); }); ctx.stroke();
          ctx.fillStyle = '#F27144'; ctx.beginPath();
          byS[ss].forEach(function (vi2) { ctx.moveTo(vx[vi2] + 3.3, vy[vi2]); ctx.arc(vx[vi2], vy[vi2], 3.3, 0, 6.2832); }); ctx.fill();
          ctx.beginPath(); ctx.arc(sx[ss], sy[ss], 5.2, 0, 6.2832); ctx.fill();
        }
      }
      var tA = clamp((t - 1.6) / 0.7, 0, 1);
      if (tA > 0) {
        ctx.textBaseline = 'middle'; ctx.font = "600 24px Caveat, HanziPenSC, cursive";
        ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(27,38,52,' + tA.toFixed(3) + ')'; ctx.fillText('外环 714 条视频 · 内圈 9,360 位常客', 22, 654);
        ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(110,106,98,' + tA.toFixed(3) + ')'; ctx.fillText('连线 22,967 条', 658, 654);
        ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(242,113,68,' + tA.toFixed(3) + ')'; ctx.fillText('● 最活跃的 3 位：145 / 131 / 112 条', 22, 28);
        ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(27,38,52,' + tA.toFixed(3) + ')'; ctx.fillText('跨 ≥10 条的常客 45 位', 638, 28);
        ctx.fillStyle = 'rgba(252,181,103,' + tA.toFixed(3) + ')'; ctx.beginPath(); ctx.arc(653, 28, 5, 0, 6.2832); ctx.fill();
      }
    }

    function drawIslands(o, t) {
      var d = o.d, cx = o.cx, cy = o.cy, R = o.R, NV = o.NV, NS = o.NS, E = o.E, NE = o.NE, vx = o.vx, vy = o.vy, sx = o.sx, sy = o.sy, px = o.px, py = o.py, qx = o.qx, qy = o.qy, vc = o.vc, i, k;
      ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = '#D6E9F1'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.2832); ctx.stroke();
      for (i = 0; i < NV; i++) {
        var p = easeOut(clamp((t - o.vdl[i]) / 0.95, 0, 1)), a = o.vph[i], dr = p * 1.1;
        px[i] = cx + (vx[i] - cx) * p + Math.sin(a) * 16 * (1 - p) + Math.sin(t * 0.75 + o.vph[i]) * dr;
        py[i] = cy + (vy[i] - cy) * p + Math.cos(a) * 16 * (1 - p) + Math.cos(t * 0.62 + o.vph[i]) * dr;
      }
      for (i = 0; i < NS; i++) {
        var p2 = easeOut(clamp((t - o.sdl[i]) / 0.95, 0, 1)), a2 = o.sph[i], dr2 = p2 * 1.1;
        qx[i] = cx + (sx[i] - cx) * p2 + Math.sin(a2) * 16 * (1 - p2) + Math.sin(t * 0.75 + o.sph[i]) * dr2;
        qy[i] = cy + (sy[i] - cy) * p2 + Math.cos(a2) * 16 * (1 - p2) + Math.cos(t * 0.62 + o.sph[i]) * dr2;
      }
      var eA = clamp((t - 1.0) / 0.9, 0, 1);
      if (eA > 0) {
        ctx.strokeStyle = 'rgba(73,122,183,' + (0.16 * eA).toFixed(3) + ')'; ctx.lineWidth = 0.8; ctx.beginPath();
        for (k = 0; k < NE; k++) { var s = E[2 * k], v = E[2 * k + 1]; ctx.moveTo(qx[s], qy[s]); ctx.lineTo(px[v], py[v]); }
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(126,182,213,' + (0.72 * clamp(t / 0.5, 0, 1)).toFixed(3) + ')'; ctx.beginPath();
      for (i = 0; i < NS; i++) { if ((t - o.sdl[i]) <= 0) continue; ctx.moveTo(qx[i] + 1.15, qy[i]); ctx.arc(qx[i], qy[i], 1.15, 0, 6.2832); }
      ctx.fill();
      ctx.fillStyle = 'rgba(126,182,213,.6)'; ctx.beginPath();
      for (i = 0; i < NV; i++) { if (vc[i] !== 2 || (t - o.vdl[i]) <= 0) continue; ctx.moveTo(px[i] + 1.9, py[i]); ctx.arc(px[i], py[i], 1.9, 0, 6.2832); }
      ctx.fill();
      ctx.fillStyle = '#FCB567'; ctx.beginPath();
      for (i = 0; i < NV; i++) { if (vc[i] !== 1 || (t - o.vdl[i]) <= 0) continue; ctx.moveTo(px[i] + 2.4, py[i]); ctx.arc(px[i], py[i], 2.4, 0, 6.2832); }
      ctx.fill();
      ctx.fillStyle = '#497AB7'; ctx.beginPath();
      for (i = 0; i < NV; i++) { if (vc[i] !== 0 || (t - o.vdl[i]) <= 0) continue; ctx.moveTo(px[i] + 2.2, py[i]); ctx.arc(px[i], py[i], 2.2, 0, 6.2832); }
      ctx.fill();
      if (sel) {
        if (sel.type === 'v') {
          var vv = sel.i;
          ctx.strokeStyle = 'rgba(242,113,68,.68)'; ctx.lineWidth = 1.25; ctx.beginPath();
          o.byV[vv].forEach(function (si2) { ctx.moveTo(px[vv], py[vv]); ctx.lineTo(qx[si2], qy[si2]); }); ctx.stroke();
          ctx.fillStyle = '#F27144'; ctx.beginPath();
          o.byV[vv].forEach(function (si2) { ctx.moveTo(qx[si2] + 2.2, qy[si2]); ctx.arc(qx[si2], qy[si2], 2.2, 0, 6.2832); }); ctx.fill();
          ctx.beginPath(); ctx.arc(px[vv], py[vv], 4.6, 0, 6.2832); ctx.fill();
        } else {
          var ss = sel.i;
          ctx.strokeStyle = 'rgba(242,113,68,.72)'; ctx.lineWidth = 1.3; ctx.beginPath();
          o.byS[ss].forEach(function (vi2) { ctx.moveTo(px[vi2], py[vi2]); ctx.lineTo(qx[ss], qy[ss]); }); ctx.stroke();
          ctx.fillStyle = '#F27144'; ctx.beginPath();
          o.byS[ss].forEach(function (vi2) { ctx.moveTo(px[vi2] + 3, py[vi2]); ctx.arc(px[vi2], py[vi2], 3, 0, 6.2832); }); ctx.fill();
          ctx.beginPath(); ctx.arc(qx[ss], qy[ss], 4.6, 0, 6.2832); ctx.fill();
        }
      }
      var tA = clamp((t - 1.7) / 0.7, 0, 1);
      if (tA > 0) {
        ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
        ctx.font = "600 22px Caveat, HanziPenSC, cursive";
        var x = 20, y = 26;
        function item(dotCol, label) {
          ctx.fillStyle = dotCol.replace('ALPHA', tA.toFixed(3)); ctx.beginPath(); ctx.arc(x + 5, y, 5.2, 0, 6.2832); ctx.fill();
          ctx.fillStyle = 'rgba(27,38,52,' + tA.toFixed(3) + ')'; ctx.fillText(label, x + 16, y); x += ctx.measureText(label).width + 32;
        }
        ctx.font = "600 22px Caveat, HanziPenSC, cursive";
        item('rgba(73,122,183,ALPHA)', '一大片 1,683 · 42.7%');
        item('rgba(252,181,103,ALPHA)', '小岛 544 · 13.8%');
        item('rgba(126,182,213,ALPHA)', '孤立 1,713 · 43.5%');
        ctx.font = "600 21px Caveat, HanziPenSC, cursive";
        ctx.fillStyle = 'rgba(110,106,98,' + tA.toFixed(3) + ')';
        ctx.fillText('3,940 条长尾视频 · 3,809 位跨 ≥2 条视频的发送者 · 连线 10,039 条', 20, 654);
      }
    }

    function setup(k) {
      var d = k === 'hub' ? D.net.hub : D.net.islands;
      var cx = 340, cy = 326, R = 284;
      if (k === 'islands') { cy = 364; R = 250; }
      var NV = d.videos.length, NS = d.senders.length, E = d.edges, NE = E.length / 2;
      var vx = new Float32Array(NV), vy = new Float32Array(NV), sx = new Float32Array(NS), sy = new Float32Array(NS), i;
      for (i = 0; i < NV; i++) { vx[i] = cx + d.videos[i][0] / 1000 * R; vy[i] = cy + d.videos[i][1] / 1000 * R; }
      for (i = 0; i < NS; i++) { sx[i] = cx + d.senders[i][0] / 1000 * R; sy[i] = cy + d.senders[i][1] / 1000 * R; }
      var byV = [], byS = [], k2;
      for (i = 0; i < NV; i++) byV.push([]);
      for (i = 0; i < NS; i++) byS.push([]);
      for (k2 = 0; k2 < NE; k2++) { var s = E[2 * k2], v = E[2 * k2 + 1]; byS[s].push(v); byV[v].push(s); }
      var o = { kind: k, d: d, cx: cx, cy: cy, R: R, NV: NV, NS: NS, E: E, NE: NE, vx: vx, vy: vy, sx: sx, sy: sy, byV: byV, byS: byS };
      if (k === 'hub') {
        o.va = new Float32Array(NV); o.eT = new Float32Array(NE);
        for (i = 0; i < NV; i++) o.va[i] = (Math.atan2(d.videos[i][1], d.videos[i][0]) + Math.PI) / (2 * Math.PI);
        for (k2 = 0; k2 < NE; k2++) o.eT[k2] = o.va[E[2 * k2 + 1]] * 0.74 + ((E[2 * k2] * 2654435761 >>> 0) % 997) / 997 * 0.10;
        o.bigS = [];
        for (i = 0; i < NS; i++) if (d.senders[i][2] >= 10) o.bigS.push(i);
        o.hit = function (x, y) {
          var rv = 46, rs = 36, best = -1, bd = rv * rv, j;
          for (j = 0; j < NV; j++) { var dx = vx[j] - x, dy = vy[j] - y, dd = dx * dx + dy * dy; if (dd < bd) { bd = dd; best = j; } }
          if (best >= 0) return { type: 'v', i: best };
          bd = rs * rs;
          for (var q = 0; q < o.bigS.length; q++) { j = o.bigS[q]; var dx2 = sx[j] - x, dy2 = sy[j] - y, dd2 = dx2 * dx2 + dy2 * dy2; if (dd2 < bd) { bd = dd2; best = j; } }
          return best >= 0 ? { type: 's', i: best } : null;
        };
        o.tip = function (h) {
          if (h.type === 'v') { var v = d.videos[h.i]; return d.regions[v[2]] + ' · ' + fmt(v[5]) + ' 条弹幕 · ' + fmt(v[3]) + ' 位跨视频常客'; }
          var s2 = d.senders[h.i]; return '跨 ' + s2[2] + ' 条视频 · ' + fmt(s2[3]) + ' 条弹幕' + (d.top.indexOf(h.i) >= 0 ? ' · 最活跃的 3 位之一' : '');
        };
        o.draw = drawHub;
      } else {
        o.vc = new Uint8Array(NV); o.vph = new Float32Array(NV); o.vdl = new Float32Array(NV); o.sph = new Float32Array(NS); o.sdl = new Float32Array(NS);
        for (i = 0; i < NV; i++) { var v2 = d.videos[i]; o.vc[i] = v2[2] === -1 ? 2 : (v2[2] === 0 ? 0 : 1); var r = Math.hypot(v2[0], v2[1]) / 1000; o.vph[i] = (i * 2.399) % 6.283; o.vdl[i] = r * 0.5 + ((i * 97) % 100) / 100 * 0.14; }
        for (i = 0; i < NS; i++) { var s3 = d.senders[i]; var r3 = Math.hypot(s3[0], s3[1]) / 1000; o.sph[i] = (i * 1.618) % 6.283; o.sdl[i] = 0.42 + r3 * 0.5 + ((i * 57) % 100) / 100 * 0.12; }
        o.px = new Float32Array(NV); o.py = new Float32Array(NV); o.qx = new Float32Array(NS); o.qy = new Float32Array(NS);
        o.hit = function (x, y) {
          var rv = 40, rs = 30, best = -1, bd = rv * rv, j;
          for (j = 0; j < NV; j++) { var dx = vx[j] - x, dy = vy[j] - y, dd = dx * dx + dy * dy; if (dd < bd) { bd = dd; best = j; } }
          if (best >= 0) return { type: 'v', i: best };
          bd = rs * rs;
          for (j = 0; j < NS; j++) { var dx2 = sx[j] - x, dy2 = sy[j] - y, dd2 = dx2 * dx2 + dy2 * dy2; if (dd2 < bd) { bd = dd2; best = j; } }
          return best >= 0 ? { type: 's', i: best } : null;
        };
        o.tip = function (h) {
          if (h.type === 'v') { return o.vc[h.i] === 2 ? '孤立视频 · 没有跨视频发送者' : (o.vc[h.i] === 0 ? '一大片内的视频' : '小岛里的视频') + ' · 跨视频发送者 ' + d.videos[h.i][3] + ' 位'; }
          return '跨 ' + d.senders[h.i][2] + ' 条视频的发送者';
        };
        o.draw = drawIslands;
      }
      return o;
    }

    function stats(k) {
      if (k === 'hub') {
        statsEl.innerHTML = '<div class="net-stat hot"><b>97.2%</b><span>头部视频同属一个连通分量（694 / 714）；有连线的视频里，跨视频常客中位 20 位</span></div><div class="net-stat"><b>43.5%</b><span>长尾 B 的 3,940 条视频完全孤立（1,713 条）；有连线的视频里，跨视频常客中位 2 位</span></div>';
      } else {
        statsEl.innerHTML = '<div class="net-stat"><b>43.5%</b><span>长尾 B 的 3,940 条视频完全孤立（1,713 条）；连成一大片的 1,683 条，小岛 544 条</span></div><div class="net-stat hot"><b>97.2%</b><span>对照：头部 H 的 714 条视频里，694 条同属一个连通分量</span></div>';
      }
    }
    function frame(now) { if (!visible) { raf = 0; return; } cur.draw(cur, (now - t0) / 1000); raf = requestAnimationFrame(frame); }
    function start(k) {
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      sel = null; tipEl.textContent = ''; cur = setup(k); t0 = performance.now();
      btns.forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.net === k ? 'true' : 'false'); });
      stats(k);
      cv.setAttribute('aria-label', k === 'hub' ? '头部弹幕常客网络图：外环 714 条视频，内圈 9,360 位常客，22,967 条连线' : '长尾弹幕发送者网络图：一大片 1,683 条，小岛 544 条，孤立 1,713 条');
      if (RM) cur.draw(cur, 9); else raf = requestAnimationFrame(frame);
    }
    function toCv(e) { var r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; }
    cv.addEventListener('click', function (e) {
      if (!cur) return;
      var p = toCv(e), h = cur.hit(p[0], p[1]);
      if (h) {
        if (sel && sel.type === h.type && sel.i === h.i) { sel = null; tipEl.textContent = ''; }
        else { sel = h; tipEl.innerHTML = '<b>' + cur.tip(h) + '</b>'; }
      } else { sel = null; tipEl.textContent = ''; }
      if (RM) cur.draw(cur, 9);
    });
    btns.forEach(function (b) { b.addEventListener('click', function () { start(b.dataset.net); }); });
    /* 翻到第 11 页时由分页器调用：开始/恢复网络动画；离开时停 */
    var pg = root.closest ? root.closest('.page') : null;
    function show() {
      visible = true;
      if (!started) { started = true; cur = setup('hub'); start('hub'); }
      else if (!RM && !raf) { t0 = performance.now(); raf = requestAnimationFrame(frame); }
      else if (RM && cur) cur.draw(cur, 9);
    }
    if (pg) { pg._onShow = show; pg._onHide = function () { visible = false; }; }
    else { show(); }
  }

  /* ---------------- 13 话题坡度（点按主题线） ---------------- */
  function chartTopics() {
    var root = $('#cTopics'); if (!root) return;
    var T = D.topics, W = 320, H = 286, xL = 100, xR = 210, yt = 14, yb = 262;
    function Y(v) { return yb - v / 32 * (yb - yt); }
    var grid = '', lines = '', labels = '', hits = '';
    [10, 20, 30].forEach(function (v) {
      grid += '<line x1="' + xL + '" y1="' + Y(v).toFixed(1) + '" x2="' + xR + '" y2="' + Y(v).toFixed(1) + '" stroke="' + GRID + '" stroke-width=".8" class="fade" style="--d:.4s"/>';
    });
    var yl = spread(T.map(function (t) { return Y(t.lo); }), 20, yt + 8, yb + 2);
    var yr = spread(T.map(function (t) { return Y(t.hi); }), 20, yt + 8, yb + 2);
    T.forEach(function (t, i) {
      var a = Y(t.lo), b = Y(t.hi), ay = yl[i], by = yr[i];
      var d = 'M' + xL + ',' + a.toFixed(1) + ' C' + (xL + 40) + ',' + a.toFixed(1) + ' ' + (xR - 40) + ',' + b.toFixed(1) + ' ' + xR + ',' + b.toFixed(1);
      lines += '<path class="tp-line ln" data-i="' + i + '" pathLength="1" style="transition-delay:' + (0.15 + i * 0.07) + 's" d="' + d + '" fill="none" stroke="#CBC6BC" stroke-width="1.6"/>';
      var con = '';
      if (Math.abs(ay - a) > 1.5) con += '<line x1="' + (xL - 5) + '" y1="' + (ay + 4).toFixed(1) + '" x2="' + xL + '" y2="' + a.toFixed(1) + '" stroke="#C9C4BA" stroke-width=".7"/>';
      if (Math.abs(by - b) > 1.5) con += '<line x1="' + (xR + 5) + '" y1="' + (by + 4).toFixed(1) + '" x2="' + xR + '" y2="' + b.toFixed(1) + '" stroke="#C9C4BA" stroke-width=".7"/>';
      labels += '<g class="tp-g fade" data-i="' + i + '">' + con +
        '<text x="0" y="' + (ay + 4).toFixed(1) + '" font-size="11.5" font-weight="600" font-family="' + F_DISP + '" fill="' + INK + '">' + t.label + '</text>' +
        '<text x="' + (xL - 7) + '" y="' + (ay + 4).toFixed(1) + '" font-size="11" font-weight="600" font-family="' + F_NUM + '" fill="' + MUTED + '" text-anchor="end">' + t.lo.toFixed(1) + '</text>' +
        '<text x="' + (xR + 7) + '" y="' + (by + 4).toFixed(1) + '" font-size="11" font-weight="600" font-family="' + F_NUM + '" fill="' + MUTED + '">' + t.hi.toFixed(1) + '</text>' +
        '<text x="' + (xR + 40) + '" y="' + (by + 4).toFixed(1) + '" font-size="11.5" font-weight="600" font-family="' + F_DISP + '" fill="' + INK + '">' + t.label + '</text></g>';
      // 标签命中区只盖住两侧标签带，中间交给“最近曲线”判定
      hits += '<rect class="tp-hit" data-i="' + i + '" x="0" y="' + (ay - 10).toFixed(1) + '" width="' + (xL - 8) + '" height="20" fill="transparent"/>' +
        '<rect class="tp-hit" data-i="' + i + '" x="' + (xR + 24) + '" y="' + (by - 10).toFixed(1) + '" width="' + (W - xR - 24) + '" height="20" fill="transparent"/>';
    });
    var dots = T.map(function (t, i) {
      return '<circle class="pop tp-dot" data-i="' + i + '" style="--d:' + (300 + i * 50) + 'ms" cx="' + xL + '" cy="' + Y(t.lo).toFixed(1) + '" r="3" fill="#fff" stroke="#BDB8AD" stroke-width="1.3"/><circle class="pop tp-dot" data-i="' + i + '" style="--d:' + (300 + i * 50) + 'ms" cx="' + xR + '" cy="' + Y(t.hi).toFixed(1) + '" r="3" fill="#fff" stroke="#BDB8AD" stroke-width="1.3"/>';
    }).join('');
    root.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="八个 LDA 主题在低热组与高热组的平均权重坡度图，点按主题线查看变化">' + grid + lines + dots + labels + hits + '</svg><div class="read" id="tpRead"></div>';
    var svgEl = $('svg', root), rd = $('#tpRead', root);
    function set(i) {
      var t = T[i], col = t.k === 7 ? ORANGE : (t.k === 4 ? BLUE : INK);
      $$('.tp-line', root).forEach(function (p) { var k = +p.dataset.i; p.setAttribute('stroke', k === i ? col : '#CBC6BC'); p.setAttribute('stroke-width', k === i ? 3 : 1.6); });
      $$('.tp-dot', root).forEach(function (c) { var k = +c.dataset.i; if (k === i) { c.setAttribute('fill', col); c.setAttribute('stroke', '#fff'); c.setAttribute('r', 4.4); c.setAttribute('stroke-width', 1.5); } else { c.setAttribute('fill', '#fff'); c.setAttribute('stroke', '#BDB8AD'); c.setAttribute('r', 3); c.setAttribute('stroke-width', 1.3); } });
      $$('.tp-g', root).forEach(function (g) { var k = +g.dataset.i; g.querySelectorAll('text').forEach(function (tx2, j) { tx2.setAttribute('fill', k === i ? col : (j % 2 ? MUTED : INK)); tx2.setAttribute('font-weight', k === i ? 700 : 600); }); g.querySelectorAll('line').forEach(function (ln) { ln.setAttribute('stroke', k === i ? col : '#C9C4BA'); }); });
      var sign = t.d > 0 ? '+' : '−';
      rd.innerHTML = '<b>' + t.label + '</b>：低热 ' + t.lo.toFixed(1) + '% → 高热 ' + t.hi.toFixed(1) + '%，<span class="num" style="color:' + col + '">' + sign + Math.abs(t.d).toFixed(1) + '</span> 个百分点';
    }
    svgEl.addEventListener('click', function (e) {
      var el = e.target.closest ? e.target.closest('.tp-hit') : null;
      if (el) { set(+el.dataset.i); return; }
      var r = svgEl.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * W, py = (e.clientY - r.top) / r.height * H;
      if (px < xL - 4 || px > xR + 4) return;
      var best = -1, bd = 13;
      T.forEach(function (t, i) {
        var a = Y(t.lo), b = Y(t.hi), lo = 0, hi = 1, u = 0.5, k;
        for (k = 0; k < 24; k++) {
          u = (lo + hi) / 2;
          var xx = Math.pow(1 - u, 3) * xL + 3 * Math.pow(1 - u, 2) * u * (xL + 40) + 3 * (1 - u) * u * u * (xR - 40) + u * u * u * xR;
          if (xx < px) lo = u; else hi = u;
        }
        var yy = Math.pow(1 - u, 3) * a + 3 * Math.pow(1 - u, 2) * u * a + 3 * (1 - u) * u * u * b + u * u * u * b;
        var dd = Math.abs(yy - py);
        if (dd < bd) { bd = dd; best = i; }
      });
      if (best >= 0) set(best);
    });
    set(7);
  }

  /* ---------------- 14 分区（切换指标，点按一行） ---------------- */
  function chartRegions() {
    var root = $('#cReg'); if (!root) return;
    root.innerHTML = '<div class="seg" role="group" aria-label="切换指标"><button type="button" data-m="view" aria-pressed="true">播放中位</button><button type="button" data-m="hl" aria-pressed="false">半衰期</button></div><div class="reg-svg" id="regSvg"></div><div class="read" id="regDet"></div>';
    var host = $('#regSvg', root), det = $('#regDet', root), btns = $$('.seg button', root), mode = 'view';

    function renderView(sel) {
      var A = D.regv, W = 320, H = 254, x0 = 100, x1 = 296, lx0 = Math.log10(0.8), lx1 = Math.log10(400);
      function X(v) { return x0 + (Math.log10(Math.max(v, 0.8)) - lx0) / (lx1 - lx0) * (x1 - x0); }
      var s = '', i;
      [1, 10, 100].forEach(function (v) { s += '<line x1="' + X(v).toFixed(1) + '" y1="14" x2="' + X(v).toFixed(1) + '" y2="228" stroke="' + GRID + '" stroke-width=".8"/>' + tx(X(v), 244, v, { size: 9, anchor: 'middle', fill: MUTED }); });
      var xm = X(11);
      s += '<line x1="' + xm.toFixed(1) + '" y1="16" x2="' + xm.toFixed(1) + '" y2="228" stroke="' + FAINT + '" stroke-width=".9" stroke-dasharray="3 4"/>' + tx(xm + 4, 11, '全体中位 11', { size: 9, fill: FAINT });
      s += '<line x1="' + x0 + '" y1="228" x2="' + x1 + '" y2="228" stroke="' + INK + '" stroke-width="1"/>';
      A.forEach(function (r, k) {
        var y = 28 + k * 27, hot = k === sel, col = hot ? ORANGE : BLUE, xx = X(r.med);
        s += '<g class="reg-g" data-i="' + k + '"><rect x="-4" y="' + (y - 14) + '" width="328" height="26" rx="8" fill="' + YELLOW + '" opacity="' + (hot ? '.32' : '0') + '"/>' +
          tx(0, y + 3, r.region, { size: 12, weight: hot ? 700 : 600, fill: INK, font: F_DISP, cls: 'fade' }) + tx(0, y + 14, 'n=' + r.n, { size: 8.5, fill: FAINT, cls: 'fade' }) +
          '<line class="fade" style="--d:' + (0.1 + k * 0.05) + 's" x1="' + x0 + '" y1="' + (y - 3) + '" x2="' + xx.toFixed(1) + '" y2="' + (y - 3) + '" stroke="' + (hot ? '#F9D8CB' : '#DCEFF6') + '" stroke-width="2.6"/>' +
          '<circle class="pop" style="--d:' + (200 + k * 55) + 'ms" cx="' + xx.toFixed(1) + '" cy="' + (y - 3) + '" r="5.2" fill="' + col + '" stroke="#fff" stroke-width="1.5"/>' +
          tx(xx + 10, y + 1, r.med, { size: 13, weight: 700, fill: hot ? '#E2582B' : INK, font: F_NUM }) + '</g>';
      });
      return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="八个分区 7 天播放中位（对数轴）">' + s + '</svg>';
    }
    function renderHL(sel) {
      var A = D.regh, W = 320, H = 254, x0 = 78, x1 = 296, h0 = 7, h1 = 23;
      function X(v) { return x0 + (v - h0) / (h1 - h0) * (x1 - x0); }
      var s = '', i;
      [8, 10, 12, 14, 16, 18, 20, 22].forEach(function (v) { s += '<line x1="' + X(v).toFixed(1) + '" y1="16" x2="' + X(v).toFixed(1) + '" y2="228" stroke="' + GRID + '" stroke-width=".8"/>' + tx(X(v), 244, v, { size: 9, anchor: 'middle', fill: MUTED }); });
      var xm = X(13.0);
      s += '<line x1="' + xm.toFixed(1) + '" y1="16" x2="' + xm.toFixed(1) + '" y2="228" stroke="' + ORANGE + '" stroke-width="1.1" stroke-dasharray="4 4"/>' + tx(xm + 4, 11, '全体 13.0 小时', { size: 9, fill: ORANGE, weight: 600 });
      s += '<line x1="' + x0 + '" y1="228" x2="' + x1 + '" y2="228" stroke="' + INK + '" stroke-width="1"/>';
      A.forEach(function (r, k) {
        var y = 28 + k * 27, hot = k === sel, col = hot ? ORANGE : BLUE;
        s += '<g class="reg-g" data-i="' + k + '"><rect x="-4" y="' + (y - 14) + '" width="328" height="26" rx="8" fill="' + YELLOW + '" opacity="' + (hot ? '.32' : '0') + '"/>' +
          tx(0, y + 3, r.region, { size: 12, weight: hot ? 700 : 600, fill: INK, font: F_DISP, cls: 'fade' }) + tx(0, y + 14, 'n=' + r.n, { size: 8.5, fill: FAINT, cls: 'fade' }) +
          '<line class="fade" style="--d:' + (0.1 + k * 0.05) + 's" x1="' + X(r.lo).toFixed(1) + '" y1="' + (y - 3) + '" x2="' + X(r.hi).toFixed(1) + '" y2="' + (y - 3) + '" stroke="' + col + '" stroke-width="2.6" opacity=".34" stroke-linecap="round"/>' +
          '<circle class="pop" style="--d:' + (200 + k * 55) + 'ms" cx="' + X(r.med).toFixed(1) + '" cy="' + (y - 3) + '" r="5.2" fill="' + col + '" stroke="#fff" stroke-width="1.5"/>' +
          tx(X(r.hi) + 7, y + 1, r.med.toFixed(1), { size: 13, weight: 700, fill: hot ? '#E2582B' : INK, font: F_NUM }) + '</g>';
      });
      return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="八个分区半衰期中位与 95% 置信区间">' + s + '</svg>';
    }
    var sel = 0;
    function set(k) {
      sel = k;
      var A = mode === 'view' ? D.regv : D.regh, r = A[k];
      if (mode === 'view') det.innerHTML = '<b>' + r.region + '</b> · n=' + r.n + ' · 7 天播放中位 <span class="num">' + fmt(r.med, Number.isInteger(r.med) ? 0 : 1) + '</span> 次';
      else det.innerHTML = '<b>' + r.region + '</b> · n=' + r.n + ' · 半衰期中位 <span class="num">' + r.med.toFixed(1) + '</span> 小时（95% CI ' + r.lo.toFixed(1) + '–' + r.hi.toFixed(1) + '）';
      $$('.reg-g', host).forEach(function (g) {
        var on = +g.dataset.i === k; g.querySelector('rect').setAttribute('opacity', on ? '.32' : '0');
        if (mode === 'view') { var c = g.querySelector('circle'), l = g.querySelector('line'); c.setAttribute('fill', on ? ORANGE : BLUE); l.setAttribute('stroke', on ? '#F9D8CB' : '#DCEFF6'); g.querySelectorAll('text')[2].setAttribute('fill', on ? '#E2582B' : INK); }
        else { var c2 = g.querySelector('circle'), l2 = g.querySelector('line'); c2.setAttribute('fill', on ? ORANGE : BLUE); l2.setAttribute('stroke', on ? ORANGE : BLUE); g.querySelectorAll('text')[2].setAttribute('fill', on ? '#E2582B' : INK); }
      });
    }
    function render() {
      host.innerHTML = mode === 'view' ? renderView(sel) : renderHL(sel);
      set(sel);
    }
    host.addEventListener('click', function (e) { var g = e.target.closest ? e.target.closest('.reg-g') : null; if (g) set(+g.dataset.i); });
    btns.forEach(function (b) { b.addEventListener('click', function () { mode = b.dataset.m; sel = 0; btns.forEach(function (x) { x.setAttribute('aria-pressed', x.dataset.m === mode ? 'true' : 'false'); }); render(); }); });
    render();
  }

  function boot() {
    initClawd();
    chartHL(); chartTL(); chartHero(); chartH24(); chartPair(); chartTiers();
    chartSamples(); chartSources(); chartWaffle(); chartSpeak(); chartDays();
    chartNet(); chartTopics(); chartRegions();
    initDeck();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
