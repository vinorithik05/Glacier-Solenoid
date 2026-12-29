(() => {
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  // UI elements
  const hud = document.getElementById('hud');
  const chargeWrap = document.getElementById('chargeWrap');
  const chargeFill = document.getElementById('chargeFill');
  const scoreVal = document.getElementById('scoreVal');
  const timerVal = document.getElementById('timerVal');
  const levelVal = document.getElementById('levelVal');
  const polarityVal = document.getElementById('polarityVal');
  const pulseVal = document.getElementById('pulseVal');
  const stabilityVal = document.getElementById('stabilityVal');
  const bestVal = document.getElementById('bestVal');
  const startScreen = document.getElementById('startScreen');
  const gameOverScreen = document.getElementById('gameOverScreen');
  const finalScore = document.getElementById('finalScore');
  const finalBridges = document.getElementById('finalBridges');
  const finalBest = document.getElementById('finalBest');
  const startBtn = document.getElementById('startBtn');
  const restartBtn = document.getElementById('restartBtn');
  const replayBtn = document.getElementById('replayBtn');
  const nextLevelBtn = document.getElementById('nextLevelBtn');
  const levelSelectScreen = document.getElementById('levelSelectScreen');
  const howToScreen = document.getElementById('howToScreen');
  const settingsScreen = document.getElementById('settingsScreen');
  const openLevelsBtn = document.getElementById('openLevelsBtn');
  const openHowToBtn = document.getElementById('openHowToBtn');
  const openSettingsBtn = document.getElementById('openSettingsBtn');
  const hudMenuBtn = document.getElementById('hudMenuBtn');
  const hudPauseBtn = document.getElementById('hudPauseBtn');
  const pauseScreen = document.getElementById('pauseScreen');
  const resumeBtn = document.getElementById('resumeBtn');
  const pauseRestartBtn = document.getElementById('pauseRestartBtn');
  const pauseMenuBtn = document.getElementById('pauseMenuBtn');
  let paused = false;
  const levelsBackBtn = document.getElementById('levelsBackBtn');
  const howToBackBtn = document.getElementById('howToBackBtn');
  const settingsBackBtn = document.getElementById('settingsBackBtn');
  const sfxToggle = document.getElementById('sfxToggle');
  const resetProgressBtn = document.getElementById('resetProgressBtn');
  const SFX_KEY = 'crevasse_bridge_solenoid_sfx';
  let sfxEnabled = localStorage.getItem(SFX_KEY) !== 'false';
  if (sfxToggle) sfxToggle.checked = sfxEnabled;

  const endBadge = document.getElementById('endBadge');
  const endTitle = document.getElementById('endTitle');
  const rhythmWrap = document.getElementById('rhythmWrap');
  const rhythmFeedback = document.getElementById('rhythmFeedback');
  const rhythmTrack = document.getElementById('rhythmTrack');
  const rhythmZone = document.getElementById('rhythmZone');
  const rhythmMarker = document.getElementById('rhythmMarker');
  const rhythmProgressFill = document.getElementById('rhythmProgressFill');
  const pulseBtn = document.getElementById('pulseBtn');
  const tutorialBanner = document.getElementById('tutorialBanner');
  const tutorialText = document.getElementById('tutorialText');

  const W = canvas.width;
  const H = canvas.height;
  const PX = 4; // Pixel-art grid size for crisp alpine visuals
  const snap = (v) => Math.round(v / PX) * PX;
  const GROUND_Y = 396;
  const STORAGE_KEY = 'crevasse_bridge_solenoid_best';

  // Procedural Web Audio sound effects (no external assets required)
  let audioCtx = null;
  function getAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(freqStart, freqEnd, duration, type = 'triangle', volume = 0.12) {
    if (!sfxEnabled) return;
    const ac = getAudio();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  const sfx = {
    jump() { playTone(260, 520, 0.12, 'triangle', 0.11); },
    magnet() { playTone(190, 380, 0.16, 'sine', 0.12); },
    pulseHit() {
      playTone(540, 880, 0.12, 'sine', 0.12);
      playTone(720, 1080, 0.1, 'triangle', 0.08);
    },
    pulseMiss() { playTone(180, 95, 0.16, 'sawtooth', 0.09); },
    bridgeLock() {
      playTone(440, 660, 0.16, 'triangle', 0.1);
      setTimeout(() => playTone(660, 990, 0.22, 'sine', 0.11), 90);
    },
    collision() { playTone(140, 52, 0.22, 'sawtooth', 0.14); }
  };
  const UNLOCK_KEY = 'crevasse_bridge_solenoid_unlocked';
  const levelCards = document.querySelectorAll('.level-card');
  let unlockedLevel = Math.max(1, Math.min(5, Number(localStorage.getItem(UNLOCK_KEY) || 1)));

  function updateLevelSelectUI() {
    levelCards.forEach((card) => {
      const lvl = Number(card.dataset.level);
      const isUnlocked = lvl <= unlockedLevel;
      card.disabled = !isUnlocked;
      card.classList.toggle('locked', !isUnlocked);
    });
  }

  function unlockUpTo(lvl) {
    const clamped = Math.max(1, Math.min(5, lvl));
    if (clamped > unlockedLevel) {
      unlockedLevel = clamped;
      localStorage.setItem(UNLOCK_KEY, String(unlockedLevel));
      updateLevelSelectUI();
    }
  }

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
  let level = 1;
  let elapsedTime = 0;
  let best = Number(localStorage.getItem(STORAGE_KEY) || 0);

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }
  let cameraX = 0;
  let targetCameraX = 0;
  let isHolding = false;
  let perfectFlash = 0;
  let floatingText = null;
  let particles = [];
  let snow = [];

  // Input state for explorer controls
  const keys = { left: false, right: false, jump: false };

  // Magnetic blocks (+1 positive, -1 negative)
  let magBlocks = [];
  let draggedBlock = null;
  let dragOffsetX = 0;
  let dragOffsetY = 0;
  let mouseX = 0;
  let mouseY = 0;

  // Solenoid coil, magnetic plunger & pin-lock mechanism
  let solenoid = {
    x: 0,
    y: 0,
    targetPolarity: -1, // Pairing requires opposite polarity block (- target needs + block)
    plunger: 0,         // 0 = extended (locked), 1 = retracted (activated)
    pinOffset: 0,       // 0 = pin engaged, 1 = pin retracted
    unlocked: false,
    pairedBlock: null
  };

  // Rhythmic solenoid activation state
  let rhythm = {
    active: false,
    pos: 0,
    dir: 1,
    speed: 1.05,
    zoneStart: 0.38,
    zoneEnd: 0.62,
    progress: 0,
    flashTimer: 0
  };

  function resetRhythmUI() {
    rhythm.active = false;
    rhythm.pos = 0;
    rhythm.dir = 1;
    rhythm.progress = 0;
    rhythm.flashTimer = 0;
    rhythmWrap.classList.add('hidden');
    rhythmWrap.classList.remove('hit', 'miss');
    rhythmFeedback.classList.remove('miss');
    rhythmFeedback.textContent = 'PRESS E / CLICK';
    rhythmProgressFill.style.width = '0%';
    rhythmMarker.style.left = '0%';
  }

  function startRhythmSync() {
    rhythm.active = true;
    rhythm.pos = 0.05;
    rhythm.dir = 1;
    rhythm.speed = 1.0 + Math.min(0.75, bridges * 0.08) + (level >= 4 ? 0.35 : 0) + (level >= 5 ? 0.45 : 0);
    const width = Math.max(level >= 5 ? 0.11 : (level >= 4 ? 0.13 : 0.16), 0.26 - bridges * 0.01);
    rhythm.zoneStart = 0.32 + Math.random() * 0.18;
    rhythm.zoneEnd = rhythm.zoneStart + width;
    rhythm.progress = 0;
    rhythmZone.style.left = `${rhythm.zoneStart * 100}%`;
    rhythmZone.style.width = `${width * 100}%`;
    rhythmProgressFill.style.width = '0%';
    rhythmFeedback.textContent = 'SYNC THE PULSE!';
    rhythmFeedback.classList.remove('miss');
    rhythmWrap.classList.remove('hidden', 'hit', 'miss');
  }

  function attemptRhythmPulse() {
    if (!rhythm.active || solenoid.unlocked) return;
    const cx = solenoid.x + 20;
    const cy = solenoid.y + 18;
    const hit = rhythm.pos >= rhythm.zoneStart && rhythm.pos <= rhythm.zoneEnd;

    if (hit) {
      rhythm.progress = Math.min(100, rhythm.progress + 25);
      rhythm.flashTimer = 0.25;
      rhythmWrap.classList.remove('miss');
      rhythmWrap.classList.add('hit');
      rhythmFeedback.classList.remove('miss');
      rhythmFeedback.textContent = `SYNC HIT! ${rhythm.progress}%`;
      sfx.pulseHit();
      burst(cx, cy, '#38e8ff', 14);
      floatingText = { text: 'SYNC +25%', x: cx, y: solenoid.y - 20, life: 0.7, color: '#38e8ff' };

      if (rhythm.progress >= 100) {
        solenoid.unlocked = true;
        rhythm.active = false;
        rhythmWrap.classList.add('hidden');
        perfectFlash = 0.85;
        burst(cx, cy, '#38e8ff', 30);

        // Automatically crystallize an animated, solid, walkable ice bridge to the next platform
        const p0 = platforms[0];
        const p1 = platforms[1];
        bridge.x = p0.x + p0.width - 4;
        bridge.targetLen = Math.max(40, p1.x + 12 - bridge.x);
        bridge.length = 8;
        bridge.angle = 0;
        bridge.active = true;
        bridge.autoSpan = true;
        bridge.solid = false;

        floatingText = {
          text: 'PIN-LOCK OPEN • FORMING ICE BRIDGE',
          x: cx,
          y: solenoid.y - 26,
          life: 1.5,
          color: '#38e8ff'
        };
      }
    } else {
      rhythm.progress = Math.max(0, rhythm.progress - 12);
      rhythm.flashTimer = 0.25;
      rhythmWrap.classList.remove('hit');
      rhythmWrap.classList.add('miss');
      rhythmFeedback.classList.add('miss');
      rhythmFeedback.textContent = `MISS! ${rhythm.progress}%`;
      sfx.pulseMiss();
      burst(cx, cy, '#ff5c77', 10);
      floatingText = { text: 'MISS!', x: cx, y: solenoid.y - 20, life: 0.65, color: '#ff5c77' };
    }

    rhythmProgressFill.style.width = `${rhythm.progress}%`;
    updateHUD();
  }

  function setupSolenoid(platform) {
    solenoid = {
      x: platform.x + platform.width - 54,
      y: GROUND_Y - 46,
      targetPolarity: Math.random() > 0.5 ? 1 : -1,
      plunger: 0,
      pinOffset: 0,
      unlocked: false,
      pairedBlock: null
    };
    resetRhythmUI();
  }

  function updateTutorialBanner() {
    if (mode === 'start' || mode === 'gameover') {
      tutorialBanner.classList.add('hidden');
      return;
    }
    const labelEl = tutorialBanner.querySelector('.label');
    if (level === 1 && bridges === 0) {
      tutorialBanner.classList.remove('hidden');
      labelEl.textContent = 'LEVEL 1 • TUTORIAL';
      if (!solenoid.pairedBlock && !solenoid.unlocked) {
        const need = solenoid.targetPolarity === 1 ? '-' : '+';
        tutorialText.textContent = `Step 1: Drag the [${need}] magnetic block onto the Solenoid coil`;
      } else if (rhythm.active && !solenoid.unlocked) {
        tutorialText.textContent = 'Step 2: Press E / Enter or click PULSE when the marker hits the cyan zone';
      } else if (solenoid.unlocked && !bridge.solid) {
        tutorialText.textContent = 'Ice bridge forming across the crevasse...';
      } else {
        tutorialText.textContent = 'Step 3: Run right (D / →) or Jump (W / ↑) across the ice bridge!';
      }
      return;
    }
    if (level === 2) {
      tutorialBanner.classList.remove('hidden');
      const crevasseNum = bridges === 1 ? 1 : 2;
      labelEl.textContent = `LEVEL 2 • CREVASSE ${crevasseNum} OF 2`;
      if (!solenoid.pairedBlock && !solenoid.unlocked) {
        const need = solenoid.targetPolarity === 1 ? '-' : '+';
        tutorialText.textContent = `Solenoid ${crevasseNum}: Pair a [${need}] block — watch out for same-polarity repulsion!`;
      } else if (rhythm.active && !solenoid.unlocked) {
        tutorialText.textContent = 'Sync the faster pulse to retract the pin-lock!';
      } else {
        tutorialText.textContent = `Bridge ${crevasseNum} locked! Cross to the next glacier ledge.`;
      }
      return;
    }
    if (level === 3) {
      tutorialBanner.classList.remove('hidden');
      const pinNum = bridges === 3 ? 1 : 2;
      labelEl.textContent = `LEVEL 3 • PIN-LOCK ${pinNum} OF 2`;
      if (!solenoid.pairedBlock && !solenoid.unlocked) {
        const need = solenoid.targetPolarity === 1 ? '-' : '+';
        tutorialText.textContent = `Dodge falling snow! Pair [${need}] block & ride the moving cornice.`;
      } else if (rhythm.active && !solenoid.unlocked) {
        tutorialText.textContent = `Pin-lock ${pinNum}: Sync the pulse to shatter the lock!`;
      } else {
        tutorialText.textContent = `Pin-lock ${pinNum} open! Cross the ice bridge carefully.`;
      }
      return;
    }
    if (level === 5) {
      tutorialBanner.classList.remove('hidden');
      const fNum = bridges - 7;
      labelEl.textContent = `LEVEL 5 FINALE • INTERCONNECTED SOLENOID ${fNum} OF 3`;
      if (!solenoid.pairedBlock && !solenoid.unlocked) {
        const need = solenoid.targetPolarity === 1 ? '-' : '+';
        tutorialText.textContent = `FINALE! Pair [${need}] block amidst rapid hazards & dangerous cornices!`;
      } else if (rhythm.active && !solenoid.unlocked) {
        tutorialText.textContent = `RAPID PULSE ${fNum}/3! Sync the beam to power the final bridge!`;
      } else {
        tutorialText.textContent = `Finale bridge ${fNum}/3 locked! Sprint across the crevasse!`;
      }
      return;
    }
    if (level === 4) {
      tutorialBanner.classList.remove('hidden');
      const sNum = bridges - 4;
      labelEl.textContent = `LEVEL 4 • SOLENOID ${sNum} OF 3`;
      if (!solenoid.pairedBlock && !solenoid.unlocked) {
        const need = solenoid.targetPolarity === 1 ? '-' : '+';
        tutorialText.textContent = `Complex puzzle! Pair [${need}] block amidst 6 magnets & moving platforms.`;
      } else if (rhythm.active && !solenoid.unlocked) {
        tutorialText.textContent = `Solenoid ${sNum}: Hit the faster pulse sequence!`;
      } else {
        tutorialText.textContent = `Solenoid ${sNum} active! Ride the platforms & cross the bridge.`;
      }
      return;
    }
    tutorialBanner.classList.add('hidden');
  }

  // Level 3 moving snow cornices & falling snow hazards
  let cornices = [];
  let snowHazards = [];
  let hazardTimer = 0;

  function spawnLevel5Cornices(p0, p1) {
    const gapStart = p0.x + p0.width;
    const gapW = p1.x - gapStart;
    return [
      {
        x: gapStart + gapW * 0.2 - 34,
        y: GROUND_Y - 52,
        w: 68,
        h: 18,
        baseX: gapStart + gapW * 0.2 - 34,
        range: 48,
        speed: 2.9,
        phase: 0,
        vx: 0
      },
      {
        x: gapStart + gapW * 0.52 - 34,
        y: GROUND_Y - 108,
        w: 68,
        h: 18,
        baseX: gapStart + gapW * 0.52 - 34,
        range: 54,
        speed: 3.2,
        phase: 2.1,
        vx: 0
      },
      {
        x: gapStart + gapW * 0.82 - 34,
        y: GROUND_Y - 68,
        w: 68,
        h: 18,
        baseX: gapStart + gapW * 0.82 - 34,
        range: 40,
        speed: 2.7,
        phase: 4.2,
        vx: 0
      }
    ];
  }

  function spawnLevel4Cornices(p0, p1) {
    const gapStart = p0.x + p0.width;
    const gapW = p1.x - gapStart;
    return [
      {
        x: gapStart + gapW * 0.25 - 38,
        y: GROUND_Y - 56,
        w: 76,
        h: 18,
        baseX: gapStart + gapW * 0.25 - 38,
        range: 36,
        speed: 2.1,
        phase: 0,
        vx: 0
      },
      {
        x: gapStart + gapW * 0.72 - 38,
        y: GROUND_Y - 102,
        w: 76,
        h: 18,
        baseX: gapStart + gapW * 0.72 - 38,
        range: 42,
        speed: 2.4,
        phase: Math.PI,
        vx: 0
      }
    ];
  }

  function spawnLevel3Cornices(p0, p1) {
    const midX = p0.x + p0.width + (p1.x - (p0.x + p0.width)) * 0.5;
    return [
      {
        x: midX - 42,
        y: GROUND_Y - 58,
        w: 84,
        h: 18,
        baseX: midX - 42,
        range: 46,
        speed: 1.7,
        phase: 0,
        vx: 0
      }
    ];
  }

  function spawnSnowHazard() {
    const x = cameraX + 120 + Math.random() * (W - 240);
    snowHazards.push({
      x,
      y: -28,
      w: 22,
      h: 22,
      vy: 140 + Math.random() * 90,
      rot: 0
    });
  }

  function spawnMagneticBlocks(baseX, preset = 'default') {
    if (preset === 'tutorial') {
      // Level 1 tutorial: exactly 2 magnetic blocks (+ and -)
      return [
        { x: baseX + 100, y: 265, vx: 0, vy: 0, w: 36, h: 36, polarity: 1 },  // +
        { x: baseX + 200, y: 265, vx: 0, vy: 0, w: 36, h: 36, polarity: -1 }  // -
      ];
    }
    if (preset === 'level2') {
      // Level 2 puzzle: 5 magnetic blocks with repulsion decoys
      return [
        { x: baseX + 60,  y: 230, vx: 0, vy: 0, w: 36, h: 36, polarity: 1 },   // +
        { x: baseX + 135, y: 285, vx: 0, vy: 0, w: 36, h: 36, polarity: -1 },  // -
        { x: baseX + 215, y: 220, vx: 0, vy: 0, w: 36, h: 36, polarity: 1 },   // +
        { x: baseX + 295, y: 275, vx: 0, vy: 0, w: 36, h: 36, polarity: -1 },  // -
        { x: baseX + 370, y: 235, vx: 0, vy: 0, w: 36, h: 36, polarity: 1 }    // +
      ];
    }
    if (preset === 'level4') {
      // Level 4 complex polarity puzzle: 6 magnetic blocks in tight clusters
      return [
        { x: baseX + 45,  y: 220, vx: 0, vy: 0, w: 36, h: 36, polarity: 1 },   // +
        { x: baseX + 115, y: 275, vx: 0, vy: 0, w: 36, h: 36, polarity: -1 },  // -
        { x: baseX + 185, y: 215, vx: 0, vy: 0, w: 36, h: 36, polarity: 1 },   // +
        { x: baseX + 255, y: 280, vx: 0, vy: 0, w: 36, h: 36, polarity: -1 },  // -
        { x: baseX + 325, y: 225, vx: 0, vy: 0, w: 36, h: 36, polarity: 1 },   // +
        { x: baseX + 395, y: 270, vx: 0, vy: 0, w: 36, h: 36, polarity: -1 }   // -
      ];
    }
    return [
      { x: baseX + 110, y: 270, vx: 0, vy: 0, w: 36, h: 36, polarity: 1 },   // +
      { x: baseX + 210, y: 230, vx: 0, vy: 0, w: 36, h: 36, polarity: -1 },  // -
      { x: baseX + 310, y: 290, vx: 0, vy: 0, w: 36, h: 36, polarity: 1 },   // +
      { x: baseX + 410, y: 245, vx: 0, vy: 0, w: 36, h: 36, polarity: -1 }   // -
    ];
  }

  // Entities
  let platforms = [];
  let player = {
    x: 0,
    y: GROUND_Y,
    vx: 0,
    vy: 0,
    w: 20,
    h: 32,
    radius: 16,
    facing: 1,
    grounded: true,
    walkCycle: 0,
    coyote: 0
  };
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
    level = 1;
    elapsedTime = 0;
    paused = false;
    pauseScreen.classList.add('hidden');
    hudPauseBtn.textContent = '⏸';
    cameraX = 0;
    targetCameraX = 0;
    particles = [];
    floatingText = null;
    perfectFlash = 0;
    isHolding = false;
    cornices = [];
    snowHazards = [];
    hazardTimer = 0;

    const p0 = createPlatform(70, 170);
    p0.hasCore = false;
    // Level 1 tutorial: one easy crevasse & wide landing platform
    const p1 = createPlatform(p0.x + p0.width + 125, 160);
    platforms = [p0, p1];
    setupSolenoid(p0);
    solenoid.targetPolarity = -1; // Always pair with red [+] block in tutorial
    magBlocks = spawnMagneticBlocks(p0.x + p0.width - 20, 'tutorial');
    draggedBlock = null;
    updateTutorialBanner();

    player.x = p0.x + p0.width - 44;
    player.y = GROUND_Y;
    player.vx = 0;
    player.vy = 0;
    player.facing = 1;
    player.grounded = true;
    player.walkCycle = 0;
    player.coyote = 0.1;

    bridge.x = p0.x + p0.width - 6;
    bridge.length = 0;
    bridge.angle = -Math.PI / 2;
    bridge.active = false;

    mode = 'idle';
    updateHUD();
    startScreen.classList.add('hidden');
    levelSelectScreen.classList.add('hidden');
    howToScreen.classList.add('hidden');
    settingsScreen.classList.add('hidden');
    gameOverScreen.classList.add('hidden');
    nextLevelBtn.classList.add('hidden');
    hud.classList.remove('hidden');
    chargeWrap.classList.remove('hidden');
  }

  function updateHUD() {
    levelVal.textContent = `${level}/5`;
    scoreVal.textContent = score;
    timerVal.textContent = formatTime(elapsedTime);
    bestVal.textContent = best;

    const isPos = solenoid.targetPolarity === 1;
    polarityVal.textContent = isPos ? '[+]' : '[-]';
    polarityVal.classList.toggle('polarity-pos', isPos);
    polarityVal.classList.toggle('polarity-neg', !isPos);

    const pulsePct = solenoid.unlocked ? 100 : Math.round(rhythm.progress);
    pulseVal.textContent = `${pulsePct}%`;

    if (bridge.solid) {
      stabilityVal.textContent = 'SOLID';
      stabilityVal.classList.remove('stability-locked');
      stabilityVal.classList.add('stability-solid');
    } else if (bridge.active && bridge.autoSpan) {
      const pct = Math.min(99, Math.round((bridge.length / Math.max(1, bridge.targetLen)) * 100));
      stabilityVal.textContent = `${pct}%`;
      stabilityVal.classList.remove('stability-solid');
      stabilityVal.classList.add('stability-locked');
    } else {
      stabilityVal.textContent = 'LOCKED';
      stabilityVal.classList.remove('stability-solid');
      stabilityVal.classList.add('stability-locked');
    }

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
    if (!solenoid.unlocked) {
      const needed = solenoid.targetPolarity === 1 ? '-' : '+';
      floatingText = {
        text: `PAIR A [${needed}] BLOCK TO UNLOCK`,
        x: solenoid.x + 20,
        y: solenoid.y - 18,
        life: 1.0,
        color: '#ffb84d'
      };
      return;
    }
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

  function triggerGameOver(isWin = false) {
    mode = 'gameover';
    finalScore.textContent = score;
    finalBridges.textContent = bridges;
    finalBest.textContent = best;
    if (isWin) {
      endBadge.textContent = 'EXPEDITION COMPLETE';
      endBadge.classList.remove('danger');
      endTitle.textContent = level >= 5 ? 'ALL 5 LEVELS CONQUERED!' : `LEVEL ${level} CLEARED!`;
      if (level < 5) {
        nextLevelBtn.classList.remove('hidden');
      } else {
        nextLevelBtn.classList.add('hidden');
      }
    } else {
      endBadge.textContent = 'BRIDGE FAILURE';
      endBadge.classList.add('danger');
      endTitle.textContent = 'LOST IN THE CREVASSE';
      nextLevelBtn.classList.add('hidden');
    }
    gameOverScreen.classList.remove('hidden');
  }

  function getSupportY(x, prevY, currY) {
    let bestY = null;
    let bestCornice = null;
    const footHalfW = player.w * 0.42;

    const trySurface = (surfaceY, leftX, rightX, cornice = null) => {
      if (x + footHalfW >= leftX && x - footHalfW <= rightX) {
        if (prevY <= surfaceY + 14 && currY >= surfaceY - 1) {
          if (bestY === null || surfaceY < bestY) {
            bestY = surfaceY;
            bestCornice = cornice;
          }
        }
      }
    };

    // Frozen platforms
    for (const p of platforms) {
      trySurface(GROUND_Y, p.x - 4, p.x + p.width + 4, null);
    }
    // Deployed horizontal ice bridge (with generous seam overlap so player never slips at edges)
    if (bridge.active && bridge.length > 0 && (bridge.solid || Math.abs(bridge.angle) < 0.08)) {
      trySurface(GROUND_Y, bridge.x - 8, bridge.x + bridge.length + 8, null);
    }
    // Moving snow cornices
    for (const c of cornices) {
      trySurface(c.y, c.x - 2, c.x + c.w + 2, c);
    }
    // Magnetic blocks as solid mini-platforms
    for (const b of magBlocks) {
      trySurface(b.y, b.x, b.x + b.w, null);
    }

    player.ridingCornice = bestCornice;
    return bestY;
  }

  function updateMagneticBlocks(dt) {
    const forceRange = 210;
    const strength = 220000;

    // Pairwise magnetic attraction (opposite) & repulsion (same)
    for (let i = 0; i < magBlocks.length; i++) {
      for (let j = i + 1; j < magBlocks.length; j++) {
        const a = magBlocks[i];
        const b = magBlocks[j];
        const ax = a.x + a.w / 2;
        const ay = a.y + a.h / 2;
        const bx = b.x + b.w / 2;
        const by = b.y + b.h / 2;
        let dx = bx - ax;
        let dy = by - ay;
        let distSq = dx * dx + dy * dy;
        const dist = Math.sqrt(distSq);

        if (dist > 4 && dist < forceRange) {
          // Soften close range so blocks don't launch to infinity
          distSq = Math.max(distSq, 1400);
          const nx = dx / dist;
          const ny = dy / dist;
          // Same polarity => repulse (+), opposite polarity => attract (-)
          const dir = a.polarity === b.polarity ? 1 : -1;
          const f = (strength / distSq) * dir * dt;

          if (a !== draggedBlock) {
            a.vx -= nx * f;
            a.vy -= ny * f;
          }
          if (b !== draggedBlock) {
            b.vx += nx * f;
            b.vy += ny * f;
          }

          // Prevent overlapping bodies
          const minDist = (a.w + b.w) * 0.52;
          if (dist < minDist) {
            const push = (minDist - dist) * 0.5;
            if (a !== draggedBlock) {
              a.x -= nx * push;
              a.y -= ny * push;
            }
            if (b !== draggedBlock) {
              b.x += nx * push;
              b.y += ny * push;
            }
          }
        }
      }
    }

    // Two relaxation passes to eliminate magnetic block overlap in tight clusters
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < magBlocks.length; i++) {
        for (let j = i + 1; j < magBlocks.length; j++) {
          const a = magBlocks[i];
          const b = magBlocks[j];
          const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
          const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
          if (ox > 0 && oy > 0) {
            const sepX = ox < oy;
            if (sepX) {
              const dir = (a.x + a.w / 2) < (b.x + b.w / 2) ? -1 : 1;
              const push = ox * 0.52;
              if (a !== draggedBlock) a.x += dir * push;
              if (b !== draggedBlock) b.x -= dir * push;
            } else {
              const dir = (a.y + a.h / 2) < (b.y + b.h / 2) ? -1 : 1;
              const push = oy * 0.52;
              if (a !== draggedBlock) a.y += dir * push;
              if (b !== draggedBlock) b.y -= dir * push;
            }
          }
        }
      }
    }

    // Integrate, damp, and keep blocks in playable area
    for (const b of magBlocks) {
      if (b === draggedBlock) {
        b.x = mouseX - dragOffsetX;
        b.y = mouseY - dragOffsetY;
        b.vx = 0;
        b.vy = 0;
      } else {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.vx *= Math.pow(0.08, dt);
        b.vy *= Math.pow(0.08, dt);
      }

      // Clamp to vertical viewport & horizontal camera band (prevent falling below ground line)
      b.y = Math.max(56, Math.min(GROUND_Y - b.h, b.y));
      b.x = Math.max(cameraX + 12, Math.min(cameraX + W - b.w - 12, b.x));
    }
  }

  function updateExplorer(dt) {
    const accel = player.grounded ? 1900 : 1200;
    const maxSpeed = 240;
    const friction = player.grounded ? 14 : 4;
    const gravity = 1280;
    const jumpSpeed = -490;

    // Smooth horizontal movement
    if (keys.left && !keys.right) {
      player.vx -= accel * dt;
      player.facing = -1;
    } else if (keys.right && !keys.left) {
      player.vx += accel * dt;
      player.facing = 1;
    } else {
      player.vx -= player.vx * Math.min(1, friction * dt);
      if (Math.abs(player.vx) < 4) player.vx = 0;
    }
    player.vx = Math.max(-maxSpeed, Math.min(maxSpeed, player.vx));

    // Coyote time & jump
    if (player.grounded) {
      player.coyote = 0.12;
    } else {
      player.coyote = Math.max(0, player.coyote - dt);
    }

    if (keys.jump && player.coyote > 0) {
      player.vy = jumpSpeed;
      player.grounded = false;
      player.coyote = 0;
      keys.jump = false;
      sfx.jump();
      burst(player.x, player.y, '#c8f2ff', 8);
    }

    // Apply gravity & integrate
    const prevY = player.y;
    player.x += player.vx * dt;
    player.vy = Math.min(820, player.vy + gravity * dt);
    player.y += player.vy * dt;

    // Keep player from running off left edge of current camera view
    if (player.x < cameraX + 18) {
      player.x = cameraX + 18;
      if (player.vx < 0) player.vx = 0;
    }

    // Platform & ice bridge collision
    const supportY = getSupportY(player.x, prevY, player.y);
    if (player.vy >= 0 && supportY !== null) {
      if (!player.grounded && player.vy > 220) {
        burst(player.x, supportY, '#eafcff', 5);
      }
      player.y = supportY;
      player.vy = 0;
      player.grounded = true;
      if (player.ridingCornice) {
        player.x += player.ridingCornice.vx * dt;
      }
    } else {
      player.grounded = false;
      player.ridingCornice = null;
    }

    // Walk animation cycle
    if (player.grounded && Math.abs(player.vx) > 15) {
      player.walkCycle += (Math.abs(player.vx) / 24) * dt;
    } else {
      player.walkCycle = 0;
    }

    // Smoothly scroll forward if explorer reaches the next platform
    const nextPlat = platforms[1];
    if (nextPlat && player.grounded && player.x >= nextPlat.x + 12) {
      const bonusNext = spawnNextPlatform(nextPlat);
      platforms.push(bonusNext);
      targetCameraX = nextPlat.x - 70;
      mode = 'scrolling';
      return;
    }

    // Crevasse fall check
    if (player.y > H + 60) {
      triggerGameOver();
    }
  }

  function updateSolenoid(dt) {
    if (!solenoid.unlocked && !solenoid.pairedBlock) {
      // Check if any opposite-polarity magnetic block is brought close to the coil
      const cx = solenoid.x + 20;
      const cy = solenoid.y + 18;
      for (const b of magBlocks) {
        const bx = b.x + b.w / 2;
        const by = b.y + b.h / 2;
        const dist = Math.hypot(bx - cx, by - cy);
        if (dist < 62) {
          if (b.polarity !== solenoid.targetPolarity) {
            // Correct magnetic pairing! Begin rhythmic solenoid sync
            solenoid.pairedBlock = b;
            if (draggedBlock === b) draggedBlock = null;
            sfx.magnet();
            burst(cx, cy, '#38e8ff', 18);
            floatingText = {
              text: 'PAIRED! SYNC PULSE (E / CLICK)',
              x: cx,
              y: solenoid.y - 22,
              life: 1.2,
              color: '#38e8ff'
            };
            startRhythmSync();
            break;
          } else if (b !== draggedBlock) {
            // Same polarity repels away from the coil
            const dx = bx - cx;
            const dy = by - cy;
            const d = Math.max(1, dist);
            b.vx += (dx / d) * 320 * dt;
            b.vy += (dy / d) * 320 * dt;
          }
        }
      }
    }

    // Update rhythmic timing marker
    if (rhythm.active) {
      rhythm.pos += rhythm.dir * rhythm.speed * dt;
      if (rhythm.pos >= 1) {
        rhythm.pos = 1;
        rhythm.dir = -1;
      } else if (rhythm.pos <= 0) {
        rhythm.pos = 0;
        rhythm.dir = 1;
      }
      rhythmMarker.style.left = `${rhythm.pos * 100}%`;

      if (rhythm.flashTimer > 0) {
        rhythm.flashTimer = Math.max(0, rhythm.flashTimer - dt);
        if (rhythm.flashTimer === 0) {
          rhythmWrap.classList.remove('hit', 'miss');
        }
      }
    }

    // Animate plunger retraction & pin-lock release
    const targetPlunger = solenoid.unlocked ? 1 : (rhythm.active ? rhythm.progress / 220 : 0);
    solenoid.plunger += (targetPlunger - solenoid.plunger) * Math.min(1, dt * 8);
    solenoid.pinOffset += ((solenoid.unlocked ? 1 : 0) - solenoid.pinOffset) * Math.min(1, dt * 9);

    // Keep paired block gently seated in front of the solenoid coil
    if (solenoid.pairedBlock && solenoid.pairedBlock !== draggedBlock) {
      const b = solenoid.pairedBlock;
      const seatX = solenoid.x - b.w - 4;
      const seatY = solenoid.y + 2;
      b.x += (seatX - b.x) * Math.min(1, dt * 10);
      b.y += (seatY - b.y) * Math.min(1, dt * 10);
      b.vx = 0;
      b.vy = 0;
    }
  }

  function updateLevel3Hazards(dt) {
    // Move oscillating snow cornices
    for (const c of cornices) {
      const prevX = c.x;
      c.phase += c.speed * dt;
      c.x = c.baseX + Math.sin(c.phase) * c.range;
      c.vx = dt > 0 ? (c.x - prevX) / dt : 0;
    }

    if (level >= 3 && (mode === 'idle' || mode === 'charging' || mode === 'lowering')) {
      hazardTimer -= dt;
      if (hazardTimer <= 0) {
        spawnSnowHazard();
        hazardTimer = Math.max(0.85, 1.8 - (level - 3) * 0.25);
      }
    }

    // Update falling snow hazards & check collision with explorer + platforms
    const px = player.x - player.w * 0.4;
    const py = player.y - player.h;
    const pw = player.w * 0.8;
    const ph = player.h;

    for (let i = snowHazards.length - 1; i >= 0; i--) {
      const h = snowHazards[i];
      h.y += h.vy * dt;
      h.vy = Math.min(460, h.vy + 220 * dt);

      // Explorer collision detection (fair 3px inset hitbox)
      const inset = 3;
      if (
        mode !== 'gameover' &&
        mode !== 'falling' &&
        px + inset < h.x + h.w - inset &&
        px + pw - inset > h.x + inset &&
        py + inset < h.y + h.h - inset &&
        py + ph - inset > h.y + inset
      ) {
        sfx.collision();
        burst(h.x + h.w / 2, h.h / 2 + h.y, '#ff5c77', 16);
        snowHazards.splice(i, 1);
        floatingText = { text: 'HIT BY SNOW HAZARD!', x: player.x, y: player.y - 44, life: 1.0, color: '#ff5c77' };
        mode = 'falling';
        player.vy = -180;
        continue;
      }

      // Shatter on platforms
      let hitGround = false;
      for (const p of platforms) {
        if (h.x + h.w > p.x && h.x < p.x + p.width && h.y + h.h >= GROUND_Y) {
          burst(h.x + h.w / 2, GROUND_Y, '#dff7ff', 10);
          hitGround = true;
          break;
        }
      }
      if (hitGround || h.y > H + 40) {
        snowHazards.splice(i, 1);
      }
    }
  }

  function update(dt) {
    if (paused) return;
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

    if (mode !== 'start' && mode !== 'gameover') {
      elapsedTime += dt;
      timerVal.textContent = formatTime(elapsedTime);
      updateMagneticBlocks(dt);
      updateSolenoid(dt);
      updateLevel3Hazards(dt);
      updateTutorialBanner();
    }

    // Animate auto-forming crystalline ice bridge when pin-lock opens
    if (bridge.active && bridge.autoSpan && !bridge.solid) {
      bridge.length = Math.min(bridge.targetLen, bridge.length + 340 * dt);
      if (Math.random() < 0.55) {
        burst(bridge.x + bridge.length, GROUND_Y, '#b9f5ff', 2);
      }
      if (bridge.length >= bridge.targetLen) {
        bridge.solid = true;
        bridge.autoSpan = false;
        bridges += 1;
        score += 2;
        sfx.bridgeLock();
        if (score > best) {
          best = score;
          localStorage.setItem(STORAGE_KEY, String(best));
        }
        updateHUD();
        burst(bridge.x + bridge.length, GROUND_Y, '#38e8ff', 22);
        floatingText = {
          text: 'ICE BRIDGE SOLID • WALK ACROSS!',
          x: bridge.x + bridge.length * 0.5,
          y: GROUND_Y - 34,
          life: 1.5,
          color: '#38e8ff'
        };
      }
    }

    if (mode === 'idle') {
      updateExplorer(dt);
    } else if (mode === 'charging') {
      bridge.length = Math.min(bridge.maxLen, bridge.length + 310 * dt);
      updateExplorer(dt);
      updateHUD();
    } else if (mode === 'lowering') {
      bridge.angle += 5.2 * dt;
      if (bridge.angle >= 0) {
        bridge.angle = 0;
        evaluateBridge();
      }
    } else if (mode === 'walking') {
      // Allow manual explorer control right after bridge locks
      mode = 'idle';
      updateExplorer(dt);
    } else if (mode === 'scrolling') {
      cameraX += (targetCameraX - cameraX) * Math.min(1, dt * 7);
      if (Math.abs(targetCameraX - cameraX) < 1.5) {
        cameraX = targetCameraX;
        platforms.shift();
        bridge.active = false;
        bridge.length = 0;
        bridge.angle = -Math.PI / 2;
        bridge.autoSpan = false;
        bridge.solid = false;

        // Show Win screen (with Next Level, Restart/Retry, and Replay) after completing EVERY level
        if (bridges === 1 && level === 1) {
          unlockUpTo(2);
          perfectFlash = 0.85;
          sfx.bridgeLock();
          burst(player.x, player.y - 20, '#38e8ff', 28);
          triggerGameOver(true);
          return;
        } else if (bridges === 3 && level === 2) {
          unlockUpTo(3);
          perfectFlash = 0.85;
          sfx.bridgeLock();
          burst(player.x, player.y - 20, '#38e8ff', 28);
          triggerGameOver(true);
          return;
        } else if (bridges === 5 && level === 3) {
          unlockUpTo(4);
          perfectFlash = 0.85;
          sfx.bridgeLock();
          burst(player.x, player.y - 20, '#38e8ff', 28);
          triggerGameOver(true);
          return;
        } else if (bridges === 8 && level === 4) {
          unlockUpTo(5);
          perfectFlash = 0.85;
          sfx.bridgeLock();
          burst(player.x, player.y - 20, '#38e8ff', 28);
          triggerGameOver(true);
          return;
        } else if (bridges === 2) {
          level = 2;
          setupSolenoid(platforms[0]);
          solenoid.targetPolarity = -1; // Level 2, Solenoid 2: requires red [+] block
          magBlocks = spawnMagneticBlocks(platforms[0].x + platforms[0].width - 20, 'level2');
        } else if (bridges === 4) {
          level = 3;
          setupSolenoid(platforms[0]);
          solenoid.targetPolarity = -1; // Level 3, Pin-lock 2: requires red [+] block
          magBlocks = spawnMagneticBlocks(platforms[0].x + platforms[0].width - 20, 'level2');
          cornices = spawnLevel3Cornices(platforms[0], platforms[1]);
          snowHazards = [];
          hazardTimer = 0.85;
        } else if (bridges === 6 || bridges === 7) {
          level = 4;
          const sIdx = bridges - 4; // 2, 3
          setupSolenoid(platforms[0]);
          solenoid.targetPolarity = sIdx % 2 === 1 ? 1 : -1;
          magBlocks = spawnMagneticBlocks(platforms[0].x + platforms[0].width - 20, 'level4');
          cornices = spawnLevel4Cornices(platforms[0], platforms[1]);
          snowHazards = [];
          hazardTimer = 0.8;
        } else if (bridges === 9 || bridges === 10) {
          level = 5;
          const fIdx = bridges - 7; // 2, 3
          setupSolenoid(platforms[0]);
          solenoid.targetPolarity = fIdx % 2 === 1 ? 1 : -1;
          magBlocks = spawnMagneticBlocks(platforms[0].x + platforms[0].width - 20, 'level4');
          cornices = spawnLevel5Cornices(platforms[0], platforms[1]);
          snowHazards = [];
          hazardTimer = 0.65;
        } else if (bridges >= 11) {
          // Victory! Completed all 5 levels
          perfectFlash = 1.0;
          burst(player.x, player.y - 20, '#38e8ff', 40);
          burst(player.x, player.y - 20, '#ffb84d', 30);
          score += 5;
          if (score > best) {
            best = score;
            localStorage.setItem(STORAGE_KEY, String(best));
          }
          triggerGameOver(true);
          return;
        } else {
          level = 5;
          setupSolenoid(platforms[0]);
          magBlocks = spawnMagneticBlocks(platforms[0].x + platforms[0].width - 40, 'level4');
          cornices = spawnLevel5Cornices(platforms[0], platforms[1]);
        }
        draggedBlock = null;
        mode = 'idle';
        updateHUD();
        updateTutorialBanner();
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
    // Banded pixel-art alpine twilight sky (high contrast for clear gameplay vision)
    const bands = [
      { y: 0, h: 72, c: '#050f1e' },
      { y: 72, h: 68, c: '#091a30' },
      { y: 140, h: 64, c: '#0f2945' },
      { y: 204, h: 60, c: '#163859' },
      { y: 264, h: 56, c: '#204d70' },
      { y: 320, h: 80, c: '#2d6387' }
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

    // Outer pixel frost aura (brighter when bridge is solid & walkable)
    ctx.fillStyle = bridge.solid ? 'rgba(99, 255, 190, 0.28)' : 'rgba(56, 232, 255, 0.25)';
    ctx.fillRect(0, -PX * 2, len, PX * 4);

    // Crisp dark underline for clear contrast over misty crevasse
    ctx.fillStyle = '#061524';
    ctx.fillRect(0, PX, len, PX);

    // Crystalline ice bridge deck
    ctx.fillStyle = bridge.solid ? '#4ff5d0' : '#4ad8ff';
    ctx.fillRect(0, -PX, len, PX * 2);

    // Bright frosted top edge
    ctx.fillStyle = '#f2fdff';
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
    const feetY = snap(player.y);
    const moving = player.grounded && Math.abs(player.vx) > 15;
    const stride = moving ? Math.round(Math.sin(player.walkCycle * 1.6)) : 0;
    const bob = moving ? Math.abs(stride) * -2 : Math.round(Math.sin(animTime * 3.5)) * 1;
    const scarfWave = Math.round(Math.sin(animTime * 8)) * PX * 0.5;

    ctx.save();
    ctx.translate(sx, feetY + bob);
    // Squash & stretch based on vertical velocity for lively pixel animation
    const stretchY = player.grounded ? 1 : (player.vy < -60 ? 1.12 : 0.94);
    const squashX = 1 / stretchY;
    ctx.scale(player.facing * squashX, stretchY);

    // Subtle soft aura around explorer
    ctx.fillStyle = 'rgba(56, 232, 255, 0.14)';
    ctx.fillRect(-16, -38, 32, 40);

    // Fluttering alpine scarf (behind neck)
    drawPixelRect(-14, -22 + scarfWave, 8, PX, '#ff6b7a');
    drawPixelRect(-18, -20 + scarfWave * 1.4, 6, PX, '#e0485a');

    // Backpack with solenoid coil cell
    drawPixelRect(-12, -24, 6, 14, '#1b4766');
    drawPixelRect(-12, -22, 4, 6, '#38e8ff');

    // Boots & animated legs
    if (!player.grounded) {
      // Jump / fall tucked pose
      drawPixelRect(-6, -10, 6, 8, '#173852');
      drawPixelRect(2, -12, 6, 8, '#173852');
      drawPixelRect(-6, -4, 7, 4, '#241a18');
      drawPixelRect(2, -6, 7, 4, '#241a18');
    } else {
      const lOff = stride * 4;
      const rOff = -stride * 4;
      drawPixelRect(-5 + lOff, -10, 5, 8, '#173852');
      drawPixelRect(1 + rOff, -10, 5, 8, '#173852');
      drawPixelRect(-5 + lOff, -4, 7, 4, '#241a18');
      drawPixelRect(1 + rOff, -4, 7, 4, '#241a18');
    }

    // Crisp dark outline backing so explorer pops clearly against snow & sky
    drawPixelRect(-10, -38, 20, 36, 'rgba(4, 14, 24, 0.55)');

    // Insulated expedition parka
    drawPixelRect(-8, -24, 16, 15, '#eaf6ff');
    drawPixelRect(-8, -14, 16, 4, '#38e8ff'); // parka trim
    drawPixelRect(-8, -24, 4, 15, '#b8dce8'); // shaded side

    // Swinging arm
    const armOff = moving ? -stride * 3 : 0;
    drawPixelRect(2 + armOff, -20, 5, 9, '#d6effa');
    drawPixelRect(2 + armOff, -13, 5, 4, '#241a18'); // glove

    // Hood & head
    drawPixelRect(-8, -36, 16, 13, '#eaf6ff');
    drawPixelRect(-6, -34, 12, 9, '#123047'); // dark hood opening
    // Glowing cyan snow goggles
    drawPixelRect(-2, -31, 9, 4, '#38e8ff');
    drawPixelRect(0, -31, 4, 2, '#ffffff');
    // Fur hood brim
    drawPixelRect(-8, -25, 16, 3, '#c8f0ff');

    ctx.restore();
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

  function drawMagneticBlocks() {
    // Draw field lines between nearby magnetic blocks
    for (let i = 0; i < magBlocks.length; i++) {
      for (let j = i + 1; j < magBlocks.length; j++) {
        const a = magBlocks[i];
        const b = magBlocks[j];
        const ax = a.x + a.w / 2 - cameraX;
        const ay = a.y + a.h / 2;
        const bx = b.x + b.w / 2 - cameraX;
        const by = b.y + b.h / 2;
        const dist = Math.hypot(bx - ax, by - ay);
        if (dist < 210) {
          const same = a.polarity === b.polarity;
          ctx.save();
          ctx.strokeStyle = same
            ? `rgba(255, 168, 76, ${((1 - dist / 210) * 0.7).toFixed(2)})`
            : `rgba(56, 232, 255, ${((1 - dist / 210) * 0.75).toFixed(2)})`;
          ctx.lineWidth = same ? 2 : 3;
          ctx.setLineDash(same ? [6, 6] : [4, 4]);
          ctx.beginPath();
          ctx.moveTo(snap(ax), snap(ay));
          ctx.lineTo(snap(bx), snap(by));
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // Draw pixel-art + / - magnetic blocks
    for (const b of magBlocks) {
      const sx = snap(b.x - cameraX);
      const sy = snap(b.y);
      const isPos = b.polarity === 1;
      const bodyColor = isPos ? '#d94862' : '#1b88d1';
      const shadeColor = isPos ? '#94283d' : '#0f5587';
      const hiColor = isPos ? '#ff9eb0' : '#7ae2ff';

      // Selection / hover halo
      if (b === draggedBlock) {
        ctx.fillStyle = isPos ? 'rgba(255, 107, 130, 0.3)' : 'rgba(56, 232, 255, 0.3)';
        ctx.fillRect(sx - PX, sy - PX, b.w + PX * 2, b.h + PX * 2);
      }

      // Outer metal frame
      drawPixelRect(sx, sy, b.w, b.h, '#0d2233');
      // Colored magnetic core
      drawPixelRect(sx + PX, sy + PX, b.w - PX * 2, b.h - PX * 2, bodyColor);
      // Bottom/right bevel shadow
      drawPixelRect(sx + PX, sy + b.h - PX * 2, b.w - PX * 2, PX, shadeColor);
      // Top highlight
      drawPixelRect(sx + PX, sy + PX, b.w - PX * 2, PX, hiColor);

      // Polarity symbol (+ or -)
      const cx = sx + b.w / 2;
      const cy = sy + b.h / 2;
      drawPixelRect(cx - 8, cy - 2, 16, PX, '#ffffff');
      if (isPos) {
        drawPixelRect(cx - 2, cy - 8, PX, 16, '#ffffff');
      }
    }
  }

  function drawSolenoid() {
    const sx = snap(solenoid.x - cameraX);
    const sy = snap(solenoid.y);
    const isPos = solenoid.targetPolarity === 1;
    const poleColor = isPos ? '#d94862' : '#1b88d1';
    const glowColor = solenoid.unlocked ? '#38e8ff' : '#ffb84d';

    // Solenoid housing base bolted to ice platform
    drawPixelRect(sx, sy + 32, 44, 14, '#0f283d');
    drawPixelRect(sx + PX, sy + 34, 36, 10, '#1e4666');

    // Magnetic plunger rod (slides inward when activated)
    const pShift = snap(solenoid.plunger * 16);
    drawPixelRect(sx - 18 + pShift, sy + 14, 24, 10, '#b9d8e8');
    drawPixelRect(sx - 18 + pShift, sy + 14, 6, 10, '#eafcff');

    // Copper/cyan solenoid coil windings
    drawPixelRect(sx + 4, sy + 4, 36, 28, '#102436');
    for (let cx = 8; cx <= 32; cx += 6) {
      drawPixelRect(sx + cx, sy + 6, PX, 24, solenoid.unlocked ? '#38e8ff' : '#c97b3e');
      drawPixelRect(sx + cx, sy + 6, PX, PX, solenoid.unlocked ? '#ffffff' : '#ffd19c');
    }

    // Required polarity badge above coil
    drawPixelRect(sx + 10, sy - 16, 24, 16, '#0a1c2b');
    drawPixelRect(sx + 12, sy - 14, 20, 12, poleColor);
    drawPixelRect(sx + 16, sy - 9, 12, 2, '#ffffff');
    if (isPos) {
      drawPixelRect(sx + 21, sy - 13, 2, 10, '#ffffff');
    }

    // Pin-lock mechanism next to platform edge (retracts upward when unlocked)
    const pinX = sx + 44;
    const pinLift = snap(solenoid.pinOffset * 20);
    drawPixelRect(pinX - 2, sy + 20, 10, 26, '#0d2233');
    drawPixelRect(pinX, sy + 16 - pinLift, 6, 22, glowColor);
    drawPixelRect(pinX + 1, sy + 12 - pinLift, 4, 4, '#ffffff');
  }

  function drawLevel3Hazards() {
    // Moving snow cornices
    for (const c of cornices) {
      const sx = snap(c.x - cameraX);
      const sy = snap(c.y);
      // Icy underside
      drawPixelRect(sx + PX, sy + PX * 2, c.w - PX * 2, c.h - PX, '#1a4c6e');
      drawPixelRect(sx + PX * 2, sy + c.h, c.w - PX * 4, PX * 2, '#0d2b42');
      // Thick snow top
      drawPixelRect(sx, sy, c.w, PX * 2, '#effbff');
      drawPixelRect(sx, sy + PX, c.w, PX, '#b3e6f7');
      // Hanging mini icicles
      for (let ox = PX * 2; ox < c.w - PX * 2; ox += PX * 4) {
        drawPixelRect(sx + ox, sy + c.h, PX, PX * 2, '#9ce4fa');
      }
    }

    // Falling snow hazards (boulders / ice chunks)
    for (const h of snowHazards) {
      const sx = snap(h.x - cameraX);
      const sy = snap(h.y);
      // Subtle warning trail above
      ctx.fillStyle = 'rgba(255, 92, 119, 0.25)';
      ctx.fillRect(sx + 6, Math.max(0, sy - 26), h.w - 12, 22);
      // Jagged pixel ice/snow boulder
      drawPixelRect(sx, sy + PX, h.w, h.h - PX * 2, '#cfefff');
      drawPixelRect(sx + PX, sy, h.w - PX * 2, h.h, '#eafaff');
      drawPixelRect(sx + PX * 2, sy + h.h - PX * 2, h.w - PX * 3, PX, '#6ca9c9');
      drawPixelRect(sx + PX, sy + PX, PX, PX, '#ffffff');
    }
  }

  function render() {
    drawBackground();
    drawPlatforms();
    drawBridge();
    if (mode !== 'start') {
      drawLevel3Hazards();
      drawSolenoid();
      drawMagneticBlocks();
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
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      keys.left = true;
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      keys.right = true;
    } else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
      e.preventDefault();
      if (!e.repeat) keys.jump = true;
    } else if (e.code === 'KeyE' || e.code === 'Enter') {
      if (rhythm.active && !e.repeat) {
        e.preventDefault();
        attemptRhythmPulse();
      }
    } else if (e.code === 'Space') {
      e.preventDefault();
      if (mode === 'start' || mode === 'gameover') {
        resetGame();
      } else if (rhythm.active && !e.repeat) {
        attemptRhythmPulse();
      } else if (!e.repeat) {
        startCharge();
      }
    } else if (e.code === 'KeyP' || e.code === 'Escape') {
      if (mode !== 'start' && mode !== 'gameover' && !e.repeat) {
        togglePause();
      }
    } else if (e.code === 'KeyR' && mode !== 'start') {
      startLevel(level);
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      keys.left = false;
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      keys.right = false;
    } else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
      keys.jump = false;
    } else if (e.code === 'Space') {
      releaseCharge();
    }
  });

  function getPointerWorld(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = W / rect.width;
    const scaleY = H / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX + cameraX,
      y: (e.clientY - rect.top) * scaleY
    };
  }

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (mode === 'start') return;
    const pt = getPointerWorld(e);
    mouseX = pt.x;
    mouseY = pt.y;

    // Check if player grabbed a magnetic block
    for (let i = magBlocks.length - 1; i >= 0; i--) {
      const b = magBlocks[i];
      if (pt.x >= b.x && pt.x <= b.x + b.w && pt.y >= b.y && pt.y <= b.y + b.h) {
        draggedBlock = b;
        dragOffsetX = pt.x - b.x;
        dragOffsetY = pt.y - b.y;
        return;
      }
    }

    startCharge();
  });

  window.addEventListener('pointermove', (e) => {
    if (!draggedBlock) return;
    const pt = getPointerWorld(e);
    mouseX = pt.x;
    mouseY = pt.y;
  });

  window.addEventListener('pointerup', () => {
    if (draggedBlock) {
      draggedBlock = null;
      return;
    }
    if (isHolding) releaseCharge();
  });

  function startLevel(targetLvl) {
    resetGame();
    if (targetLvl <= 1) return;
    level = targetLvl;
    if (targetLvl === 2) {
      bridges = 1;
      solenoid.targetPolarity = 1;
      magBlocks = spawnMagneticBlocks(platforms[0].x + platforms[0].width - 20, 'level2');
    } else if (targetLvl === 3) {
      bridges = 3;
      solenoid.targetPolarity = 1;
      magBlocks = spawnMagneticBlocks(platforms[0].x + platforms[0].width - 20, 'level2');
      cornices = spawnLevel3Cornices(platforms[0], platforms[1]);
      hazardTimer = 1.0;
    } else if (targetLvl === 4) {
      bridges = 5;
      solenoid.targetPolarity = 1;
      magBlocks = spawnMagneticBlocks(platforms[0].x + platforms[0].width - 20, 'level4');
      cornices = spawnLevel4Cornices(platforms[0], platforms[1]);
      hazardTimer = 0.8;
    } else if (targetLvl === 5) {
      bridges = 8;
      solenoid.targetPolarity = 1;
      magBlocks = spawnMagneticBlocks(platforms[0].x + platforms[0].width - 20, 'level4');
      cornices = spawnLevel5Cornices(platforms[0], platforms[1]);
      hazardTimer = 0.65;
    }
    updateHUD();
    updateTutorialBanner();
  }

  function showMenu(screen) {
    startScreen.classList.add('hidden');
    levelSelectScreen.classList.add('hidden');
    howToScreen.classList.add('hidden');
    settingsScreen.classList.add('hidden');
    if (screen) screen.classList.remove('hidden');
  }

  function togglePause() {
    if (mode === 'start' || mode === 'gameover') return;
    paused = !paused;
    pauseScreen.classList.toggle('hidden', !paused);
    hudPauseBtn.textContent = paused ? '▶' : '⏸';
  }

  function returnToMainMenu() {
    mode = 'start';
    paused = false;
    pauseScreen.classList.add('hidden');
    hudPauseBtn.textContent = '⏸';
    draggedBlock = null;
    isHolding = false;
    resetRhythmUI();
    hud.classList.add('hidden');
    chargeWrap.classList.add('hidden');
    tutorialBanner.classList.add('hidden');
    gameOverScreen.classList.add('hidden');
    updateLevelSelectUI();
    showMenu(startScreen);
  }

  hudPauseBtn.addEventListener('click', togglePause);
  resumeBtn.addEventListener('click', togglePause);
  pauseRestartBtn.addEventListener('click', () => startLevel(level));
  pauseMenuBtn.addEventListener('click', returnToMainMenu);
  hudMenuBtn.addEventListener('click', returnToMainMenu);
  openLevelsBtn.addEventListener('click', () => showMenu(levelSelectScreen));
  openHowToBtn.addEventListener('click', () => showMenu(howToScreen));
  openSettingsBtn.addEventListener('click', () => showMenu(settingsScreen));
  levelsBackBtn.addEventListener('click', () => showMenu(startScreen));
  howToBackBtn.addEventListener('click', () => showMenu(startScreen));
  settingsBackBtn.addEventListener('click', () => showMenu(startScreen));

  sfxToggle.addEventListener('change', () => {
    sfxEnabled = sfxToggle.checked;
    localStorage.setItem(SFX_KEY, String(sfxEnabled));
  });

  resetProgressBtn.addEventListener('click', () => {
    unlockedLevel = 1;
    best = 0;
    localStorage.setItem(UNLOCK_KEY, '1');
    localStorage.setItem(STORAGE_KEY, '0');
    bestVal.textContent = '0';
    updateLevelSelectUI();
    resetProgressBtn.textContent = 'CLEARED';
    setTimeout(() => { resetProgressBtn.textContent = 'RESET'; }, 1000);
  });

  startBtn.addEventListener('click', resetGame);
  restartBtn.addEventListener('click', () => startLevel(level));
  replayBtn.addEventListener('click', resetGame);
  nextLevelBtn.addEventListener('click', () => startLevel(Math.min(5, level + 1)));
  levelCards.forEach((card) => {
    card.addEventListener('click', () => {
      const lvl = Number(card.dataset.level);
      if (lvl <= unlockedLevel) startLevel(lvl);
    });
  });
  pulseBtn.addEventListener('click', attemptRhythmPulse);
  rhythmTrack.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    attemptRhythmPulse();
  });

  // Initialize
  initSnow();
  bestVal.textContent = best;
  updateLevelSelectUI();
  requestAnimationFrame(loop);
})();
