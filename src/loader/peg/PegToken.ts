/**
 * A token from a Classic PEG grammar with its starting source offset.
 */
export class PegToken {
  /**
   * Stores the token kind, its source text or decoded literal value, and an
   * optional case-sensitivity override. The offset is measured in UTF-16 code
   * units from the beginning of the grammar, starting at zero.
   */
  constructor(
    readonly type: string,
    readonly lexeme: string,
    readonly offset: number,
    readonly ignoreCase: boolean | null = null,
  ) {}
}
