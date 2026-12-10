import { ParsedDocument } from '../document/ParsedDocument';
import type {
  ExpressionInterface,
  ExpressionVisitorInterface,
} from '../expression/index';
import { Parser } from '../parser/Parser';
import type { ParserOptions } from '../parser/ParserOptions';
import type { ParseResult } from '../result/ParseResult';
import type { ParserTraceRecorder } from '../tracing/ParserTraceRecorder';
import { GrammarExpressionTraverser } from './GrammarExpressionTraverser';
import { LeftRecursionAnalyzer } from './LeftRecursionAnalyzer/LeftRecursionAnalyzer';
import type { Rule } from './Rule';

/**
 * A reusable grammar definition containing the named rules, water rules,
 * named lake profiles, and the default start rule.
 * All mutable parse state belongs to a parse context.
 */
export class Grammar {
  private readonly ruleMap: Readonly<Record<string, Rule>>;
  private readonly profileMap: Readonly<Record<string, ExpressionInterface>>;
  private readonly water: readonly Rule[];
  private readonly stateful: boolean;
  private leftRecursion: boolean | null = null;

  /**
   * Copies the rule and lake-profile registries into null-prototype objects
   * and freezes them, so later changes to the input objects cannot alter the
   * grammar. Computes whether any rule or lake profile uses capture state.
   */
  constructor(
    rules: Readonly<Record<string, Rule>>,
    private readonly start: string,
    lakeProfiles: Readonly<Record<string, ExpressionInterface>> = {},
  ) {
    this.ruleMap = Object.freeze(
      Object.assign(Object.create(null) as Record<string, Rule>, rules),
    );
    this.profileMap = Object.freeze(
      Object.assign(
        Object.create(null) as Record<string, ExpressionInterface>,
        lakeProfiles,
      ),
    );
    const orderedRules = Object.values(this.ruleMap);
    this.water = Object.freeze(orderedRules.filter((rule) => rule.isWater()));
    this.stateful =
      orderedRules.some((rule) => rule.isStateful()) ||
      Object.values(this.profileMap).some((profile) => profile.isStateful());
  }

  /**
   * Returns the default rule used when no start rule is supplied to a parse.
   */
  startRule(): string {
    return this.start;
  }

  /**
   * Returns the named rule or null when no rule has that name.
   */
  rule(name: string): Rule | null {
    return this.ruleMap[name] ?? null;
  }

  /**
   * Returns the immutable rule registry keyed by rule name.
   */
  rules(): Readonly<Record<string, Rule>> {
    return this.ruleMap;
  }

  /**
   * Returns the rules marked for lake water scanning.
   */
  waterRules(): readonly Rule[] {
    return this.water;
  }

  /**
   * Returns the named lake water expression or null when it is not defined.
   */
  lakeProfile(name: string): ExpressionInterface | null {
    return this.profileMap[name] ?? null;
  }

  /**
   * Returns the immutable named lake-profile registry.
   */
  lakeProfiles(): Readonly<Record<string, ExpressionInterface>> {
    return this.profileMap;
  }

  /**
   * Reports whether a rule or lake profile can depend on capture bindings.
   */
  hasStatefulExpressions(): boolean {
    return this.stateful;
  }

  /**
   * Analyzes and caches whether the grammar can call itself before consuming
   * input. The parser uses this result to select the bottom-up runtime.
   */
  requiresLeftRecursion(): boolean {
    return (this.leftRecursion ??= LeftRecursionAnalyzer.detect(this));
  }

  /**
   * Parses input with the selected start rule and parser options. Tracing is
   * enabled only when a recorder is supplied.
   */
  parse(
    input: string,
    startRule: string | null = null,
    options: ParserOptions | null = null,
    traceRecorder: ParserTraceRecorder | null = null,
  ): ParseResult {
    return new Parser().parse(this, input, startRule, options, traceRecorder);
  }

  /**
   * Parses input and wraps the resulting root node in an editable document.
   *
   * @throws {Error} When parsing does not produce a root node.
   */
  parseDocument(
    input: string,
    startRule: string | null = null,
    options: ParserOptions | null = null,
    traceRecorder: ParserTraceRecorder | null = null,
  ): ParsedDocument {
    const result = this.parse(input, startRule, options, traceRecorder);
    const root = result.node();
    if (root === null) {
      throw new Error(result.error()?.message() ?? 'Unable to parse document.');
    }
    return new ParsedDocument(this, input, root);
  }

  /**
   * Visits reachable grammar expressions in depth-first order. When a start
   * rule is omitted, traversal begins at every rule. Lake profiles are
   * included unless disabled.
   */
  traverseExpressions(
    visitor: ExpressionVisitorInterface,
    startRule: string | null = null,
    includeLakeProfiles = true,
  ): void {
    new GrammarExpressionTraverser(visitor).traverse(
      this,
      startRule,
      includeLakeProfiles,
    );
  }
}
