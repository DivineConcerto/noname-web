import { describe, expect, it } from "vitest";
import { GameContext, type ContextLib } from "../runtime/context.js";
import type { GameEvent } from "./game-event.js";

// Ambient declarations matching variables injected by StepCompiler at runtime
declare const lib: ContextLib;
declare const event: GameEvent;

describe("GameEvent lifecycle & ContentCompiler", () => {
  it("executes trigger chain Before -> Begin -> content -> End -> After in exact order", async () => {
    const ctx = new GameContext({ roomId: "room_evt_1" });
    const trace: string[] = [];

    for (const suffix of ["Before", "Begin", "End", "After"]) {
      ctx.registerTriggerHook(`damage${suffix}`, {
        id: `hook_${suffix}`,
        priority: 1,
        handler: () => {
          trace.push(suffix);
        },
      });
    }

    const evt = ctx.createEvent("damage");
    evt.setContent(async (e) => {
      trace.push("content");
      e.result = { bool: true, num: 2 };
    });

    const result = await evt.forResult();
    expect(trace).toEqual(["Before", "Begin", "content", "End", "After"]);
    expect(result).toEqual({ bool: true, num: 2 });
  });

  it("cancels during Before, fires Cancelled, and skips Begin/content/End/After", async () => {
    const ctx = new GameContext({ roomId: "room_evt_2" });
    const trace: string[] = [];

    ctx.registerTriggerHook("damageBefore", {
      id: "cancel_it",
      priority: 10,
      handler: (e) => {
        trace.push("Before");
        e.cancel();
      },
    });
    ctx.registerTriggerHook("damageCancelled", {
      id: "on_cancelled",
      priority: 1,
      handler: () => {
        trace.push("Cancelled");
      },
    });
    ctx.registerTriggerHook("damageBegin", {
      id: "on_begin",
      priority: 1,
      handler: () => {
        trace.push("Begin");
      },
    });

    const evt = ctx.createEvent("damage");
    evt.setContent(async () => {
      trace.push("content");
    });

    await evt.start();
    expect(trace).toEqual(["Before", "Cancelled"]);
    expect(evt._cancelled).toBe(true);
  });

  it("omits during Before via finish() and fires Omitted", async () => {
    const ctx = new GameContext({ roomId: "room_evt_2b" });
    const trace: string[] = [];

    ctx.registerTriggerHook("damageBefore", {
      id: "omit_it",
      priority: 10,
      handler: (e) => {
        trace.push("Before");
        e.finish();
      },
    });
    ctx.registerTriggerHook("damageOmitted", {
      id: "on_omitted",
      priority: 1,
      handler: () => {
        trace.push("Omitted");
      },
    });

    const evt = ctx.createEvent("damage");
    evt.setContent(async () => {
      trace.push("content");
    });

    await evt.start();
    expect(trace).toEqual(["Before", "Omitted"]);
  });

  it("compiles legacy step-based content with event.goto() and event.redo()", async () => {
    const ctx = new GameContext({ roomId: "room_evt_3" });
    const log: string[] = [];
    ctx.lib.config.log = log;

    const evt = ctx.createEvent("legacySkill");
    evt.set("retries", 0);
    evt.setContent(function () {
      "step 0";
      (lib.config.log as string[]).push("step0");
      event.goto(2);
      "step 1";
      (lib.config.log as string[]).push("step1_skipped");
      "step 2";
      (lib.config.log as string[]).push(`step2_${event.retries}`);
      if ((event.retries as number) < 1) {
        event.retries = (event.retries as number) + 1;
        event.redo();
      }
      "step 3";
      (lib.config.log as string[]).push("step3_done");
      event.result = { bool: true };
    });

    const res = await evt.forResult();
    expect(log).toEqual(["step0", "step2_0", "step2_1", "step3_done"]);
    expect(res.bool).toBe(true);
  });
});
