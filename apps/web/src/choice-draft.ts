import type { ChoiceRequest } from "@noname/protocol";

/** Keep selection across snapshots, but never across two server requests. */
export class ChoiceDraft {
  private id: string | undefined;
  readonly cards = new Set<string>();
  readonly targets = new Set<string>();

  bind(request: ChoiceRequest | null): void {
    if (this.id !== request?.choiceId) {
      this.id = request?.choiceId;
      this.cards.clear();
      this.targets.clear();
    }
  }

  toggle(set: Set<string>, id: string, max: number): boolean {
    if (set.delete(id)) return true;
    if (max === 1) set.clear();
    if (set.size >= max) return false;
    set.add(id);
    return true;
  }

  ready(request: ChoiceRequest): boolean {
    const within = (n: number, range?: [number, number]) => !range || (n >= range[0] && n <= range[1]);
    return within(this.cards.size, request.selectCardRange) &&
      within(this.targets.size, request.selectTargetRange) &&
      (!["chooseToUse", "chooseToRespond"].includes(request.kind) || this.cards.size > 0);
  }
}
