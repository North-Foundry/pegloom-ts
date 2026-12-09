import type { ExpressionInterface } from './ExpressionInterface';
import type { AnyCharacterExpression } from './AnyCharacterExpression';
import type { AndPredicateExpression } from './AndPredicateExpression';
import type { ChoiceExpression } from './ChoiceExpression';
import type { CharClassExpression } from './CharClassExpression';
import type { EndOfInputExpression } from './EndOfInputExpression';
import type { LakeExpression } from './LakeExpression';
import type { LiteralExpression } from './LiteralExpression';
import type { NamedCaptureExpression } from './NamedCaptureExpression';
import type { NotPredicateExpression } from './NotPredicateExpression';
import type { OneOrMoreExpression } from './OneOrMoreExpression';
import type { OptionalExpression } from './OptionalExpression';
import type { RegexExpression } from './RegexExpression';
import type { RuleReferenceExpression } from './RuleReferenceExpression';
import type { SequenceExpression } from './SequenceExpression';
import type { SpanEqualExpression } from './SpanEqualExpression';
import type { SpanNotEqualExpression } from './SpanNotEqualExpression';
import type { ZeroOrMoreExpression } from './ZeroOrMoreExpression';

/**
 * Receives typed callbacks during a grammar traversal. The traverser visits
 * each reachable expression object once and calls the handler for its kind.
 * The supplied depth counts edges from a traversal root, starting at zero.
 * A referenced rule's body is reached one level below the reference.
 */
export interface ExpressionVisitorInterface {
  /**
   * Handles expressions without a dedicated dispatch target. A base visitor
   * can also forward specialized callbacks to this handler.
   */
  visitExpression(expression: ExpressionInterface, depth: number): void;

  /**
   * Visits the wildcard that accepts one Unicode code point.
   */
  visitAnyCharacter(expression: AnyCharacterExpression, depth: number): void;

  /**
   * Visits positive lookahead, which checks that its operand can match.
   */
  visitAndPredicate(expression: AndPredicateExpression, depth: number): void;

  /**
   * Visits an ordered choice before the traverser visits its alternatives.
   */
  visitChoice(expression: ChoiceExpression, depth: number): void;

  /**
   * Visits a bracketed character class.
   */
  visitCharClass(expression: CharClassExpression, depth: number): void;

  /**
   * Visits the zero-width end-of-input assertion.
   */
  visitEndOfInput(expression: EndOfInputExpression, depth: number): void;

  /**
   * Visits a named or anonymous lake expression.
   */
  visitLake(expression: LakeExpression, depth: number): void;

  /**
   * Visits an expression that matches literal text.
   */
  visitLiteral(expression: LiteralExpression, depth: number): void;

  /**
   * Visits an expression that binds matched text to a capture name.
   */
  visitNamedCapture(expression: NamedCaptureExpression, depth: number): void;

  /**
   * Visits negative lookahead, which checks that its operand fails.
   */
  visitNotPredicate(expression: NotPredicateExpression, depth: number): void;

  /**
   * Visits a repetition that requires at least one successful match.
   */
  visitOneOrMore(expression: OneOrMoreExpression, depth: number): void;

  /**
   * Visits an expression that permits zero or one occurrence of its operand.
   */
  visitOptional(expression: OptionalExpression, depth: number): void;

  /**
   * Visits an expression backed by a JavaScript regular expression.
   */
  visitRegex(expression: RegexExpression, depth: number): void;

  /**
   * Visits a named rule reference. If the rule resolves, its body is eligible
   * for traversal at the next depth.
   */
  visitRuleReference(expression: RuleReferenceExpression, depth: number): void;

  /**
   * Visits a sequence before the traverser visits its operands in order.
   */
  visitSequence(expression: SequenceExpression, depth: number): void;

  /**
   * Visits a comparison that requires both operands to cover the same span.
   */
  visitSpanEqual(expression: SpanEqualExpression, depth: number): void;

  /**
   * Visits a comparison that rejects the left match when the right operand
   * covers the same span.
   */
  visitSpanNotEqual(expression: SpanNotEqualExpression, depth: number): void;

  /**
   * Visits a repetition that allows zero or more occurrences of its operand.
   */
  visitZeroOrMore(expression: ZeroOrMoreExpression, depth: number): void;
}
