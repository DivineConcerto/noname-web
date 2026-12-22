export class PauseManager {
  private paused = false;
  private waiters: Array<() => void> = [];

  get isPaused(): boolean {
    return this.paused;
  }

  pause(): void {
    this.paused = true;
  }

  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    const list = this.waiters.splice(0, this.waiters.length);
    for (const resolve of list) {
      resolve();
    }
  }

  async waitPause(): Promise<void> {
    if (!this.paused) return;
    await new Promise<void>((resolve) => {
      this.waiters.push(resolve);
    });
  }
}
