export const streamRates = {
  coupled: {draw: 30, analyze: 30},
  split30: {draw: 60, analyze: 30},
  split10: {draw: 60, analyze: 10},
  focus: {draw: 60, analyze: 10, focus: true},
};

export class FrameStreams {
  constructor() { this.reset(); }
  reset() {
    this.epoch = (this.epoch ?? 0) + 1;
    this.serial = 0;
    this.committed = 0;
    this.latest = null;
    this.drawTime = 0;
    this.analysisTime = null;
  }
  issue(time, model) {
    this.latest = Object.freeze({epoch: this.epoch, serial: ++this.serial, time, model});
    return this.latest;
  }
  accept(job, model) {
    if (!job || job.epoch !== this.epoch || job.model !== model || job.serial !== this.serial
      || job.serial <= this.committed || !Number.isFinite(job.time) || job.time !== this.latest?.time
      || model !== this.latest.model) return false;
    this.committed = job.serial;
    this.analysisTime = job.time;
    return true;
  }
}

export class LatestJobGate {
  constructor() { this.reset(); }
  reset() { this.jobs = this.jobs ?? new FrameStreams(); this.jobs.reset(); this.pending = null; }
  issue(time, model) {
    this.pending = this.jobs.issue(time, model);
    return this.pending;
  }
  accept(result) {
    if (!result || !this.pending) return false;
    const {epoch, serial, time, model} = this.pending;
    if (result.epoch !== epoch || result.serial !== serial || result.time !== time || result.model !== model) return false;
    const accepted = this.jobs.accept(result, model);
    if (accepted) this.pending = null;
    return accepted;
  }
}
