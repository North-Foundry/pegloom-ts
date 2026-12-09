import type { ExpressionVisitorInterface } from './ExpressionVisitorInterface';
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
 * Provides default callbacks for expression visitors. Each typed callback
 * forwards the expression and its depth to `visitExpression()`. Subclasses
 * can override that shared method or specialize individual callbacks.
 */
export abstract class AbstractExpressionVisitor implements ExpressionVisitorInterface {
  /**
   * Provides a shared hook for visited expressions. It does nothing by default.
   */
  visitExpression(_expression: ExpressionInterface, _depth: number): void {}

  /**
   * Forwards a wildcard to the shared handler.
   */
  visitAnyCharacter(expression: AnyCharacterExpression, depth: number): void {
    this.visitExpression(expression, depth);
  }

  /**
   * Forwards a positive lookahead predicate to the shared handler.
   */
  visitAndPredicate(expression: AndPredicateExpression, depth: number): void {
    this.visitExpression(expression, depth);
  }

  /**
   * Forwards an ordered choice to the shared handler.
   */
  visitChoice(expression: ChoiceExpression, depth: number): void {
    this.visitExpression(expression, depth);
  }

  /**
   * Forwards a character class to the shared handler.
   */
  visitCharClass(expression: CharClassExpression, depth: number): void {
    this.visitExpression(expression, depth);
  }

  /**
   * Forwards an end-of-input assertion to the shared handler.
   */
  visitEndOfInput(expression: EndOfInputExpression, depth: number): void {
    this.visitExpression(expression, depth);
  }

  /**
   * Forwards a lake expression to the shared handler.
   */
  visitLake(expression: LakeExpression, depth: number): void {
    this.visitExpression(expression, depth);
  }

  /**
   * Forwards a literal expression to the shared handler.
   */
  visitLiteral(expression: LiteralExpression, depth: number): void {
    this.visitExpression(expression, depth);
  }

  /**
   * Forwards a named capture to the shared handler.
   */
  visitNamedCapture(expression: NamedCaptureExpression, depth: number): void {
    this.visitExpression(expression, depth);
  }

  /**
   * Forwards a negative lookahead predicate to the shared handler.
   */
  visitNotPredicate(expression: NotPredicateExpression, depth: number): void {
    this.visitExpression(expression, depth);
  }

  /**
   * Forwards a one-or-more repetition to the shared handler.
   */
  visitOneOrMore(expression: OneOrMoreExpression, depth: number): void {
    this.visitExpression(expression, depth);
  }

  /**
   * Forwards an optional expression to the shared handler.
   */
  visitOptional(expression: OptionalExpression, depth: number): void {
    this.visitExpression(expression, depth);
  }

  /**
   * Forwards a regex expression to the shared handler.
   */
  visitRegex(expression: RegexExpression, depth: number): void {
    this.visitExpression(expression, depth);
  }

  /**
   * Forwards a rule reference to the shared handler.
   */
  visitRuleReference(expression: RuleReferenceExpression, depth: number): void {
    this.visitExpression(expression, depth);
  }

  /**
   * Forwards a sequence to the shared handler.
   */
  visitSequence(expression: SequenceExpression, depth: number): void {
    this.visitExpression(expression, depth);
  }

  /**
   * Forwards an equal-span comparison to the shared handler.
   */
  visitSpanEqual(expression: SpanEqualExpression, depth: number): void {
    this.visitExpression(expression, depth);
  }

  /**
   * Forwards an unequal-span comparison to the shared handler.
   */
  visitSpanNotEqual(expression: SpanNotEqualExpression, depth: number): void {
    this.visitExpression(expression, depth);
  }

  /**
   * Forwards a zero-or-more repetition to the shared handler.
   */
  visitZeroOrMore(expression: ZeroOrMoreExpression, depth: number): void {
    this.visitExpression(expression, depth);
  }
}
