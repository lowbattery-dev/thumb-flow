// Every scene is a pure function of time: seek(t) fully determines the picture.
const q = new URLSearchParams(location.search);
const stage = document.getElementById('stage');

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (x) => { x = clamp(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const ramp = (t, a, d = .35) => ease((t - a) / d);
const lerp = (a, b, k) => a + (b - a) * k;
function el(parent, cls, css, html) {
  const e = document.createElement('div');
  e.className = cls || '';
  if (css) e.style.cssText = css;
  if (html !== undefined) e.innerHTML = html;
  parent.appendChild(e);
  return e;
}
const at = (x, y, extra = '') => `left:${x}px;top:${y}px;${extra}`;
const centred = (y, extra = '') => `left:0;right:0;top:${y}px;text-align:center;${extra}`;

/* ---------- pill ---------- */
function makePill(parent, x, y, scale) {
  const p = el(parent, 'pill', at(x, y));
  const dot = el(p, 'dot');
  const bars = el(p, 'bars');
  const b = [];
  for (let i = 0; i < 16; i++) { const s = document.createElement('span'); bars.appendChild(s); b.push(s); }
  const lab = el(p, 'lab');
  // state: 'recording' | 'processing' | 'done'; open: 0 (idle) .. 1 (expanded)
  return (t, state, open, level = 1) => {
    const full = state === 'recording' ? 170 : state === 'processing' ? 232 : 170;
    p.style.width = lerp(58, full, open) + 'px';
    p.style.height = lerp(15, 40, open) + 'px';
    p.style.background = open > .5 ? 'rgba(10,10,14,.92)' : 'rgba(10,10,14,.72)';
    p.style.transform = `translate(-50%,-50%) scale(${scale})`;
    const show = open > .6;
    dot.style.display = show ? 'block' : 'none';
    bars.style.display = show && state !== 'done' ? 'flex' : 'none';
    lab.style.display = show && state !== 'recording' ? 'block' : 'none';
    lab.textContent = state === 'processing' ? 'transcribing…' : 'pasted \u2713';
    const period = state === 'processing' ? .8 : 1.1;
    const k = state === 'done' ? 1 : (1 - Math.cos(2 * Math.PI * t / period)) / 2;
    dot.style.background = state === 'recording' ? '#ef4444' : state === 'processing' ? '#fff' : '#22c55e';
    dot.style.opacity = state === 'done' ? 1 : lerp(.45, 1, k);
    dot.style.transform = state === 'done' ? 'none' : `scale(${lerp(.8, 1.15, k)})`;
    b.forEach((s, i) => {
      const v = Math.abs(Math.sin(t * 9.1 + i * 1.7) * .55 + Math.sin(t * 5.3 - i * .9) * .45);
      const arch = 1 - Math.abs(i - 6) / 16;
      s.style.height = (state === 'recording' ? Math.max(4, v * arch * level * 30) : 8) + 'px';
    });
  };
}

/* ================= HERO ================= */
function hero() {
  el(stage, 'frame');
  el(stage, 'abs mono', centred(40, 'font-size:17px;color:#A79DFB;font-weight:500'), 'Push-to-talk voice dictation');
  el(stage, 'abs', centred(60, 'font-size:128px;font-weight:700;letter-spacing:-.045em;line-height:1.15'),
    'Thumb<span style="color:#6D5EF2"> Flow</span>');

  const steps = el(stage, 'abs', centred(218, 'font-size:34px;font-weight:600;letter-spacing:-.01em'));
  const words = ['Hold.', 'Speak.', 'Release.'].map(w => {
    const s = el(steps, '', 'display:inline-block;margin:0 10px', w);
    return s;
  });

  const rule = el(stage, 'abs', at(100, 280, 'width:800px;height:1px;background:#2c2838'));
  const keys = el(stage, 'abs', centred(322));
  const k1 = el(keys, 'key', '', 'Ctrl');
  el(keys, '', 'display:inline-block;width:20px');
  const k2 = el(keys, 'key', '', 'Win');
  const hint = el(stage, 'abs mono', centred(412, 'font-size:15px;color:#8d86a3'), 'Hold both keys, in any app');

  const pill = makePill(stage, 500, 344, 1.75);
  const said = el(stage, 'abs', centred(402, 'font:400 25px Plex,monospace;color:#a9a3bd'));
  const tokens = 'um, let\u2019s meet at 3:30, scratch that, 4pm'.split(' ').map((w) => el(said, '', 'display:inline-block;margin:0 7px', w));
  const clean = el(stage, 'abs', centred(331, 'font-size:54px;font-weight:600;letter-spacing:-.025em'), 'Let\u2019s meet at 4pm.');
  const sub = el(stage, 'abs mono', centred(415, 'font-size:15px;color:#A79DFB'), 'Clean text, pasted where your cursor is');

  return (t) => {
    const hold = t >= 1.0 && t < 4.6;
    const phase = t < .9 ? -1 : t < 1.9 ? 0 : t < 4.6 ? 1 : t < 7.9 ? 2 : -1;
    words.forEach((w, i) => { w.style.color = i === phase ? '#fff' : '#55506a'; });
    words.forEach((w, i) => { w.style.borderBottom = `4px solid ${i === phase ? '#6D5EF2' : 'transparent'}`; });
    [k1, k2].forEach(k => k.classList.toggle('down', t >= 1.0 && t < 1.75));

    // keys -> pill -> clean text -> keys
    const keysOut = ramp(t, 1.55, .3), keysBack = ramp(t, 7.9, .4);
    keys.style.opacity = hint.style.opacity = Math.max(1 - keysOut, keysBack);

    const state = t < 4.6 ? 'recording' : t < 5.6 ? 'processing' : 'done';
    pill(t, state, ramp(t, 1.7, .3), ramp(t, 1.9, .4));
    const pillIn = ramp(t, 1.6, .25), pillOut = ramp(t, 5.9, .25);
    stage.querySelector('.pill').style.opacity = pillIn * (1 - pillOut);
    stage.querySelector('.pill').style.top = '346px';

    tokens.forEach((s, i) => {
      s.style.opacity = ramp(t, 2.0 + i * .26, .2) * (1 - ramp(t, 5.55, .3));
    });
    const c = ramp(t, 6.1, .45), cOut = ramp(t, 7.7, .25);
    clean.style.opacity = c * (1 - cOut);
    clean.style.transform = `translateY(${lerp(14, 0, c)}px)`;
    sub.style.opacity = ramp(t, 6.3, .4) * (1 - cOut);
  };
}

/* ================= DEMO ================= */
function demo() {
  // step indicator
  const tabs = ['1  Hold', '2  Speak', '3  Release'].map((s, i) =>
    el(stage, 'abs mono', at(24 + i * 322, 20, 'width:308px;height:48px;border-radius:12px;text-align:center;font-size:18px;font-weight:500;line-height:48px;white-space:pre'), s));

  // a plain, generic text editor
  const win = el(stage, 'abs', at(24, 84, 'width:952px;height:392px;border-radius:16px;background:#F7F5F0;color:#17151F;overflow:hidden'));
  const bar = el(win, 'abs', at(0, 0, 'width:952px;height:48px;background:#E6E0FB'));
  el(bar, 'abs', at(22, 11, 'font-size:17px;font-weight:600;color:#3b3550'), 'Untitled \u2014 Text editor');
  ['\u2013', '\u25A1', '\u00D7'].forEach((c, i) => el(bar, 'abs', at(838 + i * 36, 8, 'font:400 22px "Segoe UI";color:#57506e'), c));
  el(win, 'abs', at(48, 78, 'font-size:27px;font-weight:500;color:#8b8698'), 'Notes for Thursday');
  const line = el(win, 'abs', at(48, 134, 'font-size:40px;font-weight:600;letter-spacing:-.02em;line-height:1.35;white-space:normal;width:860px'));
  const txt = document.createElement('span');
  txt.innerHTML = 'Let\u2019s meet at 4pm,<br>and I\u2019ll bring the deck.';
  txt.style.cssText = 'border-radius:4px;box-decoration-break:clone;-webkit-box-decoration-break:clone';
  line.appendChild(txt);
  const caret = document.createElement('span');
  caret.style.cssText = 'display:inline-block;width:4px;height:42px;background:#6D5EF2;vertical-align:-7px;margin-left:3px';
  line.appendChild(caret);

  const pill = makePill(stage, 500, 426, 2);

  // keyboard and narration, outside the editor
  const keys = el(stage, 'abs', at(24, 506));
  const k1 = el(keys, 'key', '', 'Ctrl');
  el(keys, '', 'display:inline-block;width:14px');
  const k2 = el(keys, 'key', '', 'Win');
  const div = el(stage, 'abs', at(264, 502, 'width:1px;height:74px;background:#2c2838'));
  const cap = el(stage, 'abs mono', at(290, 504, 'font-size:14px;color:#A79DFB;font-weight:500'));
  const say = el(stage, 'abs', at(290, 530, 'font:400 23px Plex,monospace;color:#E6E0FB;line-height:1.4'));
  const l1 = el(say, '', ''), l2 = el(say, '', '');
  const spoken = [['um,', 'let\u2019s', 'meet', 'at', '3:30,', 'scratch', 'that,'], ['4pm,', 'and', 'uh,', 'I\u2019ll', 'bring', 'the', 'deck']];
  const spans = spoken.flatMap((row, r) => row.map(w => {
    const s = document.createElement('span'); s.textContent = w + ' '; (r ? l2 : l1).appendChild(s); return s;
  }));
  const info = el(stage, 'abs', at(290, 532, 'font-size:25px;font-weight:500;color:#F7F5F0'));

  return (t) => {
    const down = t >= 1.2 && t < 5.9;
    [k1, k2].forEach(k => k.classList.toggle('down', down));
    const phase = t < 1.2 ? -1 : t < 2.0 ? 0 : t < 5.9 ? 1 : t < 9.0 ? 2 : -1;
    tabs.forEach((e, i) => {
      const on = i === phase;
      e.style.background = on ? '#6D5EF2' : '#1d1a26';
      e.style.color = on ? '#fff' : '#77708c';
    });

    const state = t < 5.9 ? 'recording' : t < 7.1 ? 'processing' : 'done';
    const open = ramp(t, 1.25, .22) * (1 - ramp(t, 8.3, .22));
    pill(t, state, open, ramp(t, 1.7, .5));

    const pasted = t >= 7.1;
    const fade = 1 - ramp(t, 9.1, .4);
    txt.style.display = pasted ? 'inline' : 'none';
    txt.style.opacity = fade;
    txt.style.background = `rgba(167,157,251,${.5 * (1 - ramp(t, 7.6, .7))})`;
    caret.style.opacity = (t % 1) < .55 ? 1 : 0;

    const listening = t >= 2.0 && t < 5.9;
    say.style.display = listening ? 'block' : 'none';
    spans.forEach((s, i) => { s.style.opacity = t >= 2.1 + i * .25 ? 1 : 0; });
    info.style.display = listening ? 'none' : 'block';
    if (t < 1.2) { cap.textContent = 'Ready'; info.textContent = 'The small pill waits at the bottom of the screen'; }
    else if (t < 2.0) { cap.textContent = 'Keys held'; info.textContent = 'The pill opens and the microphone starts'; }
    else if (listening) { cap.textContent = 'You say'; }
    else if (t < 7.1) { cap.textContent = 'Keys released'; info.textContent = 'The microphone closes. Audio is transcribed'; }
    else if (t < 9.0) { cap.textContent = 'Done'; info.textContent = 'Clean text lands where your cursor was'; }
    else { cap.textContent = 'Ready'; info.textContent = 'The small pill waits at the bottom of the screen'; }
  };
}

/* ================= CLEANUP ================= */
function cleanup() {
  el(stage, 'frame');
  const head = el(stage, 'abs mono', at(56, 46, 'font-size:17px;font-weight:500;color:#A79DFB'));
  const note = el(stage, 'abs', at(56, 72, 'font-size:38px;font-weight:700;letter-spacing:-.025em'));

  const box = el(stage, 'abs', at(56, 156, 'width:888px;height:200px;font-size:47px;font-weight:600;letter-spacing:-.02em;line-height:80px'));
  // [text, kind]  kind: filler | wrong | cue | keep
  const rows = [
    [['um,', 'filler'], ['let\u2019s'], ['meet'], ['at'], ['3:30,', 'wrong'], ['scratch that,', 'cue']],
    [['4pm,'], ['and'], ['uh,', 'filler'], ['I\u2019ll'], ['bring'], ['the'], ['deck']]
  ];
  const toks = [];
  rows.forEach((row) => {
    const r = el(box, '', 'height:80px;white-space:nowrap');
    row.forEach(([w, kind]) => {
      const s = el(r, '', 'display:inline-block;position:relative;white-space:pre;vertical-align:top;height:80px');
      const inner = el(s, '', 'display:inline-block', w + ' ');
      const strike = el(s, '', 'position:absolute;left:0;top:43px;height:6px;border-radius:3px;width:0');
      toks.push({ s, inner, strike, kind, w });
    });
  });

  const chips = [['Filler removed', '#EF4444'], ['Your correction applied', '#A79DFB'], ['Every other word kept', '#F7F5F0']]
    .map(([label, colour], i) => {
      const c = el(stage, 'abs mono', at(56 + i * 304, 388, `width:280px;height:52px;border-radius:999px;border:2px solid ${colour};color:${colour};font-size:14px;font-weight:500;text-align:center;line-height:48px;letter-spacing:.1em`), label);
      return c;
    });

  // the finished sentence, laid out on its own so it reads as a clean paragraph
  const result = el(stage, 'abs', at(56, 156, 'width:888px;font-size:47px;font-weight:600;letter-spacing:-.02em;line-height:80px'),
    'Let\u2019s meet at 4pm,<br>and I\u2019ll bring the deck.');

  let ink;
  return (t) => {
    if (!ink) ink = toks.map(k => {
      const r = document.createRange(); r.setStart(k.inner.firstChild, 0); r.setEnd(k.inner.firstChild, k.w.length);
      return r.getBoundingClientRect().width / SCALE;
    });
    const after = t < 8.5;                       // the end of the loop returns to the raw sentence
    const reset = ramp(t, 8.1, .35), back = ramp(t, 8.5, .4);
    const fillerK = after ? ramp(t, 1.2, .4) : 0;
    const wrongK = after ? ramp(t, 2.7, .45) : 0;
    const swapOut = after ? ramp(t, 4.4, .35) : 0;
    const swapIn = after ? ramp(t, 4.75, .45) : 0;
    toks.forEach((k, i) => {
      const bad = k.kind;
      const prog = bad === 'filler' ? fillerK : bad ? wrongK : 0;
      k.strike.style.width = (ink[i] * prog) + 'px';
      k.strike.style.background = bad === 'filler' ? '#EF4444' : '#A79DFB';
      k.inner.style.color = bad && prog > .5 ? '#6f6986' : '#F7F5F0';
    });
    box.style.opacity = after ? 1 - swapOut : back;
    result.style.opacity = after ? swapIn * (1 - reset) : 0;
    result.style.transform = `translateY(${lerp(14, 0, swapIn)}px)`;
    head.textContent = t >= 4.6 && after ? 'What gets typed' : 'What you said';
    note.textContent = t < 1.2 || !after ? 'Talk the way you talk.'
      : t < 2.7 ? 'Fillers come out.'
      : t < 4.6 ? '\u201cScratch that\u201d is obeyed.'
      : 'Still your words, just clean.';
    head.style.opacity = note.style.opacity = after ? 1 - reset : back;
    [1.3, 2.8, 5.0].forEach((a, i) => {
      chips[i].style.opacity = after ? lerp(.14, 1, ramp(t, a, .35) * (1 - reset)) : .14;
    });
  };
}

/* ================= PIPELINE ================= */
function pipeline() {
  el(stage, 'frame');
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('width', 1000); svg.setAttribute('height', 470);
  svg.style.cssText = 'position:absolute;left:0;top:0';
  stage.appendChild(svg);
  const path = (d, dashed) => {
    const p = document.createElementNS(svgNS, 'path');
    p.setAttribute('d', d); p.setAttribute('fill', 'none');
    p.setAttribute('stroke', '#3a3550'); p.setAttribute('stroke-width', 4);
    if (dashed) p.setAttribute('stroke-dasharray', '10 9');
    svg.appendChild(p);
    return p;
  };

  el(stage, 'abs mono', at(48, 40, 'font-size:16px;font-weight:500;color:#A79DFB'), 'Online \u2014 the normal route');
  const offHead = el(stage, 'abs mono', at(172, 228, 'font-size:16px;font-weight:500;color:#A79DFB'), 'Fallback \u2014 when Groq transcription fails');
  const offSub = el(stage, 'abs', at(48, 426, 'font:400 16px Plex,monospace;color:#8d86a3'),
    'Optional one-click install, Windows only. Transcribes on your PC.');

  // solid route and dashed branch
  path('M248 140 H276');
  path('M508 140 H536');
  path('M768 140 H792');
  path('M148 186 V320 Q148 340 168 340 H276', true);
  path('M508 340 H536', true);
  path('M768 340 H860 Q880 340 880 320 V186', true);

  const node = (x, y, w, title, sub) => {
    const n = el(stage, 'abs', at(x, y, `width:${w}px;height:92px;border-radius:16px;border:2px solid #3a3550;background:#1d1a26;text-align:center`));
    el(n, '', 'font-size:27px;font-weight:600;line-height:30px;margin-top:17px;letter-spacing:-.015em', title);
    el(n, '', 'font:400 15px Plex,monospace;color:#a9a3bd;margin-top:6px', sub);
    return n;
  };
  const mic = node(48, 94, 200, 'Microphone', 'only while dictating');
  const whisper = node(276, 94, 232, 'Whisper', 'large-v3 on Groq');
  const llm = node(536, 94, 232, 'Cleanup', 'LLM on Groq');
  const paste = node(792, 94, 160, 'Paste', 'at cursor');
  const local = node(276, 294, 232, 'whisper.cpp', 'on your PC');
  const basic = node(536, 294, 232, 'Basic cleanup', 'fillers, snippets');

  const bead = el(stage, 'abs', 'width:18px;height:18px;border-radius:50%;background:#fff;box-shadow:0 0 0 7px rgba(109,94,242,.75)');

  // each route: list of legs; a leg either travels along points or rests in a node
  const travel = (pts, d) => ({ pts, d });
  const rest = (n, d) => ({ n, d });
  const online = [rest(mic, .7), travel([[248, 140], [276, 140]], .25), rest(whisper, .8), travel([[508, 140], [536, 140]], .25),
    rest(llm, .8), travel([[768, 140], [792, 140]], .25), rest(paste, .9)];
  const offline = [rest(mic, .6), travel([[148, 186], [148, 340], [276, 340]], .65), rest(local, .9), travel([[508, 340], [536, 340]], .25),
    rest(basic, .8), travel([[768, 340], [880, 340], [880, 186]], .65), rest(paste, .9)];
  const len = (r) => r.reduce((s, l) => s + l.d, 0);
  const T1 = len(online) + .3;

  function along(pts, k) {
    const seg = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
    let d = k * seg.reduce((a, b) => a + b, 0);
    for (let i = 0; i < seg.length; i++) {
      if (d <= seg[i] || i === seg.length - 1) {
        const f = clamp(d / seg[i]);
        return [lerp(pts[i][0], pts[i + 1][0], f), lerp(pts[i][1], pts[i + 1][1], f)];
      }
      d -= seg[i];
    }
  }

  const fn = (t) => {
    const isOff = t >= T1;
    const route = isOff ? offline : online;
    let u = isOff ? t - T1 : t;
    [mic, whisper, llm, paste, local, basic].forEach(n => { n.style.borderColor = '#3a3550'; n.style.background = '#1d1a26'; n.lastChild.style.color = '#a9a3bd'; });
    bead.style.display = 'none';
    for (const leg of route) {
      if (u < leg.d) {
        if (leg.n) { leg.n.style.borderColor = '#A79DFB'; leg.n.style.background = '#6D5EF2'; leg.n.lastChild.style.color = '#fff'; }
        else {
          const [x, y] = along(leg.pts, ease(u / leg.d));
          bead.style.display = 'block'; bead.style.left = (x - 9) + 'px'; bead.style.top = (y - 9) + 'px';
        }
        break;
      }
      u -= leg.d;
    }
    offHead.style.color = isOff ? '#fff' : '#77708c';
  };
  fn.duration = T1 + len(offline) + .3;
  return fn;
}

/* ---------- harness ---------- */
const SCENES = {
  hero:     { build: hero,     w: 1000, h: 480, scale: 1.6, fps: 20, duration: 8.6 },
  demo:     { build: demo,     w: 1000, h: 620, scale: 1.6, fps: 20, duration: 9.8 },
  cleanup:  { build: cleanup,  w: 1000, h: 476, scale: 1.6, fps: 20, duration: 9.2 },
  pipeline: { build: pipeline, w: 1000, h: 470, scale: 1.6, fps: 20 }
};
const cfg = SCENES[q.get('scene') || 'hero'];
const SCALE = cfg.scale;
window.ready = (async () => {
  const fonts = q.get('fonts');
  const faces = [['Poppins', 'Poppins-Medium', 500], ['Poppins', 'Poppins-SemiBold', 600], ['Poppins', 'Poppins-Bold', 700],
    ['Plex', 'IBMPlexMono-Regular', 400], ['Plex', 'IBMPlexMono-Medium', 500]];
  await Promise.all(faces.map(async ([family, file, weight]) => {
    const f = new FontFace(family, `url("${fonts}/${file}.ttf")`, { weight: String(weight) });
    document.fonts.add(await f.load());
  }));
  stage.style.width = cfg.w + 'px';
  stage.style.height = cfg.h + 'px';
  stage.style.transform = `scale(${SCALE})`;
  const render = cfg.build();
  window.seek = render;
  return { width: Math.round(cfg.w * SCALE), height: Math.round(cfg.h * SCALE), fps: cfg.fps, duration: cfg.duration || render.duration };
})();
