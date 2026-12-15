import type { ExpressionInterface } from '../expression/index';

const expressionIds = new WeakMap<ExpressionInterface, number>();
let nextExpressionId = 1;

/**
 * Returns a stable ID for this expression instance, assigning it on first use.
 * Lake analysis uses these IDs to track visited expressions and identify stop
 * sequences. The weak map allows unused expressions to be garbage-collected.
 */
export function expressionId(expression: ExpressionInterface): number {
  let id = expressionIds.get(expression);
  if (id === undefined) {
    id = nextExpressionId;
    nextExpressionId += 1;
    expressionIds.set(expression, id);
  }

  return id;
}
