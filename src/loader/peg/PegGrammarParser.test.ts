import { describe, expect, it } from 'vitest';
import { GrammarSyntaxError } from '../../error/GrammarSyntaxError';
import { PegGrammarLoader } from './PegGrammarLoader';
import { PegGrammarParser } from './PegGrammarParser';

const expectSyntaxError = (source: string, message: string) => {
  const load = () => new PegGrammarLoader().fromString(source);
  expect(load).toThrow(GrammarSyntaxError);
  expect(load).toThrow(message);
};

describe('Classic PEG grammar syntax', () => {
  it('binds sequences and quantifiers more tightly than choice and lookahead', () => {
    const grammar = new PegGrammarLoader().fromString(
      'Start <- ("a" "b"+ / "c" "d"?) !.',
    );

    expect(grammar.parse('abbb').isSuccess()).toBe(true);
    expect(grammar.parse('cd').isSuccess()).toBe(true);
    expect(grammar.parse('c').isSuccess()).toBe(true);
    expect(grammar.parse('ac').isSuccess()).toBe(false);
    expect(grammar.parse('abx').isSuccess()).toBe(false);
    expect(grammar.parse('abbbx').isSuccess()).toBe(false);
  });

  it('keeps rule and annotation boundaries without requiring newlines', () => {
    const grammar = new PegGrammarLoader().fromString(
      'Start <- First "!" First <- "ok" @insensitive Last <- "yes" !.',
    );

    expect(grammar.startRule()).toBe('Start');
    expect(grammar.parse('ok!').isSuccess()).toBe(true);
    expect(grammar.rule('Last')?.ignoreCase()).toBe(true);
    expect(grammar.parse('YES', 'Last').isSuccess()).toBe(true);
    expect(grammar.parse('yes', 'Last').isSuccess()).toBe(true);
  });

  it('parses recursive grammars and water rules referenced by lakes', () => {
    const grammar = PegGrammarParser.parse(
      'Start <- "{" <Body> "}"\n@water\nQuoted <- \'"\' [^"]* \'"\'',
    );
    expect(grammar.startRule()).toBe('Start');
    expect(grammar.parse('{foo "bar" baz}').isSuccess()).toBe(true);

    const recursive = PegGrammarParser.parse(
      'Program <- "block" Spacing Identifier Spacing "{" Spacing Statement* Spacing "}"\nStatement <- !"}" .\nSpacing <- [ \\t\\r\\n]*\nIdentifier <- [a-zA-Z_]+',
    );
    expect(recursive.parse('block main { }').isSuccess()).toBe(true);
  });

  it('inherits and overrides case annotations across rule references', () => {
    const insensitive = PegGrammarParser.parse(
      '@insensitive\nStart <- Prefix\nPrefix <- "abc"',
    );
    expect(insensitive.parse('ABC').isSuccess()).toBe(true);

    const sensitive = PegGrammarParser.parse(
      '@insensitive\nStart <- SensitivePart\n@sensitive\nSensitivePart <- "Ab"',
    );
    expect(sensitive.parse('Ab').isSuccess()).toBe(true);
    expect(sensitive.parse('ab').isSuccess()).toBe(false);

    const terminal = PegGrammarParser.parse('@sensitive\nStart <- "ab"i');
    expect(terminal.parse('AB').isSuccess()).toBe(true);
  });

  it('supports named lake profiles declared with <- and keeps literal whitespace', () => {
    const grammar = new PegGrammarLoader().fromString(
      '<Body> <- [^{}]+ Program <- "{" <Body> "}" !.',
    );

    expect(grammar.startRule()).toBe('Program');
    expect(grammar.lakeProfile('Body')).not.toBeNull();
    expect(grammar.parse('{abc}').isSuccess()).toBe(true);
    expect(grammar.parse('{abc').isSuccess()).toBe(false);

    const spaced = new PegGrammarLoader().fromString('Start <- "a" "b" !.');
    expect(spaced.parse('ab').isSuccess()).toBe(true);
    expect(spaced.parse('a b').isSuccess()).toBe(false);
  });

  it('preserves empty alternatives and the trailing slash behavior', () => {
    const grammar = new PegGrammarLoader().fromString('Start <- "a" /');

    expect(grammar.parse('a').isSuccess()).toBe(true);
    expect(grammar.parse('').isSuccess()).toBe(true);
    expect(grammar.parse('b').isSuccess()).toBe(false);
  });

  it('reads escaped literals, comments and case-insensitive character classes', () => {
    const grammar = new PegGrammarLoader().fromString(
      [
        '// leading comment',
        'Start <- "\\n" \'\\t\' [a\\]b]i !. # trailing',
      ].join('\n'),
    );

    expect(grammar.parse('\n\tA').isSuccess()).toBe(true);
    expect(grammar.parse('\n\t]').isSuccess()).toBe(true);
    expect(grammar.parse('\n\tb').isSuccess()).toBe(true);
    expect(grammar.parse('\n\tc').isSuccess()).toBe(false);

    const numeric = new PegGrammarLoader().fromString(
      'Start <- "\\x41\\101" !.',
    );
    expect(numeric.parse('AA').isSuccess()).toBe(true);
  });

  it('reports positioned diagnostics for missing syntax and annotations', () => {
    expectSyntaxError(
      'Start <- ("a" / "b"',
      'Invalid PEG syntax at line 1, column 20: expected ")" after grouped expression',
    );
    expectSyntaxError(
      'Start <- "a"**',
      'Invalid PEG syntax at line 1, column 14: expected expression',
    );
    expectSyntaxError(
      '@water @lake Start <- "a"',
      'Invalid PEG syntax at line 1, column 9: annotations "@water" and "@lake" cannot be combined on the same rule',
    );
    expectSyntaxError(
      '@unknown Start <- "a"',
      'Invalid PEG syntax at line 1, column 2: unsupported annotation "@unknown"',
    );
    expectSyntaxError(
      '<Body> <- "a"',
      'Invalid PEG syntax at line 1, column 1: grammar does not contain any rule',
    );
  });

  it('reports positioned lexical diagnostics from the declared grammar', () => {
    expectSyntaxError(
      'Start <- "a"\nNext <- %',
      'Invalid PEG syntax at line 2, column 9: unexpected character "%"',
    );
    expectSyntaxError(
      'Start <- "abc',
      'Invalid PEG syntax at line 1, column 14: unterminated string literal',
    );
    expectSyntaxError(
      'Start <- [abc',
      'Invalid PEG syntax at line 1, column 14: unterminated character class',
    );
  });

  it('parses source strings through the loader', () => {
    const grammar = new PegGrammarLoader().fromString('Start <- "ok"');
    expect(grammar.parse('ok').isSuccess()).toBe(true);
  });
});
