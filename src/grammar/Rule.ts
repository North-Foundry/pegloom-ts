import { AstNode } from '../ast/AstNode';
import type { ExpressionInterface } from '../expression/ExpressionInterface';
import type { ParseContext } from '../parser/ParseContext';
import { MatchResult } from '../result/MatchResult';

/**
 * A named grammar rule that wraps a successful body match in a single AST
 * node. The nodes produced by the body become its children.
 */
export class Rule {
  private readonly stateful: boolean;

  /**
   * Defines the rule's body, its optional water role, and its case override.
   * Records whether the body needs a local scope for capture bindings.
   */
  constructor(
    private readonly ruleName: string,
    private readonly body: ExpressionInterface,
    private readonly water = false,
    private readonly caseOverride: boolean | null = null,
  ) {
    this.stateful = body.isStateful();
  }

  /**
   * Returns the rule name used by grammar references and by its AST node.
   */
  name(): string {
    return this.ruleName;
  }

  /**
   * Returns the expression evaluated when the rule is matched.
   */
  expression(): ExpressionInterface {
    return this.body;
  }

  /**
   * Reports whether this rule is marked as water for lake matching.
   */
  isWater(): boolean {
    return this.water;
  }

  /**
   * Returns the rule's case override. `true` ignores case, `false` matches
   * case-sensitively, and `null` inherits the current parse context's setting.
   */
  ignoreCase(): boolean | null {
    return this.caseOverride;
  }

  /**
   * Reports whether the body needs a fresh scope for capture bindings.
   */
  isStateful(): boolean {
    return this.stateful;
  }

  /**
   * Evaluates the rule at a UTF-16 input offset and returns its match, or
   * `null` on failure. Applies the case override for this evaluation.
   * When tracing is enabled, closes the frame even if evaluation throws.
   */
  match(context: ParseContext, offset: number): MatchResult | null {
    const frame = context.isTracing()
      ? context.traceEnter(
          'rule',
          {
            id: `rule:${this.ruleName}`,
            name: this.ruleName,
            label: this.ruleName,
            description: `rule <${this.ruleName}>`,
          },
          offset,
        )
      : null;
    let result: MatchResult | null = null;
    try {
      result =
        this.caseOverride === null
          ? this.matchBody(context, offset)
          : context.withCaseSensitivity(this.caseOverride, () =>
              this.matchBody(context, offset),
            );
      return result;
    } finally {
      context.traceExit(frame, result !== null, result);
    }
  }

  /**
   * Evaluates the body with a local capture scope when needed and restores
   * the previous scope afterward. On success, builds the rule node from the
   * matched span and child nodes. The parser assigns their parent links
   * after selecting the final tree.
   */
  private matchBody(context: ParseContext, offset: number): MatchResult | null {
    if (this.stateful) context.pushBindingFrame();
    let inner: MatchResult | null;
    try {
      inner = this.body.match(context, offset);
    } finally {
      if (this.stateful) context.popBindingFrame();
    }
    if (inner === null) return null;

    const end = inner.endOffset();
    const lazy = context.options().lazyNodeText();
    const source = context.input();
    // Lazy nodes retain the source and offsets so text can be read on demand.
    const node = new AstNode(
      this.ruleName,
      lazy ? null : source.slice(offset, end),
      offset,
      end,
      inner.nodes(),
      this.water ? { kind: 'water' } : {},
      true,
      null,
      lazy ? source : null,
      true,
    );
    return new MatchResult(offset, end, [node]);
  }
}
