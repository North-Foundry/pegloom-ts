import {
  AndPredicateExpression,
  ChoiceExpression,
  EndOfInputExpression,
  LakeExpression,
  NotPredicateExpression,
  OneOrMoreExpression,
  OptionalExpression,
  RuleReferenceExpression,
  SequenceExpression,
  type ExpressionInterface,
  ZeroOrMoreExpression,
} from '../expression/index';
import type { Grammar } from '../grammar/Grammar';
import type { Rule } from '../grammar/Rule';
import { expressionId } from './identity';
import { LakeAnalysisException } from './LakeAnalysisException';
import { LakePlan } from './LakePlan';
import { LakeStopSequence } from './LakeStopSequence';

/**
 * Finds the expressions that can follow each lake reachable from the start
 * rule. The matcher uses these continuations to decide where a lake ends.
 */
export class LakeAnalyzer {
  private readonly lakeStops = new Map<LakeExpression, LakeStopSequence[]>();
  private readonly visited = new Set<string>();
  private readonly rules: Readonly<Record<string, Rule>>;
  private readonly startRule: string;

  /**
   * Captures the grammar's rules and start rule for a single analysis pass.
   */
  private constructor(grammar: Grammar) {
    this.rules = grammar.rules();
    this.startRule = grammar.startRule();
  }

  /**
   * Runs a fresh analysis and returns a plan keyed by lake expression instance.
   */
  public static analyze(grammar: Grammar): LakePlan {
    const analyzer = new LakeAnalyzer(grammar);
    analyzer.walk();
    return new LakePlan(analyzer.lakeStops);
  }

  /**
   * Starts at the grammar's entry rule with end of input as the outermost
   * continuation. Throws if a recorded lake has no stop sequences.
   */
  private walk(): void {
    const startRule = this.rules[this.startRule];
    if (startRule === undefined) {
      return;
    }

    this.analyzeExpression(
      startRule.expression(),
      [new EndOfInputExpression()],
      [],
    );
    for (const [lake, sequences] of this.lakeStops) {
      if (sequences.length === 0) {
        throw new LakeAnalysisException(
          `Unable to determine a safe stop set for lake expression #${expressionId(lake)}.`,
        );
      }
    }
  }

  /**
   * Walks an expression with the ordered list of expressions that can follow
   * it. In a sequence, each item inherits the remaining items followed by the
   * enclosing continuation. Each choice alternative inherits the same
   * continuation, and a repetition adds itself before the enclosing one so
   * that another iteration can follow its body.
   *
   * The visited set tracks each expression and continuation pair, so each
   * lake records a given continuation once. The rule stack bounds recursion
   * even when each call adds a new continuation.
   */
  private analyzeExpression(
    expression: ExpressionInterface,
    continuation: readonly ExpressionInterface[],
    ruleStack: readonly string[],
  ): void {
    const stateKey = `${expressionId(expression)}|${this.continuationKey(continuation)}`;
    if (this.visited.has(stateKey)) {
      return;
    }
    this.visited.add(stateKey);

    if (expression instanceof LakeExpression) {
      this.recordLakeStop(expression, continuation);
      return;
    }
    if (expression instanceof SequenceExpression) {
      const items = expression.expressions();
      for (let index = items.length - 1; index >= 0; index -= 1) {
        const item = items[index];
        if (item === undefined) {
          continue;
        }
        const suffix = items.slice(index + 1);
        this.analyzeExpression(item, [...suffix, ...continuation], ruleStack);
      }
      return;
    }
    if (expression instanceof ChoiceExpression) {
      for (const alternative of expression.alternatives()) {
        this.analyzeExpression(alternative, continuation, ruleStack);
      }
      return;
    }
    if (
      expression instanceof ZeroOrMoreExpression ||
      expression instanceof OneOrMoreExpression
    ) {
      this.analyzeExpression(
        expression.expression(),
        [expression, ...continuation],
        ruleStack,
      );
      return;
    }
    if (
      expression instanceof OptionalExpression ||
      expression instanceof AndPredicateExpression ||
      expression instanceof NotPredicateExpression
    ) {
      this.analyzeExpression(expression.expression(), continuation, ruleStack);
      return;
    }
    if (expression instanceof RuleReferenceExpression) {
      const ruleName = expression.ruleName();
      if (ruleStack.includes(ruleName)) {
        return;
      }
      const rule = this.rules[ruleName];
      if (rule !== undefined) {
        this.analyzeExpression(rule.expression(), continuation, [
          ...ruleStack,
          ruleName,
        ]);
      }
    }
  }

  /**
   * Appends a continuation for a newly visited lake and continuation pair.
   * Stop sequences are stored in discovery order.
   */
  private recordLakeStop(
    lake: LakeExpression,
    continuation: readonly ExpressionInterface[],
  ): void {
    const sequences = this.lakeStops.get(lake) ?? [];
    sequences.push(new LakeStopSequence(continuation));
    this.lakeStops.set(lake, sequences);
  }

  /**
   * Builds a key from the continuation's expression IDs in matching order.
   */
  private continuationKey(
    continuation: readonly ExpressionInterface[],
  ): string {
    return continuation.map(expressionId).join(',');
  }
}
