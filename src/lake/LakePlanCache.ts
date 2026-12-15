import type { Grammar } from '../grammar/Grammar';
import { LakeAnalyzer } from './LakeAnalyzer';
import type { LakePlan } from './LakePlan';

/**
 * Shares a compiled lake plan across parses that use the same grammar instance.
 * The weak map allows grammar instances and their entries to be collected when
 * the grammar is no longer in use.
 */
export class LakePlanCache {
  private static readonly cache = new WeakMap<Grammar, LakePlan>();

  /**
   * Returns the cached plan for this grammar instance. On the first request,
   * runs the lake analyzer and caches the plan once analysis succeeds.
   */
  public static forGrammar(grammar: Grammar): LakePlan {
    let plan = this.cache.get(grammar);
    if (plan === undefined) {
      plan = LakeAnalyzer.analyze(grammar);
      this.cache.set(grammar, plan);
    }
    return plan;
  }
}
