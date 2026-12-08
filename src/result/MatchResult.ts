import type { AstNode } from '../ast/AstNode';

/**
 * Represents a successful match of a grammar expression or rule.
 * The span uses zero-based UTF-16 offsets with an exclusive end.
 */
export class MatchResult {
  /**
   * Records the matched span and any AST nodes produced by the match.
   */
  constructor(
    private readonly start: number,
    private readonly end: number,
    private readonly matches: readonly AstNode[] = [],
  ) {}

  /**
   * Creates a successful match that consumes no input and produces no nodes.
   */
  static empty(offset: number): MatchResult {
    return new MatchResult(offset, offset);
  }

  /**
   * Returns the inclusive start offset of the match.
   */
  startOffset(): number {
    return this.start;
  }

  /**
   * Returns the exclusive end offset where matching can resume.
   */
  endOffset(): number {
    return this.end;
  }

  /**
   * Returns the AST nodes in the order they were produced.
   */
  nodes(): readonly AstNode[] {
    return this.matches;
  }
}
