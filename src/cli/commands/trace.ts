import { readUtf8File } from '../../node/files';
import { loadGrammarFromFile } from '../../node/loaders';
import { ParserTraceExporter } from '../../node/ParserTraceExporter';
import { ParserTraceRecorder } from '../../tracing/ParserTraceRecorder';
import { optionString, requiredOption, type CliOptions } from '../arguments';
import { CliError } from '../CliError';
import { writePayload } from '../writePayload';
import type { CliIo } from '../CliIo';

/**
 * Records a parse and exports the grammar, input, result, and trace steps as JSON.
 */
export async function traceCommand(
  options: CliOptions,
  io: CliIo,
): Promise<number> {
  const grammarPath = requiredOption(options, 'grammar');
  const inputPath = requiredOption(options, 'input');
  const outputPath = optionString(options, 'output');
  const startRule = optionString(options, 'start-rule') ?? null;
  const { grammar, format, source } = await loadGrammarFromFile(
    grammarPath,
    optionString(options, 'grammar-format') ?? 'auto',
    startRule,
  );
  const input = await readUtf8File(inputPath).catch(() => {
    throw new CliError(
      `Unable to read file: ${inputPath}`,
      'Check the grammar and input paths, then rerun with the right format.',
    );
  });
  const recorder = new ParserTraceRecorder();
  const result = grammar.parse(input, startRule, null, recorder);
  const exporter = new ParserTraceExporter();
  const payload = exporter.export(
    grammar,
    grammarPath,
    format,
    source,
    inputPath,
    input,
    recorder.steps(),
    result,
  );
  await writePayload(payload, outputPath, io.stdout, (document) =>
    exporter.encode(document),
  );
  return 0;
}
