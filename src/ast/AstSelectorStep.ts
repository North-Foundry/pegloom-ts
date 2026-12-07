/**
 * Describes one step of an AST query, such as `> Value[text="café"]`.
 * Each step gives the node name, its relationship to the previous matches,
 * and any attribute or positional filters.
 */
export class AstSelectorStep {
  /**
   * Creates a step with optional attribute filters and a positional
   * pseudo-selector. Supply a numeric argument for `:nth-child(n)`.
   */
  constructor(
    private readonly nameValue: string,
    private readonly combinatorValue: string,
    private readonly attributesValue: Record<string, string> = {},
    private readonly pseudoValue: string | null = null,
    private readonly pseudoArgumentValue: number | null = null,
  ) {}

  /**
   * Returns the AST node name to match, such as `Value`.
   */
  name(): string {
    return this.nameValue;
  }

  /**
   * Returns the relationship to the previous matches.
   * `child` selects immediate children and `descendant` searches the subtree.
   */
  combinator(): string {
    return this.combinatorValue;
  }

  /**
   * Returns a copy of the attribute equality filters.
   * Each key is an attribute name and its value is the required text.
   */
  attributes(): Record<string, string> {
    return { ...this.attributesValue };
  }

  /**
   * Returns the positional filter name, `first`, `last`, or `nth-child`.
   * A step without a positional filter returns `null`.
   */
  pseudo(): string | null {
    return this.pseudoValue;
  }

  /**
   * Returns the one-based index used by `:nth-child(n)` to select among
   * candidates that match the node name and attributes.
   * A step without a numeric argument returns `null`.
   */
  pseudoArgument(): number | null {
    return this.pseudoArgumentValue;
  }
}
