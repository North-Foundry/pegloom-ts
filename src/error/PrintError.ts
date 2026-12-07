/**
 * Reports a node that the source-preserving printer cannot render.
 * For example, an inserted leaf requires explicit render text.
 */
export class PrintError extends Error {
  override readonly name = 'PrintError';
}
