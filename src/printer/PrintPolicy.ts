/**
 * Stores the indentation and line ending settings accepted by the printer.
 * The source-preserving printer emits the supplied render text verbatim.
 */
export class PrintPolicy {
  /**
   * @param indent Indentation string. Defaults to four spaces.
   * @param newline Line ending string. Defaults to a line feed.
   */
  constructor(
    readonly indent = '    ',
    readonly newline = '\n',
  ) {}
}
