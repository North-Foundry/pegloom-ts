import { describe, expect, it } from 'vitest';
import { GrammarBuilder } from '../builder/GrammarBuilder';

describe('lake matching', () => {
  it('parses and preserves surrounding source around a lake', () => {
    const builder = GrammarBuilder.create();
    const grammar = builder
      .grammar('Start')
      .rule(
        'Start',
        builder.seq(
          builder.literal('{'),
          builder.lake(),
          builder.literal('}'),
          builder.eof(),
        ),
      )
      .build();
    const source = '{éclair}';
    const document = grammar.parseDocument(source);
    const lake = document.query('Lake[kind="lake"]').first();

    expect(document.print()).toBe(source);
    expect(lake?.text()).toBe('éclair');
    expect(lake?.startOffset()).toBe(1);
    expect(lake?.endOffset()).toBe(7);
  });

  it('uses a named lake profile as water and records its water node', () => {
    const builder = GrammarBuilder.create();
    const grammar = builder
      .lakeRule('BodyWater', builder.regex('[^{}]+'))
      .grammar('Start')
      .rule(
        'Start',
        builder.seq(
          builder.literal('{'),
          builder.lake('BodyWater'),
          builder.literal('}'),
        ),
      )
      .build();
    const document = grammar.parseDocument('{text}');

    expect(document.query('BodyWater[kind="lake"]').first()?.text()).toBe(
      'text',
    );
    expect(document.query('BodyWater[kind="water"]').first()?.text()).toBe(
      'text',
    );
  });

  it('reports the expected closing delimiter when a lake cannot stop', () => {
    const builder = GrammarBuilder.create();
    const grammar = builder
      .grammar('Start')
      .rule(
        'Start',
        builder.seq(builder.literal('{'), builder.lake(), builder.literal('}')),
      )
      .build();
    const result = grammar.parse('{missing');

    expect(result.isSuccess()).toBe(false);
    expect(result.error()?.message()).toContain('}');
  });
});
