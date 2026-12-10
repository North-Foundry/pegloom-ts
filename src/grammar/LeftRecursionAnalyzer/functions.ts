import {
  AndPredicateExpression,
  ChoiceExpression,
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
} from '../../expression/index';
import type { ExpressionInterface } from '../../expression/index';

/**
 * Checks whether an expression may succeed without consuming input, using
 * the rule names already known to be nullable. For example, lookahead and
 * lake expressions are treated as potentially empty.
 */
export function isNullable(
  expression: ExpressionInterface,
  nullable: ReadonlySet<string>,
): boolean {
  if (expression instanceof RuleReferenceExpression) {
    return nullable.has(expression.ruleName());
  }
  if (expression instanceof LiteralExpression) {
    return expression.literal().length === 0;
  }
  if (expression instanceof RegexExpression) {
    return expression.canMatchEmpty();
  }
  if (expression instanceof SequenceExpression) {
    return expression.expressions().every((part) => isNullable(part, nullable));
  }
  if (expression instanceof ChoiceExpression) {
    return expression.alternatives().some((part) => isNullable(part, nullable));
  }
  if (
    expression instanceof OneOrMoreExpression ||
    expression instanceof NamedCaptureExpression
  ) {
    return isNullable(expression.expression(), nullable);
  }
  if (expression instanceof SpanEqualExpression) {
    return (
      isNullable(expression.left(), nullable) &&
      isNullable(expression.right(), nullable)
    );
  }
  if (expression instanceof SpanNotEqualExpression) {
    return isNullable(expression.left(), nullable);
  }

  return (
    expression instanceof EndOfInputExpression ||
    expression instanceof LakeExpression ||
    expression instanceof ZeroOrMoreExpression ||
    expression instanceof OptionalExpression ||
    expression instanceof AndPredicateExpression ||
    expression instanceof NotPredicateExpression
  );
}

/**
 * Adds rule names that the expression may call at its starting offset to
 * the supplied set. For a sequence, checks the nullable prefix and the first
 * non-nullable term. For a choice, considers every alternative.
 */
export function collectLeftCorners(
  expression: ExpressionInterface,
  nullable: ReadonlySet<string>,
  result: Set<string>,
): void {
  if (expression instanceof RuleReferenceExpression) {
    result.add(expression.ruleName());
  } else if (expression instanceof SequenceExpression) {
    for (const part of expression.expressions()) {
      collectLeftCorners(part, nullable, result);
      if (!isNullable(part, nullable)) {
        break;
      }
    }
  } else if (expression instanceof ChoiceExpression) {
    for (const part of expression.alternatives()) {
      collectLeftCorners(part, nullable, result);
    }
  } else if (
    expression instanceof OneOrMoreExpression ||
    expression instanceof ZeroOrMoreExpression ||
    expression instanceof OptionalExpression ||
    expression instanceof NamedCaptureExpression ||
    expression instanceof AndPredicateExpression ||
    expression instanceof NotPredicateExpression
  ) {
    collectLeftCorners(expression.expression(), nullable, result);
  } else if (
    expression instanceof SpanEqualExpression ||
    expression instanceof SpanNotEqualExpression
  ) {
    collectLeftCorners(expression.left(), nullable, result);
    collectLeftCorners(expression.right(), nullable, result);
  }
}
