import { AbstractExpression } from './AbstractExpression';
import type { ExpressionInterface } from './ExpressionInterface';
import type { ParseContext } from '../parser/ParseContext';
import type { MatchResult } from '../result/MatchResult';

/**
 * Binds the operand's matched text to a name in the current rule scope.
 * Later captures of that name must match the stored value.
 */
export class NamedCaptureExpression extends AbstractExpression {
  /**
   * Specifies the capture name, operand, and optional case override.
   */
  constructor(
    private readonly captureName: string,
    private readonly operand: ExpressionInterface,
    private readonly ignoreCaseValue: boolean | null = null,
  ) {
    super();
  }

  /**
   * Returns the name used to look up the capture binding.
   */
  name(): string {
    return this.captureName;
  }

  /**
   * Returns the expression whose matched text is captured.
   */
  expression(): ExpressionInterface {
    return this.operand;
  }

  /**
   * Returns the case override shared by the operand and capture comparison.
   * `null` inherits the current parse setting.
   */
  ignoreCase(): boolean | null {
    return this.ignoreCaseValue;
  }

  /**
   * Matches the operand and trims ASCII whitespace and NUL characters from
   * the ends of its matched text. Stores that value if the name is unbound or
   * checks it against the existing binding, folding ASCII case when requested.
   * On a failed match or comparison, restores the previous capture bindings.
   */
  override match(context: ParseContext, offset: number): MatchResult | null {
    const run = (): MatchResult | null => {
      const snapshot = context.snapshotBindings();
      const result = context.matchExpression(this.operand, offset);
      if (result === null) {
        context.restoreBindings(snapshot);
        context.recordFailure(offset, this.describe());
        return null;
      }
      const value = context
        .input()
        .slice(offset, result.endOffset())
        .replace(/^[\x00\x09-\x0d ]+|[\x00\x09-\x0d ]+$/g, '');
      const binding = context.binding(this.captureName);
      if (binding === null) {
        context.setBinding(this.captureName, value);
        return result;
      }
      const ignoreCase = this.ignoreCaseValue ?? context.currentIgnoreCase();
      const equal = ignoreCase
        ? asciiLower(binding) === asciiLower(value)
        : binding === value;
      if (!equal) {
        context.restoreBindings(snapshot);
        context.recordFailure(offset, this.describe());
        return null;
      }
      return result;
    };
    return this.ignoreCaseValue !== null
      ? context.withCaseSensitivity(this.ignoreCaseValue, run)
      : run();
  }

  /**
   * Formats the capture as `name@operand` for diagnostics and traces.
   */
  override describe(): string {
    return `${this.captureName}@${this.operand.describe()}`;
  }

  /**
   * Reports that matching can read and write capture bindings.
   */
  override isStateful(): boolean {
    return true;
  }
}

/**
 * Folds ASCII uppercase letters to lowercase for capture comparisons.
 */
function asciiLower(value: string): string {
  return value.replace(/[A-Z]/g, (character) =>
    String.fromCharCode(character.charCodeAt(0) + 32),
  );
}
