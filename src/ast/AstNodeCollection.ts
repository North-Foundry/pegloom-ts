import type { ParsedDocument } from '../document/ParsedDocument';
import type { AstNode } from './AstNode';

/**
 * Holds AST query results in order and supports applying edits to each node.
 */
export class AstNodeCollection {
  /**
   * Creates a collection from the supplied nodes and optional document.
   */
  constructor(
    private readonly nodes: AstNode[],
    private readonly document: ParsedDocument | null = null,
  ) {}

  /**
   * Returns the number of nodes in the collection.
   */
  count(): number {
    return this.nodes.length;
  }

  /**
   * Reports whether the collection contains no nodes.
   */
  isEmpty(): boolean {
    return this.nodes.length === 0;
  }

  /**
   * Returns the first node in query order, or null when the collection is empty.
   */
  first(): AstNode | null {
    return this.nodes[0] ?? null;
  }

  /**
   * Returns the last node in query order, or null when the collection is empty.
   */
  last(): AstNode | null {
    return this.nodes.at(-1) ?? null;
  }

  /**
   * Returns a shallow copy of the list in query order.
   */
  all(): AstNode[] {
    return [...this.nodes];
  }

  /**
   * Calls the callback for each node in order, ignores its return value,
   * and returns the collection for chaining.
   */
  each(callback: (node: AstNode) => unknown): this {
    for (const node of this.nodes) callback(node);
    return this;
  }

  /**
   * Appends a separate clone as the last child of each target. Returns the
   * collection for chaining. If an insertion fails, earlier edits stay applied.
   */
  appendNode(node: AstNode): this {
    for (const target of this.nodes) target.appendNode(node.clone());
    return this;
  }

  /**
   * Prepends a separate clone as the first child of each target. Returns the
   * collection for chaining. If an insertion fails, earlier edits stay applied.
   */
  prependNode(node: AstNode): this {
    for (const target of this.nodes) target.prependNode(node.clone());
    return this;
  }
}
