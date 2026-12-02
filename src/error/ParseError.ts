/**
 * Describes a parsing failure and its location in the original source.
 * The offset is zero-based. Lines and columns start at one, and offsets
 * and columns count UTF-16 code units.
 */
export class ParseError {
  private readonly expectations: readonly string[];

  /**
   * Stores the source location and excerpt supplied by the parser.
   * Copies the expectations so the caller can reuse its original array.
   */
  constructor(
    private readonly position: number,
    private readonly lineNumber: number,
    private readonly columnNumber: number,
    expected: readonly string[],
    private readonly excerpt: string,
    private readonly customMessage: string | null = null,
  ) {
    this.expectations = Object.freeze([...expected]);
  }

  /**
   * Builds a diagnostic for a left-recursive rule, including the rule
   * name, source location, and nearby text in the message.
   */
  static leftRecursion(
    ruleName: string,
    offset: number,
    line: number,
    column: number,
    snippet: string,
  ): ParseError {
    return new ParseError(
      offset,
      line,
      column,
      [],
      snippet,
      `Left-recursive rule detected: ${ruleName} at line ${line}, column ${column} (offset ${offset}). Near: ${snippet}`,
    );
  }

  /**
   * Returns the zero-based UTF-16 index of the failure in the source.
   */
  offset(): number {
    return this.position;
  }

  /**
   * Returns the one-based line number of the failure.
   */
  line(): number {
    return this.lineNumber;
  }

  /**
   * Returns the one-based column within the line, measured in UTF-16 code units.
   */
  column(): number {
    return this.columnNumber;
  }

  /**
   * Returns the read-only list of expressions the parser expected at this
   * position. The list is empty when there are no recorded expectations.
   */
  expected(): readonly string[] {
    return this.expectations;
  }

  /**
   * Returns the display excerpt captured around the failure position.
   */
  snippet(): string {
    return this.excerpt;
  }

  /**
   * Formats the source location, expectations, and excerpt for display.
   * Returns the custom message when the parser supplied one.
   */
  message(): string {
    const expected =
      this.expectations.length === 0
        ? "unknown input"
        : this.expectations.join(", ");
    return (
      this.customMessage ??
      `Parse error at line ${this.lineNumber}, column ${this.columnNumber} (offset ${this.position}). Expected: ${expected}. Near: ${this.excerpt}`
    );
  }
}
