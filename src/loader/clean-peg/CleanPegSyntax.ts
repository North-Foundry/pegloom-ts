import type { AstNode } from '../../ast/AstNode';
import { GrammarBuilder } from '../../builder/GrammarBuilder';
import { GrammarSyntaxError } from '../../error/GrammarSyntaxError';
import { AbstractExpression } from '../../expression/AbstractExpression';
import type { ExpressionInterface } from '../../expression/ExpressionInterface';
import type { ParseContext } from '../../parser/ParseContext';
import type { CleanPegToken } from './CleanPegToken';

/*
 * The parser works on strings. Represent each token with one UTF-16 code
 * unit so a match offset indexes the original token and its source location.
 * The EOF identifier has its own symbol because it cannot start a capture.
 */
const symbols = {
  NEWLINE: '\n',
  IDENT: 'I',
  END: 'E',
  STRING: 'S',
  REGEX: 'R',
  EQUAL: '=',
  SLASH: '/',
  QUESTION: '?',
  STAR: '*',
  PLUS: '+',
  LPAREN: '(',
  RPAREN: ')',
  TILDE: '~',
  LT: '<',
  GT: '>',
  AT: '@',
} as const;

class SyntaxExpectation extends Error {
  constructor(
    readonly offset: number,
    message: string,
  ) {
    super(message);
  }
}

/**
 * Reports missing syntax once the enclosing production has recognized
 * its prefix, such as a group that starts with an opening parenthesis.
 */
class RequiredSyntax extends AbstractExpression {
  constructor(private readonly message: string) {
    super();
  }

  override match(_context: ParseContext, offset: number): never {
    throw new SyntaxExpectation(offset, this.message);
  }

  override describe(): string {
    return this.message;
  }
}

/**
 * Declares the syntax of a CleanPeg file. Named productions become AST nodes
 * that the loader translates into the user's grammar.
 */
function buildCleanPegSyntax() {
  const g = new GrammarBuilder();
  const token = (type: keyof typeof symbols) => g.literal(symbols[type]);
  const ref = (name: string) => g.ref(name);
  const expect = (expression: ExpressionInterface, message: string) =>
    g.choice(expression, new RequiredSyntax(message));
  const lineBreak = token('NEWLINE');
  const newlines = g.zeroOrMore(lineBreak);
  const end = g.eof();
  const lineEnd = g.choice(g.and(lineBreak), end);
  const declaration = g.choice(ref('LakeDeclaration'), ref('RuleDeclaration'));

  return g
    .rule(
      'Document',
      g.seq(
        newlines,
        g.zeroOrMore(g.seq(g.not(end), declaration, newlines)),
        end,
      ),
    )
    .rule(
      'LakeDeclaration',
      g.seq(
        token('LT'),
        ref('Name'),
        token('GT'),
        token('EQUAL'),
        ref('Choice'),
        expect(lineEnd, 'expected end of lake declaration'),
      ),
    )
    .rule(
      'RuleDeclaration',
      g.seq(
        g.zeroOrMore(ref('Annotation')),
        expect(ref('Name'), 'expected rule name'),
        expect(token('EQUAL'), 'expected "=" after rule name'),
        ref('Choice'),
        expect(lineEnd, 'expected end of rule'),
      ),
    )
    .rule(
      'Annotation',
      g.seq(
        token('AT'),
        expect(ref('Name'), 'expected annotation name after "@"'),
        newlines,
      ),
    )
    .rule('Name', g.choice(token('IDENT'), token('END')))
    .rule(
      'Choice',
      g.seq(
        ref('Sequence'),
        g.zeroOrMore(g.seq(token('SLASH'), ref('Sequence'))),
      ),
    )
    .rule(
      'Sequence',
      g.seq(
        expect(ref('Postfix'), 'expected expression'),
        g.zeroOrMore(ref('Postfix')),
      ),
    )
    .rule('Postfix', g.seq(ref('Primary'), g.optional(ref('Quantifier'))))
    .rule(
      'Quantifier',
      g.choice(token('QUESTION'), token('STAR'), token('PLUS')),
    )
    .rule(
      'Primary',
      g.choice(
        ref('String'),
        ref('Regex'),
        ref('EndOfInput'),
        ref('Capture'),
        ref('Reference'),
        ref('Lake'),
        ref('Group'),
      ),
    )
    .rule('String', token('STRING'))
    .rule('Regex', token('REGEX'))
    .rule('EndOfInput', token('END'))
    .rule(
      'Capture',
      g.seq(
        token('IDENT'),
        token('AT'),
        expect(ref('Primary'), 'expected expression'),
      ),
    )
    .rule('Reference', token('IDENT'))
    .rule(
      'Lake',
      g.choice(
        token('TILDE'),
        g.seq(
          token('LT'),
          g.choice(
            token('GT'),
            g.seq(
              expect(ref('Name'), 'expected lake name after "<"'),
              expect(token('GT'), 'expected ">" after lake name'),
            ),
          ),
        ),
      ),
    )
    .rule(
      'Group',
      g.seq(
        token('LPAREN'),
        ref('Choice'),
        expect(token('RPAREN'), 'expected ")" after grouped expression'),
      ),
    )
    .build();
}

const cleanPegSyntax = buildCleanPegSyntax();

/**
 * Runs the shared parser over the token symbols and maps syntax failures
 * back to positions in the original CleanPeg source.
 */
export function parseCleanPegSyntax(tokens: readonly CleanPegToken[]): AstNode {
  const tokenSymbols: Readonly<Record<string, string>> = symbols;
  const input = tokens
    .slice(0, -1)
    .map((token) => {
      const type =
        token.type === 'IDENT' && token.lexeme === 'EOF' ? 'END' : token.type;
      const symbol = tokenSymbols[type];
      if (symbol === undefined) {
        throw new Error(`Unknown CleanPeg token type: ${type}`);
      }
      return symbol;
    })
    .join('');

  try {
    const result = cleanPegSyntax.parse(input);
    const root = result.node();
    if (root !== null) {
      return root;
    }
    const error = result.error()!;
    throw new SyntaxExpectation(error.offset(), error.message());
  } catch (error) {
    if (!(error instanceof SyntaxExpectation)) {
      throw error;
    }
    const token = tokens[error.offset] ?? tokens[tokens.length - 1]!;
    throw new GrammarSyntaxError(
      'CleanPeg',
      token.line,
      token.column,
      error.message,
    );
  }
}
