import { describe, expect, it } from 'vitest';
import {
  ChoiceExpression,
  EndOfInputExpression,
  LakeExpression,
  LiteralExpression,
  RuleReferenceExpression,
  SequenceExpression,
} from '../expression/index';
import type { Grammar } from '../grammar/Grammar';
import { LakeAnalyzer } from './LakeAnalyzer';

function grammar(
  start: string,
  rules: Record<
    string,
    {
      expression: () =>
        SequenceExpression | ChoiceExpression | RuleReferenceExpression;
    }
  >,
): Grammar {
  return { startRule: () => start, rules: () => rules } as unknown as Grammar;
}

describe('lake analysis', () => {
  it('compiles the following grammar expressions as a stop continuation', () => {
    const lake = new LakeExpression();
    const close = new LiteralExpression('}');
    const start = new SequenceExpression([
      new LiteralExpression('{'),
      lake,
      close,
    ]);
    const plan = LakeAnalyzer.analyze(
      grammar('Start', { Start: { expression: () => start } }),
    );

    expect(plan.hasLake(lake)).toBe(true);
    expect(plan.stopSequencesFor(lake)).toHaveLength(1);
    expect(plan.stopSequencesFor(lake)[0]?.expressions()).toEqual([
      close,
      expect.any(EndOfInputExpression),
    ]);
  });

  it('records a shared stop continuation once and keeps distinct stops', () => {
    const lake = new LakeExpression();
    const brace = new LiteralExpression('}');
    const bracket = new LiteralExpression(']');
    const start = new ChoiceExpression([
      new SequenceExpression([lake, brace]),
      new SequenceExpression([lake, brace]),
      new SequenceExpression([lake, bracket]),
    ]);
    const plan = LakeAnalyzer.analyze(
      grammar('Start', { Start: { expression: () => start } }),
    );

    expect(
      plan.stopSequencesFor(lake).map((stop) => stop.firstExpression()),
    ).toEqual([brace, bracket]);
  });

  it('terminates analysis when a rule references itself recursively', () => {
    const lake = new LakeExpression();
    const recursive = new RuleReferenceExpression('Block');
    const close = new LiteralExpression('}');
    const block = new SequenceExpression([
      new LiteralExpression('{'),
      new ChoiceExpression([recursive, lake]),
      close,
    ]);
    const plan = LakeAnalyzer.analyze(
      grammar('Block', { Block: { expression: () => block } }),
    );

    expect(plan.stopSequencesFor(lake)).toHaveLength(2);
    expect(plan.stopSequencesFor(lake)[0]?.firstExpression()).toBe(close);
  });
});
