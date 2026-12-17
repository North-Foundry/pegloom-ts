import type { AstNode } from '../../ast/AstNode';
import { GrammarBuilder } from '../../builder/GrammarBuilder';
import type { ExpressionInterface } from '../../expression/ExpressionInterface';
import type { ParseContext } from '../../parser/ParseContext';
import {
  RequiredSyntax,
  type UnexpectedCharacterMatcher,
} from '../error/RequiredSyntax';
import { SyntaxExpectation } from '../error/SyntaxExpectation';
import { createGrammarSyntaxError } from '../error/grammarSyntaxError';

/**
 * Characters that can begin a Classic PEG token. Other characters are
 * reported as unexpected lexical input.
 */
const tokenStartPunctuation = new Set([
  "'",
  '"',
  '[',
  '/',
  '*',
  '+',
  '?',
  '~',
  '@',
  '<',
  '>',
  '(',
  ')',
  '.',
  '&',
  '!',
  '_',
]);

/**
 * Reports a character that cannot begin a Classic PEG token while a syntax
 * rule is expecting another construct.
 */
const classicPegUnexpectedCharacter: UnexpectedCharacterMatcher = (
  context: ParseContext,
  offset: number,
) => {
  const input = context.input();
  if (offset >= input.length) {
    return null;
  }
  const char = String.fromCodePoint(input.codePointAt(offset)!);
  const startsToken = /[A-Za-z]/.test(char) || tokenStartPunctuation.has(char);
  if (startsToken) {
    return null;
  }
  return `unexpected character "${char}"`;
};

/**
 * Declares the lexical and syntactic rules of a Classic PEG file directly
 * over its source characters. Named productions become AST nodes that the
 * loader translates into the user's grammar.
 */
function buildPegSyntax() {
  const g = new GrammarBuilder();
  const ref = (name: string) => g.ref(name);
  const identifierPattern = g.regex('[A-Za-z_][A-Za-z0-9_]*');
  const doubleQuotedOpen = '"(?:\\\\[\\s\\S]|[^"\\\\])*';
  const doubleQuoted = doubleQuotedOpen + '"';
  const singleQuotedOpen = "'(?:\\\\[\\s\\S]|[^'\\\\])*";
  const singleQuoted = singleQuotedOpen + "'";
  const literalPattern = '(?:' + doubleQuoted + '|' + singleQuoted + ')i?';
  const literalOpenPattern =
    '(?:' + doubleQuotedOpen + '|' + singleQuotedOpen + ')';
  const charClassOpen = '\\[(?:\\\\[\\s\\S]|[^\\]])*';
  const charClassPattern = charClassOpen + '\\]i?';

  /*
   * Classic PEG skips all whitespace and both comment forms between tokens.
   * Trivia is consumed after every token, keeping token spans exact.
   */
  const trivia = g.zeroOrMore(
    g.choice(g.regex('\\s+'), g.regex('//[^\\n]*'), g.regex('#[^\\n]*')),
  );
  const token = (expression: ExpressionInterface) => g.seq(expression, trivia);
  const expect = (expression: ExpressionInterface, message: string) =>
    g.choice(
      expression,
      new RequiredSyntax(message, classicPegUnexpectedCharacter),
    );
  const end = g.seq(trivia, g.eof());

  /*
   * A sequence stops before a choice separator, a closing group, end of
   * input, an annotation for the next declaration, or the start of a rule.
   */
  const sequenceBoundary = g.choice(
    g.and(g.literal('/')),
    g.and(g.literal(')')),
    g.and(g.eof()),
    g.and(g.literal('@')),
    g.and(g.seq(token(ref('Identifier')), token(g.literal('<-')))),
  );
  const declaration = g.choice(ref('LakeDeclaration'), ref('RuleDeclaration'));

  return g
    .rule(
      'Document',
      g.seq(trivia, g.zeroOrMore(g.seq(g.not(end), declaration)), end),
    )
    .rule(
      'LakeDeclaration',
      g.seq(
        token(g.literal('<')),
        token(ref('Identifier')),
        token(g.literal('>')),
        token(g.literal('<-')),
        ref('Choice'),
      ),
    )
    .rule(
      'RuleDeclaration',
      g.seq(
        g.zeroOrMore(ref('Annotation')),
        expect(token(ref('Identifier')), 'expected rule name'),
        expect(token(g.literal('<-')), 'expected "<-" after rule name'),
        ref('Choice'),
      ),
    )
    .rule(
      'Annotation',
      g.seq(
        token(g.literal('@')),
        expect(token(ref('Identifier')), 'expected annotation name after "@"'),
      ),
    )
    .rule('Identifier', identifierPattern)
    .rule(
      'Choice',
      g.seq(
        ref('Sequence'),
        g.zeroOrMore(g.seq(token(g.literal('/')), ref('Sequence'))),
      ),
    )
    .rule(
      'Sequence',
      g.zeroOrMore(g.seq(g.not(sequenceBoundary), ref('Prefix'))),
    )
    .rule('Prefix', g.choice(ref('AndPrefix'), ref('NotPrefix'), ref('Suffix')))
    .rule('AndPrefix', g.seq(token(g.literal('&')), ref('Suffix')))
    .rule('NotPrefix', g.seq(token(g.literal('!')), ref('Suffix')))
    .rule(
      'Suffix',
      g.seq(
        ref('Primary'),
        g.optional(
          g.choice(
            token(ref('Question')),
            token(ref('Star')),
            token(ref('Plus')),
          ),
        ),
      ),
    )
    .rule('Question', g.literal('?'))
    .rule('Star', g.literal('*'))
    .rule('Plus', g.literal('+'))
    .rule(
      'Primary',
      g.choice(
        token(ref('Literal')),
        token(ref('CharClass')),
        token(ref('AnyCharacter')),
        token(ref('Reference')),
        ref('Lake'),
        ref('Group'),
        new RequiredSyntax(
          'expected expression',
          classicPegUnexpectedCharacter,
        ),
      ),
    )
    .rule(
      'Literal',
      g.choice(
        g.regex(literalPattern),
        g.seq(
          g.regex(literalOpenPattern),
          g.and(g.seq(g.literal('\\'), g.eof())),
          new RequiredSyntax('unterminated escape sequence in string literal'),
        ),
        g.seq(
          g.regex(literalOpenPattern),
          new RequiredSyntax('unterminated string literal'),
        ),
      ),
    )
    .rule(
      'CharClass',
      g.choice(
        g.regex(charClassPattern),
        g.seq(
          g.regex(charClassOpen),
          new RequiredSyntax('unterminated character class'),
        ),
      ),
    )
    .rule('AnyCharacter', g.literal('.'))
    .rule('Reference', identifierPattern)
    .rule(
      'Lake',
      g.choice(ref('TildeLake'), ref('UnnamedAngleLake'), ref('NamedLake')),
    )
    .rule('TildeLake', token(g.literal('~')))
    .rule(
      'UnnamedAngleLake',
      g.seq(token(g.literal('<')), token(g.literal('>'))),
    )
    .rule(
      'NamedLake',
      g.seq(
        token(g.literal('<')),
        expect(token(ref('Identifier')), 'expected lake name after "<"'),
        expect(token(g.literal('>')), 'expected ">" after lake name'),
      ),
    )
    .rule(
      'Group',
      g.seq(
        token(g.literal('(')),
        ref('Choice'),
        expect(token(g.literal(')')), 'expected ")" after grouped expression'),
      ),
    )
    .build();
}

const pegSyntax = buildPegSyntax();

/**
 * Runs the shared parser over a Classic PEG source and returns its syntax AST.
 * Syntax failures become positioned GrammarSyntaxError diagnostics.
 */
export function parsePegSyntax(source: string): AstNode {
  try {
    const result = pegSyntax.parse(source);
    const root = result.node();
    if (root !== null) {
      return root;
    }
    const error = result.error();
    const offset = error?.offset() ?? source.length;
    throw createGrammarSyntaxError('PEG', source, offset, 'invalid syntax');
  } catch (error) {
    if (!(error instanceof SyntaxExpectation)) {
      throw error;
    }
    throw createGrammarSyntaxError('PEG', source, error.offset, error.message);
  }
}
