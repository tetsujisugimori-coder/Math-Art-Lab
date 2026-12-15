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
    this.drawTime = 0;
    this.analysisTime = null;
  }
  issue(time, model) { return {epoch: this.epoch, serial: ++this.serial, time, model}; }
  accept(job, model) {
    if (job.epoch !== this.epoch || job.model !== model || job.serial <= this.committed) return false;
    this.committed = job.serial;
    this.analysisTime = job.time;
    return true;
  }
}
