import type { Grammar } from '../../grammar/Grammar';
import { CleanPegGrammarParser } from './CleanPegGrammarParser';

/**
 * Loads CleanPeg grammar text without accessing the filesystem. Use
 * `fromString()` in browser, worker, and Node applications.
 */
export class CleanPegGrammarLoader {
  /**
   * Sets the regex pattern for input whitespace that skippable grammar
   * elements may consume. It defaults to spaces, tabs, carriage returns,
   * and line feeds. A null pattern disables automatic skipping.
   */
  constructor(private readonly skipPattern: string | null = '[ \\t\\r\\n]*') {}

  /**
   * Parses CleanPeg source text and returns its grammar. If no start rule
   * is supplied, the grammar uses its first ordinary rule by default.
   */
  fromString(source: string, startRule: string | null = null): Grammar {
    return CleanPegGrammarParser.parse(source, startRule, this.skipPattern);
  }
}
