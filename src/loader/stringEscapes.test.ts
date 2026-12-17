import { describe, expect, it } from 'vitest';
import { decodeStringEscapes } from './stringEscapes';

const escaped = (value: string): string => '\\' + value;

describe('decodeStringEscapes', () => {
  it('leaves plain text, empty input and trailing backslashes unchanged', () => {
    expect(decodeStringEscapes('')).toBe('');
    expect(decodeStringEscapes('plain text é 😀')).toBe('plain text é 😀');
    expect(decodeStringEscapes('trailing\\')).toBe('trailing\\');
  });

  it('decodes escaped backslashes and quote characters', () => {
    expect(decodeStringEscapes(escaped('\\'))).toBe('\\');
    expect(decodeStringEscapes(escaped('"'))).toBe('"');
    expect(decodeStringEscapes(escaped("'"))).toBe("'");
  });

  it('decodes every C control escape', () => {
    const cases: ReadonlyArray<readonly [string, string]> = [
      ['a', '\x07'],
      ['b', '\b'],
      ['f', '\f'],
      ['n', '\n'],
      ['r', '\r'],
      ['t', '\t'],
      ['v', '\x0b'],
    ];
    for (const [input, expected] of cases) {
      expect(decodeStringEscapes(escaped(input))).toBe(expected);
    }
  });

  it('decodes one- and two-digit hexadecimal escapes', () => {
    expect(decodeStringEscapes(escaped('x4'))).toBe(String.fromCharCode(0x04));
    expect(decodeStringEscapes(escaped('x0a'))).toBe('\n');
    expect(decodeStringEscapes(escaped('x4f'))).toBe('O');
    expect(decodeStringEscapes(escaped('x4F'))).toBe('O');
    expect(decodeStringEscapes(escaped('x41'))).toBe('A');
    expect(decodeStringEscapes(escaped('x414'))).toBe('A4');
    expect(decodeStringEscapes(escaped('x'))).toBe('x');
    expect(decodeStringEscapes(escaped('xG'))).toBe('xG');
  });

  it('decodes octal escapes, stops after three digits and wraps to one byte', () => {
    expect(decodeStringEscapes(escaped('0'))).toBe('\0');
    expect(decodeStringEscapes(escaped('7'))).toBe('\x07');
    expect(decodeStringEscapes(escaped('12'))).toBe('\n');
    expect(decodeStringEscapes(escaped('101'))).toBe('A');
    expect(decodeStringEscapes(escaped('1018'))).toBe('A8');
    expect(decodeStringEscapes(escaped('377'))).toBe(String.fromCharCode(0xff));
    expect(decodeStringEscapes(escaped('400'))).toBe('\0');
    expect(decodeStringEscapes(escaped('777'))).toBe(String.fromCharCode(0xff));
  });

  it('removes the backslash before unknown escapes and keeps the character', () => {
    expect(decodeStringEscapes(escaped('q'))).toBe('q');
    expect(decodeStringEscapes(escaped('e'))).toBe('e');
    expect(decodeStringEscapes(escaped('u0041'))).toBe('u0041');
    expect(decodeStringEscapes(escaped('?'))).toBe('?');
    expect(decodeStringEscapes(escaped('😀'))).toBe('😀');
  });

  it('removes the backslash but preserves line breaks and Unicode separators', () => {
    expect(decodeStringEscapes(escaped('\n'))).toBe('\n');
    expect(decodeStringEscapes(escaped('\r'))).toBe('\r');
    expect(decodeStringEscapes(escaped('\r\n'))).toBe('\r\n');
    expect(decodeStringEscapes(escaped('\u2028'))).toBe('\u2028');
    expect(decodeStringEscapes(escaped('\u2029'))).toBe('\u2029');
  });

  it('decodes consecutive escapes in one pass', () => {
    expect(
      decodeStringEscapes(
        'a' + escaped('n') + 'b' + escaped('t') + 'c' + escaped('x41'),
      ),
    ).toBe('a\nb\tcA');
    expect(decodeStringEscapes(escaped('\\') + 'n')).toBe('\\n');
    expect(decodeStringEscapes(escaped('\\') + escaped('n'))).toBe('\\\n');
  });
});
