import { describe, expect, it } from 'vitest';
import { GrammarSyntaxError } from '../../error/GrammarSyntaxError';
import { CleanPegGrammarLoader } from './CleanPegGrammarLoader';
import { CleanPegGrammarParser } from './CleanPegGrammarParser';

describe('CleanPeg grammar syntax', () => {
  it('binds sequences and postfix operators more tightly than choice', () => {
    const grammar = new CleanPegGrammarLoader(null).fromString(
      'Start = ("a" "b"+ / "c" "d"?) EOF',
    );

    expect(grammar.parse('abbb').matchedText()).toBe('abbb');
    expect(grammar.parse('cd').matchedText()).toBe('cd');
    expect(grammar.parse('c').isSuccess()).toBe(true);
    expect(grammar.parse('ac').isSuccess()).toBe(false);
    expect(grammar.parse('abx').isSuccess()).toBe(false);
  });

  it('parses references with an explicit start rule and configured skip pattern', () => {
    const grammar = CleanPegGrammarParser.parse(
      'start = ("a" / "b") "c" EOF\n',
      'start',
    );
    expect(grammar.startRule()).toBe('start');
    expect(grammar.parse('ac').isSuccess()).toBe(true);
    expect(grammar.parse('bc').isSuccess()).toBe(true);
    expect(grammar.parse('cc').isSuccess()).toBe(false);

    const repeated = new CleanPegGrammarLoader(null).fromString(
      'start = "a"? "b"* "c"+ EOF',
      'start',
    );
    expect(repeated.parse('abbbcc').isSuccess()).toBe(true);
    expect(repeated.parse('abbb').isSuccess()).toBe(false);
  });

  it('supports water rules and named lake profiles', () => {
    const waterSource =
      'Start = "{" <Body> "}"\n@water\nQuoted = "\\\"" r\'[^"]*\' "\\\""';
    const waterGrammar = CleanPegGrammarParser.parse(
      waterSource,
      'Start',
      null,
    );
    expect(waterGrammar.parse('{foo "bar" baz}').isSuccess()).toBe(true);

    const profileSource =
      '<BodyWater> = r\'[^{}]+\'\nProgram = "{" <BodyWater> "}"\n@water\nWhitespace = r\'[ \\t\\r\\n]+\'\n';
    const profileGrammar = CleanPegGrammarParser.parse(
      profileSource,
      'Program',
      null,
    );
    expect(profileGrammar.lakeProfile('BodyWater')).not.toBeNull();
    expect(profileGrammar.parse('{foo bar}').isSuccess()).toBe(true);
  });

  it('keeps nested captures inside a quantified group and exposes rule nodes', () => {
    const grammar = new CleanPegGrammarLoader(null).fromString(
      'Start = (outer@inner@Word ":" outer@inner@Word ";")+ EOF\nWord = r"[a-z]+"',
    );
    const result = grammar.parse('abc:abc;abc:abc;');

    expect(result.isSuccess()).toBe(true);
    expect(result.matchedText()).toBe('abc:abc;abc:abc;');
    expect(result.node()?.name()).toBe('Start');
    expect(
      result
        .node()
        ?.children()
        .map((node) => [node.name(), node.text()]),
    ).toEqual([
      ['Word', 'abc'],
      ['Word', 'abc'],
      ['Word', 'abc'],
      ['Word', 'abc'],
    ]);
    expect(grammar.parse('abc:abd;').isSuccess()).toBe(false);
  });

  it('supports simple repeated named captures', () => {
    const capture = CleanPegGrammarParser.parse(
      'Start = value@"a" value@"a" EOF\n',
      'Start',
      null,
    );
    expect(capture.parse('aa').isSuccess()).toBe(true);
  });

  it('accepts CRLF, comments and annotation lines while treating EOF as a terminal', () => {
    const grammar = new CleanPegGrammarLoader().fromString(
      '# grammar\r\n@insensitive\r\nStart = Word EOF # end\r\nWord = "abc"\r\nEOF = "x"',
    );

    expect(grammar.startRule()).toBe('Start');
    expect(grammar.parse(' ABC \r\n').isSuccess()).toBe(true);
    expect(grammar.parse('ABCx').isSuccess()).toBe(false);
  });

  it('inherits and overrides case annotations across rule references', () => {
    const insensitive = CleanPegGrammarParser.parse(
      '@insensitive\nStart = Prefix\nPrefix = "abc"\n',
      'Start',
      null,
    );
    expect(insensitive.parse('ABC').isSuccess()).toBe(true);

    const sensitive = CleanPegGrammarParser.parse(
      '@insensitive\nStart = SensitivePart\n@sensitive\nSensitivePart = "Ab"\n',
      'Start',
      null,
    );
    expect(sensitive.parse('Ab').isSuccess()).toBe(true);
    expect(sensitive.parse('ab').isSuccess()).toBe(false);

    const terminal = CleanPegGrammarParser.parse(
      '@sensitive\nStart = "ab"i\n',
      'Start',
      null,
    );
    expect(terminal.parse('AB').isSuccess()).toBe(true);
  });

  it('reports the position of a missing closing group', () => {
    const load = () =>
      new CleanPegGrammarLoader().fromString('# grammar\nStart = ("a" / "b"\n');

    expect(load).toThrow(GrammarSyntaxError);
    expect(load).toThrow(
      'Invalid CleanPeg syntax at line 2, column 19: expected ")" after grouped expression',
    );
  });

  it('reads escaped strings, raw regex patterns, comments and case suffixes', () => {
    const grammar = new CleanPegGrammarLoader().fromString(
      [
        '# header',
        'Start = Quoted RegexDigits CaseSuffix EOF # trailing',
        'Quoted = "\\"ok\\""',
        "RegexDigits = r'\\d+'",
        '@sensitive',
        'CaseSuffix = "ab"i',
      ].join('\n'),
    );

    expect(grammar.parse('"ok" 123 AB').isSuccess()).toBe(true);
    expect(grammar.parse('"ok" 123 ab').isSuccess()).toBe(true);
    expect(grammar.parse('"ok" abc AB').isSuccess()).toBe(false);

    const numeric = new CleanPegGrammarLoader().fromString(
      'Start = "\\x41\\101" EOF',
    );
    expect(numeric.parse('AA').isSuccess()).toBe(true);
  });

  it('counts UTF-16 columns and reports unclosed literals', () => {
    const unclosedGroup = () =>
      new CleanPegGrammarLoader().fromString('Start = ("😀" / "a"\n');
    expect(unclosedGroup).toThrow(GrammarSyntaxError);
    expect(unclosedGroup).toThrow(
      'Invalid CleanPeg syntax at line 1, column 20: expected ")" after grouped expression',
    );
    expect(() =>
      new CleanPegGrammarLoader().fromString('Start = "abc'),
    ).toThrow(
      'Invalid CleanPeg syntax at line 1, column 13: unclosed string literal',
    );
    expect(() =>
      new CleanPegGrammarLoader().fromString("Start = r'abc"),
    ).toThrow(
      'Invalid CleanPeg syntax at line 1, column 14: unclosed regex literal',
    );
  });

  it('parses source strings through the loader', () => {
    const grammar = new CleanPegGrammarLoader().fromString(
      'Start = "ok" EOF\n',
    );
    expect(grammar.parse('ok').isSuccess()).toBe(true);
  });
});
