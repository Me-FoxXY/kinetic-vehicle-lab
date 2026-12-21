// Resolution and shadow cadence affect presentation only.
export class FrameBudget {
  constructor(dpr) {
    this.max = Math.min(1.75, dpr);
    this.min = Math.min(this.max, 0.7);
    this.set("auto");
  }
  set(mode) {
    this.mode = mode;
    this.ratio = mode === "performance" ? Math.min(this.max, 0.85) : this.max;
    this.slow = this.fast = this.frames = this.elapsed = 0;
    this.last = null;
  }
  sample(now) {
    const dt = this.last === null ? 0 : now - this.last;
    this.last = now;
    if (dt <= 0 || dt > 750) {
      this.frames = this.elapsed = this.fast = this.slow = 0;
      return;
    }
    this.frames++;
    this.elapsed += dt;
    if (this.elapsed < 1000) return;
    const fps = (this.frames * 1000) / this.elapsed;
    this.frames = this.elapsed = 0;
    if (this.mode === "auto") {
      this.slow = fps < 43 ? this.slow + 1 : 0;
      this.fast = fps > 56 ? this.fast + 1 : 0;
      if (this.slow >= 2 || this.fast >= 5) {
        this.ratio = Math.max(
          this.min,
          Math.min(this.max, this.ratio + (this.slow ? -0.2 : 0.1)),
        );
        this.slow = this.fast = 0;
      }
    }
    return fps;
  }
}
