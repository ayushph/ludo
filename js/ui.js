/* ===========================================================================
 * ui.js — Rendering, animation, sound, confetti, and the turn loop.
 * ======================================================================== */

const UI = (() => {
  let game = null;
  let settings = Storage.getSettings();
  let paused = false;
  let timers = [];
  const tokenEls = { red: [], green: [], yellow: [], blue: [] };
  let currentMoves = [];          // legal moves for the human to tap
  let acceptingInput = false;

  const $ = sel => document.querySelector(sel);
  const boardEl = () => $('#board');

  /* ---------- timers (cancellable on pause) ---------- */
  function later(fn, ms) { const id = setTimeout(fn, ms); timers.push(id); return id; }
  function clearTimers() { timers.forEach(clearTimeout); timers = []; }
  function cpuDelay() { return [900, 550, 260][settings.cpuSpeed] || 550; }

  /* ===================== SOUND (WebAudio, no files) ===================== */
  let actx = null;
  function audio() {
    if (!settings.sound) return null;
    if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
    if (actx.state === 'suspended') actx.resume();
    return actx;
  }
  function tone(freq, dur, type = 'sine', gain = 0.15, when = 0) {
    const a = audio(); if (!a) return;
    const o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.value = freq;
    o.connect(g); g.connect(a.destination);
    const t = a.currentTime + when;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, gain = 0.2) {
    const a = audio(); if (!a) return;
    const buf = a.createBuffer(1, a.sampleRate * dur, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const src = a.createBufferSource(); const g = a.createGain();
    src.buffer = buf; src.connect(g); g.connect(a.destination);
    g.gain.value = gain; src.start();
  }
  const Sound = {
    dice() { noise(0.18, 0.18); tone(180, 0.1, 'square', 0.08, 0.05); },
    step() { tone(520, 0.06, 'triangle', 0.1); },
    capture() { tone(400, 0.12, 'sawtooth', 0.14); tone(200, 0.22, 'sawtooth', 0.12, 0.08); },
    home() { tone(660, 0.1, 'sine', 0.14); tone(880, 0.16, 'sine', 0.14, 0.1); },
    win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, 'sine', 0.16, i * 0.12)); }
  };

  /* ===================== BOARD BUILD ===================== */
  function pct(v) { return (v / 15 * 100); }

  function buildBoard() {
    const b = boardEl();
    b.innerHTML = '';

    // --- base yards ---
    COLORS.forEach(color => {
      const box = BASE_BOX[color];
      const base = div('cell base c-' + color);
      place(base, box.r0, box.c0, 6, 6);
      base.style.borderRadius = '14px';
      b.appendChild(base);
      const yard = div('cell yard');
      yard.style.background = '#fff';
      place(yard, box.r0 + 1, box.c0 + 1, 4, 4);
      b.appendChild(yard);
    });

    // --- lookup maps ---
    const mainMap = {};
    MAIN_TRACK.forEach((rc, i) => { mainMap[rc[0] + ',' + rc[1]] = i; });
    const homeMap = {};
    COLORS.forEach(c => HOME_COLS[c].forEach(rc => { homeMap[rc[0] + ',' + rc[1]] = c; }));
    const startCells = {};
    COLORS.forEach(c => { const rc = MAIN_TRACK[START_INDEX[c]]; startCells[rc[0] + ',' + rc[1]] = c; });

    // --- cross path cells ---
    for (let r = 0; r < 15; r++) {
      for (let c = 0; c < 15; c++) {
        const onCross = (r >= 6 && r <= 8) || (c >= 6 && c <= 8);
        if (!onCross) continue;
        if (r >= 6 && r <= 8 && c >= 6 && c <= 8) continue; // center drawn separately
        const key = r + ',' + c;
        const cell = div('cell path');
        place(cell, r, c, 1, 1);
        if (homeMap[key]) cell.classList.add('c-' + homeMap[key]);
        else if (startCells[key]) { cell.classList.add('c-' + startCells[key]); cell.classList.add('start'); }
        else if (mainMap[key] !== undefined && SAFE_INDICES.has(mainMap[key])) cell.classList.add('star');
        b.appendChild(cell);
      }
    }

    // --- center triangles (with gradients) ---
    const SVGNS = 'http://www.w3.org/2000/svg';
    const art = document.createElementNS(SVGNS, 'svg');
    art.setAttribute('viewBox', '0 0 100 100');
    art.id = 'center-art';
    art.style.left = pct(6) + '%'; art.style.top = pct(6) + '%';
    art.style.width = pct(3) + '%'; art.style.height = pct(3) + '%';
    const defs = document.createElementNS(SVGNS, 'defs');
    const grads = {
      green: ['#45d793', '#138050'], yellow: ['#ffdd6b', '#cf9c10'],
      blue: ['#63a6ff', '#1b5fb8'], red: ['#ff6d5f', '#b5281c']
    };
    Object.entries(grads).forEach(([name, [a, c]]) => {
      const g = document.createElementNS(SVGNS, 'linearGradient');
      g.id = 'g-' + name; g.setAttribute('x1', '0'); g.setAttribute('y1', '0');
      g.setAttribute('x2', '1'); g.setAttribute('y2', '1');
      [[0, a], [1, c]].forEach(([o, col]) => {
        const s = document.createElementNS(SVGNS, 'stop');
        s.setAttribute('offset', o); s.setAttribute('stop-color', col); g.appendChild(s);
      });
      defs.appendChild(g);
    });
    art.appendChild(defs);
    const tris = [
      ['0,0 100,0 50,50', 'green'],
      ['100,0 100,100 50,50', 'yellow'],
      ['100,100 0,100 50,50', 'blue'],
      ['0,100 0,0 50,50', 'red']
    ];
    tris.forEach(([pts, name]) => {
      const p = document.createElementNS(SVGNS, 'polygon');
      p.setAttribute('points', pts); p.setAttribute('fill', 'url(#g-' + name + ')');
      p.setAttribute('stroke', 'rgba(0,0,0,.18)'); p.setAttribute('stroke-width', '0.5');
      art.appendChild(p);
    });
    b.appendChild(art);

    // --- gold center emblem ---
    const emblem = div('');
    emblem.id = 'center-emblem';
    const esz = 1.55;
    emblem.style.left = pct(7.5 - esz / 2) + '%';
    emblem.style.top = pct(7.5 - esz / 2) + '%';
    emblem.style.width = pct(esz) + '%';
    emblem.style.height = pct(esz) + '%';
    emblem.innerHTML = '<span>★</span>';
    b.appendChild(emblem);

    // --- tokens ---
    COLORS.forEach(c => { tokenEls[c] = []; });
    game.players.forEach(p => {
      p.tokens.forEach((t, i) => {
        const el = div('token ' + p.color);
        el.style.width = (0.66 / 15 * 100) + '%';
        el.style.height = (0.66 / 15 * 100) + '%';
        el.innerHTML = '<div class="eyes"><div class="eye l"></div><div class="eye r"></div></div>';
        el.addEventListener('click', () => onTokenTap(p.color, i));
        el.dataset.color = p.color; el.dataset.idx = i;
        b.appendChild(el);
        tokenEls[p.color][i] = el;
      });
    });

    renderTokens();
  }

  function div(cls) { const d = document.createElement('div'); d.className = cls; return d; }
  function place(el, r, c, h, w) {
    el.style.left = pct(c) + '%'; el.style.top = pct(r) + '%';
    el.style.width = pct(w) + '%'; el.style.height = pct(h) + '%';
  }

  /* cell-center position (percent) for a relative position */
  function relPct(color, rel, spot) {
    const rc = relToCell(color, rel, spot);
    return { left: pct(rc[1] + 0.5), top: pct(rc[0] + 0.5) };
  }

  function renderTokens() {
    // group tokens by target cell to fan out stacks
    const groups = {};
    game.players.forEach(p => {
      p.tokens.forEach((t, i) => {
        const rc = relToCell(p.color, t.rel, t.spot);
        const key = rc[0] + ',' + rc[1];
        (groups[key] = groups[key] || []).push({ color: p.color, idx: i, rel: t.rel });
      });
    });
    Object.values(groups).forEach(list => {
      const n = list.length;
      list.forEach((o, k) => {
        const el = tokenEls[o.color][o.idx];
        const base = relPct(o.color, o.rel, game.players.find(p => p.color === o.color).tokens[o.idx].spot);
        let dx = 0, dy = 0;
        if (n > 1 && o.rel >= 0) {              // fan out on shared track cells
          const ang = (Math.PI * 2 * k) / n;
          dx = Math.cos(ang) * 1.1; dy = Math.sin(ang) * 1.1;
        }
        el.style.left = (base.left + dx) + '%';
        el.style.top = (base.top + dy) + '%';
        el.style.zIndex = 5 + k;
      });
    });
  }

  /* ===================== DICE ===================== */
  const PIP = {
    1: [[50, 50]],
    2: [[28, 28], [72, 72]],
    3: [[28, 28], [50, 50], [72, 72]],
    4: [[28, 28], [72, 28], [28, 72], [72, 72]],
    5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
    6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]]
  };
  // rotation (deg) that brings each value to the front face
  const FACE_SHOW = { 1: [0, 0], 2: [-90, 0], 5: [90, 0], 3: [0, -90], 4: [0, 90], 6: [0, 180] };
  let diceSpin = { x: 0, y: 0 };

  function buildCube() {
    document.querySelectorAll('.cube').forEach(cube => {
      cube.innerHTML = '';
      for (let v = 1; v <= 6; v++) {
        const f = div('face f' + v);
        (PIP[v] || []).forEach(([x, y]) => {
          const p = div('pip'); p.style.left = x + '%'; p.style.top = y + '%'; f.appendChild(p);
        });
        cube.appendChild(f);
      }
    });
  }

  function showDie(n, animate, onlyCube) {
    const cubes = onlyCube ? [onlyCube] : document.querySelectorAll('.cube'); if (!cubes.length) return;
    const [bx, by] = FACE_SHOW[n] || [0, 0];
    if (animate) {
      // add a couple of full tumbles, then land exactly on face n
      diceSpin.x = Math.round((diceSpin.x + 720 + 360 * (Math.random() * 2 | 0)) / 360) * 360 + bx;
      diceSpin.y = Math.round((diceSpin.y + 720 + 360 * (Math.random() * 3 | 0)) / 360) * 360 + by;
      // settle flat & square (no leftover tilt); every die shows the same result
      cubes.forEach(cube => { cube.style.transform = `rotateX(${diceSpin.x}deg) rotateY(${diceSpin.y}deg)`; });
    } else {
      diceSpin.x = bx; diceSpin.y = by;
      cubes.forEach(cube => {
        cube.classList.add('instant');
        cube.style.transform = `rotateX(${bx}deg) rotateY(${by}deg)`;
        void cube.offsetWidth;
        cube.classList.remove('instant');
      });
    }
  }

  /* ===================== TURN LOOP ===================== */
  function startTurn() {
    if (paused || game.gameOver) return;
    acceptingInput = false;
    clearHighlights();
    game.phase = 'roll';
    game.dice = null;
    updatePanels();
    const p = game.current;
    setHint(p.type === 'cpu' ? p.name + ' is thinking…' : 'Tap to roll');
    enableDice(p.type === 'human' && !settings.autoRoll);

    if (p.type === 'cpu') later(doRoll, cpuDelay());
    else if (settings.autoRoll) later(doRoll, 450);
  }

  function enableDice(on) {
    document.querySelectorAll('.dice-scene').forEach(d => d.classList.toggle('disabled', !on));
  }

  // In landscape there is a die in each side gutter; each throw it tumbles to a
  // random spot within its own gutter (the empty space beside the board), like a
  // real die rolling on the table. In portrait a single die stays centered below.
  function placeDice(onlyEl) {
    const all = document.querySelectorAll('.dice-zone');
    const landscape = window.matchMedia('(orientation: landscape)').matches;
    if (!landscape) { all.forEach(z => { z.style.left = ''; z.style.top = ''; z.style.right = ''; }); return; }
    const board = $('#board'), area = document.querySelector('.play-area');
    if (!board || !area) return;
    const b = board.getBoundingClientRect(), a = area.getBoundingClientRect();
    const pad = 6;
    const only = onlyEl && onlyEl.closest ? onlyEl.closest('.dice-zone') : null;
    const zones = only ? [only] : Array.from(all);
    zones.forEach(z => {
      const r = z.getBoundingClientRect();
      const zw = r.width || 60, zh = r.height || 80;
      let gL, gR;
      if (z.dataset.side === 'right') { gL = (b.right - a.left); gR = a.width; }
      else { gL = 0; gR = (b.left - a.left); }
      const spanX = Math.max(0, (gR - gL) - zw - pad * 2);
      const spanY = Math.max(0, a.height - zh - pad * 2);
      z.style.right = 'auto';
      z.style.left = (gL + pad + Math.random() * spanX) + 'px';
      z.style.top = (pad + Math.random() * spanY) + 'px';
    });
  }

  // Keep the dice correctly placed when the orientation or size changes.
  window.addEventListener('resize', () => {
    if (window.matchMedia('(orientation: landscape)').matches) requestAnimationFrame(placeDice);
    else document.querySelectorAll('.dice-zone').forEach(z => { z.style.left = ''; z.style.top = ''; z.style.right = ''; });
  });

  function doRoll(scene) {
    if (paused || game.gameOver || game.phase !== 'roll') return;
    // `scene` is only a dice element when a roll was triggered by tapping it;
    // CPU/auto rolls pass nothing, so fall back to the first die.
    if (!scene || !scene.classList) scene = null;
    const target = scene || document.querySelector('.dice-scene');
    acceptingInput = false;
    enableDice(false);
    placeDice(target);                   // only the rolled die moves
    target.classList.remove('rolling'); void target.offsetWidth; target.classList.add('rolling');
    Sound.dice();

    const dice = rollDie();
    game.dice = dice;
    showDie(dice, true, target.querySelector('.cube'));  // only the tapped die tumbles
    later(() => resolveRoll(dice), 1220); // after the roll settles
  }

  function resolveRoll(dice) {
    if (paused || game.gameOver || game.phase !== 'roll') return;

    if (dice === 6) game.consecutiveSixes++; else game.consecutiveSixes = 0;

    if (game.rules.threeSixCancel && game.consecutiveSixes === 3) {
      setHint('Three sixes! Turn cancelled.');
      later(() => { game.nextPlayer(); Storage.saveGame(game.serialize()); startTurn(); }, 1000);
      return;
    }

    const moves = game.legalMoves(dice);
    if (moves.length === 0) {
      setHint('No valid moves.');
      later(() => { endMove(false); }, 900);
      return;
    }

    const p = game.current;
    if (p.type === 'cpu') {
      later(() => { performMove(AI.choose(game, dice, moves)); }, cpuDelay());
    } else if (game.rules.autoMoveSingle && moves.length === 1) {
      later(() => performMove(moves[0]), 320);
    } else {
      currentMoves = moves;
      game.phase = 'move';
      acceptingInput = true;
      highlightMovable(moves);
      setHint('Move a highlighted token');
    }
  }

  function onTokenTap(color, idx) {
    if (!acceptingInput || paused) return;
    if (color !== game.current.color) return;
    const move = currentMoves.find(m => m.tokenIdx === idx);
    if (!move) return;
    acceptingInput = false;
    clearHighlights();
    performMove(move);
  }

  async function performMove(move) {
    clearHighlights();
    const p = game.current;
    const t = p.tokens[move.tokenIdx];
    await animateTravel(p.color, move.tokenIdx, move.from, move.to, t.spot);
    const result = game.applyMove(move);

    const moverEl = tokenEls[p.color][move.tokenIdx];
    const rc = relToCell(p.color, move.to, t.spot);
    const lp = pct(rc[1] + 0.5), tp = pct(rc[0] + 0.5);
    // squash-and-stretch landing
    moverEl.classList.remove('land'); void moverEl.offsetWidth; moverEl.classList.add('land');
    setTimeout(() => moverEl.classList.remove('land'), 340);

    if (result.captured.length) {
      Sound.capture();
      result.captured.forEach(c => {
        const ce = tokenEls[c.color][c.tokenIdx];
        ce.classList.add('captured'); setTimeout(() => ce.classList.remove('captured'), 500);
      });
      happy(moverEl, 1000);
      showPop(lp, tp, pick(['Gotcha!', 'Boom!', 'Caught you!', 'Zap!']));
      starBurst(lp, tp);
    }
    if (result.home) {
      Sound.home();
      happy(moverEl, 1300);
      showPop(lp, tp, pick(['Home! ★', 'Made it!', 'Yay!']));
      starBurst(lp, tp);
    }

    renderTokens();
    updatePanels();
    Storage.saveGame(game.serialize());

    const extra = game.grantsExtraTurn(game.dice, result);
    later(() => endMove(extra), result.captured.length ? 420 : 140);
  }

  /* ---- kid-fun feedback ---- */
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function happy(el, ms) { el.classList.add('happy'); setTimeout(() => el.classList.remove('happy'), ms); }
  function showPop(lp, tp, text) {
    const b = boardEl(); const el = div('pop'); el.textContent = text;
    el.style.left = lp + '%'; el.style.top = tp + '%';
    b.appendChild(el); setTimeout(() => el.remove(), 1000);
  }
  function starBurst(lp, tp) {
    const b = boardEl(); const sz = b.clientWidth || 300;
    const cols = ['#f8e6a6', '#e8524b', '#2fae6b', '#3f7fe0', '#f0b43a'];
    for (let i = 0; i < 12; i++) {
      const s = div('spark'); s.style.left = lp + '%'; s.style.top = tp + '%';
      s.style.background = cols[i % cols.length]; s.style.transform = 'translate(-50%,-50%)';
      b.appendChild(s);
      const a = Math.PI * 2 * i / 12, d = sz * (0.05 + Math.random() * 0.045);
      s.animate([
        { transform: 'translate(-50%,-50%) scale(1) rotate(0deg)', opacity: 1 },
        { transform: `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d}px)) scale(.2) rotate(200deg)`, opacity: 0 }
      ], { duration: 680, easing: 'cubic-bezier(.2,.7,.3,1)' });
      setTimeout(() => s.remove(), 720);
    }
  }
  let blinkTimer = null;
  function startBlinking() {
    clearInterval(blinkTimer);
    blinkTimer = setInterval(() => {
      if (paused || !game) return;
      COLORS.forEach(c => (tokenEls[c] || []).forEach(el => {
        if (el && !el.classList.contains('captured') && Math.random() < 0.22) {
          el.classList.add('blink'); setTimeout(() => el.classList.remove('blink'), 150);
        }
      }));
    }, 2600);
  }

  function endMove(extra) {
    if (game.gameOver) { endGame(); return; }
    if (game.current.finished) { game.nextPlayer(); startTurn(); return; }
    if (extra) { game.phase = 'roll'; game.dice = null; startTurn(); }
    else { game.nextPlayer(); startTurn(); }
  }

  function animateTravel(color, idx, fromRel, toRel, spot) {
    return new Promise(resolve => {
      const el = tokenEls[color][idx];
      const seq = [];
      if (fromRel < 0) seq.push(0);
      else for (let r = fromRel + 1; r <= toRel; r++) seq.push(r);
      if (seq.length === 0) { resolve(); return; }
      el.style.zIndex = 20;
      let k = 0;
      const stepMs = settings.cpuSpeed === 2 ? 70 : 120;
      const walk = () => {
        if (paused) { later(walk, 150); return; }
        const r = seq[k];
        const pos = relPct(color, r, spot);
        el.style.left = pos.left + '%'; el.style.top = pos.top + '%';
        Sound.step();
        k++;
        if (k < seq.length) later(walk, stepMs);
        else later(resolve, stepMs);
      };
      walk();
    });
  }

  /* ===================== HIGHLIGHT ===================== */
  function highlightMovable(moves) {
    moves.forEach(m => tokenEls[game.current.color][m.tokenIdx].classList.add('movable'));
  }
  function clearHighlights() {
    document.querySelectorAll('.token.movable').forEach(e => e.classList.remove('movable'));
  }

  /* ===================== PANELS / HINTS ===================== */
  function updatePanels() {
    const panel = $('#players-panel');
    panel.innerHTML = '';
    game.players.forEach((p, i) => {
      const card = div('pcard');
      card.style.color = colorVar(p.color);
      if (i === game.turnIndex && !game.gameOver) card.classList.add('active');
      if (p.finished) card.classList.add('done');
      const home = p.tokens.filter(t => t.rel === HOME_POS).length;
      card.innerHTML =
        `<span class="dot" style="background:${colorVar(p.color)}"></span>
         <div class="pmeta"><div class="pname" style="color:var(--text)">${escapeHtml(p.name)}</div>
         <div class="psub">${p.type === 'cpu' ? 'CPU · ' + p.difficulty : 'Human'}</div></div>
         <div class="phome">${home}/4 🏠</div>`;
      panel.appendChild(card);
    });
    const ind = $('#turn-indicator');
    if (game.gameOver) { ind.textContent = 'Game over'; ind.style.background = ''; ind.style.color = ''; }
    else {
      const p = game.current;
      ind.textContent = (p.type === 'cpu' ? p.name : p.name) + "'s turn";
      ind.style.background = colorVar(p.color);
      ind.style.color = (p.color === 'yellow') ? '#222' : '#fff';
    }
  }
  function setHint(txt) { document.querySelectorAll('.dice-hint').forEach(h => { if (!h.hasAttribute('aria-hidden')) h.textContent = txt; }); }
  function colorVar(c) { return getComputedStyle(document.documentElement).getPropertyValue('--' + c).trim(); }
  function escapeHtml(s) { return String(s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m])); }

  /* ===================== GAME END ===================== */
  function endGame() {
    clearTimers();
    Storage.clearGame();
    Storage.recordResult(game.players, game.finishOrder);
    Storage.addHistory({
      date: Date.now(),
      players: game.players.map(p => ({ name: p.name, color: p.color, type: p.type })),
      order: game.finishOrder.slice()
    });
    updatePanels();
    Sound.win();
    confetti();
    const ranks = $('#winner-ranks'); ranks.innerHTML = '';
    const medals = ['🥇', '🥈', '🥉', '🏅'];
    game.finishOrder.forEach((color, i) => {
      const p = game.players.find(pl => pl.color === color);
      const li = document.createElement('li');
      li.innerHTML = `<span class="medal">${medals[i] || '•'}</span>
        <span class="dot" style="background:${colorVar(color)}"></span>
        <span>${escapeHtml(p.name)}</span>`;
      ranks.appendChild(li);
    });
    $('#winner-title').textContent =
      '🏆 ' + escapeHtml(game.players.find(p => p.color === game.finishOrder[0]).name) + ' wins!';
    openModal('modal-winner');
  }

  /* ===================== CONFETTI ===================== */
  function confetti() {
    const cv = $('#confetti'); const ctx = cv.getContext('2d');
    const screen = $('#screen-game');
    cv.width = screen.clientWidth; cv.height = screen.clientHeight;
    const cols = ['#e74c3c', '#27ae60', '#f1c40f', '#2e86de', '#ffffff', '#ff8ad8'];
    const parts = Array.from({ length: 160 }, () => ({
      x: Math.random() * cv.width, y: -20 - Math.random() * cv.height,
      r: 4 + Math.random() * 6, c: cols[(Math.random() * cols.length) | 0],
      vy: 2 + Math.random() * 4, vx: -2 + Math.random() * 4,
      rot: Math.random() * 6, vr: -0.2 + Math.random() * 0.4
    }));
    const end = Date.now() + 4500;
    (function frame() {
      ctx.clearRect(0, 0, cv.width, cv.height);
      parts.forEach(p => {
        p.x += p.vx; p.y += p.vy; p.rot += p.vr;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = p.c; ctx.fillRect(-p.r / 2, -p.r / 2, p.r, p.r * 0.6); ctx.restore();
        if (p.y > cv.height + 20) { p.y = -20; p.x = Math.random() * cv.width; }
      });
      if (Date.now() < end) requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, cv.width, cv.height);
    })();
  }

  /* ===================== MODALS ===================== */
  function openModal(id) { $('#' + id).classList.add('open'); }
  function closeModal(id) { $('#' + id).classList.remove('open'); }

  /* ===================== PUBLIC ===================== */
  function newGame(config) {
    game = new Game(config);
    paused = false; clearTimers();
    buildBoard();
    buildCube();
    startBlinking();
    updatePanels();
    showDie(1, false);
    requestAnimationFrame(placeDice);
    Storage.saveGame(game.serialize());
    startTurn();
  }

  function resumeSaved() {
    const data = Storage.loadGame();
    if (!data) return false;
    game = Game.deserialize(data);
    paused = false; clearTimers();
    buildBoard();
    buildCube();
    startBlinking();
    updatePanels();
    showDie(game.dice || 1, false);
    requestAnimationFrame(placeDice);
    // resume the loop depending on phase
    if (game.gameOver) { endGame(); return true; }
    if (game.phase === 'move' && game.current.type === 'human') {
      const moves = game.legalMoves(game.dice);
      currentMoves = moves; acceptingInput = true; highlightMovable(moves);
      setHint('Move a highlighted token');
    } else {
      startTurn();
    }
    return true;
  }

  function pause() {
    if (!game || game.gameOver) return;
    paused = true; clearTimers();
    openModal('modal-pause');
  }
  function unpause() {
    closeModal('modal-pause');
    if (!paused) return;
    paused = false;
    // resume appropriately
    if (game.phase === 'move' && game.current.type === 'human') {
      acceptingInput = true;
    } else if (game.phase === 'roll') {
      startTurn();
    }
  }

  function restart() {
    const cfg = { players: game.players.map(p => ({ color: p.color, type: p.type, name: p.name, difficulty: p.difficulty })), rules: game.rules };
    closeModal('modal-pause'); paused = false;
    newGame(cfg);
  }

  function setSettings(s) { settings = s; Storage.setSettings(s); }
  function getSettings() { return settings; }
  function hasGame() { return !!game; }
  function requestRoll(scene) { if (game && game.phase === 'roll' && game.current.type === 'human') doRoll(scene); }

  return {
    newGame, resumeSaved, pause, unpause, restart,
    openModal, closeModal, setSettings, getSettings, hasGame, requestRoll,
    drawDie: (n) => showDie(n, false)
  };
})();
