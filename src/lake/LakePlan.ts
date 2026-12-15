import type { LakeExpression } from '../expression/index';
import type { LakeStopSequence } from './LakeStopSequence';

/**
 * Stores the stop sequences found when analyzing a grammar. The matcher
 * looks up which continuations can end a lake by its expression instance.
 */
export class LakePlan {
  /**
   * Stores the map produced by grammar analysis, with each lake expression
   * as a key and its stop sequences in the order the matcher will try them.
   */
  public constructor(
    private readonly stopSequencesByLake: ReadonlyMap<
      LakeExpression,
      readonly LakeStopSequence[]
    >,
  ) {}

  /**
   * Returns the stop sequences in matching order, or an empty list if
   * the plan has no entry for this expression instance.
   */
  public stopSequencesFor(lake: LakeExpression): readonly LakeStopSequence[] {
    return this.stopSequencesByLake.get(lake) ?? [];
  }

  /**
   * Checks whether this expression instance has an entry in the plan.
   * An entry can exist with an empty list of stop sequences.
   */
  public hasLake(lake: LakeExpression): boolean {
    return this.stopSequencesByLake.has(lake);
  }

  /**
   * Returns a read-only view of the complete map of lakes and stop sequences.
   */
  public all(): ReadonlyMap<LakeExpression, readonly LakeStopSequence[]> {
    return this.stopSequencesByLake;
  }
}
