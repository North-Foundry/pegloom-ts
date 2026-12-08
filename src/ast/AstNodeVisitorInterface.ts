import type { AstNode } from './AstNode';
import type { AstVisitResult } from './AstVisitorInterface';

/**
 * Provides separate handlers for AST node kinds. Dispatch checks for a lake
 * node before using the presence of children to distinguish other nodes.
 */
export interface AstNodeVisitorInterface {
  /**
   * Provides a shared handler that the specialized methods can call.
   */
  visitNode(node: AstNode, depth: number): AstVisitResult;

  /**
   * Visits a nonterminal node with children.
   */
  visitNonterminal(node: AstNode, depth: number): AstVisitResult;

  /**
   * Visits a leaf node with no children.
   */
  visitLeaf(node: AstNode, depth: number): AstVisitResult;

  /**
   * Visits a node marked as a lake, regardless of its children.
   */
  visitLake(node: AstNode, depth: number): AstVisitResult;
}
