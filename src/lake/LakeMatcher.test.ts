import { describe, expect, it } from 'vitest';
import { AstNode } from '../ast/AstNode';
import { LakeExpression, LiteralExpression } from '../expression/index';
import { LakeMatcher } from './LakeMatcher';
import { LakePlan } from './LakePlan';
import { LakeStopSequence } from './LakeStopSequence';
import type { ParseContext } from '../parser/ParseContext';
import { ParserOptions } from '../parser/ParserOptions';

describe('LakeMatcher', () => {
  it('preserves string offsets and captures water before a literal stop', () => {
    const lake = new LakeExpression();
    const stop = new LakeStopSequence([new LiteralExpression('}')]);
    const plan = new LakePlan(new Map([[lake, [stop]]]));
    const input = '{é🙂clair}';
    const failures: Array<[number, string]> = [];
    const activeGrammar = {
      lakeProfile: () => null,
      waterRules: () => [],
    };
    const options = new ParserOptions({ lazyNodeText: false });
    const context = {
      input: () => input,
      lakePlan: () => plan,
      grammar: () => activeGrammar,
      options: () => options,
      matchExpressionSilently: (
        expression: { match: (ctx: ParseContext, offset: number) => unknown },
        offset: number,
      ) => expression.match(context as ParseContext, offset),
      matchRuleSilently: () => null,
      withBannedLakeIds: (
        _banned: ReadonlyMap<LakeExpression, number>,
        callback: () => unknown,
      ) => callback(),
      recordFailure: (offset: number, expected: string) =>
        failures.push([offset, expected]),
      currentIgnoreCase: () => false,
      emptyMatch: () => null,
    } as unknown as ParseContext;

    const result = LakeMatcher.match(context, lake, 1);
    expect(result?.endOffset()).toBe(input.indexOf('}'));
    const node = result?.nodes()[0];
    expect(node).toBeInstanceOf(AstNode);
    expect(node?.text()).toBe('é🙂clair');
    expect(node?.startOffset()).toBe(1);
    expect(node?.endOffset()).toBe(input.indexOf('}'));
    expect(failures).toEqual([]);
  });
});
