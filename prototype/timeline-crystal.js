(() => {
  const TAU = Math.PI * 2;
  const ARM_COUNT = 6;
  const SAMPLE_COUNT = 160;
  const HUMIDITY_THRESHOLD = 0.6;

  function drawCrystal(canvas, time, sample) {
    const bounds = canvas.getBoundingClientRect();
    const width = Math.max(1, bounds.width || canvas.width || 1);
    const height = Math.max(1, bounds.height || canvas.height || 1);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.round(width * dpr);
    const pixelHeight = Math.round(height * dpr);

    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const progress = Math.max(0, Math.min(100, Number(time) || 0));
    const centerX = width / 2;
    const centerY = height / 2;
    const radius = Math.max(12, Math.min(width, height) * 0.39);
    const pulses = [];
    let accumulatedGrowth = 0;
    let activePulse = null;
    let previousTime = 0;
    let previousHumidity = 0;

    for (let step = 0; step <= SAMPLE_COUNT; step += 1) {
      const t = (step / SAMPLE_COUNT) * 100;
      if (t > progress) break;

      const conditions = sample(t);
      const humidity = Math.max(0, Math.min(1, conditions.u));
      const gamma = Math.max(0.2, Math.min(4, conditions.gamma));
      const plateHabit = Math.max(0, Math.min(1, (1.2 - gamma) / 0.9));
      if (step > 0) {
        const dt = t - previousTime;
        accumulatedGrowth += (0.28 + humidity * 0.95) * dt;
        if (activePulse) {
          activePulse.earned += Math.max(0, previousHumidity - HUMIDITY_THRESHOLD) * dt;
        }
      }

      if (humidity >= HUMIDITY_THRESHOLD && !activePulse) {
        activePulse = { time: t, growth: accumulatedGrowth, earned: 0, plateHabit };
      } else if (humidity < HUMIDITY_THRESHOLD && activePulse) {
        pulses.push(activePulse);
        activePulse = null;
      }

      previousTime = t;
      previousHumidity = humidity;
    }
    if (activePulse) pulses.push(activePulse);

    const extent = Math.min(1, accumulatedGrowth / 94);
    const armLength = radius * (0.08 + extent * 0.92);
    const armWidth = Math.max(2.6, radius * 0.052);

    function taperedSegment(ctx2d, start, end, startWidth, endWidth, fill) {
      const dx = end[0] - start[0];
      const dy = end[1] - start[1];
      const length = Math.hypot(dx, dy) || 1;
      const nx = -dy / length;
      const ny = dx / length;
      ctx2d.beginPath();
      ctx2d.moveTo(start[0] + nx * startWidth * 0.5, start[1] + ny * startWidth * 0.5);
      ctx2d.lineTo(end[0] + nx * endWidth * 0.5, end[1] + ny * endWidth * 0.5);
      ctx2d.lineTo(end[0] - nx * endWidth * 0.5, end[1] - ny * endWidth * 0.5);
      ctx2d.lineTo(start[0] - nx * startWidth * 0.5, start[1] - ny * startWidth * 0.5);
      ctx2d.closePath();
      ctx2d.fillStyle = fill;
      ctx2d.fill();
    }

    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.globalCompositeOperation = 'lighter';

    if (progress > 0) for (let arm = 0; arm < ARM_COUNT; arm += 1) {
      const angle = (arm / ARM_COUNT) * TAU - Math.PI / 2;
      const axis = [Math.cos(angle), Math.sin(angle)];
      const point = (distance, across = 0) => [
        axis[0] * distance - axis[1] * across,
        axis[1] * distance + axis[0] * across,
      ];
      const root = point(0);
      const shoulder = point(armLength * 0.13);
      const mid = point(armLength * 0.72);
      const tip = point(armLength);

      taperedSegment(ctx, root, shoulder, armWidth * 0.72, armWidth, 'rgba(177, 231, 248, 0.78)');
      taperedSegment(ctx, shoulder, mid, armWidth, armWidth * 0.62, 'rgba(205, 244, 255, 0.86)');
      taperedSegment(ctx, mid, tip, armWidth * 0.62, armWidth * 0.12, 'rgba(219, 248, 255, 0.92)');

      // Narrow glints give the broad arms a cut-ice bevel.
      const bevelStart = point(armLength * 0.16, -armWidth * 0.19);
      const bevelEnd = point(armLength * 0.88, -armWidth * 0.06);
      taperedSegment(ctx, bevelStart, bevelEnd, Math.max(0.7, armWidth * 0.13), Math.max(0.35, armWidth * 0.06), 'rgba(244, 253, 255, 0.64)');

      for (const pulse of pulses) {
        const pulsePosition = pulse.growth / 94;
        const branchRootDistance = radius * (0.08 + Math.min(0.86, pulsePosition * 0.92));
        const earnedReach = Math.min(0.34, 0.045 + pulse.earned * 0.11);
        const reach = radius * earnedReach * pulse.plateHabit;
        if (reach < armWidth * 1.15) continue;

        const branchRoot = point(branchRootDistance);
        for (const side of [-1, 1]) {
          const branchAngle = side * Math.PI / 4.5;
          const branchAxis = [
            axis[0] * Math.cos(branchAngle) - axis[1] * Math.sin(branchAngle),
            axis[0] * Math.sin(branchAngle) + axis[1] * Math.cos(branchAngle),
          ];
          const branchTip = [
            branchRoot[0] + branchAxis[0] * reach,
            branchRoot[1] + branchAxis[1] * reach,
          ];
          taperedSegment(ctx, branchRoot, branchTip, armWidth * 0.72, armWidth * 0.14, 'rgba(193, 239, 251, 0.91)');

          const glintStart = [branchRoot[0] + axis[0] * armWidth * 0.25, branchRoot[1] + axis[1] * armWidth * 0.25];
          const glintEnd = [branchTip[0] - branchAxis[1] * armWidth * 0.28, branchTip[1] + branchAxis[0] * armWidth * 0.28];
          taperedSegment(ctx, glintStart, glintEnd, Math.max(0.5, armWidth * 0.1), Math.max(0.3, armWidth * 0.04), 'rgba(245, 253, 255, 0.54)');
        }
      }
    }

    // At time zero this small hexagon is the entire crystal.
    const seedRadius = Math.max(2.8, radius * (0.022 + extent * 0.018));
    ctx.beginPath();
    for (let side = 0; side < ARM_COUNT; side += 1) {
      const vertexAngle = (side / ARM_COUNT) * TAU;
      const x = Math.cos(vertexAngle) * seedRadius;
      const y = Math.sin(vertexAngle) * seedRadius;
      if (side === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(235, 250, 255, 0.96)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = Math.max(0.8, radius * 0.008);
    ctx.stroke();
    ctx.restore();
  }

  window.drawCrystal = drawCrystal;
})();
