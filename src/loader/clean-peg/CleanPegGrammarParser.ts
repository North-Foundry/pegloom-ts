import { GrammarBuilder } from '../../builder/GrammarBuilder';
import type { ExpressionInterface } from '../../expression/ExpressionInterface';
import type { Grammar } from '../../grammar/Grammar';
import type { AstNode } from '../../ast/AstNode';
import { parseCleanPegSyntax } from './CleanPegSyntax';
import { decodeStringEscapes } from '../stringEscapes';
import { createGrammarSyntaxError } from '../error/grammarSyntaxError';

type Annotations = {
  water: boolean;
  lake: boolean;
  ignoreCase: boolean | null;
};

/**
 * Loads a CleanPeg grammar by parsing its source with the declared CleanPeg
 * syntax, then translating the resulting AST into rules and expressions.
 */
export class CleanPegGrammarParser {
  /**
   * Retains the source for literal values and diagnostics. The syntax AST
   * offsets are UTF-16 indices directly into this source.
   */
  private constructor(
    private readonly source: string,
    private readonly builder: GrammarBuilder,
    private readonly startRule: string | null,
    private readonly skipExpression: ExpressionInterface | null,
  ) {}

  /**
   * Reads a CleanPeg source file and returns the grammar it describes. The
   * optional skip pattern belongs to the resulting grammar's input.
   */
  static parse(
    source: string,
    startRule: string | null = null,
    skipPattern: string | null = '[ \\t\\r\\n]*',
  ): Grammar {
    const builder = new GrammarBuilder();
    const skipExpression =
      skipPattern === null ? null : builder.regex(skipPattern);
    const syntax = parseCleanPegSyntax(source);
    return new CleanPegGrammarParser(
      source,
      builder,
      startRule,
      skipExpression,
    ).parseGrammar(syntax);
  }

  /**
   * Registers declarations in source order. The first ordinary rule supplies
   * the default entry point, while lake declarations register water profiles.
   */
  private parseGrammar(syntax: AstNode): Grammar {
    let firstRule: string | null = null;
    for (const declaration of syntax.children()) {
      const parts = declaration.children();
      const name = parts.at(-2)!;
      const ruleName = this.nodeText(name);
      const annotations =
        declaration.name() === 'LakeDeclaration'
          ? null
          : this.parseAnnotations(parts.slice(0, -2));
      const expression = this.parseExpression(parts.at(-1)!);
      if (annotations === null || annotations.lake) {
        this.builder.lakeRule(ruleName, expression);
      } else {
        this.builder.rule(
          ruleName,
          expression,
          annotations.water,
          annotations.ignoreCase,
        );
        firstRule ??= ruleName;
      }
    }

    if (firstRule === null) {
      throw createGrammarSyntaxError(
        'CleanPeg',
        this.source,
        0,
        'grammar does not contain any rule',
      );
    }
    return this.builder.grammar(this.startRule ?? firstRule).build();
  }

  /**
   * Interprets annotations and rejects unknown or conflicting settings at the
   * offending annotation.
   */
  private parseAnnotations(nodes: readonly AstNode[]): Annotations {
    let water = false;
    let lake = false;
    let waterOffset: number | null = null;
    let lakeOffset: number | null = null;
    let ignoreCase: boolean | null = null;
    for (const node of nodes) {
      const name = node.children()[0]!;
      const annotation = this.nodeText(name);
      const offset = name.startOffset();
      switch (annotation) {
        case 'water':
          water = true;
          waterOffset ??= offset;
          break;
        case 'lake':
          lake = true;
          lakeOffset ??= offset;
          break;
        case 'sensitive':
        case 'insensitive': {
          const setting = annotation === 'insensitive';
          if (ignoreCase !== null && ignoreCase !== setting) {
            this.syntaxAt(
              offset,
              'annotations "@insensitive" and "@sensitive" cannot be combined on the same rule',
            );
          }
          ignoreCase = setting;
          break;
        }
        default:
          this.syntaxAt(offset, `unsupported annotation "@${annotation}"`);
      }
    }
    if (water && lake) {
      this.syntaxAt(
        Math.max(waterOffset!, lakeOffset!),
        'annotations "@water" and "@lake" cannot be combined on the same rule',
      );
    }
    return { water, lake, ignoreCase };
  }

  /**
   * Translates syntax nodes into the user's PEG expressions. The AST supplies
   * operand order and precedence, and the source supplies literal values.
   */
  private parseExpression(node: AstNode): ExpressionInterface {
    switch (node.name()) {
      case 'Choice': {
        const alternatives = node
          .children()
          .map((child) => this.parseExpression(child));
        return alternatives.length === 1
          ? alternatives[0]!
          : this.builder.choice(...alternatives);
      }
      case 'Sequence': {
        const items = node
          .children()
          .map((child) => this.parseExpression(child));
        return items.length === 1 ? items[0]! : this.builder.seq(...items);
      }
      case 'Postfix':
        return this.parsePostfix(node);
      case 'Primary':
      case 'Group':
        return this.parseExpression(node.children()[0]!);
      case 'String': {
        const raw = this.nodeText(node);
        const ignoreCase = raw.endsWith('i') ? true : null;
        const closingQuote = raw.length - (ignoreCase ? 2 : 1);
        const value = decodeStringEscapes(raw.slice(1, closingQuote));
        return this.wrapSkippable(this.builder.literal(value, ignoreCase));
      }
      case 'Regex': {
        const raw = this.nodeText(node);
        const ignoreCase = raw.endsWith('i') ? true : null;
        const closingQuote = raw.length - (ignoreCase ? 2 : 1);
        const pattern = raw.slice(2, closingQuote);
        return this.wrapSkippable(this.builder.regex(pattern, ignoreCase));
      }
      case 'Reference':
        return this.wrapSkippable(this.builder.ref(this.nodeText(node)));
      case 'EndOfInput':
        return this.wrapSkippable(this.builder.eof());
      case 'Lake': {
        const variant = node.children()[0]!;
        if (variant.name() === 'NamedLake') {
          return this.wrapSkippable(
            this.builder.lake(this.nodeText(variant.children()[0]!)),
          );
        }
        return this.wrapSkippable(this.builder.lake());
      }
      case 'Capture': {
        const [name, expression] = node.children();
        return this.wrapSkippable(
          this.builder.capture(
            this.nodeText(name!),
            this.parseExpression(expression!),
          ),
        );
      }
      default:
        throw new Error(`Unexpected CleanPeg expression: ${node.name()}`);
    }
  }

  /**
   * Applies the optional postfix quantifier to the complete primary expression.
   */
  private parsePostfix(node: AstNode): ExpressionInterface {
    const [primary, quantifier] = node.children();
    const expression = this.parseExpression(primary!);
    if (quantifier === undefined) {
      return expression;
    }
    switch (quantifier.name()) {
      case 'Question':
        return this.builder.optional(expression);
      case 'Star':
        return this.builder.zeroOrMore(expression);
      case 'Plus':
        return this.builder.oneOrMore(expression);
      default:
        throw new Error(`Unexpected CleanPeg quantifier: ${quantifier.name()}`);
    }
  }

  /**
   * Prefixes a skippable expression with the configured pattern. Groups and
   * quantifiers inherit the skip behavior of their operands.
   */
  private wrapSkippable(expression: ExpressionInterface): ExpressionInterface {
    return this.skipExpression === null
      ? expression
      : this.builder.seq(this.skipExpression, expression);
  }

  /**
   * Extracts a token's original text from the source using its AST offsets.
   */
  private nodeText(node: AstNode): string {
    return this.source.slice(node.startOffset(), node.endOffset());
  }

  /**
   * Reports a semantic error at a source offset in the grammar.
   */
  private syntaxAt(offset: number, message: string): never {
    throw createGrammarSyntaxError('CleanPeg', this.source, offset, message);
  }
}
