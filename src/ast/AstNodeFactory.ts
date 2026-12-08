import { AstNode } from './AstNode';

/**
 * Creates detached AST nodes for insertions and replacements. Both offsets
 * are `-1` because these nodes have no span in the original source.
 */
export class AstNodeFactory {
  /**
   * Creates a named node with optional children, render text, and attributes.
   * The printer uses nonempty render text when supplied and can otherwise
   * render the node from its children.
   */
  node(
    name: string,
    children: AstNode[] = [],
    text: string | null = null,
    attributes: Record<string, string> = {},
  ): AstNode {
    return new AstNode(
      name,
      text ?? '',
      -1,
      -1,
      children,
      attributes,
      false,
      text,
    );
  }

  /**
   * Creates a named leaf with the supplied text for printing.
   */
  token(name: string, text: string): AstNode {
    return new AstNode(name, text, -1, -1, [], {}, false, text);
  }
}
