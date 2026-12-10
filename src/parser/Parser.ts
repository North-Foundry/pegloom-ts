import type { Grammar } from '../grammar/Grammar';
import type { ParseResult } from '../result/ParseResult';
import type { ParserTraceRecorder } from '../tracing/ParserTraceRecorder';
import { BottomUpParser } from './bottom-up/BottomUpParser';
import { PackratParser } from './packrat/PackratParser';
import { ParserOptions } from './ParserOptions';
import { ParserRuntimeMode } from './ParserRuntimeMode';

/**
 * Chooses and invokes the parser runtime for a grammar and configuration.
 * Forced bottom-up mode always uses the bottom-up parser. Automatic mode
 * uses bottom-up only when the grammar requires left recursion.
 */
export class Parser {
  /**
   * Stores the options used when a parse call does not supply its own.
   */
  constructor(private readonly configuration = new ParserOptions()) {}

  /**
   * Returns a new parser with a different default configuration.
   */
  withOptions(options: ParserOptions): Parser {
    return new Parser(options);
  }

  /**
   * Returns the parser's default configuration.
   */
  options(): ParserOptions {
    return this.configuration;
  }

  /**
   * Parses input with the supplied or default start rule. Options passed to
   * this call take precedence over the parser's stored configuration.
   * Tracing occurs only when a recorder is supplied.
   */
  parse(
    grammar: Grammar,
    input: string,
    startRule: string | null = null,
    options: ParserOptions | null = null,
    traceRecorder: ParserTraceRecorder | null = null,
  ): ParseResult {
    const effectiveOptions = options ?? this.configuration;
    const mode = effectiveOptions.runtimeMode();
    const runtime =
      mode === ParserRuntimeMode.BottomUp ||
      (mode === ParserRuntimeMode.Auto && grammar.requiresLeftRecursion())
        ? new BottomUpParser(effectiveOptions)
        : new PackratParser(effectiveOptions);
    return runtime.parse(
      grammar,
      input,
      startRule,
      effectiveOptions,
      traceRecorder,
    );
  }
}
