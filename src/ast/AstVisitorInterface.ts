import type { AstNode } from './AstNode';
import type { AstTraversalAction } from './AstTraversalAction';

/**
 * Controls traversal after visiting a node. In addition to explicit actions,
 * `false` stops traversal and `true`, `null`, or `undefined` continues it.
 */
export type AstVisitResult = AstTraversalAction | boolean | null | undefined;

/**
 * Handles all visited AST nodes through a single method.
 */
export interface AstVisitorInterface {
  /**
   * Visits a node at its zero-based depth within the traversal and returns
   * the action to take next.
   */
  visit(node: AstNode, depth: number): AstVisitResult;
}
