import type { ParsedDocument } from '../document/ParsedDocument';
import { AstMutationError } from '../error/AstMutationError';
import { InsertPosition } from '../mutation/InsertPosition';
import { AstTraversalAction } from './AstTraversalAction';
import type { AstNodeVisitorInterface } from './AstNodeVisitorInterface';
import type {
  AstVisitResult,
  AstVisitorInterface,
} from './AstVisitorInterface';

/**
 * Accepts either a traversal visitor object or a callback with the same contract.
 */
type Visitor =
  AstVisitorInterface | ((node: AstNode, depth: number) => AstVisitResult);

/**
 * An editable AST node anchored to its original source span.
 *
 * The current children form the tree used for queries and visits. On the first
 * structural edit, an original node snapshots its original children and tracks
 * the current contents of each original child position. The printer combines
 * those positions and nearby insertions with the source between them.
 */
export class AstNode {
  /*
   * Current children and original child positions used by the printer.
   */
  private childrenValue: AstNode[];
  private originalChildrenValue: AstNode[] = [];
  private originalStructureMirrorsChildren: boolean;
  private slotNodeValues = new Map<number, AstNode | null>();
  private parentValue: AstNode | null = null;
  private documentValue: ParsedDocument | null = null;
  private attributesValue: Record<string, string>;
  private modifiedValue = false;
  private insertedValue: boolean;
  private removedValue = false;
  private originalTextValue: string | null;
  private renderTextValue: string | null;
  private readonly sourceTextValue: string | null;
  private insertBeforeValues = new Map<number, AstNode[]>();
  private insertAfterValues = new Map<number, AstNode[]>();
  private parentAdoptionDeferred: boolean;

  /**
   * Creates a node with the supplied source span, children, and attributes.
   * Original offsets are zero-based UTF-16 indices with an exclusive end.
   * When text is null, the original text is read from the source on demand.
   * A render text override supplies the text for an edit or a synthetic node.
   *
   * The parser can defer assigning parent links until it selects the final tree.
   */
  constructor(
    private readonly nameValue: string,
    text: string | null,
    private readonly startOffsetValue: number,
    private readonly endOffsetValue: number,
    children: readonly AstNode[] = [],
    attributes: Record<string, string> = {},
    isOriginal = true,
    renderText: string | null = null,
    sourceText: string | null = null,
    deferParentAdoption = false,
  ) {
    this.childrenValue = [...children];
    this.originalStructureMirrorsChildren = isOriginal;
    this.attributesValue = { ...attributes };
    this.originalTextValue = text;
    this.sourceTextValue = sourceText;
    this.renderTextValue = renderText ?? (!isOriginal ? text : null);
    this.insertedValue = !isOriginal;
    this.parentAdoptionDeferred = true;
    if (!deferParentAdoption) this.adoptChildren();
  }

  /**
   * Assigns parent links to the immediate children once. Reused children are
   * copied with deferred adoption so each occurrence can have its own parent.
   */
  adoptChildren(): void {
    if (!this.parentAdoptionDeferred) return;
    const adopted = new Set<AstNode>();
    for (let index = 0; index < this.childrenValue.length; index++) {
      let child = this.childrenValue[index]!;
      if (adopted.has(child) || child.parentValue !== null) {
        child = child.shallowDeferredCopy();
        this.childrenValue[index] = child;
      }
      child.parentValue = this;
      adopted.add(child);
    }
    this.parentAdoptionDeferred = false;
  }

  /**
   * Deep-clones the current child tree. The cloned root is detached and can be
   * inserted elsewhere. The clone carries over original source information and
   * render text while starting with its own mutation state.
   */
  clone(): AstNode {
    const result = new AstNode(
      this.nameValue,
      this.originalTextValue,
      this.startOffsetValue,
      this.endOffsetValue,
      this.childrenValue.map((child) => child.clone()),
      { ...this.attributesValue },
      false,
      this.renderTextValue,
      this.sourceTextValue,
    );
    result.insertedValue = true;
    result.removedValue = false;
    return result;
  }

  /**
   * Returns the node name, typically the grammar rule or capture that created it.
   */
  name(): string {
    return this.nameValue;
  }

  /**
   * Returns the render text override when present, or the original text.
   * The source-preserving printer applies child edits when rendering the tree.
   */
  text(): string {
    return this.renderTextValue ?? this.materializedOriginalText();
  }

  /**
   * Returns the inclusive original start offset in UTF-16 code units.
   * Synthetic nodes created by the factory use minus one for their offsets.
   */
  startOffset(): number {
    return this.startOffsetValue;
  }

  /**
   * Returns the exclusive original end offset in UTF-16 code units.
   */
  endOffset(): number {
    return this.endOffsetValue;
  }

  /**
   * Returns the current, non-removed children in tree order as a new array.
   */
  children(): AstNode[] {
    return this.childrenValue.filter((child) => !child.removedValue);
  }

  /**
   * Returns the current parent or null for a root or a detached node.
   */
  parent(): AstNode | null {
    return this.parentValue;
  }

  /**
   * Reports whether this node is tracked as part of the original source tree.
   */
  isOriginal(): boolean {
    return !this.insertedValue;
  }

  /**
   * Reports whether this node or its subtree has an edit recorded.
   */
  isModified(): boolean {
    return this.modifiedValue;
  }

  /**
   * Reports whether this node is tracked as a synthetic, inserted, or
   * replacement node.
   */
  isInserted(): boolean {
    return this.insertedValue;
  }

  /**
   * Reports whether the node was removed from its parent's current children
   * by a removal or replacement.
   */
  isRemoved(): boolean {
    return this.removedValue;
  }

  /**
   * Returns the associated document, if any. Removal and replacement clear the
   * parent link and preserve the document association of the removed node.
   */
  document(): ParsedDocument | null {
    return this.documentValue;
  }

  /**
   * Finds the first current child with the given name, or returns null.
   */
  firstChild(name: string): AstNode | null {
    return this.children().find((child) => child.name() === name) ?? null;
  }

  /**
   * Finds all current direct children with the given name, in tree order.
   */
  childrenByName(name: string): AstNode[] {
    return this.children().filter((child) => child.name() === name);
  }

  /**
   * Visits each node before its descendants. When included, this node starts
   * at depth zero. Otherwise its immediate children start at depth zero.
   * The visitor can skip descendants or stop the traversal.
   */
  traverseDepthFirst(visitor: Visitor, includeSelf = true): void {
    const visit = this.normalizeVisitor(visitor);
    if (includeSelf) {
      const action = this.normalizeAction(visit(this, 0));
      if (action === AstTraversalAction.Stop) return;
      if (action !== AstTraversalAction.SkipChildren)
        this.traverseDepthFirstChildren(visit, 1);
    } else this.traverseDepthFirstChildren(visit, 0);
  }

  /**
   * Visits the tree level by level. Depth zero starts at this node or at its
   * children according to includeSelf. The visitor can skip descendants or
   * stop the traversal.
   */
  traverseBreadthFirst(visitor: Visitor, includeSelf = true): void {
    const visit = this.normalizeVisitor(visitor);
    const queue: Array<[AstNode, number]> = includeSelf
      ? [[this, 0]]
      : this.children().map((child) => [child, 0]);
    for (let cursor = 0; cursor < queue.length; cursor++) {
      const [node, depth] = queue[cursor]!;
      const action = this.normalizeAction(visit(node, depth));
      if (action === AstTraversalAction.Stop) return;
      if (action !== AstTraversalAction.SkipChildren)
        for (const child of node.children()) queue.push([child, depth + 1]);
    }
  }

  /**
   * Visits only nodes with current children, in depth-first order.
   */
  traverseNonterminals(visitor: Visitor, includeSelf = true): void {
    this.traverseDepthFirst(
      (node, depth) =>
        node.children().length === 0
          ? AstTraversalAction.Continue
          : this.normalizeVisitor(visitor)(node, depth),
      includeSelf,
    );
  }
  /**
   * Visits only nodes without current children, in depth-first order.
   */
  traverseLeaves(visitor: Visitor, includeSelf = true): void {
    this.traverseDepthFirst(
      (node, depth) =>
        node.children().length !== 0
          ? AstTraversalAction.Continue
          : this.normalizeVisitor(visitor)(node, depth),
      includeSelf,
    );
  }
  /**
   * Visits only nodes marked as lakes, in depth-first order.
   */
  traverseLakeNodes(visitor: Visitor, includeSelf = true): void {
    this.traverseDepthFirst(
      (node, depth) =>
        !node.isLake()
          ? AstTraversalAction.Continue
          : this.normalizeVisitor(visitor)(node, depth),
      includeSelf,
    );
  }

  /**
   * Dispatches this node to the visitor and returns its action. Lake nodes use
   * the lake handler. Other nodes use the leaf or nonterminal handler.
   */
  accept(visitor: AstNodeVisitorInterface, depth = 0): AstVisitResult {
    if (this.isLake()) return visitor.visitLake(this, depth);
    if (this.children().length === 0) return visitor.visitLeaf(this, depth);
    return visitor.visitNonterminal(this, depth);
  }

  /**
   * Evaluates a selector through the associated document with this node as
   * the search scope.
   *
   * @throws {AstMutationError} If the node has no associated document.
   */
  query(selector: string) {
    if (this.documentValue === null)
      throw new AstMutationError('Cannot query a detached AST node.');
    return this.documentValue.query(selector, this);
  }

  /**
   * Returns an explicit attribute if one was supplied. The standard names
   * text, type, name, and value also have derived values. Returns null when
   * the attribute is unavailable.
   */
  attribute(name: string): string | null {
    if (Object.hasOwn(this.attributesValue, name))
      return this.attributesValue[name] ?? null;
    switch (name) {
      case 'text':
        return this.text().trim();
      case 'type':
        return this.name();
      case 'name':
        return this.derivedAttribute(['Identifier', 'Name', 'Key']);
      case 'value':
        return this.derivedAttribute([
          'Value',
          'String',
          'Number',
          'Literal',
          'Path',
          'Url',
          'ValueList',
        ]);
      default:
        return null;
    }
  }
  /**
   * Returns a copy of the explicitly stored attributes.
   */
  attributes(): Record<string, string> {
    return { ...this.attributesValue };
  }

  /**
   * Reports whether the node's kind attribute marks it as a lake.
   */
  isLake(): boolean {
    return this.attributesValue.kind === 'lake';
  }
  /**
   * Inserts a detached node as the first child and returns this container.
   *
   * @throws {AstMutationError} If this node cannot contain children or the
   * supplied node cannot be adopted.
   */
  prependNode(node: AstNode): this {
    return this.insertChild(node, InsertPosition.Prepend);
  }

  /**
   * Inserts a detached node as the last child and returns this container.
   *
   * @throws {AstMutationError} If this node cannot contain children or the
   * supplied node cannot be adopted.
   */
  appendNode(node: AstNode): this {
    return this.insertChild(node, InsertPosition.Append);
  }

  /**
   * Inserts a detached sibling immediately before this node and returns this
   * node.
   *
   * @throws {AstMutationError} If there is no parent or valid insertion
   * position, or the sibling cannot be adopted.
   */
  before(node: AstNode): this {
    const parent = this.parentValue;
    if (parent === null)
      throw new AstMutationError('Cannot insert before the root node.');
    parent.insertRelativeToChild(this, node, InsertPosition.Before);
    return this;
  }
  /**
   * Inserts a detached sibling immediately after this node and returns this
   * node.
   *
   * @throws {AstMutationError} If there is no parent or valid insertion
   * position, or the sibling cannot be adopted.
   */
  after(node: AstNode): this {
    const parent = this.parentValue;
    if (parent === null)
      throw new AstMutationError('Cannot insert after the root node.');
    parent.insertRelativeToChild(this, node, InsertPosition.After);
    return this;
  }
  /**
   * Puts a detached replacement in this node's position in its parent's
   * current children and source-preserving layout. Returns this node after
   * marking it as removed and clearing its parent link.
   *
   * @throws {AstMutationError} If there is no parent or valid replacement
   * position, or the replacement cannot be adopted.
   */
  replaceWith(node: AstNode): this {
    const parent = this.parentValue;
    if (parent === null)
      throw new AstMutationError('Cannot replace the root node.');
    parent.replaceChild(this, node);
    return this;
  }
  /**
   * Removes this node from its parent's current children. Its original span
   * remains available to the printer if it occupied an original child slot.
   * Returns this node after marking it as removed and clearing its parent.
   *
   * @throws {AstMutationError} If there is no parent or valid removal position.
   */
  remove(): this {
    const parent = this.parentValue;
    if (parent === null)
      throw new AstMutationError('Cannot remove the root node.');
    parent.removeChild(this);
    return this;
  }

  /**
   * Reports whether this node can accept child insertions. A live node
   * qualifies if it has current or original children, or if its original
   * text contains both braces, as in an empty braced container.
   */
  canContainChildren(): boolean {
    if (this.removedValue) return false;
    if (
      this.childrenValue.length !== 0 ||
      this.currentOriginalChildren().length !== 0
    )
      return true;
    const text = this.materializedOriginalText();
    return text.includes('{') && text.includes('}');
  }

  /**
   * Associates this subtree with a document and sets the parent link of each
   * descendant to its containing node.
   */
  attachDocument(document: ParsedDocument): void {
    this.documentValue = document;
    for (const child of this.childrenValue) {
      child.parentValue = this;
      child.attachDocument(document);
    }
  }
  /**
   * Returns the original text, reading it from the source span on first use
   * if it was not supplied at construction.
   */
  originalText(): string {
    return this.materializedOriginalText();
  }

  /**
   * Reads the source between two absolute UTF-16 offsets with an exclusive
   * end. When only the node's original text is available, offsets are
   * translated relative to the node's original start.
   */
  sourceSlice(startOffset: number, endOffset: number): string {
    const source = this.sourceTextValue ?? this.materializedOriginalText();
    const baseOffset =
      this.sourceTextValue === null ? this.startOffsetValue : 0;
    return source.slice(startOffset - baseOffset, endOffset - baseOffset);
  }
  /**
   * Returns the backing list of children from the original layout. The printer
   * reads their spans to recover text between slots, even after a slot is
   * replaced or cleared.
   */
  originalChildren(): AstNode[] {
    return this.currentOriginalChildren();
  }

  /**
   * Maps each original child index to the node currently occupying that slot.
   * A null entry marks a removed slot.
   */
  slotNodes(): Map<number, AstNode | null> {
    return this.currentSlotNodes();
  }

  /**
   * Returns the insertion lists keyed by the original child slot they precede.
   */
  insertionsBefore(): Map<number, AstNode[]> {
    return this.insertBeforeValues;
  }

  /**
   * Returns the insertion lists keyed by the original child slot they follow.
   * The key minus one holds insertions for a container with no original children.
   */
  insertionsAfter(): Map<number, AstNode[]> {
    return this.insertAfterValues;
  }

  /**
   * Sets the text returned by text() and marks the node and its ancestors
   * as modified.
   */
  setRenderText(text: string): void {
    this.renderTextValue = text;
    this.markModified();
  }
  /**
   * Replaces the explicit attributes with a copy and propagates the
   * modification to ancestors and the associated document.
   */
  setAttributes(attributes: Record<string, string>): void {
    this.attributesValue = { ...attributes };
    this.markModified();
  }
  /**
   * Returns this node and its current descendants in depth-first preorder.
   */
  descendantsAndSelf(): AstNode[] {
    return [
      this,
      ...this.children().flatMap((child) => child.descendantsAndSelf()),
    ];
  }
  /**
   * Returns the current immediate children for child-only queries.
   */
  directChildren(): AstNode[] {
    return this.children();
  }

  /**
   * Prepends or appends a child in the current tree and records the insertion
   * at the corresponding end of the original layout. Containers without
   * original children use the insertion list at key minus one.
   */
  private insertChild(node: AstNode, position: InsertPosition): this {
    if (!this.canContainChildren())
      throw new AstMutationError(
        `Cannot insert children into leaf node "${this.nameValue}".`,
      );
    this.assertCanAdopt(node);
    this.ensureOriginalStructureTracking();
    const originals = this.currentOriginalChildren();
    this.prepareInsertion(node);
    this.childrenValue =
      position === InsertPosition.Prepend
        ? [node, ...this.children()]
        : [...this.children(), node];
    if (originals.length === 0) {
      if (position === InsertPosition.Prepend)
        this.unshiftMap(this.insertAfterValues, -1, node);
      else this.pushMap(this.insertAfterValues, -1, node);
    } else if (position === InsertPosition.Prepend)
      this.unshiftMap(this.insertBeforeValues, 0, node);
    else this.pushMap(this.insertAfterValues, originals.length - 1, node);
    this.markModified();
    return this;
  }

  /**
   * Inserts next to a current child. An inserted target shares its insertion
   * list with the new sibling. A target occupying an original slot anchors
   * the new sibling on the requested side of that slot.
   */
  private insertRelativeToChild(
    target: AstNode,
    node: AstNode,
    position: InsertPosition,
  ): void {
    const index = this.findChildIndex(target);
    this.assertCanAdopt(node);
    const insertionBucket = this.findInsertionBucket(target);
    const slotIndex = this.findSlotIndex(target);
    if (insertionBucket === null && slotIndex === null) {
      throw new AstMutationError(
        'Target node has no source-preserving insertion position.',
      );
    }
    this.ensureOriginalStructureTracking();
    this.prepareInsertion(node);
    this.childrenValue.splice(
      position === InsertPosition.Before ? index : index + 1,
      0,
      node,
    );
    if (insertionBucket !== null) {
      insertionBucket.nodes.splice(
        insertionBucket.index + (position === InsertPosition.After ? 1 : 0),
        0,
        node,
      );
    } else if (slotIndex !== null && position === InsertPosition.Before) {
      this.pushMap(this.insertBeforeValues, slotIndex, node);
    } else if (slotIndex !== null) {
      this.unshiftMap(this.insertAfterValues, slotIndex, node);
    }
    this.markModified();
  }

  /**
   * Replaces the current child and transfers its original slot or insertion
   * position to the replacement. Marks the previous child as removed.
   */
  private replaceChild(target: AstNode, replacement: AstNode): void {
    const index = this.findChildIndex(target);
    this.assertCanAdopt(replacement);
    const slotIndex = this.findSlotIndex(target);
    const insertionBucket = this.findInsertionBucket(target);
    if (slotIndex === null && insertionBucket === null) {
      throw new AstMutationError(
        'Target node has no source-preserving replacement position.',
      );
    }
    this.ensureOriginalStructureTracking();
    this.prepareInsertion(replacement);
    this.childrenValue[index] = replacement;
    if (insertionBucket !== null)
      insertionBucket.nodes[insertionBucket.index] = replacement;
    else if (slotIndex !== null)
      this.slotNodeValues.set(slotIndex, replacement);
    target.removedValue = true;
    target.parentValue = null;
    this.markModified();
  }

  /**
   * Removes the current child from its original slot or insertion list.
   * If it occupied a slot, that slot becomes empty.
   */
  private removeChild(target: AstNode): void {
    const index = this.findChildIndex(target);
    const slotIndex = this.findSlotIndex(target);
    const insertionBucket = this.findInsertionBucket(target);
    if (slotIndex === null && insertionBucket === null) {
      throw new AstMutationError(
        'Target node has no source-preserving removal position.',
      );
    }
    this.ensureOriginalStructureTracking();
    this.childrenValue.splice(index, 1);
    if (insertionBucket !== null)
      insertionBucket.nodes.splice(insertionBucket.index, 1);
    else if (slotIndex !== null) this.slotNodeValues.set(slotIndex, null);
    target.removedValue = true;
    target.parentValue = null;
    this.markModified();
  }

  /**
   * Marks the adopted node as inserted and assigns its parent and document
   * links for the new location.
   */
  private prepareInsertion(node: AstNode): void {
    this.assertCanAdopt(node);
    node.insertedValue = true;
    node.removedValue = false;
    node.parentValue = this;
    if (this.documentValue !== null) node.attachDocument(this.documentValue);
  }
  /**
   * Requires a detached, live node and prevents links to this node or an
   * ancestor from creating a cycle.
   *
   * @throws {AstMutationError} If the node is attached, removed, or cyclic.
   */
  private assertCanAdopt(node: AstNode): void {
    if (node === this)
      throw new AstMutationError('Cannot insert an AST node into itself.');
    if (node.parentValue !== null || node.documentValue !== null) {
      throw new AstMutationError(
        'Cannot insert an AST node that is already attached; clone it first.',
      );
    }
    if (node.removedValue)
      throw new AstMutationError(
        'Cannot insert a removed AST node; clone it first.',
      );
    const ancestry: AstNode[] = [];
    for (
      let cursor: AstNode | null = this.parentValue;
      cursor !== null;
      cursor = cursor.parentValue
    ) {
      ancestry.push(cursor);
    }
    if (ancestry.includes(node))
      throw new AstMutationError(
        'Cannot insert an ancestor into its descendant.',
      );
  }
  /**
   * Finds the target's position in the current child list by object identity.
   *
   * @throws {AstMutationError} If the target is no longer a current child.
   */
  private findChildIndex(target: AstNode): number {
    const index = this.childrenValue.indexOf(target);
    if (index < 0)
      throw new AstMutationError(
        'Target node is not a child of the expected parent.',
      );
    return index;
  }
  /**
   * Finds the target's position in the original child list, if present.
   */
  private findOriginalChildIndex(target: AstNode): number | null {
    const index = this.currentOriginalChildren().indexOf(target);
    return index < 0 ? null : index;
  }
  /**
   * Resolves the original slot for either an original child or its replacement.
   */
  private findSlotIndex(target: AstNode): number | null {
    const originalIndex = this.findOriginalChildIndex(target);
    if (originalIndex !== null) return originalIndex;
    for (const [index, node] of this.currentSlotNodes())
      if (node === target) return index;
    return null;
  }
  /**
   * Locates the target in the before or after insertion lists and returns
   * the backing list and its index for in-place edits.
   */
  private findInsertionBucket(
    target: AstNode,
  ): { nodes: AstNode[]; index: number } | null {
    for (const map of [this.insertBeforeValues, this.insertAfterValues]) {
      for (const nodes of map.values()) {
        const index = nodes.indexOf(target);
        if (index >= 0) return { nodes, index };
      }
    }
    return null;
  }
  /**
   * Marks this node and its document as modified, then propagates the flag
   * up the parent chain until it reaches an already modified ancestor.
   */
  private markModified(): void {
    this.modifiedValue = true;
    this.documentValue?.markModified();
    if (this.parentValue !== null && !this.parentValue.modifiedValue)
      this.parentValue.markModified();
  }
  /**
   * Uses the first matching child by name priority and strips surrounding
   * whitespace and quotes from its text.
   */
  private derivedAttribute(names: string[]): string | null {
    for (const name of names) {
      const child = this.firstChild(name);
      if (child !== null)
        return child.text().replace(/^["' \t\r\n]+|["' \t\r\n]+$/g, '');
    }
    return null;
  }
  /**
   * Converts a visitor object to a callback bound to that object.
   */
  private normalizeVisitor(
    visitor: Visitor,
  ): (node: AstNode, depth: number) => AstVisitResult {
    return typeof visitor === 'function'
      ? visitor
      : visitor.visit.bind(visitor);
  }
  /**
   * Preserves explicit skip and stop actions, maps false to stop, and
   * continues for every other result.
   */
  private normalizeAction(action: AstVisitResult): AstTraversalAction {
    if (
      action === AstTraversalAction.Stop ||
      action === AstTraversalAction.SkipChildren
    )
      return action;
    return action === false
      ? AstTraversalAction.Stop
      : AstTraversalAction.Continue;
  }
  /**
   * Visits current children and their subtrees in order. Returns false to
   * propagate an early stop to the calling level.
   */
  private traverseDepthFirstChildren(
    visitor: (node: AstNode, depth: number) => AstVisitResult,
    depth: number,
  ): boolean {
    for (const child of this.children()) {
      const action = this.normalizeAction(visitor(child, depth));
      if (action === AstTraversalAction.Stop) return false;
      if (
        action !== AstTraversalAction.SkipChildren &&
        !child.traverseDepthFirstChildren(visitor, depth + 1)
      )
        return false;
    }
    return true;
  }
  /**
   * Uses the current child list while it still mirrors the original layout.
   * Once edits begin, uses the snapshot taken before the first change.
   */
  private currentOriginalChildren(): AstNode[] {
    return this.originalStructureMirrorsChildren
      ? this.childrenValue
      : this.originalChildrenValue;
  }
  /**
   * Builds the initial slot mapping on demand or returns the mapping that
   * tracks replacements and removals after the first edit.
   */
  private currentSlotNodes(): Map<number, AstNode | null> {
    if (!this.originalStructureMirrorsChildren) return this.slotNodeValues;
    return new Map(this.childrenValue.map((child, index) => [index, child]));
  }
  /**
   * Snapshots the original layout before the first structural edit and
   * initializes one slot per original child.
   */
  private ensureOriginalStructureTracking(): void {
    if (!this.originalStructureMirrorsChildren) return;
    this.originalChildrenValue = [...this.childrenValue];
    this.slotNodeValues = new Map(
      this.originalChildrenValue.map((child, index) => [index, child]),
    );
    this.originalStructureMirrorsChildren = false;
  }
  /**
   * Returns the cached original text or slices it from the stored source
   * span and caches it on first access.
   */
  private materializedOriginalText(): string {
    if (this.originalTextValue !== null) return this.originalTextValue;
    this.originalTextValue =
      this.sourceTextValue?.slice(this.startOffsetValue, this.endOffsetValue) ??
      '';
    return this.originalTextValue;
  }
  /**
   * Appends a node to an insertion list, creating the list if needed.
   */
  private pushMap(
    map: Map<number, AstNode[]>,
    key: number,
    value: AstNode,
  ): void {
    const list = map.get(key) ?? [];
    list.push(value);
    map.set(key, list);
  }
  /**
   * Prepends a node to an insertion list, creating the list if needed.
   */
  private unshiftMap(
    map: Map<number, AstNode[]>,
    key: number,
    value: AstNode,
  ): void {
    const list = map.get(key) ?? [];
    list.unshift(value);
    map.set(key, list);
  }

  /**
   * Copies this parser node with shared child references and defers assigning
   * their parents. This lets a reused match acquire its own ownership links
   * when the parser adopts the final tree.
   */
  private shallowDeferredCopy(): AstNode {
    return new AstNode(
      this.nameValue,
      this.originalTextValue,
      this.startOffsetValue,
      this.endOffsetValue,
      this.childrenValue,
      this.attributesValue,
      !this.insertedValue,
      this.renderTextValue,
      this.sourceTextValue,
      true,
    );
  }
}
