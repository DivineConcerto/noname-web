import type { ChoiceRequest, ChoiceResponse } from "@noname/protocol";

export type HumanChoiceDispatcher = (playerId: string, request: ChoiceRequest) => void | Promise<void>;
export type AIChoiceSolver = (request: ChoiceRequest) => ChoiceResponse | Promise<ChoiceResponse>;

export interface ChoiceBridgeOptions {
  dispatchToHuman: HumanChoiceDispatcher;
  solveForAI?: AIChoiceSolver;
  defaultTimeoutMs?: number;
  onChoiceClosed?: (playerId: string, choiceId: string) => void;
}

interface PendingChoice {
  request: ChoiceRequest;
  playerId: string;
  resolve: (response: ChoiceResponse) => void;
  timer: ReturnType<typeof setTimeout>;
}

export function defaultFallbackChoice(request: ChoiceRequest): ChoiceResponse {
  if (!request.forced) {
    return { choiceId: request.choiceId, confirmed: false };
  }

  const cardMin = request.selectCardRange?.[0] ?? 0;
  const targetMin = request.selectTargetRange?.[0] ?? 0;
  const buttonMin = request.selectButtonRange?.[0] ?? 0;

  return {
    choiceId: request.choiceId,
    confirmed: true,
    ...(cardMin > 0 && request.candidateCardIds
      ? { cardIds: request.candidateCardIds.slice(0, cardMin) }
      : {}),
    ...(targetMin > 0 && request.candidateTargetIds
      ? { targetIds: request.candidateTargetIds.slice(0, targetMin) }
      : {}),
    ...(buttonMin > 0 && request.buttons
      ? {
          buttonIds: request.buttons
            .filter((b) => !b.disabled)
            .slice(0, buttonMin)
            .map((b) => b.id),
        }
      : {}),
    ...(request.controls && request.controls.length > 0
      ? { control: request.controls[0] }
      : {}),
  };
}

export function validateChoiceResponse(
  request: ChoiceRequest,
  response: ChoiceResponse
): { valid: true } | { valid: false; reason: string } {
  if (response.choiceId !== request.choiceId) {
    return { valid: false, reason: "choiceId mismatch" };
  }

  if (!response.confirmed) {
    if (request.forced) {
      return { valid: false, reason: "cannot cancel a forced choice" };
    }
    return { valid: true };
  }

  const isPlay = request.kind === "chooseToUse" || request.kind === "chooseToRespond";
  if (response.skill !== undefined) {
    if (!isPlay || !request.candidateSkills?.includes(response.skill)) {
      return { valid:false, reason:"该技能不能在此窗口发动" };
    }
    if (response.cardIds?.length || response.targetIds?.length) {
      return { valid:false, reason:"请先选择技能，再按照技能要求选牌或目标" };
    }
  } else if (isPlay && (!response.cardIds || response.cardIds.length === 0)) {
    return { valid:false, reason:"请选择一张牌或一个可用技能" };
  }

  if (request.selectCardRange && !response.skill) {
    const [min, max] = request.selectCardRange;
    const selected = response.cardIds ?? [];
    if (selected.length < min || selected.length > max) {
      return { valid: false, reason: `card selection count must be between ${min} and ${max}` };
    }
    const allowed = new Set(request.candidateCardIds ?? []);
    if (new Set(selected).size !== selected.length) {
      return { valid: false, reason: "duplicate cardIds in response" };
    }
    for (const id of selected) {
      if (!allowed.has(id)) {
        return { valid: false, reason: `illegal cardId: ${id}` };
      }
    }
  }

  if (request.selectTargetRange) {
    const [min, max] = request.selectTargetRange;
    const selected = response.targetIds ?? [];
    if (selected.length < min || selected.length > max) {
      return { valid: false, reason: `target selection count must be between ${min} and ${max}` };
    }
    const allowed = new Set(request.candidateTargetIds ?? []);
    if (new Set(selected).size !== selected.length) {
      return { valid: false, reason: "duplicate targetIds in response" };
    }
    for (const id of selected) {
      if (!allowed.has(id)) {
        return { valid: false, reason: `illegal targetId: ${id}` };
      }
    }
  }

  if (request.selectButtonRange) {
    const [min, max] = request.selectButtonRange;
    const selected = response.buttonIds ?? [];
    if (selected.length < min || selected.length > max) {
      return { valid: false, reason: `button selection count must be between ${min} and ${max}` };
    }
    if (new Set(selected).size !== selected.length) return { valid: false, reason: "duplicate button selection" };
    const allowed = new Set((request.buttons ?? []).filter((b) => !b.disabled).map((b) => b.id));
    for (const id of selected) {
      if (!allowed.has(id)) {
        return { valid: false, reason: `illegal buttonId: ${id}` };
      }
    }
  }

  if (request.controls && request.controls.length > 0 && response.control !== undefined) {
    if (!request.controls.includes(response.control)) {
      return { valid: false, reason: `illegal control: ${response.control}` };
    }
  }

  if (response.skill !== undefined && request.candidateSkills) {
    if (!request.candidateSkills.includes(response.skill)) {
      return { valid: false, reason: `illegal skill: ${response.skill}` };
    }
  }

  return { valid: true };
}

export class ChoiceBridge {
  private readonly pending = new Map<string, PendingChoice>();
  private readonly dispatchToHuman: HumanChoiceDispatcher;
  private readonly solveForAI: AIChoiceSolver;
  private readonly defaultTimeoutMs: number;
  private readonly onChoiceClosed?: ChoiceBridgeOptions["onChoiceClosed"];

  constructor(options: ChoiceBridgeOptions) {
    this.dispatchToHuman = options.dispatchToHuman;
    this.onChoiceClosed = options.onChoiceClosed;
    this.solveForAI = options.solveForAI ?? defaultFallbackChoice;
    this.defaultTimeoutMs = options.defaultTimeoutMs ?? 20_000;
  }

  async requestChoice(
    input: Omit<ChoiceRequest, "choiceId" | "deadlineAt" | "timeoutMs"> & {
      choiceId?: string;
      timeoutMs?: number;
    },
    isAI: boolean
  ): Promise<ChoiceResponse> {
    const timeoutMs = input.timeoutMs ?? this.defaultTimeoutMs;
    const request: ChoiceRequest = {
      ...input,
      choiceId: input.choiceId ?? `choice_${crypto.randomUUID().slice(0, 10)}`,
      timeoutMs,
      deadlineAt: Date.now() + timeoutMs,
    };

    if (isAI) {
      const aiResponse = await this.solveForAI(request);
      const check = validateChoiceResponse(request, aiResponse);
      return check.valid ? aiResponse : defaultFallbackChoice(request);
    }

    return await new Promise<ChoiceResponse>((resolve) => {
      const timer = setTimeout(() => {
        this.close(request.choiceId, defaultFallbackChoice(request));
      }, timeoutMs);

      this.pending.set(request.choiceId, {
        request,
        playerId: request.playerId,
        resolve,
        timer,
      });

      // Dispatch can fail when the socket is torn down mid-prompt.
      const fallback = () => this.close(request.choiceId, defaultFallbackChoice(request));
      try { Promise.resolve(this.dispatchToHuman(request.playerId, request)).catch(fallback); }
      catch { fallback(); }
    });
  }

  submitHumanResponse(
    playerId: string,
    response: ChoiceResponse
  ): { accepted: true } | { accepted: false; reason: string } {
    const entry = this.pending.get(response.choiceId);
    if (!entry) {
      return { accepted: false, reason: "no pending choice with that choiceId" };
    }
    if (entry.playerId !== playerId) {
      return { accepted: false, reason: "choice belongs to another player" };
    }

    const validation = validateChoiceResponse(entry.request, response);
    if (!validation.valid) {
      return { accepted: false, reason: validation.reason };
    }

    this.close(response.choiceId, response);
    return { accepted: true };
  }

  getPendingForPlayer(playerId: string): ChoiceRequest | null {
    for (const entry of this.pending.values()) {
      if (entry.playerId === playerId) {
        return entry.request;
      }
    }
    return null;
  }

  private close(id: string, response: ChoiceResponse): void {
    const entry = this.pending.get(id);
    if (!entry) return;
    clearTimeout(entry.timer);
    this.pending.delete(id);
    entry.resolve(response);
    this.onChoiceClosed?.(entry.playerId, id);
  }

  cancelForPlayer(playerId: string): void {
    for (const [id, entry] of this.pending) {
      if (entry.playerId === playerId) this.close(id, defaultFallbackChoice(entry.request));
    }
  }

  cancelAll(): void {
    for (const [id, entry] of this.pending) this.close(id, defaultFallbackChoice(entry.request));
  }
}
