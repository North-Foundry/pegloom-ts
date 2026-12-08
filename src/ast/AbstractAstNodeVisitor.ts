import { AstTraversalAction } from './AstTraversalAction';
import type { AstNode } from './AstNode';
import type { AstNodeVisitorInterface } from './AstNodeVisitorInterface';

/**
 * Base visitor that routes every node kind through `visitNode` by default.
 * Subclasses can override the shared method or specialize individual kinds.
 */
export abstract class AbstractAstNodeVisitor implements AstNodeVisitorInterface {
  /**
   * Continues traversal by default.
   */
  visitNode(_node: AstNode, _depth: number) {
    return AstTraversalAction.Continue;
  }

  /**
   * Passes a nonterminal node and its depth to the shared handler.
   */
  visitNonterminal(node: AstNode, depth: number) {
    return this.visitNode(node, depth);
  }

  /**
   * Passes a leaf node and its depth to the shared handler.
   */
  visitLeaf(node: AstNode, depth: number) {
    return this.visitNode(node, depth);
  }

  /**
   * Passes a lake node and its depth to the shared handler.
   */
  visitLake(node: AstNode, depth: number) {
    return this.visitNode(node, depth);
  }
}
