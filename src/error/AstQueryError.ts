/**
 * Reports a syntax error while parsing an AST query selector.
 * The message describes the problem or identifies the text that caused it.
 */
export class AstQueryError extends Error {
  override readonly name = 'AstQueryError';
}
