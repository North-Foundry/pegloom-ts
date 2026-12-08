/**
 * Indicates that grammar analysis could not determine where a lake expression
 * can safely stop. The analyzer derives stop conditions from the expressions
 * that can follow the lake.
 */
export class LakeAnalysisException extends Error {
  /**
   * Creates the exception with the diagnostic from the lake analyzer.
   */
  public constructor(message: string) {
    super(message);
    this.name = 'LakeAnalysisException';
  }
}
