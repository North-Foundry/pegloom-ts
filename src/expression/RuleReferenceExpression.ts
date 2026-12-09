import { AbstractExpression } from './AbstractExpression';
import type { ParseContext } from '../parser/ParseContext';
import type { MatchResult } from '../result/MatchResult';

/**
 * Refers to a named rule in the active grammar.
 */
export class RuleReferenceExpression extends AbstractExpression {
  /**
   * Stores the name that the parse context resolves when matching.
   */
  constructor(private readonly name: string) {
    super();
  }

  /**
   * Returns the name of the referenced rule.
   */
  ruleName(): string {
    return this.name;
  }

  /**
   * Evaluates the referenced rule at the supplied UTF-16 offset. The parse
   * context resolves the name and handles memoization and recursion.
   */
  override match(context: ParseContext, offset: number): MatchResult | null {
    return context.matchRule(this.name, offset);
  }

  /**
   * Formats the rule name as `<Name>` for diagnostics and traces.
   */
  override describe(): string {
    return `<${this.name}>`;
  }
}
