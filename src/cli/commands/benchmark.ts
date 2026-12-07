import { resolve } from 'node:path';
import {
  BenchmarkApplication,
  BenchmarkConsoleRenderer,
  BenchmarkOptions,
} from '../../node/benchmark';
import { optionString, optionValues, type CliOptions } from '../arguments';
import type { CliIo } from '../CliIo';

/**
 * Runs the configured benchmark suite and writes its JSON or human-readable report.
 * @returns `1` when the report contains failures and `0` otherwise.
 */
export async function benchmarkCommand(
  options: CliOptions,
  io: CliIo,
): Promise<number> {
  const iterationsText = optionString(options, 'iterations') ?? '3';
  const iterations = Number.parseInt(iterationsText, 10);
  if (!Number.isFinite(iterations)) {
    throw new Error(`Invalid iterations value "${iterationsText}".`);
  }
  const scale = optionString(options, 'scale') ?? 'medium';
  const filter = optionString(options, 'filter') ?? null;
  const modes = optionValues(options, 'mode');
  const json = options.json === true;
  const benchmarkOptions = new BenchmarkOptions(
    iterations,
    scale as 'small' | 'medium' | 'large',
    filter,
    json,
    modes,
  );
  const application = new BenchmarkApplication(
    io.cwd,
    resolve(io.cwd, 'benchmarks', 'results'),
  );
  const report = await application.run(benchmarkOptions);
  const renderer = new BenchmarkConsoleRenderer();
  const output = json
    ? renderer.renderJson(report)
    : renderer.renderHuman(report);
  io.stdout(`${output}\n`);
  return report.hasFailures() ? 1 : 0;
}
