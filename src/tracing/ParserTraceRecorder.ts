import type { MatchResult } from '../result/MatchResult';

/**
 * Identifies the grammar element being evaluated and supplies labels for
 * displaying it in a trace.
 */
export interface TraceTarget {
  readonly id?: string;
  readonly name?: string;
  readonly label?: string;
  readonly description?: string;
  readonly kind?: string;
}

/**
 * Records the entry or exit of a parser operation. The frame ID pairs the
 * two events, and source offsets are zero-based UTF-16 indices when present.
 */
export interface TraceStep {
  readonly index: number;
  readonly phase: 'enter' | 'exit';
  readonly scope: string;
  readonly target: TraceTarget | null;
  readonly frameId: number;
  readonly parentFrameId: number | null;
  readonly offset: number | null;
  readonly endOffset: number | null;
  readonly success: boolean | null;
  readonly silent: boolean;
  readonly depth: number;
  /**
   * Lists the active trace target IDs from the outermost frame inward.
   */
  readonly path: readonly string[];
  readonly message: string;
}

interface Frame {
  readonly frameId: number;
  readonly target: TraceTarget;
  readonly nodeId: string;
}

/**
 * Collects parser events in order and tracks the nested operations currently
 * being evaluated.
 */
export class ParserTraceRecorder {
  private readonly events: TraceStep[] = [];
  private readonly frames: Frame[] = [];
  private nextFrameId = 1;

  /**
   * Records the start of an operation and links it to the current parent.
   * Returns the frame ID to pass to exit when evaluation finishes.
   */
  enter(
    scope: string,
    target: TraceTarget,
    offset: number,
    silent: boolean,
  ): number {
    const frameId = this.nextFrameId++;
    const parentFrameId = this.frames.at(-1)?.frameId ?? null;
    this.frames.push({
      frameId,
      target,
      nodeId: target.id ?? `${scope}:${frameId}`,
    });
    const label = target.label ?? target.name ?? target.description ?? scope;
    this.events.push({
      index: this.events.length,
      phase: 'enter',
      scope,
      target,
      frameId,
      parentFrameId,
      offset,
      endOffset: null,
      success: null,
      silent,
      depth: this.frames.length - 1,
      path: this.frames.map((frame) => frame.nodeId),
      message: `${scope.charAt(0).toUpperCase()}${scope.slice(1)} ${label} at offset ${offset}${silent ? ' (silent)' : ''}`,
    });
    return frameId;
  }

  /**
   * Records the outcome for the given frame and removes it from the active
   * stack. A null result leaves the match offsets unset.
   */
  exit(frameId: number, success: boolean, result: MatchResult | null): void {
    const index =
      this.frames.at(-1)?.frameId === frameId
        ? this.frames.length - 1
        : this.frames.findIndex((frame) => frame.frameId === frameId);
    const target = this.frames[index]?.target ?? null;
    const label =
      target?.label ?? target?.name ?? target?.description ?? 'step';
    this.events.push({
      index: this.events.length,
      phase: 'exit',
      scope: 'result',
      target,
      frameId,
      parentFrameId: this.frames.at(-2)?.frameId ?? null,
      offset: result?.startOffset() ?? null,
      endOffset: result?.endOffset() ?? null,
      success,
      silent: false,
      depth: Math.max(0, this.frames.length - 1),
      path: this.frames.map((frame) => frame.nodeId),
      message:
        result === null
          ? `${label} failed`
          : `${label}${success ? ' matched ' : ' did not match '}${result.startOffset()} → ${result.endOffset()}`,
    });
    if (index >= 0) {
      this.frames.splice(index, 1);
    }
  }

  /**
   * Returns a snapshot of the recorded events in the order they occurred.
   */
  steps(): readonly TraceStep[] {
    return this.events.slice();
  }

  /**
   * Returns the active frame IDs from the outermost to the innermost frame.
   */
  path(): readonly number[] {
    return this.frames.map((frame) => frame.frameId);
  }
}
