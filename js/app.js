/* ===========================================================================
 * app.js — Menu flow, setup screen, settings, stats/history, PWA wiring.
 * ======================================================================== */
(() => {
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));

  function show(id) {
    $$('.screen').forEach(s => s.classList.remove('active'));
    $('#' + id).classList.add('active');
  }

  /* ---------------- setup state ---------------- */
  let playerCount = 4;
  let mode = 'local';
  const seatState = {};   // color -> {type, name, difficulty}

  const RULE_DEFS = [
    ['sixToStart', 'Need 6 (or 1) to start'],
    ['openOnOne', 'Open on a 1 or a 6'],
    ['extraOnSix', 'Extra turn on a six'],
    ['extraOnCapture', 'Extra turn on capture'],
    ['extraOnHome', 'Extra turn reaching home'],
    ['threeSixCancel', 'Three sixes cancel turn'],
    ['autoMoveSingle', 'Auto-play when one move'],
    ['blocking', 'Blocks stop opponents']
  ];
  const rules = Object.assign({}, DEFAULT_RULES);

  function buildRules() {
    const grid = $('#rules-grid'); grid.innerHTML = '';
    RULE_DEFS.forEach(([key, label]) => {
      const row = document.createElement('label');
      row.className = 'toggle-row';
      row.innerHTML = `<span>${label}</span><input type="checkbox" ${rules[key] ? 'checked' : ''}>`;
      row.querySelector('input').addEventListener('change', e => { rules[key] = e.target.checked; });
      grid.appendChild(row);
    });
  }

  function seatsForCount(n) { return SEAT_LAYOUT[n]; }

  function buildSeats() {
    const seats = seatsForCount(playerCount);
    const wrap = $('#seats'); wrap.innerHTML = '';
    seats.forEach((color, i) => {
      if (!seatState[color]) {
        seatState[color] = {
          type: (mode === 'solo' && i > 0) ? 'cpu' : 'human',
          name: (Storage.getNames()[color] || ''),
          difficulty: 'medium'
        };
      } else if (mode === 'solo') {
        seatState[color].type = i === 0 ? 'human' : 'cpu';
      }
      const st = seatState[color];
      const defName = st.name || (st.type === 'cpu' ? 'Computer ' + COLOR_LABEL[color] : COLOR_LABEL[color]);

      const seat = document.createElement('div');
      seat.className = 'seat';
      seat.innerHTML = `
        <span class="dot" style="background:var(--${color})"></span>
        <div class="type-toggle" data-color="${color}">
          <button data-type="human" class="${st.type === 'human' ? 'on' : ''}">You</button>
          <button data-type="cpu" class="${st.type === 'cpu' ? 'on' : ''}">CPU</button>
        </div>
        <input type="text" maxlength="14" placeholder="${COLOR_LABEL[color]}" value="${st.name}">
        <select class="diff" ${st.type === 'cpu' ? '' : 'disabled'} style="${st.type === 'cpu' ? '' : 'display:none'}">
          <option value="easy">Easy</option>
          <option value="medium">Medium</option>
          <option value="hard">Hard</option>
        </select>`;
      seat.querySelector('select').value = st.difficulty;

      seat.querySelectorAll('.type-toggle button').forEach(btn => {
        btn.addEventListener('click', () => {
          st.type = btn.dataset.type;
          buildSeats();
        });
      });
      seat.querySelector('input').addEventListener('input', e => { st.name = e.target.value; });
      seat.querySelector('select').addEventListener('change', e => { st.difficulty = e.target.value; });
      wrap.appendChild(seat);
    });
  }

  function startConfigured() {
    const seats = seatsForCount(playerCount);
    const players = seats.map(color => {
      const st = seatState[color];
      return {
        color,
        type: st.type,
        name: (st.name || '').trim() || (st.type === 'cpu' ? 'CPU ' + COLOR_LABEL[color] : COLOR_LABEL[color]),
        difficulty: st.difficulty
      };
    });
    // remember custom names for next run
    const nameMap = Storage.getNames();
    seats.forEach(color => {
      const nm = (seatState[color].name || '').trim();
      if (nm) nameMap[color] = nm;
    });
    Storage.setNames(nameMap);
    show('screen-game');
    UI.newGame({ players, rules });
  }

  /* ---------------- menu buttons ---------------- */
  $$('#screen-menu [data-mode]').forEach(btn => {
    btn.addEventListener('click', () => {
      mode = btn.dataset.mode;
      playerCount = mode === 'solo' ? 2 : 4;
      // reset solo seat types
      Object.keys(seatState).forEach(c => delete seatState[c]);
      $('#setup-title').textContent = mode === 'solo' ? 'Solo vs Computer' : 'Pass & Play';
      syncCountSeg();
      buildSeats(); buildRules();
      show('screen-setup');
    });
  });

  function syncCountSeg() {
    $$('#seg-count button').forEach(b => b.classList.toggle('on', +b.dataset.count === playerCount));
  }

  $('#btn-resume').addEventListener('click', () => {
    show('screen-game');
    if (!UI.resumeSaved()) show('screen-menu');
  });

  $('#setup-back').addEventListener('click', () => show('screen-menu'));

  $$('#seg-count button').forEach(b => {
    b.addEventListener('click', () => {
      playerCount = +b.dataset.count;
      syncCountSeg();
      buildSeats();
    });
  });

  $('#btn-start').addEventListener('click', startConfigured);

  /* ---------------- game controls ---------------- */
  document.querySelectorAll('.dice-scene').forEach(d => d.addEventListener('click', () => UI.requestRoll(d)));
  $('#btn-pause').addEventListener('click', () => UI.pause());

  function refreshSoundIcon() {
    $('#btn-sound').textContent = UI.getSettings().sound ? '🔊' : '🔇';
  }
  $('#btn-sound').addEventListener('click', () => {
    const s = UI.getSettings(); s.sound = !s.sound; UI.setSettings(s); refreshSoundIcon();
  });

  /* pause modal */
  $('#pause-resume').addEventListener('click', () => UI.unpause());
  $('#pause-restart').addEventListener('click', () => UI.restart());
  $('#pause-menu').addEventListener('click', () => { UI.closeModal('modal-pause'); location.reload(); });
  $('#pause-settings').addEventListener('click', () => { loadSettingsModal(); UI.openModal('modal-settings'); });

  /* settings modal */
  function loadSettingsModal() {
    const s = UI.getSettings();
    $('#set-sound').checked = s.sound;
    $('#set-autoroll').checked = s.autoRoll;
    $('#set-speed').value = s.cpuSpeed;
  }
  function saveSettingsModal() {
    const s = UI.getSettings();
    s.sound = $('#set-sound').checked;
    s.autoRoll = $('#set-autoroll').checked;
    s.cpuSpeed = +$('#set-speed').value;
    UI.setSettings(s); refreshSoundIcon();
  }
  ['#set-sound', '#set-autoroll', '#set-speed'].forEach(sel =>
    $(sel).addEventListener('change', saveSettingsModal));
  $('#settings-close').addEventListener('click', () => UI.closeModal('modal-settings'));

  /* winner modal */
  $('#winner-again').addEventListener('click', () => { UI.closeModal('modal-winner'); UI.restart(); });
  $('#winner-menu').addEventListener('click', () => location.reload());

  /* info modal (stats / history / how-to) */
  $('#info-close').addEventListener('click', () => UI.closeModal('modal-info'));

  $('#btn-stats').addEventListener('click', () => {
    const stats = Storage.getStats();
    $('#info-title').textContent = 'Statistics';
    const names = Object.keys(stats);
    let html = names.length ? '' : '<p>No games played yet.</p>';
    names.sort((a, b) => stats[b].wins - stats[a].wins).forEach(n => {
      const s = stats[n];
      const rate = s.games ? Math.round(s.wins / s.games * 100) : 0;
      html += `<div class="stat-row"><strong>${esc(n)}</strong><span>${s.wins}W / ${s.games} games · ${rate}%</span></div>`;
    });
    if (names.length) html += `<button class="btn btn-danger" id="clear-stats" style="margin-top:14px">Clear Statistics</button>`;
    $('#info-body').innerHTML = html;
    const cs = $('#clear-stats'); if (cs) cs.addEventListener('click', () => { Storage.clearStats(); $('#btn-stats').click(); });
    UI.openModal('modal-info');
  });

  $('#btn-history').addEventListener('click', () => {
    const h = Storage.getHistory();
    $('#info-title').textContent = 'Match History';
    let html = h.length ? '' : '<p>No matches recorded yet.</p>';
    h.forEach(m => {
      const d = new Date(m.date);
      const winner = m.players.find(p => p.color === m.order[0]);
      html += `<div class="stat-row"><span>${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
        <strong style="color:var(--${m.order[0]})">${esc(winner ? winner.name : COLOR_LABEL[m.order[0]])} 🏆</strong></div>`;
    });
    if (h.length) html += `<button class="btn btn-danger" id="clear-hist" style="margin-top:14px">Clear History</button>`;
    $('#info-body').innerHTML = html;
    const ch = $('#clear-hist'); if (ch) ch.addEventListener('click', () => { Storage.clearHistory(); $('#btn-history').click(); });
    UI.openModal('modal-info');
  });

  $('#btn-howto').addEventListener('click', () => {
    $('#info-title').textContent = 'How to Play';
    $('#info-body').innerHTML = `
      <h3>Goal</h3><p>Move all four of your tokens from your base, around the board, into your home column — first to get all four home wins.</p>
      <h3>Rules</h3>
      <ul>
        <li>Roll a <b>6</b> to release a token from base.</li>
        <li>Roll again after a <b>6</b> or after <b>capturing</b> an opponent.</li>
        <li>Land on an opponent (off a safe ★ square) to send it back to base.</li>
        <li>You need the <b>exact</b> number to reach home.</li>
        <li>Three sixes in a row cancels the third roll.</li>
        <li>Turns with no legal move are skipped automatically.</li>
      </ul>
      <h3>Tips</h3><p>Star squares are safe. Keep two tokens together for protection, and chase trailing opponents.</p>`;
    UI.openModal('modal-info');
  });

  function esc(s) { return String(s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m])); }

  /* ---------------- PWA ---------------- */
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    });
  }
  let deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault(); deferredPrompt = e;
    const b = $('#btn-install'); b.hidden = false;
    b.onclick = async () => { b.hidden = true; deferredPrompt.prompt(); deferredPrompt = null; };
  });

  /* ---------------- boot ---------------- */
  refreshSoundIcon();
  if (Storage.hasSave()) $('#btn-resume').hidden = false;
})();
