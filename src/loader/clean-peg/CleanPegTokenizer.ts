import { GrammarSyntaxError } from '../../error/GrammarSyntaxError';
import { CleanPegToken } from './CleanPegToken';

/**
 * Converts CleanPeg grammar text into tokens for the grammar parser.
 * Tracks one-based lines and columns measured in UTF-16 code units.
 */
export class CleanPegTokenizer {
  private offset = 0;
  private line = 1;
  private column = 1;

  /**
   * Starts scanning at the beginning of the grammar source.
   */
  constructor(private readonly source: string) {}

  /**
   * Reads from the current cursor and appends an end-of-file token.
   * Skips comments and horizontal whitespace while emitting newlines.
   *
   * @throws {GrammarSyntaxError} If the source contains an unexpected
   * character or an unclosed literal.
   */
  tokenize(): CleanPegToken[] {
    const tokens: CleanPegToken[] = [];
    while (this.offset < this.source.length) {
      const char = String.fromCodePoint(this.source.codePointAt(this.offset)!);
      if (char === ' ' || char === '\t' || char === '\r') {
        this.advance();
        continue;
      }
      if (char === '\n') {
        tokens.push(new CleanPegToken('NEWLINE', '\n', this.line, this.column));
        this.advanceLine();
        continue;
      }
      if (char === '#') {
        while (
          this.offset < this.source.length &&
          this.source[this.offset] !== '\n'
        ) {
          this.advance();
        }
        continue;
      }
      const line = this.line;
      const column = this.column;
      const punctuation: Record<string, string> = {
        '=': 'EQUAL',
        '/': 'SLASH',
        '?': 'QUESTION',
        '*': 'STAR',
        '+': 'PLUS',
        '(': 'LPAREN',
        ')': 'RPAREN',
        '~': 'TILDE',
        '<': 'LT',
        '>': 'GT',
        '@': 'AT',
      };
      const punctuationType = punctuation[char];
      if (punctuationType !== undefined) {
        this.advance();
        tokens.push(new CleanPegToken(punctuationType, char, line, column));
        continue;
      }
      if (char === '"') {
        const [lexeme, ignoreCase] = this.readQuoted(char, true);
        tokens.push(
          new CleanPegToken('STRING', lexeme, line, column, ignoreCase),
        );
        continue;
      }
      if (
        char === 'r' &&
        (this.source[this.offset + 1] === '\'' ||
          this.source[this.offset + 1] === '"')
      ) {
        this.advance();
        const [lexeme, ignoreCase] = this.readQuoted(
          this.source[this.offset]!,
          false,
        );
        tokens.push(
          new CleanPegToken('REGEX', lexeme, line, column, ignoreCase),
        );
        continue;
      }
      if (/[A-Za-z_]/.test(char)) {
        tokens.push(
          new CleanPegToken('IDENT', this.readIdentifier(), line, column),
        );
        continue;
      }
      throw new GrammarSyntaxError(
        'CleanPeg',
        line,
        column,
        `unexpected character "${char}"`,
      );
    }
    tokens.push(new CleanPegToken('EOF', '', this.line, this.column));
    return tokens;
  }

  /**
   * Consumes an identifier after its first character has been recognized.
   * Subsequent characters may also be digits.
   */
  private readIdentifier(): string {
    const start = this.offset;
    this.advance();
    while (
      this.offset < this.source.length &&
      /[A-Za-z0-9_]/.test(this.source[this.offset]!)
    ) {
      this.advance();
    }
    return this.source.slice(start, this.offset);
  }

  /**
   * Reads to the matching delimiter and consumes an optional case suffix.
   * Decodes escapes in string literals and preserves them in regex literals.
   */
  private readQuoted(quote: string, decode: boolean): [string, boolean | null] {
    this.advance();
    let value = '';
    while (this.offset < this.source.length) {
      const char = String.fromCodePoint(this.source.codePointAt(this.offset)!);
      if (char === '\\') {
        if (this.offset + 1 >= this.source.length) {
          this.unclosed(decode ? 'string' : 'regex');
        }
        value +=
          char +
          String.fromCodePoint(this.source.codePointAt(this.offset + 1)!);
        this.advance();
        this.advance();
        continue;
      }
      if (char === quote) {
        this.advance();
        return [
          decode ? stripCSlashes(value) : value,
          this.consumeIgnoreCaseSuffix(),
        ];
      }
      if (char === '\n') {
        this.unclosed(decode ? 'string' : 'regex');
      }
      value += char;
      this.advance();
    }
    this.unclosed(decode ? 'string' : 'regex');
  }

  /**
   * Reports an unclosed literal at the current cursor position.
   */
  private unclosed(kind: 'string' | 'regex'): never {
    throw new GrammarSyntaxError(
      'CleanPeg',
      this.line,
      this.column,
      `unclosed ${kind} literal`,
    );
  }

  /**
   * Consumes a trailing i flag. Returns null when the literal inherits the
   * enclosing rule's case sensitivity.
   */
  private consumeIgnoreCaseSuffix(): boolean | null {
    if (this.source[this.offset] === 'i') {
      this.advance();
      return true;
    }
    return null;
  }

  /**
   * Advances past one Unicode code point and counts its UTF-16 code units.
   */
  private advance(): void {
    const width = this.source.codePointAt(this.offset)! > 0xffff ? 2 : 1;
    this.offset += width;
    this.column += width;
  }

  /**
   * Consumes a newline and starts the next line at column one.
   */
  private advanceLine(): void {
    this.offset++;
    this.line++;
    this.column = 1;
  }
}

/**
 * Decodes backslash escapes in CleanPeg string literals, including control
 * characters and hexadecimal and octal escapes.
 */
function stripCSlashes(value: string): string {
  return value.replace(
    /\\(?:([\\"'])|([abfnrtv])|x([\da-fA-F]{1,2})|([0-7]{1,3})|(\r?\n)|(.))/g,
    (
      _match,
      escaped: string | undefined,
      control: string | undefined,
      hex: string | undefined,
      octal: string | undefined,
      newline: string | undefined,
      other: string | undefined,
    ) => {
      if (escaped !== undefined) {
        return escaped;
      }
      if (control !== undefined) {
        return {
          a: '\x07',
          b: '\b',
          f: '\f',
          n: '\n',
          r: '\r',
          t: '\t',
          v: '\x0b',
        }[control]!;
      }
      if (hex !== undefined) {
        return String.fromCharCode(Number.parseInt(hex, 16));
      }
      if (octal !== undefined) {
        return String.fromCharCode(Number.parseInt(octal, 8));
      }
      if (newline !== undefined) {
        return '';
      }
      return other ?? '';
    },
  );
}
