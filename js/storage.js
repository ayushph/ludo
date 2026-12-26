/* ===========================================================================
 * storage.js — localStorage persistence: saved game, history, stats, settings
 * ======================================================================== */

const Storage = (() => {
  const KEY_SAVE = 'ludo.save';
  const KEY_HISTORY = 'ludo.history';
  const KEY_STATS = 'ludo.stats';
  const KEY_SETTINGS = 'ludo.settings';
  const KEY_NAMES = 'ludo.names';

  function read(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }
  function write(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }
  function remove(key) {
    try { localStorage.removeItem(key); } catch (e) {}
  }

  return {
    saveGame(state) { write(KEY_SAVE, state); },
    loadGame() { return read(KEY_SAVE, null); },
    clearGame() { remove(KEY_SAVE); },
    hasSave() { return !!read(KEY_SAVE, null); },

    getHistory() { return read(KEY_HISTORY, []); },
    addHistory(entry) {
      const h = read(KEY_HISTORY, []);
      h.unshift(entry);
      write(KEY_HISTORY, h.slice(0, 50));
    },
    clearHistory() { remove(KEY_HISTORY); },

    getStats() { return read(KEY_STATS, {}); },
    recordResult(players, finishOrder) {
      const stats = read(KEY_STATS, {});
      players.forEach(p => {
        const name = p.name || COLOR_LABEL[p.color];
        if (!stats[name]) stats[name] = { games: 0, wins: 0, podiums: 0 };
        stats[name].games += 1;
        const rank = finishOrder.indexOf(p.color);
        if (rank === 0) stats[name].wins += 1;
        if (rank >= 0 && rank < 3) stats[name].podiums += 1;
      });
      write(KEY_STATS, stats);
    },
    clearStats() { remove(KEY_STATS); },

    getSettings() {
      return read(KEY_SETTINGS, { sound: true, autoRoll: false, cpuSpeed: 1 });
    },
    setSettings(s) { write(KEY_SETTINGS, s); },

    // remembered custom player names, keyed by color
    getNames() { return read(KEY_NAMES, {}); },
    setNames(map) { write(KEY_NAMES, map); }
  };
})();
