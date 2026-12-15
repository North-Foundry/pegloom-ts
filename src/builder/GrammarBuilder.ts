import { AndPredicateExpression } from '../expression/AndPredicateExpression';
import { AnyCharacterExpression } from '../expression/AnyCharacterExpression';
import { CharClassExpression } from '../expression/CharClassExpression';
import { ChoiceExpression } from '../expression/ChoiceExpression';
import { EndOfInputExpression } from '../expression/EndOfInputExpression';
import type { ExpressionInterface } from '../expression/ExpressionInterface';
import { LiteralExpression } from '../expression/LiteralExpression';
import { LakeExpression } from '../expression/LakeExpression';
import { NamedCaptureExpression } from '../expression/NamedCaptureExpression';
import { NotPredicateExpression } from '../expression/NotPredicateExpression';
import { OneOrMoreExpression } from '../expression/OneOrMoreExpression';
import { OptionalExpression } from '../expression/OptionalExpression';
import { RegexExpression } from '../expression/RegexExpression';
import { SpanEqualExpression } from '../expression/SpanEqualExpression';
import { SpanNotEqualExpression } from '../expression/SpanNotEqualExpression';
import { RuleReferenceExpression } from '../expression/RuleReferenceExpression';
import { SequenceExpression } from '../expression/SequenceExpression';
import { ZeroOrMoreExpression } from '../expression/ZeroOrMoreExpression';
import { Grammar } from '../grammar/Grammar';
import { Rule } from '../grammar/Rule';

/**
 * Builds a PEG grammar from TypeScript. Expression factories return operands
 * that can be nested in combinators. Registration methods return the same
 * builder so you can chain rule definitions before calling `build()`.
 *
 * Include whitespace explicitly where the grammar should consume it. A
 * `ref()` can refer to a rule declared later in the chain.
 *
 * @example
 * ```ts
 * import { GrammarBuilder } from 'pegloom-ts';
 *
 * const builder = new GrammarBuilder();
 * const grammar = builder
 *   .rule(
 *     'Assignment',
 *     builder.seq(builder.ref('Key'), builder.literal('='), builder.ref('Value')),
 *   )
 *   .rule('Key', builder.regex('[A-Z_]+'))
 *   .rule('Value', builder.regex('[a-z]+'))
 *   .build();
 *
 * console.log(grammar.parse('APP_ENV=local').isSuccess()); // true
 * ```
 */
export class GrammarBuilder {
  private readonly rules: Record<string, Rule> = Object.create(null) as Record<
    string,
    Rule
  >;
  private readonly lakeProfiles: Record<string, ExpressionInterface> =
    Object.create(null) as Record<string, ExpressionInterface>;
  private startRule: string | null = null;

  /**
   * Selects the default entry rule by name. Call this before or after
   * registering the rule.
   */
  grammar(startRule: string): this {
    this.startRule = startRule;
    return this;
  }

  /**
   * Registers a named rule or replaces the definition with the same name.
   * The first registered rule becomes the default entry rule if none has
   * been selected.
   *
   * Set `isWater` to make the rule available to lakes that use the grammar's
   * shared water rules. For case matching, `true` ignores case, `false`
   * enforces case sensitivity, and `null` inherits the enclosing setting.
   */
  rule(
    name: string,
    expression: ExpressionInterface,
    isWater = false,
    ignoreCase: boolean | null = null,
  ): this {
    if (this.startRule === null) {
      this.startRule = name;
    }
    this.rules[name] = new Rule(name, expression, isWater, ignoreCase);
    return this;
  }

  /**
   * Registers or replaces the water expression for a named lake. A lake
   * with this name uses the profile to recognize content in its matched span.
   */
  lakeRule(name: string, expression: ExpressionInterface): this {
    this.lakeProfiles[name] = expression;
    return this;
  }

  /**
   * Creates a reusable grammar from the current rule and lake profile
   * registries. Later registrations on this builder leave the returned
   * grammar's registries intact.
   *
   * @throws {Error} When no start rule name has been selected.
   */
  build(): Grammar {
    if (this.startRule === null) {
      throw new Error('Cannot build a grammar without a start rule.');
    }
    return new Grammar(this.rules, this.startRule, this.lakeProfiles);
  }

  /**
   * Matches the supplied text at the current position. With case ignored,
   * literal matching folds ASCII letters. A null override inherits the
   * current case setting.
   */
  literal(
    literal: string,
    ignoreCase: boolean | null = null,
  ): ExpressionInterface {
    return new LiteralExpression(literal, ignoreCase);
  }

  /**
   * Matches one member of a bracketed character class such as `[A-Z_]`.
   * A null case override inherits the current case setting.
   *
   * @throws {TypeError} When the character class pattern is invalid.
   */
  charClass(
    pattern: string,
    ignoreCase: boolean | null = null,
  ): ExpressionInterface {
    return new CharClassExpression(pattern, ignoreCase);
  }

  /**
   * Matches a JavaScript regex pattern string such as `[a-z]+` starting
   * exactly at the current position. A null case override inherits the
   * current case setting.
   *
   * @throws {TypeError} When the regex pattern is invalid.
   */
  regex(
    pattern: string,
    ignoreCase: boolean | null = null,
  ): ExpressionInterface {
    return new RegexExpression(pattern, ignoreCase);
  }

  /**
   * Matches every operand in order. Each starts where the previous match
   * ended, and a failed operand causes the whole sequence to fail.
   */
  seq(...expressions: ExpressionInterface[]): ExpressionInterface {
    return new SequenceExpression(expressions);
  }

  /**
   * Tries alternatives in order from the same position. The first successful
   * alternative wins, including a match that consumes zero characters.
   */
  choice(...expressions: ExpressionInterface[]): ExpressionInterface {
    return new ChoiceExpression(expressions);
  }

  /**
   * Repeats an operand greedily until it fails or leaves the cursor in place.
   * Accepts zero occurrences, yielding an empty match when none consume input.
   */
  zeroOrMore(expression: ExpressionInterface): ExpressionInterface {
    return new ZeroOrMoreExpression(expression);
  }

  /**
   * Requires a successful first match, which may be empty. Further attempts
   * repeat greedily and stop on failure or when the cursor stops advancing.
   */
  oneOrMore(expression: ExpressionInterface): ExpressionInterface {
    return new OneOrMoreExpression(expression);
  }

  /**
   * Tries an operand once and succeeds with an empty match if it fails.
   */
  optional(expression: ExpressionInterface): ExpressionInterface {
    return new OptionalExpression(expression);
  }

  /**
   * Creates a named rule reference. The parser resolves the name in the
   * grammar when it matches the expression.
   */
  ref(name: string): ExpressionInterface {
    return new RuleReferenceExpression(name);
  }

  /**
   * Binds the operand's matched text to a name in the current rule scope,
   * trimming ASCII whitespace and NUL characters at both ends. Later uses
   * of that name in the same scope must match the bound text. The case
   * override applies to both the operand and the comparison.
   */
  capture(
    name: string,
    expression: ExpressionInterface,
    ignoreCase: boolean | null = null,
  ): ExpressionInterface {
    return new NamedCaptureExpression(name, expression, ignoreCase);
  }

  /**
   * Consumes one Unicode code point at the current position. A code point
   * represented by a surrogate pair advances the UTF-16 offset by two.
   */
  any(): ExpressionInterface {
    return new AnyCharacterExpression();
  }

  /**
   * Matches only at the end of the input and consumes no text.
   */
  eof(): ExpressionInterface {
    return new EndOfInputExpression();
  }

  /**
   * Scans input up to the start of a matching continuation. A name selects
   * a water profile when one is registered. Otherwise the lake uses the
   * grammar's shared water rules. By default a successful match emits a
   * lake AST node. With `capture` set to false, it returns only the span.
   */
  lake(name: string | null = null, capture = true): ExpressionInterface {
    return new LakeExpression(name, capture);
  }

  /**
   * Succeeds if the operand matches at the current position, consuming no
   * input and leaving capture bindings unchanged.
   */
  and(expression: ExpressionInterface): ExpressionInterface {
    return new AndPredicateExpression(expression);
  }

  /**
   * Succeeds if the operand fails at the current position, consuming no
   * input and leaving capture bindings unchanged.
   */
  not(expression: ExpressionInterface): ExpressionInterface {
    return new NotPredicateExpression(expression);
  }

  /**
   * Requires both operands to match from the same position and reach the
   * same end offset. Returns the match produced by the right operand.
   */
  sameSpan(
    left: ExpressionInterface,
    right: ExpressionInterface,
  ): ExpressionInterface {
    return new SpanEqualExpression(left, right);
  }

  /**
   * Keeps the left match when the right operand fails at the same starting
   * position or reaches a different end offset.
   */
  differentSpan(
    left: ExpressionInterface,
    right: ExpressionInterface,
  ): ExpressionInterface {
    return new SpanNotEqualExpression(left, right);
  }

  /**
   * Alias for `oneOrMore()`, requiring at least one successful match.
   */
  one(expression: ExpressionInterface): ExpressionInterface {
    return this.oneOrMore(expression);
  }

  /**
   * Alias for `zeroOrMore()`, allowing zero or more matches.
   */
  many(expression: ExpressionInterface): ExpressionInterface {
    return this.zeroOrMore(expression);
  }

  /**
   * Alias for `optional()`, allowing zero or one match.
   */
  maybe(expression: ExpressionInterface): ExpressionInterface {
    return this.optional(expression);
  }

  /**
   * Alias for `choice()`, returning the first matching alternative.
   */
  or(...expressions: ExpressionInterface[]): ExpressionInterface {
    return this.choice(...expressions);
  }
}
