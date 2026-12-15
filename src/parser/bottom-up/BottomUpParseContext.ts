import type { Rule } from '../../grammar/Rule';
import type { MatchResult } from '../../result/MatchResult';
import { ParseContext } from '../ParseContext';
import { RuleMemoEntry } from '../RuleMemoEntry';

/**
 * Evaluates rules that can call themselves before consuming input. In
 * `Expr = Expr '+' Num / Num`, the first alternative immediately calls
 * `Expr` again at the same offset.
 *
 * On the first pass, that recursive call returns null, allowing `Num` to
 * match a seed. On subsequent passes, the recursive call returns the best
 * match so far, allowing the rest of the alternative to extend it. For
 * `1+2+3`, the matches grow from `1` to `1+2` and then to `1+2+3`.
 */
export class BottomUpParseContext extends ParseContext {
  private readonly activeRules = new Map<string, RuleMemoEntry>();
  private rescanningDepth = 0;

  /**
   * Matches a rule at the given UTF-16 offset. Re-entering an active rule at
   * the same offset and case mode marks it as left-recursive and returns its
   * current result. The active entry starts with a null result.
   *
   * A successful first evaluation supplies the seed if recursion was
   * detected. Completed results can be memoized outside the growth passes,
   * and the active entry is cleared when evaluation exits.
   */
  matchRule(ruleName: string, offset: number): MatchResult | null {
    const rule = this.rules[ruleName];
    if (rule === undefined) {
      return this.unknownRule(ruleName, offset);
    }
    const activeKey = this.ruleActiveKey(rule, offset);
    const active = this.activeRules.get(activeKey);
    if (active !== undefined) {
      active.markLeftRecursive();
      return active.result();
    }

    const key =
      this.memoizationEnabled && !this.isRescanningLeftRecursiveRule()
        ? this.memoScope() + activeKey
        : null;
    const cached = key === null ? undefined : this.memo.get(key);
    if (cached !== undefined) {
      return cached.result();
    }

    const entry = new RuleMemoEntry();
    entry.beginEvaluation();
    this.activeRules.set(activeKey, entry);
    try {
      let result = this.evaluateRule(rule, offset);
      if (result !== null && entry.hasLeftRecursion()) {
        result = this.growLeftRecursiveRule(rule, offset, entry, result);
      }
      entry.setResult(result);
      if (key !== null) {
        this.remember(this.memo, key, entry);
      }
      return result;
    } finally {
      entry.finishEvaluation();
      this.activeRules.delete(activeKey);
    }
  }

  /**
   * Reports whether a growth pass is active. Rule and expression evaluation
   * bypass their memo caches during these passes because matches can change
   * as the seed grows.
   */
  protected override isRescanningLeftRecursiveRule(): boolean {
    return this.rescanningDepth > 0;
  }

  /**
   * Clears cached evaluations that may depend on the earlier seed. Each pass
   * publishes the best match to recursive calls, then evaluates the rule
   * again from its original offset.
   *
   * Keeps a candidate only if it ends strictly later than the previous one.
   * A failure or a match with no progress returns the best result already
   * found, so even a zero-length match cannot keep the loop running.
   */
  private growLeftRecursiveRule(
    rule: Rule,
    offset: number,
    entry: RuleMemoEntry,
    seed: MatchResult,
  ): MatchResult {
    this.memo.clear();
    this.expressionMemo.clear();
    let best = seed;
    this.rescanningDepth++;
    try {
      while (true) {
        entry.setResult(best);
        const grown = this.evaluateRule(rule, offset);
        if (grown === null || grown.endOffset() <= best.endOffset()) {
          return best;
        }
        best = grown;
      }
    } finally {
      this.rescanningDepth--;
    }
  }
}
