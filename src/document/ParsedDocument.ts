import type { AstNode } from '../ast/AstNode';
import { AstNodeCollection } from '../ast/AstNodeCollection';
import type { AstSelector } from '../ast/AstSelector';
import { AstSelectorParser } from '../ast/AstSelectorParser';
import type { AstSelectorStep } from '../ast/AstSelectorStep';
import type { AstNodeVisitorInterface } from '../ast/AstNodeVisitorInterface';
import type { AstVisitorInterface } from '../ast/AstVisitorInterface';
import type { AstVisitResult } from '../ast/AstVisitorInterface';
import type { ParseResult } from '../result/ParseResult';
import type { Grammar } from '../grammar/Grammar';
import { PrintPolicy } from '../printer/PrintPolicy';
import { SourcePreservingPrinter } from '../printer/SourcePreservingPrinter';

/**
 * Associates an editable AST with the original input and its grammar.
 * Queries and visits operate on the current tree. Printing combines its edits
 * with the original source, and validation parses that printed text again.
 */
export class ParsedDocument {
  private modifiedValue = false;
  private readonly selectors = new Map<string, AstSelector>();

  /**
   * Attaches the root and its descendants to this document so nodes can
   * resolve scoped queries and report edits.
   */
  constructor(
    private readonly grammar: Grammar,
    private readonly sourceValue: string,
    private readonly rootValue: AstNode,
  ) {
    this.rootValue.attachDocument(this);
  }
  /**
   * Returns the root of the current, editable AST.
   */
  root(): AstNode {
    return this.rootValue;
  }

  /**
   * Returns the original input text. Use `print()` to render the current tree.
   */
  source(): string {
    return this.sourceValue;
  }

  /**
   * Reports whether an AST edit has marked the document as modified.
   */
  isModified(): boolean {
    return this.modifiedValue;
  }

  /**
   * Records a modification reported by an attached node.
   */
  markModified(): void {
    this.modifiedValue = true;
  }

  /**
   * Evaluates a selector starting from the supplied scope or the document root.
   * The first step and descendant steps search each scope and its descendants.
   * A later `>` step searches only the immediate children of previous matches.
   *
   * Each step filters candidates by node name and attributes before applying
   * its positional pseudo-selector. Returns a snapshot of the matching nodes.
   * Invalid selector syntax raises an `AstQueryError`.
   */
  query(selector: string, scope: AstNode | null = null): AstNodeCollection {
    const steps = this.compileSelector(selector).steps();
    let current = [scope ?? this.rootValue];
    for (const [index, step] of steps.entries()) {
      if (current.length === 0) break;
      const next: AstNode[] = [];
      const name = step.name();
      const attributes = Object.entries(step.attributes());
      // Scopes can overlap. Visit each node once per step.
      const visited = new Set<AstNode>();
      const childOnly = step.combinator() === 'child' && index > 0;
      for (const scopeNode of current) {
        const pending = childOnly
          ? scopeNode.directChildren().reverse()
          : [scopeNode];
        while (pending.length > 0) {
          const node = pending.pop();
          if (node === undefined || visited.has(node)) continue;
          visited.add(node);
          if (
            node.name() === name &&
            attributes.every(([key, value]) => node.attribute(key) === value)
          )
            next.push(node);
          if (!childOnly) {
            const children = node.directChildren();
            // Push in reverse so the stack visits children in tree order.
            for (
              let childIndex = children.length - 1;
              childIndex >= 0;
              childIndex--
            ) {
              const child = children[childIndex];
              if (child !== undefined) pending.push(child);
            }
          }
        }
      }
      current = this.applyPseudo(next, step);
    }
    return new AstNodeCollection(current, this);
  }

  /**
   * Visits each node before its descendants. When the root is excluded, its
   * immediate children start at depth zero.
   */
  traverseDepthFirst(
    visitor:
      AstVisitorInterface | ((node: AstNode, depth: number) => AstVisitResult),
    includeRoot = true,
  ): void {
    this.rootValue.traverseDepthFirst(visitor, includeRoot);
  }

  /**
   * Visits the tree level by level, beginning at the root or at its children
   * according to `includeRoot`.
   */
  traverseBreadthFirst(
    visitor:
      AstVisitorInterface | ((node: AstNode, depth: number) => AstVisitResult),
    includeRoot = true,
  ): void {
    this.rootValue.traverseBreadthFirst(visitor, includeRoot);
  }

  /**
   * Visits nodes with current children in depth-first order.
   */
  traverseNonterminals(
    visitor:
      AstVisitorInterface | ((node: AstNode, depth: number) => AstVisitResult),
    includeRoot = true,
  ): void {
    this.rootValue.traverseNonterminals(visitor, includeRoot);
  }

  /**
   * Visits nodes with no current children in depth-first order.
   */
  traverseLeaves(
    visitor:
      AstVisitorInterface | ((node: AstNode, depth: number) => AstVisitResult),
    includeRoot = true,
  ): void {
    this.rootValue.traverseLeaves(visitor, includeRoot);
  }

  /**
   * Visits nodes marked as lakes in depth-first order.
   */
  traverseLakeNodes(
    visitor:
      AstVisitorInterface | ((node: AstNode, depth: number) => AstVisitResult),
    includeRoot = true,
  ): void {
    this.rootValue.traverseLakeNodes(visitor, includeRoot);
  }

  /**
   * Traverses from the root in depth-first order and dispatches each node to
   * the visitor method for its kind. The returned action controls traversal.
   */
  accept(visitor: AstNodeVisitorInterface): void {
    this.traverseDepthFirst((node, depth) => node.accept(visitor, depth));
  }

  /**
   * Renders the current tree with the source-preserving printer, passing
   * along the supplied or default policy. Appends any original text beyond
   * the root's end offset.
   */
  print(policy: PrintPolicy | null = null): string {
    const rendered = new SourcePreservingPrinter(
      policy ?? new PrintPolicy(),
    ).print(this.rootValue);
    const parsedEnd = this.rootValue.endOffset();
    return parsedEnd < this.sourceValue.length
      ? rendered + this.sourceValue.slice(parsedEnd)
      : rendered;
  }
  /**
   * Parses the printed text using the document's grammar and the root node's
   * name as the start rule. Returns the result of that new parse.
   */
  validatePrintedSource(): ParseResult {
    return this.grammar.parse(this.print(), this.rootValue.name());
  }

  /**
   * Revalidates the current document by printing and parsing it again.
   */
  validate(): ParseResult {
    return this.validatePrintedSource();
  }

  /**
   * Reuses compiled selectors keyed by their source text. The cache holds up
   * to 128 entries and evicts the earliest inserted entry when full.
   */
  private compileSelector(source: string): AstSelector {
    const cached = this.selectors.get(source);
    if (cached !== undefined) return cached;
    const selector = AstSelectorParser.parse(source);
    if (this.selectors.size >= 128) {
      const first = this.selectors.keys().next();
      if (!first.done) this.selectors.delete(first.value);
    }
    this.selectors.set(source, selector);
    return selector;
  }

  /**
   * Groups matches by their immediate parent before applying `:first`,
   * `:last`, or `:nth-child(n)`. Positions count only nodes that passed this
   * step's name and attribute filters, with `n` starting at one.
   */
  private applyPseudo(nodes: AstNode[], step: AstSelectorStep): AstNode[] {
    const pseudo = step.pseudo();
    if (pseudo === null) return nodes;
    const groups = new Map<AstNode | null, AstNode[]>();
    for (const node of nodes) {
      const parent = node.parent();
      const group = groups.get(parent) ?? [];
      group.push(node);
      groups.set(parent, group);
    }
    const result: AstNode[] = [];
    for (const group of groups.values()) {
      if (pseudo === 'first' && group[0] !== undefined) result.push(group[0]);
      else if (pseudo === 'last' && group.at(-1) !== undefined)
        result.push(group.at(-1)!);
      else if (pseudo === 'nth-child') {
        const item = group[(step.pseudoArgument() ?? 0) - 1];
        if (item !== undefined) result.push(item);
      }
    }
    return result;
  }
}
