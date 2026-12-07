import type { AstSelectorStep } from './AstSelectorStep';

/**
 * Represents a parsed AST query as an ordered list of steps.
 * The query evaluator applies the steps from left to right.
 */
export class AstSelector {
  /**
   * Receives the steps in the order they appear in the selector.
   */
  constructor(private readonly stepsValue: AstSelectorStep[]) {}

  /**
   * Returns a shallow copy of the ordered steps for query evaluation.
   */
  steps(): AstSelectorStep[] {
    return [...this.stepsValue];
  }
}
