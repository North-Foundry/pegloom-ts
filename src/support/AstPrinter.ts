import type { AstNode } from '../ast/AstNode';

/**
 * Renders an AST as a readable text tree with branch lines and node labels.
 */
export class AstPrinter {
  /**
   * Prints the root name followed by its visible descendants in tree order.
   */
  static print(node: AstNode): string {
    const lines = [node.name()];
    const children = this.displayChildren(node);
    children.forEach((child, index) =>
      this.appendNodeLines(lines, child, '', index === children.length - 1),
    );
    return lines.join('\n');
  }

  /**
   * Writes a node and its descendants. The prefix carries the vertical lines
   * for ancestor branches, and the last sibling closes its branch.
   */
  private static appendNodeLines(
    lines: string[],
    node: AstNode,
    prefix: string,
    isLast: boolean,
  ): void {
    lines.push(`${prefix}${isLast ? '└── ' : '├── '}${this.label(node)}`);
    const children = this.displayChildren(node);
    const childPrefix = `${prefix}${isLast ? '    ' : '│   '}`;
    children.forEach((child, index) =>
      this.appendNodeLines(
        lines,
        child,
        childPrefix,
        index === children.length - 1,
      ),
    );
  }

  /**
   * Keeps current children with descendants or nonblank text, hiding empty
   * and whitespace-only leaves.
   */
  private static displayChildren(node: AstNode): AstNode[] {
    return node
      .children()
      .filter(
        (child) => child.children().length !== 0 || child.text().trim() !== '',
      );
  }

  /**
   * Uses the node name as its label and adds text for identifiers, strings,
   * and print statements. A print statement prefers its first quoted value.
   */
  private static label(node: AstNode): string {
    const name = node.name();
    const text = node.text().trim();
    if (name === 'Identifier') return `Identifier: ${text}`;
    if (name === 'PrintStatement') {
      const match = /"([^"]*)"/.exec(node.text());
      return match
        ? `PrintStatement: "${match[1]}"`
        : `PrintStatement: ${text}`;
    }
    if (name === 'String') return `String: ${text}`;
    return name;
  }
}
