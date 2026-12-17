/**
 * Carries a syntax expectation with its UTF-16 source offset until the parser
 * boundary can convert it into a public GrammarSyntaxError.
 */
export class SyntaxExpectation extends Error {
  constructor(
    readonly offset: number,
    message: string,
  ) {
    super(message);
  }
}
