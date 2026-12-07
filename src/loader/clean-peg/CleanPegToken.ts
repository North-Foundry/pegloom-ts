/**
 * A token from a CleanPeg grammar with its starting source position.
 */
export class CleanPegToken {
  /**
   * Stores the token kind, its text or decoded literal value, and the optional
   * case-sensitivity override. Lines and UTF-16 columns are one-based.
   */
  constructor(
    readonly type: string,
    readonly lexeme: string,
    readonly line: number,
    readonly column: number,
    readonly ignoreCase: boolean | null = null,
  ) {}
}
