// ============================================================
// Robo-Buddy's AI Brain!
// Try experimenting with these rules or ask Antigravity to
// invent a brand-new brain mode.
// ============================================================

window.RoboAI = (function () {
  // The arena is divided into invisible grid cells so the "Memory Learner"
  // can remember spots where it bumped into hazards.
  const CELL_SIZE = 60;

  // Key: "col,row" -> danger score (higher = Buddy wants to stay away!)
  const dangerMemory = new Map();

  function cellKey(x, y) {
    const col = Math.floor(x / CELL_SIZE);
    const row = Math.floor(y / CELL_SIZE);
    return `${col},${row}`;
  }

  function getCellDanger(x, y) {
    return dangerMemory.get(cellKey(x, y)) || 0;
  }

  // Called when Robo-Buddy gets bonked by a hazard!
  function learnFromBonk(x, y) {
    const key = cellKey(x, y);
    const current = dangerMemory.get(key) || 0;
    dangerMemory.set(key, Math.min(current + 1.5, 6));

    // Also add a little caution to neighboring cells
    const col = Math.floor(x / CELL_SIZE);
    const row = Math.floor(y / CELL_SIZE);
    for (let dc = -1; dc <= 1; dc++) {
      for (let dr = -1; dr <= 1; dr++) {
        if (dc === 0 && dr === 0) continue;
        const nKey = `${col + dc},${row + dr}`;
        const nVal = dangerMemory.get(nKey) || 0;
        dangerMemory.set(nKey, Math.min(nVal + 0.4, 4));
      }
    }
  }

  function clearMemory() {
    dangerMemory.clear();
  }

  function memoryCount() {
    return dangerMemory.size;
  }

  // Helper: pick which star Robo-Buddy should chase
  function chooseStar(ai, stars, hazards, mode) {
    if (stars.length === 0) return null;

    let bestStar = stars[0];
    let bestScore = Infinity;

    for (const star of stars) {
      const dist = Math.hypot(star.x - ai.x, star.y - ai.y);
      let cost = dist;

      // Smart Dodger & Memory Learner avoid stars sitting right next to hazards
      if (mode === "smart" || mode === "learner") {
        for (const h of hazards) {
          const hDist = Math.hypot(star.x - h.x, star.y - h.y);
          if (hDist < 120) {
            cost += (120 - hDist) * 2.2;
          }
        }
      }

      // Memory Learner also avoids stars inside cells it remembers as risky
      if (mode === "learner") {
        cost += getCellDanger(star.x, star.y) * 55;
      }

      if (cost < bestScore) {
        bestScore = cost;
        bestStar = star;
      }
    }

    return bestStar;
  }

  // Decide which direction (vx, vy) Robo-Buddy should move this frame
  function decideMove(ai, stars, hazards, bounds, mode) {
    const target = chooseStar(ai, stars, hazards, mode);
    const rays = [];
    let thought = "Looking for a glowing star...";

    if (!target) {
      return { dx: 0, dy: 0, target: null, rays, thought };
    }

    // Start by pulling toward the target star
    let dx = target.x - ai.x;
    let dy = target.y - ai.y;
    const targetDist = Math.hypot(dx, dy) || 1;
    dx /= targetDist;
    dy /= targetDist;

    let dodgingHazard = false;
    let avoidingMemory = false;

    // 1. Simple Chase just goes straight toward the star!
    if (mode === "chase") {
      thought = `Simple Chase: rushing straight toward the star (${Math.round(targetDist)}px away)!`;
      return { dx, dy, target, rays, thought };
    }

    // 2. Smart Dodger & Memory Learner push away from nearby hazards
    for (const h of hazards) {
      // Predict where the hazard will be slightly in the future
      const futureX = h.x + h.vx * 0.25;
      const futureY = h.y + h.vy * 0.25;
      const hx = ai.x - futureX;
      const hy = ai.y - futureY;
      const dist = Math.hypot(hx, hy) || 1;
      const dangerRadius = 115 + h.r;

      if (dist < dangerRadius) {
        const push = Math.pow((dangerRadius - dist) / dangerRadius, 1.4) * 3.1;
        dx += (hx / dist) * push;
        dy += (hy / dist) * push;
        dodgingHazard = true;

        rays.push({
          x1: ai.x,
          y1: ai.y,
          x2: futureX,
          y2: futureY,
          color: "#fb923c",
        });
      }
    }

    // 3. Memory Learner checks neighboring cells and steers away from remembered danger!
    if (mode === "learner") {
      const lookDist = 55;
      for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 4) {
        const sampleX = ai.x + Math.cos(angle) * lookDist;
        const sampleY = ai.y + Math.sin(angle) * lookDist;
        const mem = getCellDanger(sampleX, sampleY);
        if (mem > 0.2) {
          dx -= Math.cos(angle) * mem * 0.45;
          dy -= Math.sin(angle) * mem * 0.45;
          avoidingMemory = true;
        }
      }
    }

    // Stay slightly away from walls so Buddy doesn't get trapped in corners
    const margin = 36;
    if (ai.x < margin) dx += 0.9;
    if (ai.x > bounds.width - margin) dx -= 0.9;
    if (ai.y < margin) dy += 0.9;
    if (ai.y > bounds.height - margin) dy -= 0.9;

    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;

    if (dodgingHazard) {
      thought = "Whoa! Hazard spotted ahead — steering around it!";
    } else if (avoidingMemory) {
      thought = "I remember getting bonked near here — taking a safer path!";
    } else if (mode === "learner") {
      thought = `Memory Learner: heading for the safest star (${memoryCount()} spots remembered).`;
    } else {
      thought = "Smart Dodger: coast is clear — zooming to the best star!";
    }

    return { dx, dy, target, rays, thought };
  }

  // Draws what Robo-Buddy is "thinking" directly onto the canvas
  function drawDebugOverlay(ctx, ai, decision, mode) {
    // Draw red danger-memory grid tiles when in Learner mode
    if (mode === "learner") {
      for (const [key, danger] of dangerMemory.entries()) {
        const [col, row] = key.split(",").map(Number);
        const alpha = Math.min(0.45, danger * 0.08);
        ctx.fillStyle = `rgba(251, 113, 133, ${alpha})`;
        ctx.fillRect(col * CELL_SIZE, row * CELL_SIZE, CELL_SIZE, CELL_SIZE);
        ctx.strokeStyle = `rgba(251, 113, 133, ${alpha + 0.12})`;
        ctx.lineWidth = 1;
        ctx.strokeRect(col * CELL_SIZE, row * CELL_SIZE, CELL_SIZE, CELL_SIZE);
      }
    }

    // Dashed green line pointing to the chosen star
    if (decision.target) {
      ctx.save();
      ctx.setLineDash([7, 7]);
      ctx.strokeStyle = "rgba(52, 211, 153, 0.78)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ai.x, ai.y);
      ctx.lineTo(decision.target.x, decision.target.y);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.strokeStyle = "rgba(52, 211, 153, 0.9)";
      ctx.beginPath();
      ctx.arc(decision.target.x, decision.target.y, decision.target.r + 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Orange danger sensor rays pointing to hazards Buddy is dodging
    for (const ray of decision.rays) {
      ctx.save();
      ctx.strokeStyle = ray.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ray.x1, ray.y1);
      ctx.lineTo(ray.x2, ray.y2);
      ctx.stroke();
      ctx.restore();
    }
  }

  return {
    decideMove,
    learnFromBonk,
    clearMemory,
    memoryCount,
    drawDebugOverlay,
  };
})();
