/* COIN CATCH — a tiny browser game built from ONE prompt.
 *
 * The prompt: "Build me a tiny browser game: a little robot catches falling
 * USDC coins and dodges the bugs. 60 seconds, three lives, score in dollars.
 * Make it juicy."
 *
 * Rules: coins fall from the sky. Catch one: +$0.10 (every 5th catch in a row
 * pays a $0.25 combo bonus). Miss a coin and the combo resets. Touch a bug and
 * you lose a life and the combo. Three lives, 60 seconds, highest dollar total
 * wins. Demo mode (?demo=1) plays a 12-second round with a scripted paddle so
 * the video can show a real run of the real game.
 *
 * Deterministic by design: one fixed seed drives every spawn, and the world
 * advances in fixed 1/60 s steps, so the same round always plays the same way.
 * No network, no assets, no dependencies — canvas 2D only.
 */
(function (global) {
  'use strict';

  var W = 1080, H = 1920;
  var PADDLE_Y = 1700, PADDLE_W = 230, PADDLE_H = 64;
  var STEP = 1 / 60;

  // Small seeded RNG (mulberry32): the whole round is reproducible.
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function createWorld(opts) {
    var rng = mulberry32(opts.seed);
    var stars = [];
    for (var i = 0; i < 130; i++) {
      stars.push({ x: rng() * W, y: rng() * 1500, r: 1 + rng() * 2.2, tw: rng() * 6.28 });
    }
    return {
      seed: opts.seed, duration: opts.duration, demo: !!opts.demo,
      rng: rng, stars: stars,
      t: 0, timeLeft: opts.duration,
      paddleX: W / 2, paddleVX: 0,
      coins: [], bugs: [], parts: [], floats: [],
      spawnIn: 0.6, spawnGap: 0.42,
      scoreCents: 0, combo: 0, caught: 0, missed: 0, bugsHit: 0,
      lives: 3, shake: 0, flash: 0, over: false, overAt: null,
      fallBase: 430, // px/s at the start, grows as the round goes on
    };
  }

  function spawn(world) {
    var roll = world.rng();
    var x = 70 + world.rng() * (W - 140);
    var speed = world.fallBase * (0.9 + world.rng() * 0.35);
    if (roll < 0.72) {
      world.coins.push({ x: x, y: -50, vy: speed, sway: world.rng() * 6.28, swayAmp: 24 + world.rng() * 40, r: 46 });
    } else {
      world.bugs.push({ x: x, y: -60, vy: speed * 0.92, sway: world.rng() * 6.28, swayAmp: 30 + world.rng() * 50, r: 52, rot: world.rng() * 6.28 });
    }
  }

  function burst(world, x, y, color, n) {
    for (var i = 0; i < n; i++) {
      var a = world.rng() * 6.283, sp = 120 + world.rng() * 320;
      world.parts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120, life: 0.55 + world.rng() * 0.3, max: 0.85, color: color, r: 4 + world.rng() * 6 });
    }
  }

  function addFloat(world, x, y, text, color, big) {
    // Stagger simultaneous callouts so they never print on top of each other.
    var near = 0;
    for (var i = 0; i < world.floats.length; i++) {
      if (Math.abs(world.floats[i].x - x) < 160) near++;
    }
    world.floats.push({ x: x, y: y - near * 56, text: text, color: color, life: 1.1, big: !!big });
  }

  // One fixed step. `paddle` is { dir: -1|0|1, target: number|null }.
  function stepWorld(world, paddle) {
    if (world.over) return;
    world.t += STEP;
    world.timeLeft = Math.max(0, world.duration - world.t);
    var progress = world.t / world.duration;
    world.fallBase = 430 + progress * 260;
    world.spawnGap = 0.42 - progress * 0.12;

    // Paddle: up to 1500 px/s. In demo mode the paddle chases the lowest coin.
    var target = paddle.target;
    if (target === null || target === undefined) {
      target = world.paddleX + paddle.dir * 1500 * STEP * 60;
    }
    var maxMove = 1500 * STEP;
    var dx = clamp(target - world.paddleX, -maxMove, maxMove);
    world.paddleX = clamp(world.paddleX + dx, PADDLE_W / 2 + 10, W - PADDLE_W / 2 - 10);
    world.paddleVX = dx / STEP;

    // Spawner.
    world.spawnIn -= STEP;
    if (world.spawnIn <= 0) { spawn(world); world.spawnIn = world.spawnGap; }

    // Coins.
    for (var i = world.coins.length - 1; i >= 0; i--) {
      var c = world.coins[i];
      c.y += c.vy * STEP;
      c.sway += STEP * 2.2;
      c.x += Math.sin(c.sway) * c.swayAmp * STEP;
      var px = world.paddleX, py = PADDLE_Y;
      if (Math.abs(c.x - px) < PADDLE_W / 2 + 20 && Math.abs(c.y - py) < 78) {
        world.coins.splice(i, 1);
        world.caught++;
        world.combo++;
        var bonus = (world.combo % 5 === 0);
        var gain = bonus ? 25 : 10;
        world.scoreCents += gain;
        burst(world, c.x, c.y, '#ffd34d', bonus ? 26 : 14);
        addFloat(world, c.x, c.y - 30, bonus ? 'COMBO +$0.25' : '+$0.10', bonus ? '#ff9ecf' : '#ffd34d', bonus);
        continue;
      }
      if (c.y > H + 60) {
        world.coins.splice(i, 1);
        world.missed++;
        if (world.combo > 0) addFloat(world, c.x, H - 260, 'MISS — combo lost', '#8b93b8', false);
        world.combo = 0;
      }
    }

    // Bugs.
    for (var j = world.bugs.length - 1; j >= 0; j--) {
      var b = world.bugs[j];
      b.y += b.vy * STEP;
      b.sway += STEP * 1.8;
      b.x += Math.sin(b.sway) * b.swayAmp * STEP;
      b.rot += STEP * 2.5;
      if (Math.abs(b.x - world.paddleX) < PADDLE_W / 2 + 10 && Math.abs(b.y - PADDLE_Y) < 82) {
        world.bugs.splice(j, 1);
        world.bugsHit++;
        world.lives--;
        world.combo = 0;
        world.shake = 0.45;
        world.flash = 0.35;
        burst(world, b.x, b.y, '#ff4d6d', 22);
        addFloat(world, b.x, b.y - 40, 'BUG! −1 LIFE', '#ff4d6d', true);
        if (world.lives <= 0) { world.over = true; world.overAt = world.t; }
        continue;
      }
      if (b.y > H + 70) world.bugs.splice(j, 1);
    }

    // Particles and floating texts.
    for (var k = world.parts.length - 1; k >= 0; k--) {
      var p = world.parts[k];
      p.x += p.vx * STEP; p.y += p.vy * STEP; p.vy += 900 * STEP; p.life -= STEP;
      if (p.life <= 0) world.parts.splice(k, 1);
    }
    for (var f = world.floats.length - 1; f >= 0; f--) {
      var fl = world.floats[f];
      fl.y -= 90 * STEP; fl.life -= STEP;
      if (fl.life <= 0) world.floats.splice(f, 1);
    }
    if (world.shake > 0) world.shake -= STEP;
    if (world.flash > 0) world.flash -= STEP;

    if (world.timeLeft <= 0 && !world.over) { world.over = true; world.overAt = world.t; }
  }

  // Demo paddle AI: dodge any bug closing in on the paddle first, then chase
  // the lowest coin on screen. Same game, same rules — just a steadier hand.
  // The dodge is STICKY: once a bug forces an escape, the paddle holds that
  // escape line until the bug has passed the paddle, instead of whipsawing
  // back into its path on the next step.
  function demoTarget(world) {
    var nearBugs = [];
    for (var i = 0; i < world.bugs.length; i++) {
      var b = world.bugs[i];
      var dy = PADDLE_Y - b.y;
      if (dy > 0 && dy < 650) nearBugs.push(b);
    }
    if (world.dodgeBug && world.bugs.indexOf(world.dodgeBug) !== -1 && world.dodgeBug.y < PADDLE_Y + 120) {
      return world.dodgeX;
    }
    world.dodgeBug = null;
    // A bug is a threat when it will reach the paddle line while we sit under it.
    for (var t = 0; t < nearBugs.length; t++) {
      var tb = nearBugs[t];
      if (Math.abs(tb.x - world.paddleX) < 300) {
        // Escape to whichever side leaves more room from every near bug.
        var left = clamp(world.paddleX - 360, PADDLE_W / 2 + 10, W - PADDLE_W / 2 - 10);
        var right = clamp(world.paddleX + 360, PADDLE_W / 2 + 10, W - PADDLE_W / 2 - 10);
        var clearance = function (x) {
          var m = 1e9;
          for (var k = 0; k < nearBugs.length; k++) m = Math.min(m, Math.abs(nearBugs[k].x - x));
          return m;
        };
        world.dodgeBug = tb;
        world.dodgeX = clearance(left) >= clearance(right) ? left : right;
        return world.dodgeX;
      }
    }
    // Chase the lowest coin that no bug is hovering over; fall back to the
    // lowest coin of all when every coin is guarded.
    var best = null, bestGuarded = null;
    for (var j = 0; j < world.coins.length; j++) {
      var c = world.coins[j];
      if (c.y >= PADDLE_Y - 40) continue;
      var guarded = false;
      for (var g = 0; g < nearBugs.length; g++) {
        var gb = nearBugs[g];
        if (Math.abs(gb.x - c.x) < 170 && gb.y > c.y - 600) { guarded = true; break; }
      }
      if (!guarded && (best === null || c.y > best.y)) best = c;
      if (bestGuarded === null || c.y > bestGuarded.y) bestGuarded = c;
    }
    var pick = best || bestGuarded;
    return pick ? pick.x : W / 2;
  }

  function drawWorld(world, ctx) {
    ctx.save();
    if (world.shake > 0) {
      var s = world.shake * 26;
      // Deterministic jitter: a function of time only, never the sim RNG,
      // so drawing a frame can never change the next spawn.
      ctx.translate(Math.sin(world.t * 91.7) * s, Math.cos(world.t * 113.3) * s);
    }
    // Night-sky background.
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0b1026'); bg.addColorStop(0.55, '#1b1040'); bg.addColorStop(1, '#2a0f45');
    ctx.fillStyle = bg; ctx.fillRect(-40, -40, W + 80, H + 80);
    // Stars.
    for (var i = 0; i < world.stars.length; i++) {
      var st = world.stars[i];
      var a = 0.35 + 0.4 * Math.abs(Math.sin(world.t * 1.5 + st.tw));
      ctx.globalAlpha = a; ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Floor glow.
    var fg = ctx.createLinearGradient(0, H - 320, 0, H);
    fg.addColorStop(0, 'rgba(196,28,131,0)'); fg.addColorStop(1, 'rgba(196,28,131,0.35)');
    ctx.fillStyle = fg; ctx.fillRect(0, H - 320, W, 320);
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(0, H - 180, W, 4);

    // Coins.
    for (var ci = 0; ci < world.coins.length; ci++) {
      var c = world.coins[ci];
      ctx.save(); ctx.translate(c.x, c.y);
      ctx.fillStyle = '#f5a623'; ctx.beginPath(); ctx.arc(0, 0, c.r, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.arc(0, 0, c.r - 8, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#7a4d00'; ctx.font = '900 56px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('$', 0, 3);
      ctx.restore();
    }
    // Bugs.
    for (var bi = 0; bi < world.bugs.length; bi++) {
      var b = world.bugs[bi];
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(Math.sin(b.rot) * 0.25);
      ctx.strokeStyle = '#ff4d6d'; ctx.lineWidth = 7; ctx.lineCap = 'round';
      for (var leg = 0; leg < 3; leg++) {
        var ly = -22 + leg * 22;
        ctx.beginPath(); ctx.moveTo(-b.r + 6, ly); ctx.lineTo(-b.r - 26, ly - 12); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(b.r - 6, ly); ctx.lineTo(b.r + 26, ly - 12); ctx.stroke();
      }
      ctx.fillStyle = '#d81b3f'; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#ff8fa3'; ctx.beginPath(); ctx.arc(-14, -12, 12, 0, 6.283); ctx.fill();
      ctx.beginPath(); ctx.arc(16, -12, 12, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#1c0a12';
      ctx.beginPath(); ctx.arc(-14, -12, 5, 0, 6.283); ctx.fill();
      ctx.beginPath(); ctx.arc(16, -12, 5, 0, 6.283); ctx.fill();
      ctx.strokeStyle = '#1c0a12'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(0, 8, 18, 0.25, Math.PI - 0.25); ctx.stroke();
      ctx.restore();
    }
    // Particles.
    for (var pi = 0; pi < world.parts.length; pi++) {
      var p = world.parts[pi];
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Robot paddle.
    var px = world.paddleX, lean = clamp(world.paddleVX / 1500, -1, 1) * 0.14;
    ctx.save(); ctx.translate(px, PADDLE_Y); ctx.rotate(lean);
    ctx.strokeStyle = '#ff8fc7'; ctx.lineWidth = 8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, -96); ctx.lineTo(0, -128); ctx.stroke();
    ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.arc(0, -136, 12, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#c41c83';
    roundRect(ctx, -PADDLE_W / 2, -58, PADDLE_W, 116, 34); ctx.fill();
    ctx.fillStyle = '#8f0f63';
    roundRect(ctx, -PADDLE_W / 2, 34, PADDLE_W, 24, 12); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(-42, -8, 17, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.arc(42, -8, 17, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#191419';
    ctx.beginPath(); ctx.arc(-38, -8, 8, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.arc(46, -8, 8, 0, 6.283); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(0, 6, 34, 0.2, Math.PI - 0.2); ctx.stroke();
    ctx.restore();
    // Floating texts (x clamped so a callout at the screen edge stays readable).
    for (var fi = 0; fi < world.floats.length; fi++) {
      var fl = world.floats[fi];
      ctx.globalAlpha = clamp(fl.life, 0, 1);
      ctx.font = fl.big ? '900 54px system-ui, sans-serif' : '900 44px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = fl.color; ctx.fillText(fl.text, clamp(fl.x, 260, W - 260), fl.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    drawHUD(world, ctx);
    if (world.flash > 0) {
      ctx.fillStyle = 'rgba(255,40,80,' + (world.flash * 0.5).toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
    }
    if (world.over) drawGameOver(world, ctx);
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawHUD(world, ctx) {
    ctx.save();
    ctx.textBaseline = 'middle';
    // Score.
    ctx.fillStyle = 'rgba(10,10,30,0.55)';
    roundRect(ctx, 36, 36, 560, 150, 28); ctx.fill();
    ctx.fillStyle = '#8b93b8'; ctx.font = '700 34px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('SCORE', 66, 76);
    ctx.fillStyle = '#ffffff'; ctx.font = '900 74px system-ui, sans-serif';
    ctx.fillText('$' + (world.scoreCents / 100).toFixed(2), 64, 138);
    // Timer.
    ctx.fillStyle = 'rgba(10,10,30,0.55)';
    roundRect(ctx, W - 300, 36, 264, 150, 28); ctx.fill();
    ctx.fillStyle = '#8b93b8'; ctx.font = '700 34px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('TIME', W - 168, 76);
    var tLeft = Math.ceil(world.timeLeft - 1e-6); // epsilon: 9.0000001 must read 9, not 10
    ctx.fillStyle = tLeft <= 10 ? '#ff5c7a' : '#ffffff'; ctx.font = '900 74px system-ui, sans-serif';
    ctx.fillText(tLeft + 's', W - 168, 138);
    // Lives.
    ctx.textAlign = 'left';
    for (var i = 0; i < 3; i++) {
      var hx = 66 + i * 62, hy = 224;
      ctx.fillStyle = i < world.lives ? '#ff4d6d' : 'rgba(255,255,255,0.18)';
      heart(ctx, hx, hy, 24);
    }
    // Combo badge.
    if (world.combo >= 2) {
      ctx.fillStyle = '#c41c83';
      roundRect(ctx, W - 300, 210, 264, 72, 36); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.font = '900 40px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('COMBO ×' + world.combo, W - 168, 247);
    }
    ctx.restore();
  }

  function heart(ctx, x, y, s) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s / 24, s / 24);
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.bezierCurveTo(-26, -12, -12, -26, 0, -12);
    ctx.bezierCurveTo(12, -26, 26, -12, 0, 8);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawGameOver(world, ctx) {
    ctx.fillStyle = 'rgba(8,8,24,0.72)'; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff'; ctx.font = '900 110px system-ui, sans-serif';
    ctx.fillText(world.lives <= 0 ? 'GAME OVER' : "TIME'S UP!", W / 2, 700);
    ctx.fillStyle = '#ffd34d'; ctx.font = '900 150px system-ui, sans-serif';
    ctx.fillText('$' + (world.scoreCents / 100).toFixed(2), W / 2, 880);
    ctx.fillStyle = '#c9cede'; ctx.font = '700 46px system-ui, sans-serif';
    ctx.fillText(world.caught + ' coins · ' + world.bugsHit + ' bugs hit · ' + world.missed + ' missed', W / 2, 1010);
    ctx.fillStyle = '#ff8fc7'; ctx.font = '900 52px system-ui, sans-serif';
    ctx.fillText('one prompt. one game.', W / 2, 1130);
    ctx.fillStyle = '#ffffff'; ctx.font = '700 40px system-ui, sans-serif';
    ctx.fillText('play it — link in the post', W / 2, 1210);
  }

  // Public API: create a game bound to a canvas, step it live, or render any
  // instant of the deterministic demo round for the video capture.
  function create(opts) {
    var canvas = document.getElementById('game');
    var ctx = canvas.getContext('2d');
    var world = createWorld(opts);
    var renderedT = 0;
    var api = {
      world: world,
      liveStep: function (dt, dir, target) {
        if (world.over) { drawWorld(world, ctx); return; }
        var steps = Math.max(1, Math.round(dt / STEP));
        for (var i = 0; i < steps; i++) stepWorld(world, { dir: dir, target: target });
        drawWorld(world, ctx);
      },
      renderAt: function (t) {
        if (t < renderedT - 1e-9) { world = createWorld(opts); renderedT = 0; }
        while (renderedT + 1e-9 < t) {
          stepWorld(world, { dir: 0, target: demoTarget(world) });
          renderedT += STEP;
        }
        drawWorld(world, ctx);
        return world;
      },
      scoreAt: function (t) {
        var w = api.renderAt(t);
        return { cents: w.scoreCents, dollars: (w.scoreCents / 100).toFixed(2), caught: w.caught, missed: w.missed, bugsHit: w.bugsHit, lives: w.lives };
      },
    };
    return api;
  }

  // Headless helper used by the video's payoff scene: simulate a demo round
  // without a canvas and return its final numbers.
  function simulate(opts) {
    var world = createWorld(opts);
    var guard = 0;
    while (!world.over && guard < 60 * (opts.duration + 2)) {
      stepWorld(world, { dir: 0, target: demoTarget(world) });
      guard++;
    }
    return { cents: world.scoreCents, dollars: (world.scoreCents / 100).toFixed(2), caught: world.caught, missed: world.missed, bugsHit: world.bugsHit, lives: world.lives, overAt: world.overAt };
  }

  global.CoinCatch = { create: create, simulate: simulate };
})(typeof window !== 'undefined' ? window : globalThis);
