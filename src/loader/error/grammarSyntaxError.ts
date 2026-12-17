import { GrammarSyntaxError } from '../../error/GrammarSyntaxError';
import { lineAndColumn } from '../../parser/sourceDiagnostics';

/**
 * Creates a positioned grammar syntax error from a zero-based UTF-16 source
 * offset. The grammar kind names the dialect, such as CleanPeg or PEG.
 */
export function createGrammarSyntaxError(
  kind: string,
  source: string,
  offset: number,
  message: string,
): GrammarSyntaxError {
  const { line, column } = lineAndColumn(source, offset);

  return new GrammarSyntaxError(kind, line, column, message);
}
