/* ===========================================================================
 * game.js — Ludo game engine. Pure logic, no DOM.
 * Token.rel:  -1 = in base, 0..50 = main track, 51..55 = home column, 56 = home
 * ======================================================================== */

function rollDie() {
  // Cryptographically-seeded uniform 1..6 when available, else Math.random.
  if (window.crypto && window.crypto.getRandomValues) {
    const a = new Uint32Array(1);
    // Rejection sampling to avoid modulo bias.
    const limit = Math.floor(0xFFFFFFFF / 6) * 6;
    let x;
    do { window.crypto.getRandomValues(a); x = a[0]; } while (x >= limit);
    return (x % 6) + 1;
  }
  return Math.floor(Math.random() * 6) + 1;
}

const DEFAULT_RULES = {
  sixToStart: true,         // must roll 6 (or 1, if openOnOne) to release a token
  openOnOne: true,          // a 1 can also release a token from base
  extraOnSix: true,         // extra turn after a 6
  extraOnCapture: true,     // extra turn after capturing
  extraOnHome: true,        // extra turn after sending a token home
  threeSixCancel: true,     // 3 consecutive sixes -> third cancelled, turn ends
  autoMoveSingle: true,     // auto-play when only one legal move
  blocking: false           // two own tokens form a block opponents can't pass
};

class Game {
  constructor(config) {
    // config: { players:[{color,type,name,difficulty}], rules }
    this.rules = Object.assign({}, DEFAULT_RULES, config.rules || {});
    this.players = config.players.map(p => ({
      color: p.color,
      type: p.type,            // 'human' | 'cpu'
      name: p.name || COLOR_LABEL[p.color],
      difficulty: p.difficulty || 'medium',
      tokens: [0, 1, 2, 3].map(i => ({ rel: -1, spot: i })),
      finished: false
    }));
    this.turnIndex = 0;        // index into this.players
    this.dice = null;
    this.consecutiveSixes = 0;
    this.finishOrder = [];     // colors in order of completion
    this.gameOver = false;
    this.phase = 'roll';       // 'roll' | 'move' | 'over'
    this.startedAt = Date.now();
  }

  get current() { return this.players[this.turnIndex]; }

  activeCount() { return this.players.length; }

  /* ---- token helpers ---- */
  tokenAtRelIsBlock(color, rel) {
    // true if 2+ of color's tokens occupy the same track cell
    if (rel < 0 || rel > 50) return false;
    const idx = relToMainIndex(color, rel);
    const p = this.players.find(pl => pl.color === color);
    return p.tokens.filter(t => t.rel >= 0 && t.rel <= 50 &&
      relToMainIndex(color, t.rel) === idx).length >= 2;
  }

  /* All legal moves for the current player with a given dice value. */
  legalMoves(dice) {
    const p = this.current;
    const moves = [];
    p.tokens.forEach((t, i) => {
      if (t.rel === HOME_POS) return;            // already home
      if (t.rel < 0) {
        if (dice === 6 || (this.rules.openOnOne && dice === 1) || !this.rules.sixToStart) {
          // can only come out if start cell not blocked by own block
          moves.push({ tokenIdx: i, from: t.rel, to: 0 });
        }
        return;
      }
      const to = t.rel + dice;
      if (to > HOME_POS) return;                 // must be exact to go home
      if (this.rules.blocking && this._pathBlocked(p.color, t.rel, to)) return;
      moves.push({ tokenIdx: i, from: t.rel, to });
    });
    return moves;
  }

  _pathBlocked(color, from, to) {
    // Is there an opponent block strictly between from and to on the track?
    for (let r = from + 1; r <= Math.min(to, 50); r++) {
      const idx = relToMainIndex(color, r);
      for (const op of this.players) {
        if (op.color === color) continue;
        const onCell = op.tokens.filter(t => t.rel >= 0 && t.rel <= 50 &&
          relToMainIndex(op.color, t.rel) === idx);
        if (onCell.length >= 2) return true;
      }
    }
    return false;
  }

  /* Apply a move; returns { captured:[...], home:boolean }. */
  applyMove(move) {
    const p = this.current;
    const t = p.tokens[move.tokenIdx];
    t.rel = move.to;
    const result = { captured: [], home: false };

    if (move.to === HOME_POS) {
      result.home = true;
    } else if (move.to <= 50) {
      const idx = relToMainIndex(p.color, move.to);
      const safe = SAFE_INDICES.has(idx);
      // Count own tokens here (a block protects even on non-safe cells)
      if (!safe) {
        for (const op of this.players) {
          if (op.color === p.color) continue;
          op.tokens.forEach((ot, oi) => {
            if (ot.rel >= 0 && ot.rel <= 50 &&
                relToMainIndex(op.color, ot.rel) === idx) {
              // send home
              ot.rel = -1;
              ot.spot = this._freeBaseSpot(op);
              result.captured.push({ color: op.color, tokenIdx: oi });
            }
          });
        }
      }
    }

    // Check player finished
    if (p.tokens.every(tk => tk.rel === HOME_POS) && !p.finished) {
      p.finished = true;
      this.finishOrder.push(p.color);
    }
    this._checkGameOver();
    return result;
  }

  _freeBaseSpot(player) {
    const used = new Set(player.tokens.filter(t => t.rel < 0).map(t => t.spot));
    for (let i = 0; i < 4; i++) if (!used.has(i)) return i;
    return 0;
  }

  _checkGameOver() {
    const remaining = this.players.filter(p => !p.finished);
    if (remaining.length <= 1) {
      // last player(s) take remaining ranks
      remaining.forEach(p => {
        if (!this.finishOrder.includes(p.color)) this.finishOrder.push(p.color);
      });
      this.gameOver = true;
      this.phase = 'over';
    }
  }

  /* Decide if the current player rolls again after a move. */
  grantsExtraTurn(dice, result) {
    if (this.rules.extraOnSix && dice === 6) return true;
    if (this.rules.extraOnCapture && result.captured.length) return true;
    if (this.rules.extraOnHome && result.home) return true;
    return false;
  }

  /* Advance to the next non-finished player. */
  nextPlayer() {
    this.consecutiveSixes = 0;
    const N = this.players.length;
    for (let k = 0; k < N; k++) {
      this.turnIndex = (this.turnIndex + 1) % N;
      if (!this.players[this.turnIndex].finished) break;
    }
    this.dice = null;
    this.phase = 'roll';
  }

  /* ---- serialization ---- */
  serialize() {
    return {
      rules: this.rules,
      players: this.players,
      turnIndex: this.turnIndex,
      dice: this.dice,
      consecutiveSixes: this.consecutiveSixes,
      finishOrder: this.finishOrder,
      gameOver: this.gameOver,
      phase: this.phase,
      startedAt: this.startedAt
    };
  }

  static deserialize(data) {
    const g = Object.create(Game.prototype);
    Object.assign(g, data);
    return g;
  }
}
