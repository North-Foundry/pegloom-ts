/**
 * Reports an operation that is invalid for the current AST structure.
 * Examples include removing the root or inserting a node into itself.
 */
export class AstMutationError extends Error {
  override readonly name = 'AstMutationError';
}
