import { GrammarBuilder } from '../../builder/GrammarBuilder';
import type { ExpressionInterface } from '../../expression/ExpressionInterface';
import { GrammarSyntaxError } from '../../error/GrammarSyntaxError';
import type { Grammar } from '../../grammar/Grammar';
import type { CleanPegToken } from './CleanPegToken';
import { CleanPegTokenizer } from './CleanPegTokenizer';
import type { AstNode } from '../../ast/AstNode';
import { parseCleanPegSyntax } from './CleanPegSyntax';

type Annotations = {
  water: boolean;
  lake: boolean;
  ignoreCase: boolean | null;
};

/**
 * Loads a CleanPeg grammar by parsing its tokens with the declared CleanPeg
 * syntax, then translating the resulting AST into rules and expressions.
 */
export class CleanPegGrammarParser {
  /**
   * Retains the original tokens for literal values and source diagnostics.
   * The syntax AST uses token indices as offsets.
   */
  private constructor(
    private readonly tokens: readonly CleanPegToken[],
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
    const tokens = new CleanPegTokenizer(source).tokenize();
    const skipExpression =
      skipPattern === null ? null : builder.regex(skipPattern);
    const syntax = parseCleanPegSyntax(tokens);
    return new CleanPegGrammarParser(
      tokens,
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
      const ruleName = this.tokenAt(name.startOffset()).lexeme;
      const annotations =
        declaration.name() === 'LakeDeclaration'
          ? null
          : this.parseAnnotations(parts.slice(0, -2), name.startOffset());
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
      throw new GrammarSyntaxError(
        'CleanPeg',
        1,
        1,
        'grammar does not contain any rule',
      );
    }
    return this.builder.grammar(this.startRule ?? firstRule).build();
  }

  /**
   * Interprets annotations and reports incompatible settings at the same
   * token positions used when reading them from source.
   */
  private parseAnnotations(
    nodes: readonly AstNode[],
    nextOffset: number,
  ): Annotations {
    let water = false;
    let lake = false;
    let ignoreCase: boolean | null = null;
    for (const node of nodes) {
      const name = node.children()[0]!;
      const annotation = this.tokenAt(name.startOffset()).lexeme;
      switch (annotation) {
        case 'water':
          water = true;
          break;
        case 'lake':
          lake = true;
          break;
        case 'sensitive':
        case 'insensitive': {
          const setting = annotation === 'insensitive';
          if (ignoreCase !== null && ignoreCase !== setting) {
            this.syntaxAt(
              name.endOffset(),
              'annotations "@insensitive" and "@sensitive" cannot be combined on the same rule',
            );
          }
          ignoreCase = setting;
          break;
        }
        default:
          this.syntaxAt(
            name.endOffset(),
            `unsupported annotation "@${annotation}"`,
          );
      }
    }
    if (water && lake) {
      this.syntaxAt(
        nextOffset,
        'annotations "@water" and "@lake" cannot be combined on the same rule',
      );
    }
    return { water, lake, ignoreCase };
  }

  /**
   * Translates syntax nodes into the user's PEG expressions. The AST supplies
   * operand order and precedence, and original tokens supply decoded values.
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
        const token = this.tokenAt(node.startOffset());
        return this.wrapSkippable(
          this.builder.literal(token.lexeme, token.ignoreCase),
        );
      }
      case 'Regex': {
        const token = this.tokenAt(node.startOffset());
        return this.wrapSkippable(
          this.builder.regex(token.lexeme, token.ignoreCase),
        );
      }
      case 'Reference':
        return this.wrapSkippable(
          this.builder.ref(this.tokenAt(node.startOffset()).lexeme),
        );
      case 'EndOfInput':
        return this.wrapSkippable(this.builder.eof());
      case 'Lake': {
        const name = node.children()[0];
        return this.wrapSkippable(
          this.builder.lake(
            name === undefined ? null : this.tokenAt(name.startOffset()).lexeme,
          ),
        );
      }
      case 'Capture': {
        const name = this.tokenAt(node.startOffset()).lexeme;
        return this.wrapSkippable(
          this.builder.capture(name, this.parseExpression(node.children()[0]!)),
        );
      }
      default:
        throw new Error(`Unexpected CleanPeg expression: ${node.name()}`);
    }
  }

  /**
   * Applies the postfix quantifier to the complete primary expression.
   */
  private parsePostfix(node: AstNode): ExpressionInterface {
    const [primary, quantifier] = node.children();
    const expression = this.parseExpression(primary!);
    if (quantifier === undefined) {
      return expression;
    }
    const { type } = this.tokenAt(quantifier.startOffset());
    switch (type) {
      case 'QUESTION':
        return this.builder.optional(expression);
      case 'STAR':
        return this.builder.zeroOrMore(expression);
      case 'PLUS':
        return this.builder.oneOrMore(expression);
      default:
        throw new Error(`Unexpected CleanPeg quantifier: ${type}`);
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
   * Looks up the original token at a syntax-tree offset, including EOF.
   */
  private tokenAt(offset: number): CleanPegToken {
    return this.tokens[offset]!;
  }

  /**
   * Reports a semantic error at the corresponding token in the source.
   */
  private syntaxAt(offset: number, message: string): never {
    const token = this.tokenAt(offset);
    throw new GrammarSyntaxError('CleanPeg', token.line, token.column, message);
  }
}
