/* ===========================================================================
 * ai.js — Computer player decision making.
 * Difficulty affects decisions ONLY, never the dice (dice stay fair).
 *   easy:   mostly random, light preference for captures
 *   medium: greedy heuristic (capture > home > safe > advance)
 *   hard:   weighted scoring incl. danger avoidance & opponent progress
 * ======================================================================== */

const AI = (() => {

  function choose(game, dice, moves) {
    const diff = game.current.difficulty || 'medium';
    if (moves.length === 1) return moves[0];
    if (diff === 'easy') return chooseEasy(game, dice, moves);
    if (diff === 'hard') return chooseHard(game, dice, moves);
    return chooseMedium(game, dice, moves);
  }

  function chooseEasy(game, dice, moves) {
    // 60% of the time take an obvious capture, otherwise random.
    const caps = moves.filter(m => capturesCount(game, m) > 0);
    if (caps.length && Math.random() < 0.6) return pick(caps);
    return pick(moves);
  }

  function chooseMedium(game, dice, moves) {
    let best = null, bestScore = -Infinity;
    for (const m of moves) {
      let s = 0;
      s += capturesCount(game, m) * 120;
      if (m.to === HOME_POS) s += 100;
      if (m.from < 0) s += 50;                       // bring token out
      if (willBeSafe(game, m)) s += 25;
      s += m.to;                                      // progress
      if (s > bestScore) { bestScore = s; best = m; }
    }
    return best;
  }

  function chooseHard(game, dice, moves) {
    let best = null, bestScore = -Infinity;
    for (const m of moves) {
      const s = scoreHard(game, dice, m);
      if (s > bestScore) { bestScore = s; best = m; }
    }
    return best;
  }

  function scoreHard(game, dice, m) {
    const p = game.current;
    let s = 0;

    // Capturing — weight by how far the victim had progressed.
    const victims = capturedVictims(game, m);
    victims.forEach(v => { s += 150 + v.rel * 2; });

    // Reaching home.
    if (m.to === HOME_POS) s += 140;

    // Entering the home column (safe + near goal).
    if (m.to >= 51 && m.to < HOME_POS) s += 60 + (m.to - 51) * 5;

    // Releasing a token from base is valuable (more mobility).
    if (m.from < 0) s += 55;

    // Escaping danger: is the token currently threatened?
    if (m.from >= 0 && isThreatened(game, p.color, m.from)) s += 70;

    // Landing on a safe square.
    if (willBeSafe(game, m)) s += 35;

    // Landing where it could be captured next turn is risky.
    if (!willBeSafe(game, m) && m.to <= 50 && threatAt(game, p.color, m.to)) {
      s -= 45;
    }

    // General progress.
    s += m.to * 1.2;

    return s;
  }

  /* ---- helpers ---- */
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  function capturesCount(game, m) { return capturedVictims(game, m).length; }

  function capturedVictims(game, m) {
    const p = game.current;
    const victims = [];
    if (m.to > 50) return victims;
    const idx = relToMainIndex(p.color, m.to);
    if (SAFE_INDICES.has(idx)) return victims;
    for (const op of game.players) {
      if (op.color === p.color) continue;
      op.tokens.forEach(ot => {
        if (ot.rel >= 0 && ot.rel <= 50 &&
            relToMainIndex(op.color, ot.rel) === idx) {
          victims.push({ color: op.color, rel: ot.rel });
        }
      });
    }
    return victims;
  }

  function willBeSafe(game, m) {
    const p = game.current;
    return isSafeRel(p.color, m.to);
  }

  // Is any opponent 1..6 behind this cell and able to land on it?
  function threatAt(game, color, rel) {
    if (rel < 0 || rel > 50) return false;
    const idx = relToMainIndex(color, rel);
    if (SAFE_INDICES.has(idx)) return false;
    for (const op of game.players) {
      if (op.color === color) continue;
      for (const ot of op.tokens) {
        if (ot.rel < 0 || ot.rel > 50) continue;
        const oIdx = relToMainIndex(op.color, ot.rel);
        let diff = (idx - oIdx + TRACK_LEN) % TRACK_LEN;
        if (diff >= 1 && diff <= 6) return true;
      }
    }
    return false;
  }

  function isThreatened(game, color, rel) { return threatAt(game, color, rel); }

  return { choose };
})();
