import { AstNode } from '../ast/AstNode';
import type { ExpressionInterface, LakeExpression } from '../expression/index';
import type { ParseContext } from '../parser/ParseContext';
import { MatchResult } from '../result/MatchResult';

/**
 * Scans input for a lake until a continuation from the compiled plan matches.
 * Water expressions and rules recognize structure within the scanned span.
 */
export class LakeMatcher {
  /**
   * Scans from the given UTF-16 offset, checking stop sequences before
   * consuming input at each position. The lake ends where the first matching
   * continuation starts, leaving that input for the surrounding grammar.
   *
   * When no continuation matches at the cursor, tries the named water
   * profile or the grammar's water rules. If neither advances the cursor,
   * moves forward one Unicode code point while keeping UTF-16 offsets.
   * If the scan reaches the end without a stop, records each continuation's
   * first expression as expected at end of input and returns null.
   */
  public static match(
    context: ParseContext,
    lake: LakeExpression,
    offset: number,
  ): MatchResult | null {
    const input = context.input();
    const sequences = context.lakePlan().stopSequencesFor(lake);
    if (sequences.length === 0) {
      context.recordFailure(offset, lake.describe());
      return null;
    }

    const grammar = context.grammar();
    const lakeName = lake.name();
    const waterProfile =
      lakeName === null ? null : grammar.lakeProfile(lakeName);
    const waterRules = waterProfile === null ? grammar.waterRules() : [];
    let cursor = offset;
    const length = input.length;
    const children: AstNode[] = [];

    scan: while (cursor <= length) {
      for (const sequence of sequences) {
        if (!sequence.canStartAt(context, cursor)) {
          continue;
        }
        /*
         * A stop sequence may reach this lake through a rule reference.
         * Block re-entry at this cursor for the duration of the probe.
         */
        const banned = new Map<LakeExpression, number>([[lake, cursor]]);
        const result = context.withBannedLakeIds(banned, () =>
          sequence.match(context, cursor),
        );
        if (result !== null) {
          return this.buildResult(context, lake, offset, cursor, children);
        }
      }

      if (cursor === length) {
        break;
      }

      if (waterProfile !== null) {
        const result = this.matchWaterExpression(
          context,
          lake.name() ?? 'Lake',
          waterProfile,
          cursor,
        );
        if (result !== null) {
          children.push(...result.nodes());
          cursor = result.endOffset();
          continue;
        }
      }

      for (const waterRule of waterRules) {
        const result = context.matchRuleSilently(waterRule.name(), cursor);
        if (result === null || result.endOffset() === cursor) {
          continue;
        }
        children.push(...result.nodes());
        cursor = result.endOffset();
        continue scan;
      }

      cursor += input.codePointAt(cursor)! > 0xffff ? 2 : 1;
    }

    for (const sequence of sequences) {
      const expected = sequence.firstExpression()?.describe() ?? 'EOF';
      context.recordFailure(length, expected);
    }
    return null;
  }

  /**
   * Probes the named water profile with failure reporting suppressed.
   * A match that advances the cursor becomes a water node containing the
   * profile's matched nodes and the original source span.
   */
  private static matchWaterExpression(
    context: ParseContext,
    name: string,
    expression: ExpressionInterface,
    offset: number,
  ): MatchResult | null {
    const result = context.matchExpressionSilently(expression, offset);
    if (result === null || result.endOffset() === offset) {
      return null;
    }

    const lazy = context.options().lazyNodeText();
    const source = context.input();
    const node = new AstNode(
      name,
      lazy ? null : source.slice(offset, result.endOffset()),
      offset,
      result.endOffset(),
      result.nodes(),
      { kind: 'water' },
      true,
      null,
      lazy ? source : null,
      true,
    );
    return new MatchResult(offset, result.endOffset(), [node]);
  }

  /**
   * Returns the matched span. When capture is enabled, adds a lake node
   * containing the children collected during the scan. With lazy node text,
   * the node reads its text from the original source using the span offsets.
   */
  private static buildResult(
    context: ParseContext,
    lake: LakeExpression,
    startOffset: number,
    endOffset: number,
    children: readonly AstNode[],
  ): MatchResult {
    if (!lake.capture()) {
      return new MatchResult(startOffset, endOffset);
    }

    const lazy = context.options().lazyNodeText();
    const source = context.input();
    const node = new AstNode(
      lake.name() ?? 'Lake',
      lazy ? null : source.slice(startOffset, endOffset),
      startOffset,
      endOffset,
      children,
      { kind: 'lake' },
      true,
      null,
      lazy ? source : null,
      true,
    );
    return new MatchResult(startOffset, endOffset, [node]);
  }
}
