/**
 * Reports invalid grammar syntax at a specific source position.
 */
export class GrammarSyntaxError extends Error {
  /**
   * Builds a diagnostic with the grammar kind and one-based source position.
   */
  constructor(
    private readonly kind: string,
    private readonly syntaxLine: number,
    private readonly syntaxColumn: number,
    message: string,
  ) {
    super(
      `Invalid ${kind} syntax at line ${syntaxLine}, column ${syntaxColumn}: ${message}`,
    );
    this.name = 'GrammarSyntaxError';
  }

  /**
   * Returns the grammar kind that produced the error.
   */
  grammarKind(): string {
    return this.kind;
  }
  /**
   * Returns the one-based line number in the grammar source.
   */
  line(): number {
    return this.syntaxLine;
  }
  /**
   * Returns the one-based column in UTF-16 code units.
   */
  column(): number {
    return this.syntaxColumn;
  }
}
