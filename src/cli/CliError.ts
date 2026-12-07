/**
 * Reports a command-line error with an optional hint the CLI can display
 * alongside the message.
 */
export class CliError extends Error {
  /**
   * Creates an error message and, optionally, a hint for resolving it.
   */
  constructor(
    message: string,
    readonly hint?: string,
  ) {
    super(message);
    this.name = 'CliError';
  }
}
