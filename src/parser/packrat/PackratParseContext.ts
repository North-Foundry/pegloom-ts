import { LeftRecursionException } from '../../error/LeftRecursionException';
import type { MatchResult } from '../../result/MatchResult';
import { ParseContext } from '../ParseContext';
import { RuleMemoEntry } from '../RuleMemoEntry';

/**
 * Manages rule evaluation for a packrat parse. Tracks in-progress calls to
 * detect left recursion and can cache completed matches and failures.
 */
export class PackratParseContext extends ParseContext {
  private readonly activeRules = new Set<string>();

  /**
   * Matches a named rule at the given UTF-16 offset. Re-entering the same
   * rule at the same offset and case mode raises a left-recursion error
   * before the cache is consulted.
   *
   * The memoization key also accounts for silent probes and temporary lake
   * restrictions. When this call evaluates the rule, it clears the active
   * marker on return or exception.
   */
  matchRule(ruleName: string, offset: number): MatchResult | null {
    const rule = this.rules[ruleName];
    if (rule === undefined) {
      return this.unknownRule(ruleName, offset);
    }
    const activeKey = this.ruleActiveKey(rule, offset);
    if (this.activeRules.has(activeKey)) {
      throw new LeftRecursionException(ruleName, offset);
    }

    const key = this.memoizationEnabled ? this.memoScope() + activeKey : null;
    const cached = key === null ? undefined : this.memo.get(key);
    if (cached !== undefined) {
      return cached.result();
    }

    this.activeRules.add(activeKey);
    try {
      const result = this.evaluateRule(rule, offset);
      if (key !== null && this.maxCacheEntries !== 0) {
        const entry = new RuleMemoEntry();
        entry.setResult(result);
        this.remember(this.memo, key, entry);
      }
      return result;
    } finally {
      this.activeRules.delete(activeKey);
    }
  }
}
