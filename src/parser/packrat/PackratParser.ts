import type { Grammar } from '../../grammar/Grammar';
import type { ParseResult } from '../../result/ParseResult';
import type { ParserTraceRecorder } from '../../tracing/ParserTraceRecorder';
import { parseWithContext } from '../parseWithContext';
import { ParserOptions } from '../ParserOptions';
import { PackratParseContext } from './PackratParseContext';

/**
 * Runs the shared parsing workflow with a fresh packrat context for each input.
 * The context manages rule memoization and detects left recursion.
 */
export class PackratParser {
  /**
   * Sets the options used when a parse call supplies no override.
   */
  constructor(private readonly configuration = new ParserOptions()) {}

  /**
   * Returns this parser instance's default options.
   */
  options(): ParserOptions {
    return this.configuration;
  }

  /**
   * Parses the entire input from the given rule, or from the grammar's start
   * rule if none is supplied. Options provided for this call replace the
   * parser defaults, and an optional recorder captures the evaluation trace.
   */
  parse(
    grammar: Grammar,
    input: string,
    startRule: string | null = null,
    options: ParserOptions | null = null,
    traceRecorder: ParserTraceRecorder | null = null,
  ): ParseResult {
    return parseWithContext(
      PackratParseContext,
      grammar,
      input,
      startRule,
      options ?? this.configuration,
      traceRecorder,
    );
  }
}
