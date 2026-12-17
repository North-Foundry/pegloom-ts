import type { Grammar } from '../../grammar/Grammar';
import { PegGrammarParser } from './PegGrammarParser';

/**
 * Loads Classic PEG grammar text without accessing the filesystem. Use
 * `fromString()` in browser, worker, and Node applications.
 */
export class PegGrammarLoader {
  /**
   * Parses Classic PEG source text and returns its grammar.
   */
  fromString(source: string): Grammar {
    return PegGrammarParser.parse(source);
  }
}
