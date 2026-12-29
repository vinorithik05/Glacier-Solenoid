(() => {
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  // UI elements
  const hud = document.getElementById('hud');
  const chargeWrap = document.getElementById('chargeWrap');
  const chargeFill = document.getElementById('chargeFill');
  const scoreVal = document.getElementById('scoreVal');
  const bridgeVal = document.getElementById('bridgeVal');
  const bestVal = document.getElementById('bestVal');
  const startScreen = document.getElementById('startScreen');
  const gameOverScreen = document.getElementById('gameOverScreen');
  const finalScore = document.getElementById('finalScore');
  const finalBridges = document.getElementById('finalBridges');
  const finalBest = document.getElementById('finalBest');
  const startBtn = document.getElementById('startBtn');
  const restartBtn = document.getElementById('restartBtn');

  const W = canvas.width;
  const H = canvas.height;
  const PX = 4; // Pixel-art grid size for crisp alpine visuals
  const snap = (v) => Math.round(v / PX) * PX;
  const GROUND_Y = 396;
  const STORAGE_KEY = 'crevasse_bridge_solenoid_best';

  // Precomputed stars & distant mountain profiles for deterministic pixel-art scenery
  const stars = Array.from({ length: 48 }, () => ({
    x: snap(Math.random() * W),
    y: snap(Math.random() * 210),
    s: Math.random() > 0.75 ? PX * 2 : PX,
    phase: Math.random() * Math.PI * 2
  }));

  function buildMountainProfile(count, span, baseY, minH, maxH) {
    const peaks = [];
    for (let i = 0; i < count; i++) {
      peaks.push({
        x: i * span,
        w: span * (1.05 + (i % 3) * 0.2),
        h: minH + ((i * 73) % 100) / 100 * (maxH - minH),
        baseY
      });
    }
    return peaks;
  }

  const farPeaks = buildMountainProfile(8, 190, 320, 120, 210);
  const midPeaks = buildMountainProfile(9, 150, 360, 95, 165);
  const nearPeaks = buildMountainProfile(10, 120, 396, 60, 115);

  function drawPixelRect(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(snap(x), snap(y), snap(w), snap(h));
  }

  function drawPixelPeak(peak, offsetX, rockLight, rockDark, snowLight, snowShade) {
    const px = peak.x - offsetX;
    const halfW = peak.w / 2;
    const topY = peak.baseY - peak.h;
    const step = PX * 2;
    const rows = Math.ceil(peak.h / step);

    for (let r = 0; r < rows; r++) {
      const t = r / rows;
      const y = topY + r * step;
      const w = Math.max(step, t * peak.w);
      const left = px + halfW - w / 2;
      const mid = px + halfW;

      // Shadowed right slope
      ctx.fillStyle = rockDark;
      ctx.fillRect(snap(mid), snap(y), snap(w / 2), step);
      // Lit left slope
      ctx.fillStyle = rockLight;
      ctx.fillRect(snap(left), snap(y), snap(w / 2 + step * 0.5), step);

      // Jagged pixel snow cap on upper 42% of peak
      if (t < 0.44) {
        const jagged = ((r * 17 + Math.round(peak.x)) % 3) * PX;
        ctx.fillStyle = snowLight;
        ctx.fillRect(snap(left), snap(y), snap(w * 0.52), step);
        ctx.fillStyle = snowShade;
        ctx.fillRect(snap(mid - PX), snap(y), snap(w * 0.52 - jagged * 0.4), step);
      }
    }
  }

  // Game state
  let mode = 'start'; // 'start' | 'idle' | 'charging' | 'lowering' | 'walking' | 'falling' | 'scrolling' | 'gameover'
  let score = 0;
  let bridges = 0;
  let best = Number(localStorage.getItem(STORAGE_KEY) || 0);
  let cameraX = 0;
  let targetCameraX = 0;
  let isHolding = false;
  let perfectFlash = 0;
  let floatingText = null;
  let particles = [];
  let snow = [];

  // Entities
  let platforms = [];
  let player = { x: 0, y: GROUND_Y, vy: 0, radius: 13 };
  let bridge = { x: 0, length: 0, angle: -Math.PI / 2, maxLen: 460, active: false };

  function initSnow() {
    snow = Array.from({ length: 65 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      r: 1 + Math.random() * 2.2,
      vx: -18 - Math.random() * 20,
      vy: 20 + Math.random() * 35,
      a: 0.2 + Math.random() * 0.55
    }));
  }

  function createPlatform(x, width) {
    return {
      x,
      width,
      coreOffset: width * 0.5,
      coreWidth: Math.min(28, width * 0.35),
      hasCore: true
    };
  }

  function spawnNextPlatform(prev) {
    const gap = 80 + Math.random() * Math.min(220, 120 + bridges * 8);
    const width = Math.max(46, 118 - Math.random() * Math.min(58, bridges * 2.5));
    return createPlatform(prev.x + prev.width + gap, width);
  }

  function resetGame() {
    score = 0;
    bridges = 0;
    cameraX = 0;
    targetCameraX = 0;
    particles = [];
    floatingText = null;
    perfectFlash = 0;
    isHolding = false;

    const p0 = createPlatform(70, 140);
    p0.hasCore = false;
    const p1 = spawnNextPlatform(p0);
    platforms = [p0, p1];

    player.x = p0.x + p0.width - 28;
    player.y = GROUND_Y;
    player.vy = 0;

    bridge.x = p0.x + p0.width - 6;
    bridge.length = 0;
    bridge.angle = -Math.PI / 2;
    bridge.active = false;

    mode = 'idle';
    updateHUD();
    startScreen.classList.add('hidden');
    gameOverScreen.classList.add('hidden');
    hud.classList.remove('hidden');
    chargeWrap.classList.remove('hidden');
  }

  function updateHUD() {
    scoreVal.textContent = score;
    bridgeVal.textContent = bridges;
    bestVal.textContent = best;
    const pct = Math.min(100, (bridge.length / bridge.maxLen) * 100);
    chargeFill.style.width = `${pct}%`;
  }

  function burst(x, y, color, count = 18) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 190;
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 40,
        life: 0.45 + Math.random() * 0.4,
        maxLife: 0.85,
        color,
        r: 2 + Math.random() * 3
      });
    }
  }

  function startCharge() {
    if (mode !== 'idle') return;
    isHolding = true;
    mode = 'charging';
    bridge.x = platforms[0].x + platforms[0].width - 6;
    bridge.length = 12;
    bridge.angle = -Math.PI / 2;
    bridge.active = true;
  }

  function releaseCharge() {
    if (mode !== 'charging') return;
    isHolding = false;
    mode = 'lowering';
  }

  function evaluateBridge() {
    const endX = bridge.x + bridge.length;
    const target = platforms[1];
    const onPlatform = endX >= target.x && endX <= target.x + target.width;

    if (onPlatform) {
      const coreCenter = target.x + target.coreOffset;
      const hitCore = target.hasCore && Math.abs(endX - coreCenter) <= target.coreWidth * 0.65;
      bridges += 1;
      if (hitCore) {
        score += 2;
        perfectFlash = 1;
        floatingText = { text: 'SOLENOID LOCK +2', x: endX, y: GROUND_Y - 38, life: 1.0, color: '#38e8ff' };
        burst(endX, GROUND_Y, '#38e8ff', 26);
      } else {
        score += 1;
        floatingText = { text: '+1', x: endX, y: GROUND_Y - 32, life: 0.75, color: '#eaf6ff' };
        burst(endX, GROUND_Y, '#ffb84d', 12);
      }
      if (score > best) {
        best = score;
        localStorage.setItem(STORAGE_KEY, String(best));
      }
      updateHUD();
      mode = 'walking';
    } else {
      mode = 'walking';
    }
  }

  function triggerGameOver() {
    mode = 'gameover';
    finalScore.textContent = score;
    finalBridges.textContent = bridges;
    finalBest.textContent = best;
    gameOverScreen.classList.remove('hidden');
  }

  function update(dt) {
    animTime += dt;
    // Snow always animates
    for (const s of snow) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.y > H) {
        s.y = -6;
        s.x = Math.random() * (W + 120);
      }
      if (s.x < -10) s.x = W + 10;
    }

    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 320 * dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    if (floatingText) {
      floatingText.y -= 36 * dt;
      floatingText.life -= dt;
      if (floatingText.life <= 0) floatingText = null;
    }

    if (perfectFlash > 0) {
      perfectFlash = Math.max(0, perfectFlash - dt * 2.4);
    }

    if (mode === 'charging') {
      bridge.length = Math.min(bridge.maxLen, bridge.length + 310 * dt);
      updateHUD();
    } else if (mode === 'lowering') {
      bridge.angle += 5.2 * dt;
      if (bridge.angle >= 0) {
        bridge.angle = 0;
        evaluateBridge();
      }
    } else if (mode === 'walking') {
      const endX = bridge.x + bridge.length;
      const target = platforms[1];
      const onPlatform = endX >= target.x && endX <= target.x + target.width;
      const goalX = onPlatform ? target.x + target.width - 28 : endX;
      player.x += 260 * dt;

      if (player.x >= goalX) {
        player.x = goalX;
        if (onPlatform) {
          const next = spawnNextPlatform(target);
          platforms.push(next);
          targetCameraX = target.x - 70;
          mode = 'scrolling';
        } else {
          mode = 'falling';
          player.vy = 20;
        }
      }
    } else if (mode === 'scrolling') {
      cameraX += (targetCameraX - cameraX) * Math.min(1, dt * 7);
      if (Math.abs(targetCameraX - cameraX) < 1.5) {
        cameraX = targetCameraX;
        platforms.shift();
        bridge.active = false;
        bridge.length = 0;
        bridge.angle = -Math.PI / 2;
        mode = 'idle';
        updateHUD();
      }
    } else if (mode === 'falling') {
      player.vy += 980 * dt;
      player.y += player.vy * dt;
      bridge.angle = Math.min(Math.PI / 2.2, bridge.angle + 3.2 * dt);
      if (player.y > H + 60) {
        triggerGameOver();
      }
    }
  }

  let animTime = 0;

  function drawBackground() {
    // Banded pixel-art alpine twilight sky
    const bands = [
      { y: 0, h: 72, c: '#071426' },
      { y: 72, h: 68, c: '#0c223c' },
      { y: 140, h: 64, c: '#133558' },
      { y: 204, h: 60, c: '#1d4c73' },
      { y: 264, h: 56, c: '#2d6a91' },
      { y: 320, h: 80, c: '#4888ab' }
    ];
    for (const b of bands) {
      ctx.fillStyle = b.c;
      ctx.fillRect(0, b.y, W, b.h);
    }

    // Pixel stars
    for (const st of stars) {
      const tw = 0.45 + 0.55 * Math.sin(animTime * 2.1 + st.phase);
      ctx.fillStyle = `rgba(225, 248, 255, ${tw.toFixed(2)})`;
      ctx.fillRect(st.x, st.y, st.s, st.s);
    }

    // Pixel alpine moon with soft stepped halo
    const mx = 772;
    const my = 88;
    ctx.fillStyle = 'rgba(180, 236, 255, 0.14)';
    ctx.fillRect(mx - 36, my - 36, 72, 72);
    ctx.fillStyle = 'rgba(210, 245, 255, 0.22)';
    ctx.fillRect(mx - 26, my - 26, 52, 52);
    ctx.fillStyle = '#e8f9ff';
    ctx.fillRect(mx - 18, my - 18, 36, 36);
    ctx.fillStyle = '#bfe8f7';
    ctx.fillRect(mx + 2, my - 14, 12, 12);
    ctx.fillRect(mx - 12, my + 4, 8, 8);

    // Pixel aurora curtains
    for (let x = 0; x < W; x += PX * 3) {
      const wave = Math.sin(x * 0.012 + animTime * 0.9) * 18 + Math.cos(x * 0.021 - animTime * 0.5) * 10;
      const ay = snap(108 + wave);
      const ah = snap(28 + Math.sin(x * 0.019 + animTime) * 10);
      ctx.fillStyle = 'rgba(72, 245, 215, 0.13)';
      ctx.fillRect(x, ay, PX * 3, ah);
      ctx.fillStyle = 'rgba(120, 255, 240, 0.20)';
      ctx.fillRect(x, ay + ah - PX * 2, PX * 3, PX * 2);
    }

    // Far snowy mountain range (parallax 0.08)
    const farSpan = farPeaks.length * 190;
    const farOff = ((cameraX * 0.08) % farSpan + farSpan) % farSpan;
    for (const shift of [-farSpan, 0, farSpan]) {
      for (const pk of farPeaks) {
        drawPixelPeak(pk, farOff + shift, '#3f6e8f', '#254a68', '#d7f1ff', '#9ecae3');
      }
    }

    // Mid snowy mountain range (parallax 0.2)
    const midSpan = midPeaks.length * 150;
    const midOff = ((cameraX * 0.2) % midSpan + midSpan) % midSpan;
    for (const shift of [-midSpan, 0, midSpan]) {
      for (const pk of midPeaks) {
        drawPixelPeak(pk, midOff + shift, '#2c5675', '#19354d', '#e6f7ff', '#8dc1df');
      }
    }

    // Near glacial ridges (parallax 0.35)
    const nearSpan = nearPeaks.length * 120;
    const nearOff = ((cameraX * 0.35) % nearSpan + nearSpan) % nearSpan;
    for (const shift of [-nearSpan, 0, nearSpan]) {
      for (const pk of nearPeaks) {
        drawPixelPeak(pk, nearOff + shift, '#1c405c', '#10263a', '#d0f2ff', '#6aa9cc');
      }
    }

    // Deep crevasse chasm background & rising icy mist
    ctx.fillStyle = '#061524';
    ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
    const mistBands = [
      { y: GROUND_Y + 96, h: 48, c: 'rgba(56, 178, 224, 0.10)' },
      { y: GROUND_Y + 116, h: 32, c: 'rgba(98, 222, 255, 0.14)' }
    ];
    for (const m of mistBands) {
      ctx.fillStyle = m.c;
      ctx.fillRect(0, m.y, W, m.h);
    }

    // Perfect solenoid lock flash
    if (perfectFlash > 0) {
      ctx.fillStyle = `rgba(56, 232, 255, ${(perfectFlash * 0.18).toFixed(2)})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  function drawPlatforms() {
    for (const p of platforms) {
      const sx = snap(p.x - cameraX);
      const pw = snap(p.width);
      if (sx + pw < -50 || sx > W + 50) continue;

      // Stratified frozen ice cliff body
      drawPixelRect(sx, GROUND_Y, pw, H - GROUND_Y, '#12354f');
      // Highlighted left bevel edge
      drawPixelRect(sx, GROUND_Y + 12, PX * 2, H - GROUND_Y - 12, '#1f5578');
      // Shadowed right bevel edge
      drawPixelRect(sx + pw - PX * 2, GROUND_Y + 12, PX * 2, H - GROUND_Y - 12, '#0a2133');

      // Horizontal glacial ice strata bands
      drawPixelRect(sx + PX * 2, GROUND_Y + 24, pw - PX * 4, 16, '#1a4a6b');
      drawPixelRect(sx + PX * 2, GROUND_Y + 56, pw - PX * 4, 24, '#0e2b42');
      drawPixelRect(sx + PX * 2, GROUND_Y + 96, pw - PX * 4, 28, '#091c2b');

      // Pixel ice cracks / facets
      for (let ox = 16; ox < pw - 20; ox += 32) {
        drawPixelRect(sx + ox, GROUND_Y + 28, PX, 20, '#3a88b0');
        drawPixelRect(sx + ox + PX, GROUND_Y + 44, PX, 16, '#26688c');
      }

      // Thick pixel snow cap
      drawPixelRect(sx - PX, GROUND_Y - PX, pw + PX * 2, PX * 2, '#f0fbff');
      drawPixelRect(sx - PX, GROUND_Y + PX, pw + PX * 2, PX * 2, '#b9e8fa');

      // Overhanging pixel snow tufts & hanging icicles
      for (let ox = 0; ox < pw; ox += PX * 4) {
        const tuft = ((ox * 13 + Math.round(p.x)) % 3) + 1;
        drawPixelRect(sx + ox, GROUND_Y + PX * 3, PX * 2, tuft * PX, '#78c9e8');
        if (ox % (PX * 8) === 0 && ox > 0 && ox < pw - PX * 4) {
          drawPixelRect(sx + ox, GROUND_Y + PX * (3 + tuft), PX, PX * 2, '#d8f6ff');
        }
      }

      // Glowing solenoid anchor emitter at platform edge
      drawPixelRect(sx + pw - PX * 2, GROUND_Y - PX * 2, PX * 2, PX * 4, '#38e8ff');
      drawPixelRect(sx + pw - PX, GROUND_Y - PX, PX, PX * 2, '#ffffff');

      // Core target pad
      if (p.hasCore) {
        const cx = snap(sx + p.coreOffset - p.coreWidth / 2);
        const cw = snap(p.coreWidth);
        ctx.fillStyle = 'rgba(56, 232, 255, 0.32)';
        ctx.fillRect(cx - PX, GROUND_Y - PX * 2, cw + PX * 2, PX * 4);
        drawPixelRect(cx, GROUND_Y - PX, cw, PX * 2, '#38e8ff');
        drawPixelRect(cx + PX, GROUND_Y - PX, Math.max(PX, cw - PX * 2), PX, '#eafcff');
      }
    }
  }

  function drawBridge() {
    if (!bridge.active || bridge.length <= 0) return;

    const sx = snap(bridge.x - cameraX);
    const len = snap(bridge.length);
    ctx.save();
    ctx.translate(sx, GROUND_Y);
    ctx.rotate(bridge.angle);

    // Outer pixel frost aura
    ctx.fillStyle = 'rgba(56, 232, 255, 0.25)';
    ctx.fillRect(0, -PX * 2, len, PX * 4);

    // Crystalline ice bridge deck
    ctx.fillStyle = '#4ad8ff';
    ctx.fillRect(0, -PX, len, PX * 2);

    // Bright frosted top edge
    ctx.fillStyle = '#e8fbff';
    ctx.fillRect(0, -PX, len, PX);

    // Solenoid coil ribs along the ice bridge
    for (let d = PX * 2; d < len - PX; d += PX * 4) {
      ctx.fillStyle = '#0e4c6b';
      ctx.fillRect(d, -PX * 1.5, PX, PX * 3);
      ctx.fillStyle = '#9cf5ff';
      ctx.fillRect(d + PX, -PX * 2, PX, PX);
    }

    // Glowing anchor tip
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(len - PX * 2, -PX * 1.5, PX * 2, PX * 3);

    ctx.restore();
  }

  function drawPlayer() {
    const sx = snap(player.x - cameraX);
    const sy = snap(player.y - player.radius);

    // Pixel aura
    ctx.fillStyle = 'rgba(56, 232, 255, 0.22)';
    ctx.fillRect(sx - 16, sy - 16, 32, 32);

    // Rover body (pixel-art)
    drawPixelRect(sx - 12, sy - 12, 24, 20, '#eaf6ff');
    drawPixelRect(sx - 12, sy + 4, 24, 4, '#99c7de');

    // Antenna
    drawPixelRect(sx - 8, sy - 18, PX, 6, '#7cb8d4');
    drawPixelRect(sx - 8, sy - 20, PX, PX, '#38e8ff');

    // Glowing cyan visor
    drawPixelRect(sx, sy - 8, 12, 8, '#0c2d42');
    drawPixelRect(sx + 2, sy - 6, 8, PX, '#38e8ff');

    // Treads
    drawPixelRect(sx - 14, sy + 8, 28, 6, '#123146');
    drawPixelRect(sx - 10, sy + 10, PX, PX, '#38e8ff');
    drawPixelRect(sx + 6, sy + 10, PX, PX, '#38e8ff');
  }

  function drawParticlesAndSnow() {
    // Crisp square pixel snowflakes
    for (const s of snow) {
      const sz = s.r > 2.2 ? PX * 1.5 : PX;
      ctx.fillStyle = `rgba(225, 248, 255, ${s.a.toFixed(2)})`;
      ctx.fillRect(snap(s.x), snap(s.y), sz, sz);
    }

    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(snap(p.x - cameraX), snap(p.y), PX, PX);
    }
    ctx.globalAlpha = 1;

    if (floatingText) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, floatingText.life);
      ctx.font = 'bold 16px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = floatingText.color;
      ctx.fillText(floatingText.text, snap(floatingText.x - cameraX), snap(floatingText.y));
      ctx.restore();
    }
  }

  function render() {
    drawBackground();
    drawPlatforms();
    drawBridge();
    if (mode !== 'start') {
      drawPlayer();
    }
    drawParticlesAndSnow();
  }

  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  // Controls
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
      e.preventDefault();
      if (mode === 'start' || mode === 'gameover') {
        resetGame();
      } else if (!e.repeat) {
        startCharge();
      }
    } else if (e.code === 'KeyR' && mode !== 'start') {
      resetGame();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') {
      releaseCharge();
    }
  });

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    startCharge();
  });

  window.addEventListener('pointerup', () => {
    if (isHolding) releaseCharge();
  });

  startBtn.addEventListener('click', resetGame);
  restartBtn.addEventListener('click', resetGame);

  // Initialize
  initSnow();
  bestVal.textContent = best;
  requestAnimationFrame(loop);
})();
