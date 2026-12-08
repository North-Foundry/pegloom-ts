import type { AstNode } from '../ast/AstNode';
import type { ParseError } from '../error/ParseError';

type Outcome =
  | { readonly success: true; readonly node: AstNode }
  | { readonly success: false; readonly error: ParseError };

/**
 * Describes a complete parse attempt. A successful result carries the root
 * AST node and a failed result carries a parse diagnostic.
 */
export class ParseResult {
  /**
   * Stores the parse outcome together with the final offset and input prefix.
   */
  private constructor(
    private readonly position: number,
    private readonly matched: string,
    private readonly outcome: Outcome,
  ) {}

  /**
   * Creates a successful result with the root AST node and the matched input.
   */
  static success(
    finalOffset: number,
    matchedText: string,
    node: AstNode,
  ): ParseResult {
    return new ParseResult(finalOffset, matchedText, { success: true, node });
  }

  /**
   * Creates a failed result with the input prefix up to the final offset and
   * the diagnostic that describes the failure.
   */
  static failure(
    finalOffset: number,
    matchedText: string,
    error: ParseError,
  ): ParseResult {
    return new ParseResult(finalOffset, matchedText, { success: false, error });
  }

  /**
   * Reports whether parsing produced a root node and consumed the full input.
   */
  isSuccess(): boolean {
    return this.outcome.success;
  }

  /**
   * Returns the root AST node on success or null on failure.
   */
  node(): AstNode | null {
    return this.outcome.success ? this.outcome.node : null;
  }

  /**
   * Returns the parse diagnostic on failure or null on success.
   */
  error(): ParseError | null {
    return this.outcome.success ? null : this.outcome.error;
  }

  /**
   * Returns the input prefix up to the final offset.
   */
  matchedText(): string {
    return this.matched;
  }

  /**
   * Returns the final zero-based offset in UTF-16 code units. The diagnostic
   * carries its own source position when parsing fails.
   */
  finalOffset(): number {
    return this.position;
  }
}
