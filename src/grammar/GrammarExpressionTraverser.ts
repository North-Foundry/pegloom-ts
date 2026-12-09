import {
  AbstractExpressionVisitor,
  AnyCharacterExpression,
  AndPredicateExpression,
  ChoiceExpression,
  CharClassExpression,
  EndOfInputExpression,
  LakeExpression,
  LiteralExpression,
  NamedCaptureExpression,
  NotPredicateExpression,
  OneOrMoreExpression,
  OptionalExpression,
  RegexExpression,
  RuleReferenceExpression,
  SequenceExpression,
  SpanEqualExpression,
  SpanNotEqualExpression,
  ZeroOrMoreExpression,
} from '../expression/index';
import type {
  ExpressionInterface,
  ExpressionVisitorInterface,
} from '../expression/index';
import type { Grammar } from './Grammar';

/**
 * An expression waiting to be visited at a particular depth.
 */
type Frame = { expression: ExpressionInterface; depth: number };

/**
 * Walks a grammar's reachable expressions in depth-first preorder and
 * forwards each visit to a typed callback. Tracks expression identity so
 * shared operands and recursive references are visited only once.
 */
export class GrammarExpressionTraverser extends AbstractExpressionVisitor {
  /**
   * Creates a traverser that forwards visits to the supplied visitor.
   */
  constructor(private readonly visitor: ExpressionVisitorInterface) {
    super();
  }

  /**
   * Starts at every rule body or at the selected rule. When enabled, lake
   * profiles are additional roots. Each root starts at depth zero, and shared
   * expressions retain the depth at which they are first encountered.
   *
   * @throws {RangeError} If the supplied start rule is unknown.
   */
  traverse(
    grammar: Grammar,
    startRule: string | null = null,
    includeLakeProfiles = true,
  ): void {
    const start = startRule === null ? null : grammar.rule(startRule);
    if (startRule !== null && start === null) {
      throw new RangeError(`Unknown start rule "${startRule}".`);
    }
    const roots = (
      start === null ? Object.values(grammar.rules()) : [start]
    ).map((rule) => rule.expression());
    if (includeLakeProfiles) {
      roots.push(...Object.values(grammar.lakeProfiles()));
    }
    // A reference can lead back to an expression already on the path.
    const seen = new Set<ExpressionInterface>();
    const pending: Frame[] = roots
      .reverse()
      .map((expression) => ({ expression, depth: 0 }));
    while (pending.length > 0) {
      const frame = pending.pop();
      if (frame === undefined || seen.has(frame.expression)) {
        continue;
      }
      const { expression, depth } = frame;
      seen.add(expression);
      this.dispatch(expression, depth);
      const children = this.children(expression, grammar);
      // Push in reverse so the stack visits children in grammar order.
      for (let index = children.length - 1; index >= 0; index--) {
        const child = children[index];
        if (child !== undefined) {
          pending.push({ expression: child, depth: depth + 1 });
        }
      }
    }
  }

  /**
   * Forwards an expression handled by the generic callback to the supplied visitor.
   */
  override visitExpression(
    expression: ExpressionInterface,
    depth: number,
  ): void {
    this.visitor.visitExpression(expression, depth);
  }

  /**
   * Forwards a wildcard to the supplied visitor.
   */
  override visitAnyCharacter(
    expression: AnyCharacterExpression,
    depth: number,
  ): void {
    this.visitor.visitAnyCharacter(expression, depth);
  }

  /**
   * Forwards a positive lookahead predicate to the supplied visitor.
   */
  override visitAndPredicate(
    expression: AndPredicateExpression,
    depth: number,
  ): void {
    this.visitor.visitAndPredicate(expression, depth);
  }

  /**
   * Forwards an ordered choice to the supplied visitor.
   */
  override visitChoice(expression: ChoiceExpression, depth: number): void {
    this.visitor.visitChoice(expression, depth);
  }

  /**
   * Forwards a character class to the supplied visitor.
   */
  override visitCharClass(
    expression: CharClassExpression,
    depth: number,
  ): void {
    this.visitor.visitCharClass(expression, depth);
  }

  /**
   * Forwards an end-of-input assertion to the supplied visitor.
   */
  override visitEndOfInput(
    expression: EndOfInputExpression,
    depth: number,
  ): void {
    this.visitor.visitEndOfInput(expression, depth);
  }

  /**
   * Forwards a lake expression to the supplied visitor.
   */
  override visitLake(expression: LakeExpression, depth: number): void {
    this.visitor.visitLake(expression, depth);
  }

  /**
   * Forwards a literal expression to the supplied visitor.
   */
  override visitLiteral(expression: LiteralExpression, depth: number): void {
    this.visitor.visitLiteral(expression, depth);
  }

  /**
   * Forwards a named capture to the supplied visitor.
   */
  override visitNamedCapture(
    expression: NamedCaptureExpression,
    depth: number,
  ): void {
    this.visitor.visitNamedCapture(expression, depth);
  }

  /**
   * Forwards a negative lookahead predicate to the supplied visitor.
   */
  override visitNotPredicate(
    expression: NotPredicateExpression,
    depth: number,
  ): void {
    this.visitor.visitNotPredicate(expression, depth);
  }

  /**
   * Forwards a one-or-more repetition to the supplied visitor.
   */
  override visitOneOrMore(
    expression: OneOrMoreExpression,
    depth: number,
  ): void {
    this.visitor.visitOneOrMore(expression, depth);
  }

  /**
   * Forwards an optional expression to the supplied visitor.
   */
  override visitOptional(expression: OptionalExpression, depth: number): void {
    this.visitor.visitOptional(expression, depth);
  }

  /**
   * Forwards a regex expression to the supplied visitor.
   */
  override visitRegex(expression: RegexExpression, depth: number): void {
    this.visitor.visitRegex(expression, depth);
  }

  /**
   * Forwards a rule reference to the supplied visitor.
   */
  override visitRuleReference(
    expression: RuleReferenceExpression,
    depth: number,
  ): void {
    this.visitor.visitRuleReference(expression, depth);
  }

  /**
   * Forwards a sequence to the supplied visitor.
   */
  override visitSequence(expression: SequenceExpression, depth: number): void {
    this.visitor.visitSequence(expression, depth);
  }

  /**
   * Forwards an equal-span comparison to the supplied visitor.
   */
  override visitSpanEqual(
    expression: SpanEqualExpression,
    depth: number,
  ): void {
    this.visitor.visitSpanEqual(expression, depth);
  }

  /**
   * Forwards an unequal-span comparison to the supplied visitor.
   */
  override visitSpanNotEqual(
    expression: SpanNotEqualExpression,
    depth: number,
  ): void {
    this.visitor.visitSpanNotEqual(expression, depth);
  }

  /**
   * Forwards a zero-or-more repetition to the supplied visitor.
   */
  override visitZeroOrMore(
    expression: ZeroOrMoreExpression,
    depth: number,
  ): void {
    this.visitor.visitZeroOrMore(expression, depth);
  }

  /**
   * Selects the callback by expression class. Uses the generic handler for
   * expression kinds without a dedicated callback.
   */
  private dispatch(expression: ExpressionInterface, depth: number): void {
    if (expression instanceof AnyCharacterExpression) {
      this.visitAnyCharacter(expression, depth);
    } else if (expression instanceof AndPredicateExpression) {
      this.visitAndPredicate(expression, depth);
    } else if (expression instanceof ChoiceExpression) {
      this.visitChoice(expression, depth);
    } else if (expression instanceof CharClassExpression) {
      this.visitCharClass(expression, depth);
    } else if (expression instanceof EndOfInputExpression) {
      this.visitEndOfInput(expression, depth);
    } else if (expression instanceof LakeExpression) {
      this.visitLake(expression, depth);
    } else if (expression instanceof LiteralExpression) {
      this.visitLiteral(expression, depth);
    } else if (expression instanceof NamedCaptureExpression) {
      this.visitNamedCapture(expression, depth);
    } else if (expression instanceof NotPredicateExpression) {
      this.visitNotPredicate(expression, depth);
    } else if (expression instanceof OneOrMoreExpression) {
      this.visitOneOrMore(expression, depth);
    } else if (expression instanceof OptionalExpression) {
      this.visitOptional(expression, depth);
    } else if (expression instanceof RegexExpression) {
      this.visitRegex(expression, depth);
    } else if (expression instanceof RuleReferenceExpression) {
      this.visitRuleReference(expression, depth);
    } else if (expression instanceof SequenceExpression) {
      this.visitSequence(expression, depth);
    } else if (expression instanceof SpanEqualExpression) {
      this.visitSpanEqual(expression, depth);
    } else if (expression instanceof SpanNotEqualExpression) {
      this.visitSpanNotEqual(expression, depth);
    } else if (expression instanceof ZeroOrMoreExpression) {
      this.visitZeroOrMore(expression, depth);
    } else {
      this.visitExpression(expression, depth);
    }
  }

  /**
   * Returns the expressions to visit next, in grammar order. For a resolved
   * rule reference, returns the referenced rule's body as its child.
   */
  private children(
    expression: ExpressionInterface,
    grammar: Grammar,
  ): readonly ExpressionInterface[] {
    if (expression instanceof SequenceExpression) {
      return expression.expressions();
    }
    if (expression instanceof ChoiceExpression) {
      return expression.alternatives();
    }
    if (
      expression instanceof SpanEqualExpression ||
      expression instanceof SpanNotEqualExpression
    ) {
      return [expression.left(), expression.right()];
    }
    if (
      expression instanceof AndPredicateExpression ||
      expression instanceof NotPredicateExpression ||
      expression instanceof OptionalExpression ||
      expression instanceof ZeroOrMoreExpression ||
      expression instanceof OneOrMoreExpression ||
      expression instanceof NamedCaptureExpression
    ) {
      return [expression.expression()];
    }
    if (expression instanceof RuleReferenceExpression) {
      const rule = grammar.rule(expression.ruleName());
      if (rule !== null) {
        return [rule.expression()];
      }
    }
    return [];
  }
}
