import { LeftRecursionException } from '../error/LeftRecursionException';
import { ParseError } from '../error/ParseError';
import type { Grammar } from '../grammar/Grammar';
import { LakeAnalysisException } from '../lake/LakeAnalysisException';
import { ParseResult } from '../result/ParseResult';
import type { ParserTraceRecorder } from '../tracing/ParserTraceRecorder';
import { RuleDepthError } from './ParseContext';
import type { ParseContext } from './ParseContext';
import type { ParserOptions } from './ParserOptions';
import { lineAndColumn, sourceSnippet } from './sourceDiagnostics';

/**
 * Describes how the selected parser runtime creates its context for one input.
 */
type ContextConstructor = new (
  grammar: Grammar,
  input: string,
  options: ParserOptions,
  recorder: ParserTraceRecorder | null,
) => ParseContext;

/**
 * Creates a context for the selected runtime and matches the requested start
 * rule from offset zero. A null start rule uses the grammar's default.
 *
 * A successful parse consumes the entire input and supplies an AST root.
 * The parser links children to their parents once the final tree is selected.
 * Match failures and recognized parsing exceptions become failed results
 * with diagnostics. Other exceptions propagate to the caller.
 */
export function parseWithContext(
  Context: ContextConstructor,
  grammar: Grammar,
  input: string,
  startRule: string | null,
  options: ParserOptions,
  traceRecorder: ParserTraceRecorder | null,
): ParseResult {
  try {
    const context = new Context(grammar, input, options, traceRecorder);
    const match = context.matchRule(startRule ?? grammar.startRule(), 0);
    const offset = match?.endOffset() ?? 0;
    const node = match?.nodes()[0];
    if (node === undefined || offset !== input.length) {
      return ParseResult.failure(
        offset,
        input.slice(0, offset),
        context.error(),
      );
    }

    /*
     * Matching can reuse nodes during backtracking. Assign parent links only
     * in the selected tree and walk it iteratively to avoid another recursive
     * pass over deeply nested input.
     */
    const pending = [node];
    while (pending.length > 0) {
      const current = pending.pop();
      if (current === undefined) {
        break;
      }
      current.adoptChildren();
      for (const child of current.children()) {
        pending.push(child);
      }
    }
    return ParseResult.success(offset, input, node);
  } catch (error) {
    if (error instanceof LakeAnalysisException) {
      return ParseResult.failure(
        0,
        '',
        new ParseError(0, 1, 1, [], '', error.message),
      );
    }
    if (error instanceof LeftRecursionException) {
      const offset = error.offset();
      const { line, column } = lineAndColumn(input, offset);
      return ParseResult.failure(
        offset,
        input.slice(0, offset),
        ParseError.leftRecursion(
          error.ruleName(),
          offset,
          line,
          column,
          sourceSnippet(input, offset),
        ),
      );
    }
    if (error instanceof RuleDepthError) {
      const { offset } = error;
      const { line, column } = lineAndColumn(input, offset);
      return ParseResult.failure(
        offset,
        input.slice(0, offset),
        new ParseError(
          offset,
          line,
          column,
          [],
          sourceSnippet(input, offset),
          error.message,
        ),
      );
    }
    if (
      error instanceof RangeError &&
      /call stack|recursion/i.test(error.message)
    ) {
      return ParseResult.failure(
        0,
        '',
        new ParseError(
          0,
          1,
          1,
          [],
          sourceSnippet(input, 0),
          'The JavaScript runtime exhausted its call stack while parsing.',
        ),
      );
    }
    throw error;
  }
}
