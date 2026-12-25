import { BOUNDARY, DEFAULTS, stableDt } from './solver.js';

// A fixed simulation lattice makes a timeline replay independent of playback
// frame rate, scrubbing chunk size, and the values currently on screen.
const TIMELINE_STEPS = 8000;
const STEPS_PER_PERCENT = TIMELINE_STEPS / 100;
const PARAMETER_INTERVAL_STEPS = STEPS_PER_PERCENT;
const MAX_STEPS_PER_ADVANCE = 20;
const DX = 0.8;


const cappedColumn = {
  nx: 40,
  ny: 40,
  nz: 80,
  dx: DX,
  lsat: 1.0,
  exy: 0.05,
  ez: 0.05,
  seedRadius: 3,
  seedHalfHeight: 2,
};

// Use the most restrictive Γ on the track so a change of habit never
// changes the amount of simulated time represented by a step.
const dt = stableDt({ ...DEFAULTS, ...cappedColumn, gamma: 5 });

function nextKeyAfter(keyTimes, time) {
  if (!keyTimes) return Infinity;
  const entries = Array.isArray(keyTimes) ? keyTimes : Object.values(keyTimes).flat();
  const values = entries.map((entry) => {
    if (Array.isArray(entry)) return Number(entry[0]);
    if (entry && typeof entry === 'object') return Number(entry.time);
    return Number(entry);
  });
  return values.reduce((next, keyTime) => (
    Number.isFinite(keyTime) && keyTime > time + 1e-8 ? Math.min(next, keyTime) : next
  ), Infinity);
}

export class TimelineGrowth {
  constructor(solver) {
    this.solver = solver;
    this.time = 0;
    this.presetId = '14';
    this.revision = 0;
    this.activeSegment = null;
  }

  get params() {
    if (!this.solver.params) return null;
    const { nx, ny, nz, dx, gamma, u0, lsat, exy, ez } = this.solver.params;
    return { nx, ny, nz, dx, gamma, u0, lsat, exy, ez, dt: this.solver.dt };
  }

  async reset(presetId = '14', sample = () => ({ gamma: 5, u: 0.8 }), boundaryMode = 'closed') {
    if (this.solver.busy) await this.solver.device.queue.onSubmittedWorkDone();
    this.presetId = String(presetId);
    const initial = sample(0);
    const gamma = this.clampGamma(initial.gamma);
    const u0 = this.clampHumidity(initial.u);
    this.solver.reset({
      ...cappedColumn,
      gamma,
      u0,
      dt,
      boundary: BOUNDARY[boundaryMode] ?? BOUNDARY.closed,
    });
    this.time = 0;
    this.activeSegment = null;
    this.revision += 1;
    return this.state();
  }

  state() {
    return {
      time: this.time,
      simulationTime: this.solver.steps * this.solver.dt,
      steps: this.solver.steps,
      presetId: this.presetId,
      params: this.params,
      done: this.time >= 100,
    };
  }

  async advance(targetPercent, sample, keyTimes = null) {
    const target = Math.max(0, Math.min(100, Number(targetPercent) || 0));
    const targetStep = Math.floor(target * STEPS_PER_PERCENT + 1e-8);
    const currentStep = this.solver.steps;
    if (targetStep <= currentStep || this.solver.busy) return this.state();

    const currentPercent = currentStep / STEPS_PER_PERCENT;
    if (!this.activeSegment || currentStep >= this.activeSegment.endStep) {
      const nextBucket = (Math.floor(currentStep / PARAMETER_INTERVAL_STEPS) + 1) * PARAMETER_INTERVAL_STEPS;
      const nextKey = nextKeyAfter(keyTimes, currentPercent);
      const nextKeyStep = Number.isFinite(nextKey)
        ? Math.ceil(nextKey * STEPS_PER_PERCENT - 1e-8)
        : nextBucket;
      const endStep = Math.max(currentStep + 1, Math.min(nextBucket, nextKeyStep));
      const midpoint = ((currentStep + endStep) / 2) / STEPS_PER_PERCENT;
      const sampleTime = Number.isFinite(nextKey) && nextKeyStep === endStep
        ? Math.min(midpoint, nextKey - 1e-7)
        : midpoint;
      const scheduled = sample(sampleTime);
      this.activeSegment = {
        endStep,
        gamma: this.clampGamma(scheduled.gamma),
        u0: this.clampHumidity(scheduled.u),
      };
    }

    const count = Math.min(
      MAX_STEPS_PER_ADVANCE,
      targetStep - currentStep,
      this.activeSegment.endStep - currentStep,
    );
    if (count <= 0) return this.state();

    // Parameter values are sampled at a canonical one-percent lattice point.
    // Small seeks therefore resume the same segment without shifting its ramp.
    const { gamma, u0 } = this.activeSegment;
    if (gamma !== this.solver.params.gamma || u0 !== this.solver.params.u0) {
      this.solver.update({ gamma, u0 });
    }
    await this.solver.run(count);
    this.time = Math.min(100, this.solver.steps / STEPS_PER_PERCENT);
    if (this.solver.steps >= this.activeSegment.endStep) this.activeSegment = null;
    return this.state();
  }

  clampGamma(value) {
    const gamma = Number(value);
    return Number.isFinite(gamma) ? Math.max(0.2, Math.min(5, gamma)) : 5;
  }

  clampHumidity(value) {
    const humidity = Number(value);
    return Number.isFinite(humidity) ? Math.max(0.1, Math.min(1, humidity)) : 0.8;
  }
}

export const TIMELINE_CONFIG = Object.freeze({
  steps: TIMELINE_STEPS,
  simulationTime: TIMELINE_STEPS * dt,
  dt,
  maximumStepsPerAdvance: MAX_STEPS_PER_ADVANCE,
  grid: Object.freeze({ nx: cappedColumn.nx, ny: cappedColumn.ny, nz: cappedColumn.nz, dx: DX }),
});
