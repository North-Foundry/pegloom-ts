#!/usr/bin/env node
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArguments } from './arguments';
import { CliError } from './CliError';
import type { CliIo } from './CliIo';
import { parseCommand } from './commands/parse';
import { traceCommand } from './commands/trace';
import { stepCommand } from './commands/step';

export type { CliIo } from './CliIo';

const defaultIo: CliIo = {
  stdout: (text) => process.stdout.write(text),
  stderr: (text) => process.stderr.write(text),
  cwd: process.cwd(),
};

/**
 * Runs a CLI command or prints the top-level help.
 * Returns the exit code and renders command errors through the supplied output.
 */
export async function main(
  args: readonly string[] = process.argv.slice(2),
  io: CliIo = defaultIo,
): Promise<number> {
  try {
    if (
      args.length === 0 ||
      args[0] === '--help' ||
      args[0] === '-h' ||
      args[0] === 'help'
    ) {
      io.stdout(helpText);
      return 0;
    }
    const { command, options } = parseArguments(args);
    if (command === 'parse') {
      return await parseCommand(options, io);
    }
    if (command === 'trace') {
      return await traceCommand(options, io);
    }
    if (command === 'step') {
      return await stepCommand(options, io);
    }
    if (command === 'benchmark') {
      return await (
        await import('./commands/benchmark')
      ).benchmarkCommand(options, io);
    }
    if (command === 'benchmark:compare') {
      return await (
        await import('./commands/benchmarkCompare')
      ).benchmarkCompareCommand(io);
    }
    throw new CliError(
      `Unknown command "${command}". Use parse, trace, step, benchmark, or benchmark:compare.`,
    );
  } catch (error) {
    renderCliError(error, io.stdout);
    return 1;
  }
}

/**
 * Prints an error in a box and includes the hint when a CLI error provides one.
 */
function renderCliError(error: unknown, stdout: (text: string) => void): void {
  const message = error instanceof Error ? error.message : String(error);
  const hint = error instanceof CliError ? error.hint : undefined;
  const lines = ['ERROR', message];
  if (hint !== undefined) {
    lines.push('', `Hint: ${hint}`);
  }
  const width = Math.max(
    ...lines.map((line) => Buffer.byteLength(line, 'utf8')),
  );
  stdout(
    [
      `+${'-'.repeat(width + 2)}+`,
      ...lines.map(
        (line) =>
          `| ${line}${' '.repeat(width - Buffer.byteLength(line, 'utf8'))} |`,
      ),
      `+${'-'.repeat(width + 2)}+`,
      '',
    ].join('\n'),
  );
}

export { parseArguments } from './arguments';

/**
 * Usage text printed when the CLI is invoked without a command or with help.
 */
export const helpText = `Pegloom TS command line

Usage: pegloom-ts <command> [options]

Commands:
  parse             Parse an input file and export AST JSON
  trace             Export a parser trace as JSON
  step              Inspect a trace in the terminal
  benchmark         Run parser benchmarks
  benchmark:compare Compare the latest benchmark runs
`;

/**
 * Resolves the installed executable link before comparing it with this module.
 */
function isDirectInvocation(entryPath: string | undefined): boolean {
  if (entryPath === undefined) {
    return false;
  }

  try {
    return realpathSync(entryPath) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
}

if (isDirectInvocation(process.argv[1])) {
  process.exitCode = await main();
}
