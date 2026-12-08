import type { MatchResult } from '../result/MatchResult';

/**
 * Stores the result of evaluating a rule at a specific input offset.
 * The bottom-up parser also uses the entry to detect left recursion and
 * share the best match found so far with recursive calls.
 */
export class RuleMemoEntry {
  private evaluating = false;
  private leftRecursive = false;
  private match: MatchResult | null = null;

  /**
   * Marks the rule as active before the bottom-up parser evaluates its body.
   */
  beginEvaluation(): void {
    this.evaluating = true;
  }

  /**
   * Clears the active flag when evaluation finishes or exits with an error.
   */
  finishEvaluation(): void {
    this.evaluating = false;
  }

  /**
   * Reports whether evaluation has started and is still in progress.
   */
  isEvaluating(): boolean {
    return this.evaluating;
  }

  /**
   * Records a recursive call to the same rule at the same input offset.
   */
  markLeftRecursive(): void {
    this.leftRecursive = true;
  }

  /**
   * Reports whether the bottom-up parser encountered left recursion while
   * evaluating this entry.
   */
  hasLeftRecursion(): boolean {
    return this.leftRecursive;
  }

  /**
   * Stores a completed result or the best match found during left-recursion
   * growth. A null result records a failed match.
   */
  setResult(result: MatchResult | null): void {
    this.match = result;
  }

  /**
   * Returns the stored match, including a provisional match during growth.
   * Returns null when no match has been recorded or the rule failed.
   */
  result(): MatchResult | null {
    return this.match;
  }
}
