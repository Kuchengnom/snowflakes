const status = document.getElementById('status');
const resultBody = document.getElementById('results');
const jsonOutput = document.getElementById('json');
const cappedOutput = document.getElementById('capped');
const studioFrame = document.getElementById('studio');

function waitForStudio() {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Studio preset editor did not initialize within 20 seconds.')), 20_000);
    const check = () => {
      try {
        const studio = studioFrame.contentWindow;
        if (studio?.snowflakeTimeline && studio.document.getElementById('form-preset')?.options.length === 16) {
          clearTimeout(timeout);
          resolve(studio);
          return;
        }
      } catch (error) {
        clearTimeout(timeout);
        reject(error);
        return;
      }
      setTimeout(check, 50);
    };
    studioFrame.addEventListener('load', check, { once: true });
    check();
  });
}

function setStudioPreset(studio, presetId) {
  const select = studio.document.getElementById('form-preset');
  select.value = String(presetId);
  select.dispatchEvent(new Event('change', { bubbles: true }));
  return studio.snowflakeTimeline.sample;
}

function getKeyTimes(studio) {
  return [...new Set(Object.values(studio.snowflakeTimeline.tracks).flat().map((key) => key.time))].sort((a, b) => a - b);
}

function measureField(phi, { nx, ny, nz }) {
  let min = Infinity;
  let max = -Infinity;
  let iceVoxels = 0;
  let vaporVoxels = 0;
  const contacts = { xMin: 0, xMax: 0, yMin: 0, yMax: 0, zMin: 0, zMax: 0 };
  let finite = true;
  for (let z = 0; z < nz; z += 1) {
    for (let y = 0; y < ny; y += 1) {
      for (let x = 0; x < nx; x += 1) {
        const value = phi[x + nx * (y + ny * z)];
        if (!Number.isFinite(value)) {
          finite = false;
          continue;
        }
        min = Math.min(min, value);
        max = Math.max(max, value);
        if (value > 0) {
          iceVoxels += 1;
          if (x === 0) contacts.xMin += 1;
          if (x === nx - 1) contacts.xMax += 1;
          if (y === 0) contacts.yMin += 1;
          if (y === ny - 1) contacts.yMax += 1;
          if (z === 0) contacts.zMin += 1;
          if (z === nz - 1) contacts.zMax += 1;
        } else {
          vaporVoxels += 1;
        }
      }
    }
  }
  return {
    finite,
    min,
    max,
    range: max - min,
    iceVoxels,
    vaporVoxels,
    contacts,
    boundaryContact: Object.values(contacts).some((count) => count > 0),
    nontrivial: finite && max - min > 0.1 && iceVoxels > 0 && vaporVoxels > 0,
  };
}

function maxAbsDifference(left, right) {
  let maximum = 0;
  for (let i = 0; i < left.length; i += 1) maximum = Math.max(maximum, Math.abs(left[i] - right[i]));
  return maximum;
}

function addRow({ presetId, presetName, boundaryMode, measurement, cappedDelta, passed }) {
  const row = document.createElement('tr');
  const contacts = Object.entries(measurement.contacts).filter(([, count]) => count > 0).map(([face, count]) => `${face}:${count}`).join(', ') || 'none';
  const cells = [
    `${presetId} · ${presetName}`,
    boundaryMode,
    passed ? 'PASS' : 'FAIL',
    `${measurement.iceVoxels}/${measurement.iceVoxels + measurement.vaporVoxels}`,
    contacts,
    cappedDelta == null ? '—' : cappedDelta.toExponential(3),
  ];
  for (const value of cells) {
    const cell = document.createElement('td');
    cell.textContent = value;
    row.append(cell);
  }
  resultBody.append(row);
}

async function run() {
  const studio = await waitForStudio();
  const modeSelect = studio.document.getElementById('growth-mode');
  modeSelect.value = 'schematic';
  modeSelect.dispatchEvent(new Event('change', { bubbles: true }));
  const presets = [...studio.document.getElementById('form-preset').options].filter((option) => option.value !== 'classic');
  if (presets.length !== 15) throw new Error(`Expected 15 studio presets, found ${presets.length}.`);

  const { PhaseFieldSolver } = await import('../../prototype/src/sim/solver.js');
  const { TimelineGrowth } = await import('../../prototype/src/sim/timeline.js');
  const solver = await PhaseFieldSolver.create();
  const growth = new TimelineGrowth(solver);
  const modes = ['closed', 'reservoir'];
  const output = {
    browser: navigator.userAgent,
    webgpu: Boolean(navigator.gpu),
    adapter: await navigator.gpu.requestAdapter().then((adapter) => ({
      info: adapter?.info ?? null,
      maxStorageBufferBindingSize: adapter?.limits.maxStorageBufferBindingSize ?? null,
    })),
    presets: [],
    cappedComparisons: [],
  };
  const cappedSnapshots = new Map();
  const checkpoints = [50, 70, 100];
  const totalRuns = presets.length * modes.length;
  let completeRuns = 0;

  for (const mode of modes) {
    for (const option of presets) {
      const presetId = option.value;
      const presetName = option.textContent.replace(/^\d+\s*·\s*/, '');
      const sample = setStudioPreset(studio, presetId);
      const keyTimes = getKeyTimes(studio);
      await growth.reset(presetId, sample, mode);
      const milestones = presetId === '14' || presetId === '15' ? checkpoints : [100];
      const runOutput = { presetId, presetName, boundaryMode: mode, snapshots: [] };
      let passed = true;

      for (const target of milestones) {
        while (growth.time < target) await growth.advance(target, sample, keyTimes);
        const phi = await solver.readPhi();
        if (!phi) throw new Error(`Could not read phi for preset ${presetId} in ${mode} mode.`);
        const measurement = measureField(phi, solver.params);
        const comparisonKey = `${presetId}:${target}`;
        let cappedDelta = null;
        if (presetId === '14' || presetId === '15') {
          if (mode === 'closed') {
            cappedSnapshots.set(comparisonKey, phi.slice());
          } else {
            const reference = cappedSnapshots.get(comparisonKey);
            if (!reference) throw new Error(`Missing closed-boundary reference for capped preset ${presetId} at ${target}%.`);
            cappedDelta = maxAbsDifference(reference, phi);
            output.cappedComparisons.push({ presetId, presetName, percent: target, maxAbsPhiDelta: cappedDelta, closedIceVoxels: measureField(reference, solver.params).iceVoxels, reservoirIceVoxels: measurement.iceVoxels });
          }
        }

        const snapshotPassed = measurement.finite && measurement.nontrivial;
        passed &&= snapshotPassed;
        runOutput.snapshots.push({ percent: target, ...measurement, passed: snapshotPassed, maxAbsPhiDelta: cappedDelta });
        if (target === 100) addRow({ presetId, presetName, boundaryMode: mode, measurement, cappedDelta, passed });
      }

      if (!runOutput.snapshots.some((snapshot) => snapshot.percent === 100)) throw new Error(`Preset ${presetId} did not reach 100%.`);
      output.presets.push({ ...runOutput, passed });
      completeRuns += 1;
      status.textContent = `Completed ${completeRuns}/${totalRuns} WebGPU preset runs…`;
      jsonOutput.textContent = JSON.stringify(output, null, 2);
    }
  }

  const cappedDiffs = output.cappedComparisons.map((row) => row.maxAbsPhiDelta);
  output.cappedComparisonChangedField = cappedDiffs.some((delta) => delta > 1e-6);
  const failed = output.presets.filter((preset) => !preset.passed);
  const cappedComparisonPassed = output.cappedComparisonChangedField;
  output.passed = failed.length === 0 && cappedComparisonPassed;
  jsonOutput.textContent = JSON.stringify(output, null, 2);
  cappedOutput.textContent = JSON.stringify(output.cappedComparisons, null, 2);
  status.dataset.state = output.passed ? 'pass' : 'fail';
  status.dataset.done = 'true';
  status.textContent = output.passed
    ? `PASS · ${totalRuns} preset runs completed. ${output.cappedComparisons.length} capped-column boundary comparisons changed phi.`
    : `FAIL · ${failed.length} preset runs had non-finite or degenerate phi. Capped closed/reservoir field difference detected: ${cappedComparisonPassed}.`;
  solver.device.destroy();
}

run().catch((error) => {
  status.dataset.state = 'fail';
  status.dataset.done = 'true';
  status.textContent = `FAIL · ${error.stack || error.message}`;
  console.error(error);
});
