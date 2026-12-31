// ============================================================
// Robo-Buddy: Main Game Loop
// ============================================================

(function () {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const WIDTH = canvas.width;
  const HEIGHT = canvas.height;
  const GOAL_SCORE = 15;

  // UI elements
  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlayTitle");
  const overlayText = document.getElementById("overlayText");
  const btnStart = document.getElementById("btnStart");
  const btnPause = document.getElementById("btnPause");
  const btnReset = document.getElementById("btnReset");
  const btnMute = document.getElementById("btnMute");
  const btnClearMem = document.getElementById("btnClearMem");
  const chkThinking = document.getElementById("chkThinking");

  const playerScoreEl = document.getElementById("playerScore");
  const aiScoreEl = document.getElementById("aiScore");
  const roundNumEl = document.getElementById("roundNum");
  const streakNumEl = document.getElementById("streakNum");
  const goalLabelEl = document.getElementById("goalLabel");
  const memoryCountEl = document.getElementById("memoryCount");
  const aiThoughtText = document.getElementById("aiThoughtText");
  const learnerStats = document.getElementById("learnerStats");

  const rngAiSpeed = document.getElementById("rngAiSpeed");
  const rngStars = document.getElementById("rngStars");
  const rngHazards = document.getElementById("rngHazards");
  const valAiSpeed = document.getElementById("valAiSpeed");
  const valStars = document.getElementById("valStars");
  const valHazards = document.getElementById("valHazards");

  goalLabelEl.textContent = String(GOAL_SCORE);

  // Game settings
  let aiMode = "smart";
  let showThinking = true;
  let aiSpeedMult = 1.0;
  let targetStars = 5;
  let targetHazards = 4;

  // Game state
  let state = "title"; // "title" | "playing" | "paused" | "gameover"
  let round = 1;
  let winStreak = 0;
  let lastTime = 0;
  let shakeTime = 0;
  let clock = 0;
  let thoughtCooldown = 0;

  const keys = new Set();
  const pointer = { active: false, x: WIDTH / 2, y: HEIGHT / 2 };

  const player = {
    x: WIDTH * 0.25,
    y: HEIGHT * 0.5,
    r: 18,
    speed: 285,
    score: 0,
    stun: 0,
  };

  const ai = {
    x: WIDTH * 0.75,
    y: HEIGHT * 0.5,
    r: 19,
    baseSpeed: 215,
    score: 0,
    stun: 0,
    lastDecision: { dx: 0, dy: 0, target: null, rays: [], thought: "" },
  };

  let stars = [];
  let hazards = [];
  let particles = [];
  let floatingTexts = [];
  const bgStars = Array.from({ length: 70 }, () => ({
    x: Math.random() * WIDTH,
    y: Math.random() * HEIGHT,
    r: Math.random() * 1.8 + 0.5,
    twinkle: Math.random() * Math.PI * 2,
  }));

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function spawnStar() {
    let x = rand(40, WIDTH - 40);
    let y = rand(40, HEIGHT - 40);
    for (let tries = 0; tries < 20; tries++) {
      const cx = rand(40, WIDTH - 40);
      const cy = rand(40, HEIGHT - 40);
      const nearHazard = hazards.some((h) => Math.hypot(cx - h.x, cy - h.y) < 55);
      if (!nearHazard) {
        x = cx;
        y = cy;
        break;
      }
    }
    return { x, y, r: 12, pulse: Math.random() * Math.PI * 2 };
  }

  function spawnHazard() {
    let x = rand(70, WIDTH - 70);
    let y = rand(70, HEIGHT - 70);
    for (let tries = 0; tries < 25; tries++) {
      const cx = rand(70, WIDTH - 70);
      const cy = rand(70, HEIGHT - 70);
      const farFromPlayer = Math.hypot(cx - player.x, cy - player.y) > 130;
      const farFromAI = Math.hypot(cx - ai.x, cy - ai.y) > 130;
      if (farFromPlayer && farFromAI) {
        x = cx;
        y = cy;
        break;
      }
    }
    const angle = rand(0, Math.PI * 2);
    const speed = rand(85, 135);
    return {
      x,
      y,
      r: rand(17, 23),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      spin: rand(-2, 2),
      rot: rand(0, Math.PI * 2),
    };
  }

  function addParticles(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const a = rand(0, Math.PI * 2);
      const spd = rand(60, 220);
      particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: rand(0.3, 0.65),
        maxLife: 0.65,
        r: rand(2.5, 5),
        color,
      });
    }
  }

  function addFloatingText(x, y, text, color) {
    floatingTexts.push({ x, y, text, color, life: 0.9 });
  }

  function syncEntityCounts() {
    while (stars.length < targetStars) stars.push(spawnStar());
    if (stars.length > targetStars) stars.length = targetStars;

    while (hazards.length < targetHazards) hazards.push(spawnHazard());
    if (hazards.length > targetHazards) hazards.length = targetHazards;
  }

  function updateHUD() {
    playerScoreEl.textContent = String(player.score);
    aiScoreEl.textContent = String(ai.score);
    roundNumEl.textContent = String(round);
    streakNumEl.textContent = String(winStreak);
    memoryCountEl.textContent = String(window.RoboAI.memoryCount());
    learnerStats.style.opacity = aiMode === "learner" ? "1" : "0.55";
  }

  function startRound(incrementRound) {
    if (incrementRound) round += 1;

    player.x = WIDTH * 0.25;
    player.y = HEIGHT * 0.5;
    player.score = 0;
    player.stun = 0;

    ai.x = WIDTH * 0.75;
    ai.y = HEIGHT * 0.5;
    ai.score = 0;
    ai.stun = 0;

    stars = [];
    hazards = [];
    particles = [];
    floatingTexts = [];
    syncEntityCounts();

    state = "playing";
    overlay.classList.add("hidden");
    btnPause.textContent = "Pause";
    updateHUD();
  }

  function endRound(playerWon) {
    state = "gameover";
    if (playerWon) {
      winStreak += 1;
      overlayTitle.textContent = "You win! 🎉";
      overlayText.innerHTML =
        `You beat Robo-Buddy <strong>${player.score}–${ai.score}</strong>! ` +
        `Try switching to <strong>Memory Learner</strong> or raising AI Speed for a tougher rematch.`;
      window.SoundFX.win();
    } else {
      winStreak = 0;
      overlayTitle.textContent = "Robo-Buddy wins! 🤖";
      overlayText.innerHTML =
        `Robo-Buddy scored <strong>${ai.score}–${player.score}</strong>! ` +
        `Turn on <strong>Show AI Thinking</strong> to spot its strategy and beat it next round.`;
      window.SoundFX.lose();
    }
    btnStart.textContent = "Play Next Round";
    overlay.classList.remove("hidden");
    updateHUD();
  }

  function togglePause() {
    if (state === "playing") {
      state = "paused";
      btnPause.textContent = "Resume";
      overlayTitle.textContent = "Paused";
      overlayText.textContent = "Take a break or tweak the AI Lab sliders on the right!";
      btnStart.textContent = "Resume";
      overlay.classList.remove("hidden");
    } else if (state === "paused") {
      state = "playing";
      btnPause.textContent = "Pause";
      overlay.classList.add("hidden");
    }
  }

  function clampEntity(ent) {
    ent.x = Math.max(ent.r, Math.min(WIDTH - ent.r, ent.x));
    ent.y = Math.max(ent.r, Math.min(HEIGHT - ent.r, ent.y));
  }

  function update(dt) {
    clock += dt;
    if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);

    if (state !== "playing") return;

    // --- Update Player ---
    if (player.stun > 0) {
      player.stun -= dt;
    } else {
      let vx = 0;
      let vy = 0;
      if (keys.has("ArrowLeft") || keys.has("KeyA")) vx -= 1;
      if (keys.has("ArrowRight") || keys.has("KeyD")) vx += 1;
      if (keys.has("ArrowUp") || keys.has("KeyW")) vy -= 1;
      if (keys.has("ArrowDown") || keys.has("KeyS")) vy += 1;

      if (vx === 0 && vy === 0 && pointer.active) {
        const dx = pointer.x - player.x;
        const dy = pointer.y - player.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 6) {
          vx = dx / dist;
          vy = dy / dist;
        }
      }

      const len = Math.hypot(vx, vy);
      if (len > 0) {
        player.x += (vx / len) * player.speed * dt;
        player.y += (vy / len) * player.speed * dt;
      }
    }
    clampEntity(player);

    // --- Update Robo-Buddy AI ---
    const decision = window.RoboAI.decideMove(
      ai,
      stars,
      hazards,
      { width: WIDTH, height: HEIGHT },
      aiMode
    );
    ai.lastDecision = decision;

    thoughtCooldown -= dt;
    if (thoughtCooldown <= 0) {
      aiThoughtText.textContent = decision.thought;
      thoughtCooldown = 0.25;
    }

    if (ai.stun > 0) {
      ai.stun -= dt;
    } else {
      const spd = ai.baseSpeed * aiSpeedMult;
      ai.x += decision.dx * spd * dt;
      ai.y += decision.dy * spd * dt;
    }
    clampEntity(ai);

    // --- Update Hazards ---
    for (const h of hazards) {
      h.x += h.vx * dt;
      h.y += h.vy * dt;
      h.rot += h.spin * dt;

      if (h.x - h.r < 0) {
        h.x = h.r;
        h.vx = Math.abs(h.vx);
      } else if (h.x + h.r > WIDTH) {
        h.x = WIDTH - h.r;
        h.vx = -Math.abs(h.vx);
      }
      if (h.y - h.r < 0) {
        h.y = h.r;
        h.vy = Math.abs(h.vy);
      } else if (h.y + h.r > HEIGHT) {
        h.y = HEIGHT - h.r;
        h.vy = -Math.abs(h.vy);
      }

      // Check collision with Player
      if (player.stun <= 0 && Math.hypot(player.x - h.x, player.y - h.y) < player.r + h.r - 3) {
        player.stun = 0.7;
        shakeTime = 0.2;
        addParticles(player.x, player.y, "#fb7185", 16);
        addFloatingText(player.x, player.y - 22, "BONK!", "#fb7185");
        window.SoundFX.bonk();
        if (player.score > 0) player.score -= 1;
        updateHUD();
      }

      // Check collision with AI
      if (ai.stun <= 0 && Math.hypot(ai.x - h.x, ai.y - h.y) < ai.r + h.r - 3) {
        ai.stun = 0.7;
        addParticles(ai.x, ai.y, "#fb7185", 14);
        window.SoundFX.bonk();
        if (ai.score > 0) ai.score -= 1;

        if (aiMode === "learner") {
          window.RoboAI.learnFromBonk(ai.x, ai.y);
          addFloatingText(ai.x, ai.y - 24, "LEARNED!", "#fca5a5");
        } else {
          addFloatingText(ai.x, ai.y - 24, "BONK!", "#fb7185");
        }
        updateHUD();
      }
    }

    // --- Check Star Pickups ---
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      s.pulse += dt * 4;

      if (Math.hypot(player.x - s.x, player.y - s.y) < player.r + s.r + 3) {
        player.score += 1;
        addParticles(s.x, s.y, "#facc15", 14);
        addFloatingText(s.x, s.y - 16, "+1", "#38bdf8");
        window.SoundFX.starPlayer();
        stars[i] = spawnStar();
        updateHUD();
        if (player.score >= GOAL_SCORE) {
          endRound(true);
          return;
        }
      } else if (Math.hypot(ai.x - s.x, ai.y - s.y) < ai.r + s.r + 3) {
        ai.score += 1;
        addParticles(s.x, s.y, "#a78bfa", 12);
        addFloatingText(s.x, s.y - 16, "+1", "#a78bfa");
        window.SoundFX.starAI();
        stars[i] = spawnStar();
        updateHUD();
        if (ai.score >= GOAL_SCORE) {
          endRound(false);
          return;
        }
      }
    }

    // --- Particles & floating text ---
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const ft = floatingTexts[i];
      ft.y -= 36 * dt;
      ft.life -= dt;
      if (ft.life <= 0) floatingTexts.splice(i, 1);
    }
  }

  function drawStarShape(x, y, spikes, outerR, innerR, color) {
    let rot = (Math.PI / 2) * 3;
    const step = Math.PI / spikes;
    ctx.beginPath();
    ctx.moveTo(x, y - outerR);
    for (let i = 0; i < spikes; i++) {
      ctx.lineTo(x + Math.cos(rot) * outerR, y + Math.sin(rot) * outerR);
      rot += step;
      ctx.lineTo(x + Math.cos(rot) * innerR, y + Math.sin(rot) * innerR);
      rot += step;
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  function draw() {
    ctx.save();
    if (shakeTime > 0) {
      const mag = shakeTime * 28;
      ctx.translate(rand(-mag, mag), rand(-mag, mag));
    }

    // Cosmic background
    ctx.fillStyle = "#070b18";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Twinkling background stars
    for (const s of bgStars) {
      const alpha = 0.25 + 0.35 * Math.sin(clock * 2 + s.twinkle);
      ctx.fillStyle = `rgba(226, 232, 240, ${alpha})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // AI debug / "Show AI Thinking" layer
    if (showThinking && state !== "title") {
      window.RoboAI.drawDebugOverlay(ctx, ai, ai.lastDecision, aiMode);
    }

    // Collectible Stars
    for (const s of stars) {
      const r = s.r + Math.sin(s.pulse) * 1.8;
      ctx.save();
      ctx.shadowColor = "#facc15";
      ctx.shadowBlur = 16;
      drawStarShape(s.x, s.y, 5, r, r * 0.48, "#fde047");
      ctx.restore();
    }

    // Hazards (spiky asteroids)
    for (const h of hazards) {
      ctx.save();
      ctx.translate(h.x, h.y);
      ctx.rotate(h.rot);
      ctx.shadowColor = "#fb7185";
      ctx.shadowBlur = 12;
      drawStarShape(0, 0, 7, h.r, h.r * 0.72, "#f43f5e");
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#881337";
      ctx.beginPath();
      ctx.arc(0, 0, h.r * 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Player (cyan pilot)
    ctx.save();
    ctx.globalAlpha = player.stun > 0 && Math.floor(clock * 20) % 2 === 0 ? 0.45 : 1;
    ctx.shadowColor = "#38bdf8";
    ctx.shadowBlur = 18;
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#082f49";
    ctx.beginPath();
    ctx.arc(player.x - 6, player.y - 3, 3.2, 0, Math.PI * 2);
    ctx.arc(player.x + 6, player.y - 3, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#082f49";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(player.x, player.y + 1, 7, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
    ctx.font = "bold 11px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#bae6fd";
    ctx.fillText("YOU", player.x, player.y - player.r - 8);
    ctx.restore();

    // Robo-Buddy AI (purple robot)
    ctx.save();
    ctx.globalAlpha = ai.stun > 0 && Math.floor(clock * 20) % 2 === 0 ? 0.45 : 1;
    ctx.shadowColor = "#a78bfa";
    ctx.shadowBlur = 18;
    ctx.fillStyle = "#a78bfa";
    const s = ai.r;
    ctx.beginPath();
    ctx.roundRect(ai.x - s, ai.y - s, s * 2, s * 2, 9);
    ctx.fill();
    ctx.shadowBlur = 0;
    // Antenna
    ctx.strokeStyle = "#ddd6fe";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(ai.x, ai.y - s);
    ctx.lineTo(ai.x, ai.y - s - 8);
    ctx.stroke();
    ctx.fillStyle = aiMode === "learner" ? "#fb7185" : "#34d399";
    ctx.beginPath();
    ctx.arc(ai.x, ai.y - s - 10, 3.5, 0, Math.PI * 2);
    ctx.fill();
    // Visor
    ctx.fillStyle = "#1e1b4b";
    ctx.fillRect(ai.x - 11, ai.y - 7, 22, 10);
    ctx.fillStyle = "#67e8f9";
    ctx.fillRect(ai.x - 8, ai.y - 4, 5, 4);
    ctx.fillRect(ai.x + 3, ai.y - 4, 5, 4);
    ctx.font = "bold 11px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#ddd6fe";
    ctx.fillText("BUDDY", ai.x, ai.y - ai.r - 16);
    ctx.restore();

    // Particles
    for (const p of particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Floating score / status text
    for (const ft of floatingTexts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.life);
      ctx.font = "bold 16px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    ctx.restore();
  }

  function loop(timestamp) {
    const dt = lastTime ? Math.min(0.05, (timestamp - lastTime) / 1000) : 0.016;
    lastTime = timestamp;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  // --- Controls ---
  window.addEventListener("keydown", (e) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
      e.preventDefault();
    }
    if (e.code === "Space" && (state === "playing" || state === "paused")) {
      togglePause();
      return;
    }
    keys.add(e.code);
  });

  window.addEventListener("keyup", (e) => {
    keys.delete(e.code);
  });

  function updatePointer(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = WIDTH / rect.width;
    const scaleY = HEIGHT / rect.height;
    pointer.x = (e.clientX - rect.left) * scaleX;
    pointer.y = (e.clientY - rect.top) * scaleY;
  }

  canvas.addEventListener("pointerdown", (e) => {
    pointer.active = true;
    updatePointer(e);
    window.SoundFX.unlock();
  });
  canvas.addEventListener("pointermove", (e) => {
    if (pointer.active) updatePointer(e);
  });
  window.addEventListener("pointerup", () => {
    pointer.active = false;
  });

  // --- UI wiring ---
  btnStart.addEventListener("click", () => {
    window.SoundFX.unlock();
    if (state === "paused") {
      togglePause();
    } else if (state === "gameover") {
      startRound(true);
    } else {
      startRound(false);
    }
  });

  btnPause.addEventListener("click", () => togglePause());
  btnReset.addEventListener("click", () => {
    window.SoundFX.unlock();
    startRound(true);
  });

  btnMute.addEventListener("click", () => {
    const isMuted = window.SoundFX.toggleMute();
    btnMute.textContent = isMuted ? "🔇 Sound Off" : "🔊 Sound On";
  });

  btnClearMem.addEventListener("click", () => {
    window.RoboAI.clearMemory();
    updateHUD();
    aiThoughtText.textContent = "Memory wiped! I have to re-learn where the hazards are.";
  });

  chkThinking.addEventListener("change", () => {
    showThinking = chkThinking.checked;
  });

  document.querySelectorAll(".mode-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".mode-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      aiMode = btn.dataset.mode;
      updateHUD();
    });
  });

  rngAiSpeed.addEventListener("input", () => {
    aiSpeedMult = Number(rngAiSpeed.value);
    valAiSpeed.textContent = `${aiSpeedMult.toFixed(1)}x`;
  });

  rngStars.addEventListener("input", () => {
    targetStars = Number(rngStars.value);
    valStars.textContent = String(targetStars);
    syncEntityCounts();
  });

  rngHazards.addEventListener("input", () => {
    targetHazards = Number(rngHazards.value);
    valHazards.textContent = String(targetHazards);
    syncEntityCounts();
  });

  // Initialize first preview frame
  syncEntityCounts();
  updateHUD();
  requestAnimationFrame(loop);
})();
