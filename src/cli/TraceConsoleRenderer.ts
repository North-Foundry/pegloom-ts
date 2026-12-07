import type { TraceStep } from '../tracing/ParserTraceRecorder';

interface TraceDocument {
  readonly grammar?: {
    readonly source?: string | null;
    readonly startRule?: string;
    readonly snapshot?: { readonly rules?: readonly unknown[] };
  };
  readonly input?: { readonly source?: string; readonly length?: number };
  readonly steps?: readonly TraceStep[];
}

/**
 * Formats a saved parser trace for the CLI's step command.
 */
export class TraceConsoleRenderer {
  /**
   * Renders the selected step, its grammar context, and the input in one view.
   */
  render(
    document: TraceDocument,
    stepIndex: number,
    useColor = true,
    grammarView = 'source',
    mode = 'all',
  ): string {
    const steps = document.steps ?? [];
    const step = steps[stepIndex] ?? null;
    const lines = [
      this.style(useColor, '1;36', 'Pegloom TS trace viewer'),
      `Step ${steps.length === 0 ? 0 : stepIndex + 1} of ${steps.length} | mode=${mode}`,
      '',
      this.style(useColor, '1', 'Current step'),
      this.renderStepSummary(step, useColor),
      '',
      this.style(useColor, '1', 'Grammar'),
    ];
    if (grammarView === 'tree') {
      lines.push(
        ...this.renderGrammarSnapshot(document.grammar?.snapshot, useColor),
      );
    } else {
      lines.push(
        ...this.renderGrammarSource(
          document.grammar?.source ?? '',
          step,
          useColor,
        ),
      );
    }
    lines.push(
      '',
      this.style(useColor, '1', 'Input'),
      this.renderInput(
        document.input?.source ?? '',
        step,
        useColor,
        document.input?.length,
      ),
      ...this.renderInputLegend(useColor),
      '',
      this.style(
        useColor,
        '2',
        'Use --step <index> to display a different step (zero-based).',
      ),
    );
    return `${lines.join('\n')}\n`;
  }

  /**
   * Summarizes the trace event and its source offsets.
   */
  private renderStepSummary(step: TraceStep | null, color: boolean): string {
    if (step === null) {
      return this.style(color, '31', 'No step selected.');
    }
    const label =
      step.target?.label ??
      step.target?.name ??
      step.target?.description ??
      'step';
    const status =
      step.phase === 'enter' ? 'enter' : step.success ? 'match' : 'fail';
    const path = step.path.join(' > ');
    const parts = [
      `${step.phase.toUpperCase()} ${label}`,
      `scope=${step.scope}`,
    ];
    if (step.offset !== null) {
      parts.push(`offset=${step.offset}`);
    }
    if (step.endOffset !== null) {
      parts.push(`end=${step.endOffset}`);
    }
    parts.push(`status=${status}`);
    if (step.silent) {
      parts.push('silent');
    }
    if (path) {
      parts.push(`path=${path}`);
    }
    return `${parts.join(' | ')}\n${this.style(color, '37', step.message)}`;
  }

  /**
   * Highlights the rules on the current trace path in the grammar source.
   */
  private renderGrammarSource(
    source: string,
    step: TraceStep | null,
    color: boolean,
  ): string[] {
    if (source === '') {
      return ['(grammar source unavailable)'];
    }
    const ruleNames = new Set(
      step?.path.map((id) => (id.startsWith('rule:') ? id.slice(5) : '')) ?? [],
    );
    const lines = [
      ...(ruleNames.size
        ? [`active path: ${[...ruleNames].filter(Boolean).join(' > ')}`]
        : []),
    ];
    for (const line of source.split(/\r?\n/)) {
      const match = /^([ \t]*)([A-Za-z_][A-Za-z0-9_]*)([ \t]*(?:=|<-).*)$/.exec(
        line,
      );
      if (!match) {
        lines.push(line);
        continue;
      }
      const name = match[2]!;
      const active = ruleNames.has(name);
      lines.push(
        `${this.style(
          color,
          '2',
          active && name === [...ruleNames].at(-1) ? '> ' : '- ',
        )}${active ? this.style(color, '1;36', name) : name}${match[3]}`,
      );
    }
    return lines;
  }

  /**
   * Formats the saved grammar structure as an indented tree.
   */
  private renderGrammarSnapshot(
    snapshot: { readonly rules?: readonly unknown[] } | undefined,
    color: boolean,
  ): string[] {
    const rules = snapshot?.rules;
    if (!rules?.length) {
      return ['(grammar tree unavailable)'];
    }
    const lines: string[] = [];
    const visit = (node: unknown, depth: number): void => {
      if (typeof node !== 'object' || node === null) {
        return;
      }
      const record = node as {
        name?: string;
        label?: string;
        kind?: string;
        expression?: unknown;
        children?: readonly unknown[];
      };
      const name = record.name ?? record.label ?? record.kind ?? 'expression';
      lines.push(
        `${'  '.repeat(depth)}${this.style(color, '36', name)}${record.kind ? ` [${record.kind}]` : ''}`,
      );
      if (record.expression !== undefined) {
        visit(record.expression, depth + 1);
      }
      for (const child of record.children ?? []) {
        visit(child, depth + 1);
      }
    };
    for (const rule of rules) {
      visit(rule, 0);
    }
    return lines;
  }

  /**
   * Highlights the current input character and makes line breaks visible.
   */
  private renderInput(
    input: string,
    step: TraceStep | null,
    color: boolean,
    declaredLength: number | undefined,
  ): string {
    const offset = this.toUtf16Offset(input, step?.offset ?? 0, declaredLength);
    const before = input.slice(0, offset);
    const visibleBefore = before.replace(/\n/g, '↵\n');
    const point = input.codePointAt(offset);
    const current = point === undefined ? '∅' : String.fromCodePoint(point);
    const rest = input.slice(offset + current.length);
    return (
      visibleBefore +
      this.style(color, '1;33', current) +
      rest.replace(/\n/g, '↵\n')
    );
  }

  /**
   * Converts UTF-8 byte offsets from older traces to JavaScript string indices.
   */
  private toUtf16Offset(
    input: string,
    offset: number,
    declaredLength: number | undefined,
  ): number {
    if (
      declaredLength === undefined ||
      declaredLength === input.length ||
      declaredLength !== Buffer.byteLength(input, 'utf8')
    ) {
      return offset;
    }
    if (offset <= 0) {
      return 0;
    }
    let bytes = 0;
    let codeUnits = 0;
    for (const character of input) {
      bytes += Buffer.byteLength(character, 'utf8');
      if (offset < bytes) {
        return codeUnits;
      }
      codeUnits += character.length;
    }
    return input.length;
  }

  /**
   * Describes the color codes used in the trace view.
   */
  private renderInputLegend(color: boolean): string[] {
    return [
      this.style(color, '1', 'Legend'),
      `${this.style(color, '32', 'consumed input')}  ${this.style(color, '33', 'current input')}  ${this.style(color, '31', 'match failure')}`,
    ];
  }

  /**
   * Wraps text in ANSI codes when terminal colors are enabled.
   */
  private style(enabled: boolean, code: string, text: string): string {
    return enabled ? `\u001b[${code}m${text}\u001b[0m` : text;
  }
}
