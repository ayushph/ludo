# Ludo — Progressive Web App

A complete, offline Ludo game built with plain HTML, CSS and JavaScript.
No backend, no database, no ads, no sign-up. Designed for iPad & iPhone
touchscreens (portrait **and** landscape) and installable to the Home Screen.

---

## Features

**Game modes**
- Solo vs 1–3 computer players
- Local pass-and-play for 2, 3 or 4 players
- Any mix of human and computer players on one device
- Computer difficulty: Easy, Medium, Hard (affects *decisions*, never the dice)

**Gameplay (standard Ludo rules)**
- Roll a 6 to release a token
- Extra turn on a 6 or on capturing an opponent
- Safe (★) squares and colored home columns
- Exact dice number required to reach home
- Three consecutive sixes cancel the third roll
- Turns with no legal move are skipped automatically
- Play continues for 2nd, 3rd and 4th place
- Customisable rules before each game

**Polish**
- 3D-style glossy tokens with shadows
- Animated dice roll and smooth step-by-step token movement
- Movable tokens are highlighted after each roll
- Clear current-turn indicator
- Winner confetti + celebration
- Dice / move / capture / win sounds (synthesised, no files) with on/off toggle
- Adjustable computer speed, optional auto-roll, custom player names
- Pause / resume / restart
- Auto-saves in progress (resume after closing)
- Match history and per-player statistics
- Fair, cryptographically-seeded dice for everyone

**PWA**
- Installable via Safari → **Share** → **Add to Home Screen**
- Opens standalone (no browser bars)
- Works fully offline after first load
- Custom app icon + manifest + service worker + Apple meta tags

---

## File structure

```
index.html          Entry point
manifest.json       PWA manifest
sw.js               Service worker (offline cache)
css/styles.css      All styling (responsive, light/touch optimised)
js/board.js         Board geometry & constants
js/storage.js       localStorage: saves, history, stats, settings
js/game.js          Game engine (rules, moves, captures)
js/ai.js            Computer player logic (3 difficulties)
js/ui.js            Rendering, animation, sound, confetti, turn loop
js/app.js           Menus, setup, settings, PWA registration
icons/              App icons (192, 512, 512-maskable, 180 Apple touch)
img/                Wood textures (board + frame)
splash/             iOS launch/splash screens for iPhone & iPad
```

> Keep the `img/` and `splash/` folders — the wooden board and the Add-to-Home-Screen
> launch screens come from them. Upload everything together.

---

## Deployment (upload & play on your iPad/iPhone)

The app is **100% static** — just host the files on any web server.

1. Upload the **entire folder** (keep the structure above) to your hosting,
   e.g. `https://yoursite.com/ludo/`.
2. Open that URL in **Safari** on your iPad or iPhone.
3. Tap the **Share** button → **Add to Home Screen**.
4. Launch it from the Home Screen — it opens full-screen and works offline.

> **Important:** a service worker (offline mode + install) only works over
> **HTTPS** (or `http://localhost`). Almost all hosts serve HTTPS by default.
> Opening `index.html` directly from the Files app (`file://`) will run the
> game but **not** offline-install it — serve it over HTTP(S).

### Free hosting options
- **Netlify Drop** – drag the folder onto <https://app.netlify.com/drop>
- **GitHub Pages**, **Cloudflare Pages**, **Vercel** – push/upload the folder
- Any shared/cPanel host – upload via FTP into a public folder

### Test locally first (optional, on a Mac)
```bash
cd ludo
python3 -m http.server 8000
```
Then open <http://localhost:8000> in a browser.

---

## Notes
- All data (saves, stats, history, settings) stays on your device in
  `localStorage`. Clearing Safari data for the site resets it.
- To change the app name/colors, edit `manifest.json` and the `<title>` /
  theme-color in `index.html`.
