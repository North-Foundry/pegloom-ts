import { AbstractExpression } from './AbstractExpression';
import type { ParseContext } from '../parser/ParseContext';
import type { MatchResult } from '../result/MatchResult';

/**
 * Represents a region that the parser reads up to a stop sequence derived
 * from the surrounding grammar.
 */
export class LakeExpression extends AbstractExpression {
  /**
   * Creates a named or anonymous lake. Captures the matched region as a
   * lake node by default.
   */
  constructor(
    private readonly lakeName: string | null = null,
    private readonly shouldCapture = true,
  ) {
    super();
  }

  /**
   * Returns the optional name used for the AST node and for looking up a
   * water profile in the grammar.
   */
  name(): string | null {
    return this.lakeName;
  }

  /**
   * Reports whether a successful match includes a lake node in the AST.
   */
  capture(): boolean {
    return this.shouldCapture;
  }

  /**
   * Delegates matching to the parse context at the supplied UTF-16 offset.
   * A successful lake match ends where the matching stop sequence begins.
   */
  override match(context: ParseContext, offset: number): MatchResult | null {
    return context.matchLakeExpression(this, offset);
  }

  /**
   * Returns `~` for an anonymous lake or `<Name>` for a named lake.
   */
  override describe(): string {
    return this.lakeName === null ? '~' : `<${this.lakeName}>`;
  }
}
