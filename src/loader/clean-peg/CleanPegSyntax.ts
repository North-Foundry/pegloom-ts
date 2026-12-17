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
 * Characters that can begin a CleanPeg token other than an identifier or a
 * double-quoted string literal.
 */
const cleanPegTokenPunctuation = new Set([
  '=',
  '/',
  '?',
  '*',
  '+',
  '(',
  ')',
  '~',
  '<',
  '>',
  '@',
]);

/**
 * Reports a character that cannot begin a CleanPeg token while a syntax rule
 * is expecting another construct.
 */
const cleanPegUnexpectedCharacter: UnexpectedCharacterMatcher = (
  context: ParseContext,
  offset: number,
) => {
  const input = context.input();
  if (offset >= input.length) {
    return null;
  }
  const char = String.fromCodePoint(input.codePointAt(offset)!);
  const startsToken =
    /[A-Za-z_]/.test(char) ||
    char === '"' ||
    cleanPegTokenPunctuation.has(char);
  if (char === '\n' || startsToken) {
    return null;
  }
  return `unexpected character "${char}"`;
};

/**
 * Declares the lexical and syntactic rules of a CleanPeg file directly over
 * its source characters. Named productions become AST nodes for the loader.
 */
function buildCleanPegSyntax() {
  const g = new GrammarBuilder();
  const ref = (name: string) => g.ref(name);
  const identifierPattern = g.regex('[A-Za-z_][A-Za-z0-9_]*');
  const doubleQuotedOpen = '"(?:\\\\[\\s\\S]|[^"\\\\\\n])*';
  const doubleQuoted = doubleQuotedOpen + '"';
  const singleQuotedOpen = "'(?:\\\\[\\s\\S]|[^'\\\\\\n])*";
  const singleQuoted = singleQuotedOpen + "'";
  const stringPattern = doubleQuoted + 'i?';
  const regexPattern = 'r(?:' + singleQuoted + '|' + doubleQuoted + ')i?';
  const regexOpenPattern =
    'r(?:' + singleQuotedOpen + '|' + doubleQuotedOpen + ')';

  /*
   * Horizontal whitespace and comments are consumed after every token.
   * Newlines stay explicit because they terminate rules and annotations.
   */
  const trivia = g.zeroOrMore(
    g.choice(g.regex('[ \\t\\r]+'), g.regex('#[^\\n]*')),
  );
  const token = (expression: ExpressionInterface) => g.seq(expression, trivia);
  const expect = (expression: ExpressionInterface, message: string) =>
    g.choice(
      expression,
      new RequiredSyntax(message, cleanPegUnexpectedCharacter),
    );
  const lineBreak = g.seq(g.literal('\n'), trivia);
  const newlines = g.zeroOrMore(lineBreak);
  const end = g.seq(trivia, g.eof());
  const lineEnd = g.choice(g.and(g.literal('\n')), g.and(g.eof()));
  const declaration = g.choice(ref('LakeDeclaration'), ref('RuleDeclaration'));

  return g
    .rule(
      'Document',
      g.seq(
        trivia,
        newlines,
        g.zeroOrMore(g.seq(g.not(end), declaration, newlines)),
        end,
      ),
    )
    .rule(
      'LakeDeclaration',
      g.seq(
        token(g.literal('<')),
        token(ref('Identifier')),
        token(g.literal('>')),
        token(g.literal('=')),
        ref('Choice'),
        expect(lineEnd, 'expected end of lake declaration'),
      ),
    )
    .rule(
      'RuleDeclaration',
      g.seq(
        g.zeroOrMore(ref('Annotation')),
        expect(token(ref('Identifier')), 'expected rule name'),
        expect(token(g.literal('=')), 'expected "=" after rule name'),
        ref('Choice'),
        expect(lineEnd, 'expected end of rule'),
      ),
    )
    .rule(
      'Annotation',
      g.seq(
        token(g.literal('@')),
        expect(token(ref('Identifier')), 'expected annotation name after "@"'),
        newlines,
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
      g.seq(
        expect(ref('Postfix'), 'expected expression'),
        g.zeroOrMore(ref('Postfix')),
      ),
    )
    .rule(
      'Postfix',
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
        token(ref('String')),
        token(ref('Regex')),
        token(ref('EndOfInput')),
        ref('Capture'),
        token(ref('Reference')),
        ref('Lake'),
        ref('Group'),
      ),
    )
    .rule(
      'String',
      g.choice(
        g.regex(stringPattern),
        g.seq(
          g.regex(doubleQuotedOpen),
          new RequiredSyntax('unclosed string literal'),
        ),
      ),
    )
    .rule(
      'Regex',
      g.choice(
        g.regex(regexPattern),
        g.seq(
          g.regex(regexOpenPattern),
          new RequiredSyntax('unclosed regex literal'),
        ),
      ),
    )
    .rule('EndOfInput', g.seq(g.literal('EOF'), g.not(g.regex('[A-Za-z0-9_]'))))
    .rule(
      'Capture',
      g.seq(
        token(ref('Identifier')),
        token(g.literal('@')),
        expect(ref('Primary'), 'expected expression'),
      ),
    )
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

const cleanPegSyntax = buildCleanPegSyntax();

/**
 * Runs the shared parser over the CleanPeg source and returns its syntax AST.
 * Syntax failures become positioned GrammarSyntaxError diagnostics.
 */
export function parseCleanPegSyntax(source: string): AstNode {
  try {
    const result = cleanPegSyntax.parse(source);
    const root = result.node();
    if (root !== null) {
      return root;
    }
    const error = result.error();
    const offset = error?.offset() ?? source.length;
    throw createGrammarSyntaxError(
      'CleanPeg',
      source,
      offset,
      'invalid syntax',
    );
  } catch (error) {
    if (!(error instanceof SyntaxExpectation)) {
      throw error;
    }
    throw createGrammarSyntaxError(
      'CleanPeg',
      source,
      error.offset,
      error.message,
    );
  }
}
