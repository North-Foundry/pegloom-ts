import type { AstNode } from '../ast/AstNode';
import { PrintError } from '../error/PrintError';
import { PrintPolicy } from './PrintPolicy';

/**
 * Renders an edited AST using its original source spans. For a changed
 * container, retains the text between its original child slots and fills
 * those slots with the current children and recorded insertions.
 */
export class SourcePreservingPrinter {
  /**
   * Stores the supplied print policy. Rendering uses original source slices
   * and supplied render text verbatim.
   */
  constructor(private readonly policy = new PrintPolicy()) {}

  /**
   * Renders a subtree. Unchanged original nodes reuse their source text.
   * Inserted nodes use their explicit text or render their children in order.
   *
   * @throws {PrintError} If an inserted leaf has no nonempty render text.
   */
  print(node: AstNode): string {
    if (!node.isModified() && node.isOriginal() && !node.isRemoved())
      return node.originalText();
    if (node.isInserted()) {
      const text = node.text();
      if (text !== '') return text;
      if (node.children().length === 0)
        throw new PrintError(
          `Inserted node "${node.name()}" requires explicit render text.`,
        );
      return node
        .children()
        .map((child) => this.print(child))
        .join('');
    }
    if (node.originalChildren().length === 0) {
      // Key -1 groups insertions into a container with no original children.
      if ((node.insertionsAfter().get(-1)?.length ?? 0) > 0)
        return this.renderContainerWithoutOriginalChildren(node);
      return this.renderLeafMutation(node);
    }
    return this.renderOriginalNodeWithMutations(node);
  }

  /**
   * Uses the node's nonempty render text, falling back to its original text.
   */
  private renderLeafMutation(node: AstNode): string {
    const text = node.text();
    return text !== '' ? text : node.originalText();
  }

  /**
   * Interleaves preserved source segments with slot contents and the
   * insertions recorded around each slot. Empty slots contribute no text.
   */
  private renderOriginalNodeWithMutations(node: AstNode): string {
    const originalChildren = node.originalChildren();
    if (originalChildren.length === 0)
      return this.renderContainerWithoutOriginalChildren(node);
    const segments = this.computeSegments(node, originalChildren);
    let output = segments[0] ?? '';
    output += this.printInsertions(node.insertionsBefore().get(0) ?? []);
    const slotNodes = node.slotNodes();
    for (let index = 0; index < originalChildren.length; index++) {
      const currentChild = slotNodes.get(index) ?? null;
      if (currentChild !== null && !currentChild.isRemoved())
        output += this.print(currentChild);
      output += this.printInsertions(node.insertionsAfter().get(index) ?? []);
      if (index + 1 < segments.length) {
        output += segments[index + 1] ?? '';
        output += this.printInsertions(
          node.insertionsBefore().get(index + 1) ?? [],
        );
      }
    }
    return output;
  }

  /**
   * Prints the live nodes from an insertion list in their recorded order.
   */
  private printInsertions(insertions: AstNode[]): string {
    let output = '';
    for (const child of insertions)
      if (!child.isRemoved()) output += this.print(child);
    return output;
  }

  /**
   * Reads the source before, between, and after the original child spans
   * using their absolute UTF-16 offsets.
   */
  private computeSegments(
    node: AstNode,
    originalChildren: AstNode[],
  ): string[] {
    const segments: string[] = [];
    let cursor = node.startOffset();
    for (const child of originalChildren) {
      segments.push(node.sourceSlice(cursor, child.startOffset()));
      cursor = child.endOffset();
    }
    segments.push(node.sourceSlice(cursor, node.endOffset()));
    return segments;
  }

  /**
   * Places insertions before the last closing brace of an originally empty
   * container. When there is no closing brace, appends them to the source.
   */
  private renderContainerWithoutOriginalChildren(node: AstNode): string {
    const source = node.originalText();
    const insertions = node.insertionsAfter().get(-1) ?? [];
    if (insertions.length === 0) return source;
    const closeBrace = source.lastIndexOf('}');
    if (closeBrace < 0) return source + this.printInsertions(insertions);
    const closeBraceOffset = node.startOffset() + closeBrace;
    return (
      node.sourceSlice(node.startOffset(), closeBraceOffset) +
      this.printInsertions(insertions) +
      node.sourceSlice(closeBraceOffset, node.endOffset())
    );
  }
}
