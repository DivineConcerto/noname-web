import type { GameContext } from "../runtime/context.js";
import type { GameEvent } from "./game-event.js";
import type {
  ArrayContentFn,
  AsyncContentFn,
  CompiledContent,
  EventCompileable,
  EventResult,
  StepContentFn,
} from "./types.js";

const AsyncFunctionCtor = Object.getPrototypeOf(async function () {}).constructor as new (
  ...args: string[]
) => (...fnArgs: unknown[]) => Promise<unknown>;

const GeneratorFunctionCtor = Object.getPrototypeOf(function* () {}).constructor;
const AsyncGeneratorFunctionCtor = Object.getPrototypeOf(async function* () {}).constructor;

function isAsyncFunction(fn: unknown): fn is AsyncContentFn {
  return typeof fn === "function" && fn instanceof AsyncFunctionCtor;
}

function isStepFunction(fn: unknown): fn is StepContentFn {
  return (
    typeof fn === "function" &&
    !(fn instanceof AsyncFunctionCtor) &&
    !(fn instanceof GeneratorFunctionCtor) &&
    !(fn instanceof AsyncGeneratorFunctionCtor)
  );
}

function isCompiledContent(value: unknown): value is CompiledContent {
  return typeof value === "function" && (value as Partial<CompiledContent>).compiled === true;
}

function stripCommentsAndBraces(fn: StepContentFn): string {
  const src = Function.prototype.toString.call(fn);
  const withoutComments = src
    .replace(
      /((?:(?:^[ \t]*)?(?:\/\*[^*]*\*+(?:[^/*][^*]*\*+)*\/(?:[ \t]*\r?\n(?=[ \t]*(?:\r?\n|\/\*|\/\/)))?|\/\/(?:[^\\]|\\(?:\r?\n)?)*?(?:\r?\n(?=[ \t]*(?:\r?\n|\/\*|\/\/))|(?=\r?\n))))+)|("(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|(?:\r?\n|[\s\S])[^/"'\\\s]*)/gm,
      "$2"
    )
    .trim();

  const openIdx = withoutComments.indexOf("{");
  const closeIdx = withoutComments.lastIndexOf("}");
  if (openIdx === -1 || closeIdx === -1 || closeIdx <= openIdx) {
    throw new Error("StepCompiler: unable to extract function body");
  }
  return withoutComments.slice(openIdx + 1, closeIdx).trim();
}

const STEP_DECONSTRUCTS = [
  "step",
  "source",
  "target",
  "targets",
  "card",
  "cards",
  "skill",
  "forced",
  "num",
  "_result: result",
];
const STEP_TOP_VARS = ["_status", "lib", "game", "ui", "get", "ai"];

export class ContentCompiler {
  private readonly cache = new WeakMap<object, CompiledContent>();
  private readonly ctx: GameContext;

  constructor(ctx: GameContext) {
    this.ctx = ctx;
  }

  compile(content: EventCompileable): CompiledContent {
    if (isCompiledContent(content)) {
      return content;
    }

    let target: EventCompileable = content;
    if (typeof target === "string") {
      const registered = this.ctx.lib.element.content[target];
      if (!registered) {
        throw new Error(`ContentCompiler: unknown named content "${target}"`);
      }
      target = registered;
      if (isCompiledContent(target)) {
        return target;
      }
    }

    if (typeof target === "object" || typeof target === "function") {
      const cached = this.cache.get(target as object);
      if (cached) {
        return cached;
      }
    }

    let compiled: CompiledContent;
    if (Array.isArray(target)) {
      compiled = this.compileArray(target, content, "array");
    } else if (isAsyncFunction(target)) {
      compiled = this.compileArray([target], content, "async");
    } else if (isStepFunction(target)) {
      compiled = this.compileStep(target, content);
    } else {
      throw new Error(`ContentCompiler: unsupported content type: ${String(target)}`);
    }

    if (typeof target === "object" || typeof target === "function") {
      this.cache.set(target as object, compiled);
    }
    return compiled;
  }

  private compileArray(
    steps: ArrayContentFn,
    original: EventCompileable,
    type: "async" | "array" | "step"
  ): CompiledContent {
    const runner = async function (this: GameEvent, event: GameEvent): Promise<void> {
      if (!Number.isInteger(event.step)) {
        event.step = 0;
        event.updateStep();
      }

      while (!event.finished) {
        if (event.step >= steps.length) {
          event.finish();
          break;
        }

        // Prepare step (matches Noname ContentCompilerBase.beforeExecute)
        event.updateStep();
        const currentStepIndex = event.step;
        event.step = currentStepIndex + 1;

        let stepResult: EventResult | void = undefined;
        if (!event.isPrevented()) {
          const fn = steps[currentStepIndex];
          if (fn) {
            stepResult = await Reflect.apply(fn, this, [
              event,
              event._trigger,
              event.player,
              event._result,
            ]);
          }
        }

        const nextResult = await event.waitNext();
        if (stepResult && typeof stepResult === "object") {
          event._result = stepResult;
        } else if (nextResult && typeof nextResult === "object") {
          event._result = nextResult;
        }

        // Advance step (applies goto/redo if called inside step)
        event.updateStep();
      }
    } as CompiledContent;

    runner.compiled = true;
    runner.type = type;
    runner.original = original;
    return runner;
  }

  private compileStep(fn: StepContentFn, original: EventCompileable): CompiledContent {
    let remaining = stripCommentsAndBraces(fn);
    let stepHead = "";
    let stepNum = 0;
    let skipIndex = 0;
    const stepFns: ArrayContentFn = [];
    const ctx = this.ctx;

    const packStep = (code: string): void => {
      const body = `
        var { ${STEP_DECONSTRUCTS.join(", ")} } = event;
        var { ${STEP_TOP_VARS.join(", ")} } = topVars;
        ${stepHead}
        {
          ${code}
        }
      `;
      const compiledStep = new AsyncFunctionCtor("topVars", "event", "trigger", "player", body);
      stepFns.push(function (this: GameEvent, event: GameEvent, trigger: GameEvent | undefined, player: unknown) {
        const topVars = {
          _status: ctx._status,
          lib: ctx.lib,
          game: ctx.game,
          ui: ctx.ui,
          get: ctx.get,
          ai: ctx.ai,
        };
        return compiledStep.call(this, topVars, event, trigger, player) as Promise<EventResult | void>;
      });
    };

    while (true) {
      const regex = new RegExp(`\\(?['"]step ${stepNum}['"]\\)?;?`);
      const match = remaining.slice(skipIndex).match(regex);
      if (!match || match.index === undefined) {
        packStep(remaining);
        break;
      }

      const head = remaining.slice(0, skipIndex + match.index);
      if (stepNum === 0) {
        stepHead = head.trim();
      } else {
        try {
          packStep(head);
        } catch {
          skipIndex += match.index + match[0].length;
          continue;
        }
      }

      remaining = remaining.slice(head.length + match[0].length);
      skipIndex = 0;
      stepNum++;
    }

    return this.compileArray(stepFns, original, "step");
  }
}
