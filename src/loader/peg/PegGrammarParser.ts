import type { AstNode } from '../../ast/AstNode';
import { GrammarBuilder } from '../../builder/GrammarBuilder';
import type { ExpressionInterface } from '../../expression/ExpressionInterface';
import type { Grammar } from '../../grammar/Grammar';
import { parsePegSyntax } from './PegSyntax';
import { decodeStringEscapes } from '../stringEscapes';
import { createGrammarSyntaxError } from '../error/grammarSyntaxError';

type Annotations = {
  water: boolean;
  lake: boolean;
  ignoreCase: boolean | null;
};

/**
 * Loads a Classic PEG grammar by parsing its source with the declared PEG
 * syntax, then translating the resulting AST into rules and expressions.
 */
export class PegGrammarParser {
  /**
   * Retains the source for literal values and diagnostics. The syntax AST
   * offsets are UTF-16 indices directly into this source.
   */
  private constructor(
    private readonly source: string,
    private readonly builder: GrammarBuilder,
  ) {}

  /**
   * Reads a Classic PEG source and returns the grammar it describes.
   */
  static parse(source: string): Grammar {
    const builder = new GrammarBuilder();
    const syntax = parsePegSyntax(source);
    return new PegGrammarParser(source, builder).parseGrammar(syntax);
  }

  /**
   * Registers declarations in source order. The first ordinary rule supplies
   * the default entry point, while lake declarations register water profiles.
   */
  private parseGrammar(syntax: AstNode): Grammar {
    let firstRule: string | null = null;
    for (const declaration of syntax.children()) {
      const children = declaration.children();
      if (declaration.name() === 'LakeDeclaration') {
        const nameNode = children[0]!;
        const expressionNode = children[1]!;
        this.builder.lakeRule(
          this.nodeText(nameNode),
          this.parseExpression(expressionNode),
        );
        continue;
      }
      const annotations = this.parseAnnotations(children.slice(0, -2));
      const nameNode = children.at(-2)!;
      const expressionNode = children.at(-1)!;
      const name = this.nodeText(nameNode);
      const expression = this.parseExpression(expressionNode);
      if (annotations.lake) {
        this.builder.lakeRule(name, expression);
      } else {
        this.builder.rule(
          name,
          expression,
          annotations.water,
          annotations.ignoreCase,
        );
        firstRule ??= name;
      }
    }
    if (firstRule === null) {
      throw createGrammarSyntaxError(
        'PEG',
        this.source,
        0,
        'grammar does not contain any rule',
      );
    }
    this.builder.grammar(firstRule);
    return this.builder.build();
  }

  /**
   * Interprets rule annotations and rejects unsupported or conflicting
   * combinations at the offending annotation.
   */
  private parseAnnotations(nodes: readonly AstNode[]): Annotations {
    let water = false;
    let lake = false;
    let waterOffset: number | null = null;
    let lakeOffset: number | null = null;
    let ignoreCase: boolean | null = null;
    for (const node of nodes) {
      const identifier = node.children()[0]!;
      const annotation = this.nodeText(identifier);
      const offset = identifier.startOffset();
      if (annotation === 'water') {
        water = true;
        waterOffset ??= offset;
      } else if (annotation === 'lake') {
        lake = true;
        lakeOffset ??= offset;
      } else if (annotation === 'insensitive') {
        if (ignoreCase === false) {
          this.syntaxAt(
            offset,
            'annotations "@insensitive" and "@sensitive" cannot be combined on the same rule',
          );
        }
        ignoreCase = true;
      } else if (annotation === 'sensitive') {
        if (ignoreCase === true) {
          this.syntaxAt(
            offset,
            'annotations "@insensitive" and "@sensitive" cannot be combined on the same rule',
          );
        }
        ignoreCase = false;
      } else {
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
   * Translates a Classic PEG syntax node into the corresponding grammar
   * expression, preserving the operator order encoded in the AST.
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
      case 'Prefix':
      case 'Primary':
        return this.parseExpression(node.children()[0]!);
      case 'AndPrefix':
        return this.builder.and(this.parseExpression(node.children()[0]!));
      case 'NotPrefix':
        return this.builder.not(this.parseExpression(node.children()[0]!));
      case 'Suffix': {
        const [primary, quantifier] = node.children();
        const expression = this.parseExpression(primary!);
        if (quantifier === undefined) {
          return expression;
        }
        switch (quantifier.name()) {
          case 'Star':
            return this.builder.zeroOrMore(expression);
          case 'Plus':
            return this.builder.oneOrMore(expression);
          case 'Question':
            return this.builder.optional(expression);
          default:
            throw new Error(`Unexpected PEG quantifier: ${quantifier.name()}`);
        }
      }
      case 'Literal': {
        const raw = this.nodeText(node);
        const ignoreCase = raw.endsWith('i') ? true : null;
        const closingQuote = raw.length - (ignoreCase ? 2 : 1);
        const value = decodeStringEscapes(raw.slice(1, closingQuote));
        return this.builder.literal(value, ignoreCase);
      }
      case 'CharClass': {
        const raw = this.nodeText(node);
        const ignoreCase = raw.endsWith('i') ? true : null;
        const pattern = ignoreCase ? raw.slice(0, -1) : raw;
        return this.builder.charClass(pattern, ignoreCase);
      }
      case 'AnyCharacter':
        return this.builder.any();
      case 'Reference':
        return this.builder.ref(this.nodeText(node));
      case 'Lake':
        return this.parseLake(node);
      case 'Group':
        return this.parseExpression(node.children()[0]!);
      default:
        throw new Error(`Unexpected PEG expression: ${node.name()}`);
    }
  }

  /**
   * Builds an unnamed lake for `~` and `<>`, or a named lake for `<Name>`.
   */
  private parseLake(node: AstNode): ExpressionInterface {
    const variant = node.children()[0]!;
    if (variant.name() === 'NamedLake') {
      const nameNode = variant.children()[0]!;
      return this.builder.lake(this.nodeText(nameNode));
    }
    return this.builder.lake();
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
    throw createGrammarSyntaxError('PEG', this.source, offset, message);
  }
}
