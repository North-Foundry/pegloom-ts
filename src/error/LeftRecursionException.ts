/**
 * Reports left recursion detected by the packrat runtime. A left-recursive
 * rule can call itself before consuming input, so it can re-enter the same
 * rule at the same offset indefinitely.
 *
 * Left recursion naturally expresses left-associative operators. For example,
 * `Expr <- Expr "-" Term / Term` groups `a-b-c` as `(a-b)-c`. The bottom-up
 * runtime supports this by starting with the base match for `Term` and
 * growing it as more input matches.
 */
export class LeftRecursionException extends Error {
  /**
   * Records the rule and source position for the parse diagnostic.
   */
  constructor(
    private readonly rule: string,
    private readonly position: number,
  ) {
    super(`Left-recursive rule detected: ${rule}`);
    this.name = 'LeftRecursionException';
  }

  /**
   * Returns the name of the rule that was re-entered.
   */
  ruleName(): string {
    return this.rule;
  }
  /**
   * Returns the zero-based UTF-16 offset where the rule was re-entered.
   */
  offset(): number {
    return this.position;
  }
}
