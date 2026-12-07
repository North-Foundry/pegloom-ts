import { readUtf8File } from '../../node/files';
import { TraceConsoleRenderer } from '../TraceConsoleRenderer';
import {
  optionString,
  requiredOption,
  optionValues,
  type CliOptions,
} from '../arguments';
import { CliError } from '../CliError';
import type { CliIo } from '../CliIo';

/**
 * Reads a saved trace, filters its steps by the requested mode, and renders
 * the selected step in the terminal.
 */
export async function stepCommand(
  options: CliOptions,
  io: CliIo,
): Promise<number> {
  const tracePath = requiredOption(options, 'trace');
  const requested = Number.parseInt(optionString(options, 'step') ?? '0', 10);
  const initialStep = Number.isFinite(requested) ? Math.max(0, requested) : 0;
  const grammarView = normalizeChoice(
    optionString(options, 'grammar-view') ?? 'source',
    ['source', 'tree'],
    'grammar view',
  );
  const mode = normalizeChoice(
    optionValues(options, 'mode').at(-1) ?? 'all',
    ['all', 'matched', 'failures'],
    'step mode',
  );
  let document: Record<string, unknown>;
  try {
    document = JSON.parse(await readUtf8File(tracePath)) as Record<
      string,
      unknown
    >;
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new CliError(`Invalid trace JSON: ${error.message}`);
    }
    throw new CliError(`Unable to read trace file: ${tracePath}`);
  }
  if (
    typeof document !== 'object' ||
    document === null ||
    Array.isArray(document)
  ) {
    throw new CliError('Trace file must decode to a JSON object.');
  }
  const steps = Array.isArray(document.steps)
    ? (document.steps as Record<string, unknown>[])
    : [];
  if (steps.length === 0) {
    throw new CliError('The trace document does not contain any steps.');
  }
  const visible = steps.filter(
    (step) =>
      mode === 'all' ||
      (mode === 'matched'
        ? step.phase === 'exit' && step.success === true
        : step.phase === 'exit' && step.success === false),
  );
  if (visible.length === 0) {
    throw new CliError(
      `The trace document does not contain any steps for mode "${mode}".`,
    );
  }
  const index = Math.min(initialStep, visible.length - 1);
  const view = { ...document, steps: visible } as unknown as Parameters<
    TraceConsoleRenderer['render']
  >[0];
  io.stdout(
    new TraceConsoleRenderer().render(
      view,
      index,
      process.stdout.isTTY === true,
      grammarView,
      mode,
    ),
  );
  return 0;
}

/**
 * Trims and lowercases an option value, then checks it against the allowed values.
 * An invalid choice produces an error listing the accepted values.
 */
function normalizeChoice(
  value: string,
  allowed: readonly string[],
  label: string,
): string {
  const normalized = value.trim().toLowerCase();
  if (!allowed.includes(normalized)) {
    throw new CliError(
      `Unsupported ${label} "${value}". Use ${allowed.map((item) => `"${item}"`).join(', ')}.`,
    );
  }
  return normalized;
}
