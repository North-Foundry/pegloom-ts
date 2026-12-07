import { resolve } from 'node:path';
import {
  BenchmarkComparisonRenderer,
  BenchmarkComparisonService,
} from '../../node/benchmark';
import type { CliIo } from '../CliIo';

/**
 * Compares the latest benchmark results and writes the comparison report.
 * @returns `0` after a comparison report is produced.
 */
export async function benchmarkCompareCommand(io: CliIo): Promise<number> {
  const service = new BenchmarkComparisonService(
    resolve(io.cwd, 'benchmarks', 'results'),
  );
  const report = await service.compareLatest();
  io.stdout(`${new BenchmarkComparisonRenderer().render(report)}\n`);
  return 0;
}
