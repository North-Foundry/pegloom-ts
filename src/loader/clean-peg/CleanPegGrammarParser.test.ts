import { describe, expect, it } from 'vitest';
import { GrammarSyntaxError } from '../../error/GrammarSyntaxError';
import { CleanPegGrammarLoader } from './CleanPegGrammarLoader';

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

  it('accepts CRLF, comments and annotation lines while treating EOF as a terminal', () => {
    const grammar = new CleanPegGrammarLoader().fromString(
      '# grammar\r\n@insensitive\r\nStart = Word EOF # end\r\nWord = "abc"\r\nEOF = "x"',
    );

    expect(grammar.startRule()).toBe('Start');
    expect(grammar.parse(' ABC \r\n').isSuccess()).toBe(true);
    expect(grammar.parse('ABCx').isSuccess()).toBe(false);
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
});
