import { ParseError } from '../error/ParseError';
import type { ExpressionInterface, LakeExpression } from '../expression/index';
import type { Grammar } from '../grammar/Grammar';
import type { Rule } from '../grammar/Rule';
import { LakeMatcher } from '../lake/LakeMatcher';
import type { LakePlan } from '../lake/LakePlan';
import { LakePlanCache } from '../lake/LakePlanCache';
import { MatchResult } from '../result/MatchResult';
import type {
  ParserTraceRecorder,
  TraceTarget,
} from '../tracing/ParserTraceRecorder';
import { ParserOptions } from './ParserOptions';
import type { RuleMemoEntry } from './RuleMemoEntry';
import { lineAndColumn, sourceSnippet } from './sourceDiagnostics';

/**
 * Capture frames at a point in the parse. Binding updates replace the active
 * frame so backtracking can restore a snapshot by reference.
 */
type BindingSnapshot = readonly ReadonlyMap<string, string>[];

/**
 * Signals that evaluating another rule would exceed the configured depth.
 */
export class RuleDepthError extends Error {
  /**
   * Records the UTF-16 offset of the attempted match and reports the limit.
   */
  constructor(
    readonly offset: number,
    limit: number,
  ) {
    super(`Maximum rule depth of ${limit} exceeded at offset ${offset}.`);
    this.name = 'RuleDepthError';
  }
}

/**
 * Holds the state for one parse, shared by the packrat and bottom-up runtimes.
 * The context manages memoization, capture scopes, diagnostics, lake matching,
 * and tracing. Each runtime supplies its own rule evaluation strategy.
 */
export abstract class ParseContext {
  protected readonly memo = new Map<string, RuleMemoEntry>();
  protected readonly expressionMemo = new Map<string, MatchResult | null>();
  protected readonly memoizationEnabled: boolean;
  protected readonly maxCacheEntries: number | null;
  protected readonly rules: Readonly<Record<string, Rule>>;
  protected readonly tracer: ParserTraceRecorder | null;
  private readonly compiledLakePlan: LakePlan;
  private readonly grammarHasStatefulExpressions: boolean;
  private readonly optimizeErrors: boolean;
  private readonly reuseEmptyMatches: boolean;
  private readonly maxRuleDepth: number | null;
  private readonly emptyMatches = new Map<number, MatchResult>();
  private readonly expected = new Set<string>();
  private readonly expressionIds = new WeakMap<ExpressionInterface, number>();
  private nextExpressionId = 0;
  private bindingFrames: BindingSnapshot = [];
  private readonly caseSensitivityFrames: boolean[] = [];
  private readonly bannedLakeIdStack: ReadonlyMap<LakeExpression, number>[] =
    [];
  private furthestOffset = 0;
  private failureSuppressionDepth = 0;
  private ruleDepth = 0;

  /**
   * Reads the parser options and obtains the compiled lake plan for the
   * grammar. Memoized matches and diagnostics belong to this input.
   */
  constructor(
    private readonly activeGrammar: Grammar,
    private readonly source: string,
    private readonly configuration: ParserOptions = new ParserOptions(),
    traceRecorder: ParserTraceRecorder | null = null,
  ) {
    this.memoizationEnabled = configuration.memoizationEnabled();
    this.maxCacheEntries = configuration.maxCacheEntries();
    this.optimizeErrors = configuration.optimizeErrors();
    this.reuseEmptyMatches = configuration.reuseEmptyMatches();
    this.maxRuleDepth = configuration.maxRuleDepth();
    this.compiledLakePlan = LakePlanCache.forGrammar(activeGrammar);
    this.rules = activeGrammar.rules();
    this.grammarHasStatefulExpressions = activeGrammar.hasStatefulExpressions();
    this.tracer = traceRecorder;
  }

  /**
   * Returns the grammar used by this parse.
   */
  grammar(): Grammar {
    return this.activeGrammar;
  }

  /**
   * Returns the full source string. Match offsets index its UTF-16 code units.
   */
  input(): string {
    return this.source;
  }

  /**
   * Returns the options used for this parse.
   */
  options(): ParserOptions {
    return this.configuration;
  }

  /**
   * Returns the compiled stop sequences used to match lake expressions.
   */
  lakePlan(): LakePlan {
    return this.compiledLakePlan;
  }

  /**
   * Reports whether this parse has a trace recorder.
   */
  isTracing(): boolean {
    return this.tracer !== null;
  }

  /**
   * Matches a named rule at the given offset using the runtime's rule
   * evaluation strategy. Returns null when the rule fails.
   */
  abstract matchRule(ruleName: string, offset: number): MatchResult | null;

  /**
   * Evaluates an expression at the given offset and records its trace when
   * enabled. Memoization can reuse both matches and failures. Expressions
   * that depend on capture state and evaluations that grow a left-recursive
   * match bypass the expression cache.
   */
  matchExpression(
    expression: ExpressionInterface,
    offset: number,
  ): MatchResult | null {
    const frame =
      this.tracer === null
        ? null
        : this.traceEnter(
            'expression',
            {
              id: `expr:${this.expressionId(expression)}`,
              label: expression.describe(),
              description: expression.describe(),
              kind: expression.constructor.name,
            },
            offset,
          );
    let result: MatchResult | null = null;
    try {
      const cache =
        this.memoizationEnabled &&
        !this.isRescanningLeftRecursiveRule() &&
        !(this.grammarHasStatefulExpressions && expression.isStateful());
      if (!cache) {
        return (result = expression.match(this, offset));
      }
      const key = this.expressionMemoKey(expression, offset);
      const previous = this.expressionMemo.get(key);
      if (previous !== undefined) {
        return (result = previous);
      }
      result = expression.match(this, offset);
      this.remember(this.expressionMemo, key, result);
      return result;
    } finally {
      this.traceExit(frame, result !== null, result);
    }
  }

  /**
   * Probes an expression while suppressing failure diagnostics and restoring
   * capture bindings afterward.
   */
  matchExpressionSilently(
    expression: ExpressionInterface,
    offset: number,
  ): MatchResult | null {
    return this.withSuppressedFailures(() =>
      this.matchExpression(expression, offset),
    );
  }

  /**
   * Probes a named rule while suppressing failure diagnostics and restoring
   * capture bindings afterward.
   */
  matchRuleSilently(ruleName: string, offset: number): MatchResult | null {
    return this.withSuppressedFailures(() => this.matchRule(ruleName, offset));
  }

  /**
   * Matches a lake unless an active stop probe has blocked this expression
   * instance at the same offset.
   */
  matchLakeExpression(
    lake: LakeExpression,
    offset: number,
  ): MatchResult | null {
    for (let index = this.bannedLakeIdStack.length - 1; index >= 0; index--) {
      if (this.bannedLakeIdStack[index]?.get(lake) === offset) {
        return null;
      }
    }
    return LakeMatcher.match(this, lake, offset);
  }

  /**
   * Blocks the given lake and offset pairs during a probe to prevent re-entry
   * at the same position. Removes the temporary scope when the probe exits.
   */
  withBannedLakeIds<T>(
    bannedLakeIds: ReadonlyMap<LakeExpression, number>,
    callback: () => T,
  ): T {
    this.bannedLakeIdStack.push(bannedLakeIds);
    try {
      return callback();
    } finally {
      this.bannedLakeIdStack.pop();
    }
  }

  /**
   * Suppresses failure diagnostics for a scoped evaluation. Restores both the
   * previous capture frames and the suppression depth even if it throws.
   */
  private withSuppressedFailures<T>(callback: () => T): T {
    const snapshot = this.bindingFrames;
    this.failureSuppressionDepth++;
    try {
      return callback();
    } finally {
      this.failureSuppressionDepth--;
      this.bindingFrames = snapshot;
    }
  }

  /**
   * Opens an empty capture scope for a rule that uses named bindings.
   */
  pushBindingFrame(): void {
    this.bindingFrames = [...this.bindingFrames, new Map()];
  }

  /**
   * Closes the current capture scope and returns to the enclosing one.
   */
  popBindingFrame(): void {
    this.bindingFrames = this.bindingFrames.slice(0, -1);
  }

  /**
   * Saves the current capture frames for rollback during backtracking.
   */
  snapshotBindings(): BindingSnapshot {
    return this.bindingFrames;
  }

  /**
   * Restores the capture frames saved before a speculative match.
   */
  restoreBindings(snapshot: BindingSnapshot): void {
    this.bindingFrames = snapshot;
  }

  /**
   * Checks for a name in the innermost capture frame.
   */
  hasBinding(name: string): boolean {
    return this.bindingFrames.at(-1)?.has(name) ?? false;
  }

  /**
   * Reads a binding from the innermost capture frame, or returns null if absent.
   */
  binding(name: string): string | null {
    return this.bindingFrames.at(-1)?.get(name) ?? null;
  }

  /**
   * Stores a capture in a copy of the active frame so previous snapshots keep
   * their original values.
   */
  setBinding(name: string, value: string): void {
    const frame = new Map(this.bindingFrames.at(-1));
    frame.set(name, value);
    this.bindingFrames = [...this.bindingFrames.slice(0, -1), frame];
  }

  /**
   * Returns the innermost case setting, defaulting to case-sensitive matching.
   */
  currentIgnoreCase(): boolean {
    return this.caseSensitivityFrames.at(-1) ?? false;
  }

  /**
   * Applies a case setting for the callback and restores the previous one
   * afterward. A null setting inherits the current mode.
   */
  withCaseSensitivity<T>(ignoreCase: boolean | null, callback: () => T): T {
    if (ignoreCase === null) {
      return callback();
    }
    this.caseSensitivityFrames.push(ignoreCase);
    try {
      return callback();
    } finally {
      this.caseSensitivityFrames.pop();
    }
  }

  /**
   * Records expectations only at the furthest failure offset of the parse.
   * Silent probes leave diagnostics untouched. With optimized errors enabled,
   * keeps the first expectation at that offset.
   */
  recordFailure(offset: number, expected: string): void {
    if (this.failureSuppressionDepth > 0 || offset < this.furthestOffset) {
      return;
    }
    if (offset > this.furthestOffset) {
      this.furthestOffset = offset;
      this.expected.clear();
    }
    if (!this.optimizeErrors || this.expected.size === 0) {
      this.expected.add(expected);
    }
  }

  /**
   * Returns a zero-length match at the given offset, reusing one from the
   * cache when enabled and available.
   */
  emptyMatch(offset: number): MatchResult {
    if (!this.reuseEmptyMatches) {
      return MatchResult.empty(offset);
    }
    let match = this.emptyMatches.get(offset);
    if (match === undefined) {
      match = MatchResult.empty(offset);
      this.remember(this.emptyMatches, offset, match);
    }
    return match;
  }

  /**
   * Builds a parse error from the furthest failure offset and its
   * expectations, with a one-based line and column and a source excerpt.
   */
  error(): ParseError {
    const offset = this.furthestOffset;
    const { line, column } = lineAndColumn(this.source, offset);
    return new ParseError(
      offset,
      line,
      column,
      [...this.expected],
      sourceSnippet(this.source, offset),
    );
  }

  /**
   * Evaluates the rule with the optional depth limit. Restores the depth
   * counter on return or exception.
   */
  protected evaluateRule(rule: Rule, offset: number): MatchResult | null {
    if (this.maxRuleDepth === null) {
      return rule.match(this, offset);
    }
    if (this.ruleDepth >= this.maxRuleDepth) {
      throw new RuleDepthError(offset, this.maxRuleDepth);
    }
    this.ruleDepth++;
    try {
      return rule.match(this, offset);
    } finally {
      this.ruleDepth--;
    }
  }

  /**
   * Reports a reference to a missing rule as a failed match and records it
   * in the trace when tracing is enabled.
   */
  protected unknownRule(ruleName: string, offset: number): null {
    const description = `rule <${ruleName}>`;
    if (this.tracer !== null) {
      const frame = this.traceEnter(
        'rule',
        {
          id: `rule:${ruleName}`,
          name: ruleName,
          label: ruleName,
          description,
        },
        offset,
      );
      this.traceExit(frame, false, null);
    }
    this.recordFailure(offset, description);
    return null;
  }

  /**
   * Stores a memo entry and evicts the oldest entry in insertion order if the
   * cache exceeds its limit. A limit of zero disables storage.
   */
  protected remember<K, V>(cache: Map<K, V>, key: K, value: V): void {
    if (this.maxCacheEntries === 0) {
      return;
    }
    cache.set(key, value);
    if (this.maxCacheEntries !== null && cache.size > this.maxCacheEntries) {
      const old = cache.keys().next();
      if (!old.done) {
        cache.delete(old.value);
      }
    }
  }

  /**
   * Identifies a rule evaluation by name, offset, and effective case mode.
   * Runtimes use this key to detect recursive calls at the same input position.
   */
  protected ruleActiveKey(rule: Rule, offset: number): string {
    const mode = (rule.ignoreCase() ?? this.currentIgnoreCase()) ? 'i' : 's';
    return `${mode}|${offset}|${rule.name()}`;
  }

  /**
   * Identifies the current evaluation mode for memoization. Silent probes
   * and the active set of blocked lake and offset pairs have distinct scopes.
   * Sorting the pairs gives equivalent sets the same key.
   */
  protected memoScope(): string {
    const silent = this.failureSuppressionDepth > 0 ? 'silent|' : '';
    if (this.bannedLakeIdStack.length === 0) {
      return silent;
    }
    const ids = new Set<string>();
    for (const frame of this.bannedLakeIdStack) {
      for (const [lake, offset] of frame) {
        ids.add(`${this.expressionId(lake)}@${offset}`);
      }
    }
    return `${silent}${[...ids].sort().join(',')}|`;
  }

  /**
   * Reports whether the runtime is growing a left-recursive match.
   * The bottom-up context overrides this hook to bypass memoization then.
   */
  protected isRescanningLeftRecursiveRule(): boolean {
    return false;
  }

  /**
   * Combines the memoization scope, case mode, expression identity, and offset
   * so cached results are reused under the same matching conditions.
   */
  private expressionMemoKey(
    expression: ExpressionInterface,
    offset: number,
  ): string {
    return `${this.memoScope()}${this.currentIgnoreCase() ? 'i' : 's'}|${this.expressionId(expression)}|${offset}`;
  }

  /**
   * Assigns a stable ID to an expression instance within this parse context.
   */
  private expressionId(expression: ExpressionInterface): number {
    let id = this.expressionIds.get(expression);
    if (id === undefined) {
      id = ++this.nextExpressionId;
      this.expressionIds.set(expression, id);
    }
    return id;
  }

  /**
   * Opens a trace frame and marks whether the evaluation is a silent probe.
   * Returns null when tracing is disabled.
   */
  traceEnter(
    scope: string,
    target: TraceTarget,
    offset: number,
  ): number | null {
    return (
      this.tracer?.enter(
        scope,
        target,
        offset,
        this.failureSuppressionDepth > 0,
      ) ?? null
    );
  }

  /**
   * Closes an existing trace frame and records the outcome of the evaluation.
   */
  traceExit(
    frameId: number | null,
    success: boolean,
    result: MatchResult | null,
  ): void {
    if (frameId !== null) {
      this.tracer?.exit(frameId, success, result);
    }
  }
}
