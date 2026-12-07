import { PegToken } from "./PegToken";

/**
 * Converts Classic PEG grammar text into tokens for the grammar parser.
 * Tracks offsets as zero-based UTF-16 code-unit indices into the source.
 */
export class PegTokenizer {
  private offset = 0;

  /**
   * Starts scanning at the beginning of the grammar source.
   */
  constructor(private readonly source: string) {}

  /**
   * Reads tokens from the current cursor and appends an end-of-file token.
   * Skips whitespace and line comments between tokens.
   *
   * @throws {Error} If the source contains an unexpected character or an
   * unterminated literal or character class.
   */
  tokenize(): PegToken[] {
    const tokens: PegToken[] = [];
    while (true) {
      this.skipIgnored();
      if (this.offset >= this.source.length) break;
      const start = this.offset;
      if (this.match("<-")) {
        tokens.push(new PegToken("ARROW", "<-", start));
        continue;
      }
      const char = this.source[this.offset]!;
      const punctuation: Record<string, string> = {
        "/": "SLASH",
        "*": "STAR",
        "+": "PLUS",
        "?": "QUESTION",
        "~": "TILDE",
        "@": "AT",
        "<": "LT",
        ">": "GT",
        "(": "LPAREN",
        ")": "RPAREN",
        ".": "DOT",
        "&": "AND",
        "!": "NOT",
      };
      const type = punctuation[char];
      if (type !== undefined) {
        this.advance();
        tokens.push(new PegToken(type, char, start));
        continue;
      }
      if (char === '"' || char === "'") {
        const [lexeme, ignoreCase] = this.readString(char);
        tokens.push(new PegToken("LITERAL", lexeme, start, ignoreCase));
        continue;
      }
      if (char === "[") {
        const [lexeme, ignoreCase] = this.readCharClass();
        tokens.push(new PegToken("CHAR_CLASS", lexeme, start, ignoreCase));
        continue;
      }
      if (/[A-Za-z_]/.test(char)) {
        tokens.push(new PegToken("IDENT", this.readIdentifier(), start));
        continue;
      }
      throw new Error(
        `Unexpected character "${char}" at offset ${this.offset}.`,
      );
    }
    tokens.push(new PegToken("EOF", "", this.offset));
    return tokens;
  }

  /**
   * Skips grammar whitespace and line comments introduced by `//` or `#`.
   */
  private skipIgnored(): void {
    while (this.offset < this.source.length) {
      const char = this.source[this.offset]!;
      if (/\s/u.test(char)) {
        this.advance();
        continue;
      }
      if (this.match("//")) {
        while (
          this.offset < this.source.length &&
          this.source[this.offset] !== "\n"
        )
          this.advance();
        continue;
      }
      if (char === "#") {
        while (
          this.offset < this.source.length &&
          this.source[this.offset] !== "\n"
        )
          this.advance();
        continue;
      }
      break;
    }
  }

  /**
   * Consumes the requested text if it starts at the current cursor.
   * Leaves the cursor in place when the text does not match.
   */
  private match(value: string): boolean {
    if (!this.source.startsWith(value, this.offset)) return false;
    for (let index = 0; index < value.length; index++) this.advance();
    return true;
  }

  /**
   * Reads an identifier after its first character has been recognized.
   * Subsequent characters may also be digits.
   */
  private readIdentifier(): string {
    const start = this.offset;
    this.advance();
    while (
      this.offset < this.source.length &&
      /[A-Za-z0-9_]/.test(this.source[this.offset]!)
    )
      this.advance();
    return this.source.slice(start, this.offset);
  }

  /**
   * Reads a literal up to its matching quote, decoding backslash escapes.
   * Returns the decoded value and an optional case-sensitivity override.
   */
  private readString(quote: string): [string, boolean | null] {
    this.advance();
    let value = "";
    while (this.offset < this.source.length) {
      const char = String.fromCodePoint(this.source.codePointAt(this.offset)!);
      if (char === "\\") {
        if (this.offset + 1 >= this.source.length)
          throw new Error("Unterminated escape sequence in string literal.");
        value +=
          char +
          String.fromCodePoint(this.source.codePointAt(this.offset + 1)!);
        this.advance();
        this.advance();
        continue;
      }
      if (char === quote) {
        this.advance();
        return [stripCSlashes(value), this.consumeIgnoreCaseSuffix()];
      }
      value += char;
      this.advance();
    }
    throw new Error("Unterminated string literal in PEG grammar.");
  }

  /**
   * Reads through the first unescaped closing bracket. Returns the class
   * pattern with its brackets and escapes intact, plus the optional case flag.
   */
  private readCharClass(): [string, boolean | null] {
    const start = this.offset;
    this.advance();
    while (this.offset < this.source.length) {
      const char = this.source[this.offset]!;
      if (char === "\\") {
        this.advance();
        this.advance();
        continue;
      }
      if (char === "]") {
        this.advance();
        return [
          this.source.slice(start, this.offset),
          this.consumeIgnoreCaseSuffix(),
        ];
      }
      this.advance();
    }
    throw new Error("Unterminated character class in PEG grammar.");
  }

  /**
   * Consumes a trailing `i` flag. Returns `null` when the terminal inherits
   * the enclosing rule's case sensitivity.
   */
  private consumeIgnoreCaseSuffix(): boolean | null {
    if (this.source[this.offset] !== "i") return null;
    this.advance();
    return true;
  }

  /**
   * Advances past one Unicode code point, which occupies one or two UTF-16
   * code units.
   */
  private advance(): void {
    this.offset += this.source.codePointAt(this.offset)! > 0xffff ? 2 : 1;
  }
}

/**
 * Decodes backslash escapes in quoted strings, including control characters
 * and hexadecimal and octal escapes.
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
      if (escaped !== undefined) return escaped;
      if (control !== undefined)
        return {
          a: "\x07",
          b: "\b",
          f: "\f",
          n: "\n",
          r: "\r",
          t: "\t",
          v: "\x0b",
        }[control]!;
      if (hex !== undefined)
        return String.fromCharCode(Number.parseInt(hex, 16));
      if (octal !== undefined)
        return String.fromCharCode(Number.parseInt(octal, 8));
      if (newline !== undefined) return "";
      return other ?? "";
    },
  );
}
