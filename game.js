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
  const GROUND_Y = 395;
  const STORAGE_KEY = 'crevasse_bridge_solenoid_best';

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

  function drawBackground() {
    // Sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#071828');
    sky.addColorStop(0.55, '#0f2f47');
    sky.addColorStop(1, '#05101a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // Subtle aurora band
    ctx.save();
    const aurora = ctx.createLinearGradient(0, 60, W, 190);
    aurora.addColorStop(0, 'rgba(56, 232, 255, 0)');
    aurora.addColorStop(0.4, 'rgba(56, 232, 255, 0.14)');
    aurora.addColorStop(0.7, 'rgba(110, 255, 210, 0.08)');
    aurora.addColorStop(1, 'rgba(56, 232, 255, 0)');
    ctx.fillStyle = aurora;
    ctx.beginPath();
    ctx.moveTo(0, 90);
    ctx.quadraticCurveTo(W * 0.3, 40, W * 0.65, 110);
    ctx.quadraticCurveTo(W * 0.85, 150, W, 80);
    ctx.lineTo(W, 200);
    ctx.lineTo(0, 200);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Distant glacier ridges (parallax)
    const ridgeOffset = -(cameraX * 0.12) % 320;
    ctx.fillStyle = '#0a2234';
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = ridgeOffset - 320; x < W + 320; x += 160) {
      ctx.lineTo(x + 80, 240);
      ctx.lineTo(x + 160, 310);
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();

    // Perfect flash
    if (perfectFlash > 0) {
      ctx.fillStyle = `rgba(56, 232, 255, ${perfectFlash * 0.16})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  function drawPlatforms() {
    for (const p of platforms) {
      const sx = p.x - cameraX;
      if (sx + p.width < -50 || sx > W + 50) continue;

      // Ice column
      const grad = ctx.createLinearGradient(sx, GROUND_Y, sx, H);
      grad.addColorStop(0, '#1c4b68');
      grad.addColorStop(0.25, '#0f2c42');
      grad.addColorStop(1, '#040c14');
      ctx.fillStyle = grad;
      ctx.fillRect(sx, GROUND_Y, p.width, H - GROUND_Y);

      // Snow cap
      ctx.fillStyle = '#c8f2ff';
      ctx.fillRect(sx, GROUND_Y, p.width, 7);

      // Edge solenoid emitter accent
      ctx.fillStyle = 'rgba(56, 232, 255, 0.25)';
      ctx.fillRect(sx, GROUND_Y + 7, p.width, 2);

      // Core target pad
      if (p.hasCore) {
        const cx = sx + p.coreOffset - p.coreWidth / 2;
        ctx.fillStyle = '#38e8ff';
        ctx.shadowColor = '#38e8ff';
        ctx.shadowBlur = 12;
        ctx.fillRect(cx, GROUND_Y - 2, p.coreWidth, 8);
        ctx.shadowBlur = 0;
      }
    }
  }

  function drawBridge() {
    if (!bridge.active || bridge.length <= 0) return;

    const sx = bridge.x - cameraX;
    ctx.save();
    ctx.translate(sx, GROUND_Y + 2);
    ctx.rotate(bridge.angle);

    // Magnetic beam glow
    ctx.strokeStyle = 'rgba(56, 232, 255, 0.35)';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(bridge.length, 0);
    ctx.stroke();

    // Solenoid core rail
    ctx.strokeStyle = '#eafcff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(bridge.length, 0);
    ctx.stroke();

    // Coil rings along the bridge
    ctx.strokeStyle = '#38e8ff';
    ctx.lineWidth = 2;
    for (let d = 14; d < bridge.length; d += 18) {
      ctx.beginPath();
      ctx.moveTo(d, -6);
      ctx.lineTo(d, 6);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawPlayer() {
    const sx = player.x - cameraX;
    const sy = player.y - player.radius;

    // Glow
    ctx.save();
    ctx.fillStyle = 'rgba(56, 232, 255, 0.25)';
    ctx.beginPath();
    ctx.arc(sx, sy, player.radius + 7, 0, Math.PI * 2);
    ctx.fill();

    // Rover body
    ctx.fillStyle = '#eaf6ff';
    ctx.beginPath();
    ctx.roundRect(sx - 12, sy - 11, 24, 20, 6);
    ctx.fill();

    // Visor / coil eye
    ctx.fillStyle = '#38e8ff';
    ctx.fillRect(sx - 1, sy - 6, 10, 6);

    // Treads
    ctx.fillStyle = '#123146';
    ctx.fillRect(sx - 13, sy + 7, 26, 6);
    ctx.restore();
  }

  function drawParticlesAndSnow() {
    for (const s of snow) {
      ctx.fillStyle = `rgba(220, 246, 255, ${s.a})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x - cameraX, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (floatingText) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, floatingText.life);
      ctx.font = 'bold 16px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = floatingText.color;
      ctx.fillText(floatingText.text, floatingText.x - cameraX, floatingText.y);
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
