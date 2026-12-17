import { AbstractExpression } from '../../expression/AbstractExpression';
import type { ParseContext } from '../../parser/ParseContext';
import { SyntaxExpectation } from './SyntaxExpectation';

/**
 * Converts an unexpected source character into a dialect-specific message.
 * Returning null keeps the enclosing syntax expectation message.
 */
export type UnexpectedCharacterMatcher = (
  context: ParseContext,
  offset: number,
) => string | null;

/**
 * Reports a missing construct once the enclosing production has matched a
 * prefix of the syntax. When supplied, the matcher reports characters that
 * cannot begin a token in the current grammar dialect.
 */
export class RequiredSyntax extends AbstractExpression {
  constructor(
    private readonly message: string,
    private readonly unexpectedCharacter: UnexpectedCharacterMatcher | null = null,
  ) {
    super();
  }

  override match(context: ParseContext, offset: number): never {
    if (this.unexpectedCharacter !== null) {
      const unexpected = this.unexpectedCharacter(context, offset);
      if (unexpected !== null) {
        throw new SyntaxExpectation(offset, unexpected);
      }
    }
    throw new SyntaxExpectation(offset, this.message);
  }

  override describe(): string {
    return this.message;
  }
}
