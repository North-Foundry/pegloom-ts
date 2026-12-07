import { readUtf8File, writeUtf8File } from '../../node/files';
import { loadGrammarFromFile } from '../../node/loaders';
import { AstDotExporter } from '../../node/AstDotExporter';
import { AstJsonExporter } from '../../node/AstJsonExporter';
import { optionString, requiredOption, type CliOptions } from '../arguments';
import { CliError } from '../CliError';
import { writePayload } from '../writePayload';
import type { CliIo } from '../CliIo';

/**
 * Parses the input file with the selected grammar and exports AST matches as JSON.
 * A query narrows the matches, and the DOT option writes the full tree to a file.
 */
export async function parseCommand(
  options: CliOptions,
  io: CliIo,
): Promise<number> {
  const grammarPath = requiredOption(options, 'grammar');
  const inputPath = requiredOption(options, 'input');
  const outputPath = optionString(options, 'output');
  const treeFormat =
    optionString(options, 'tree-format')?.toLowerCase() ?? null;
  const treePath = optionString(options, 'tree-output');
  const requestedFormat = optionString(options, 'grammar-format') ?? 'auto';
  const startRule = optionString(options, 'start-rule') ?? null;
  const query = optionString(options, 'query') ?? null;
  const jsonStyle = (
    optionString(options, 'json-style') ?? 'simple'
  ).toLowerCase();
  if (jsonStyle !== 'simple' && jsonStyle !== 'full') {
    throw new CliError(
      `Unsupported JSON style "${jsonStyle}". Use "simple" or "full".`,
    );
  }
  validateTreeOptions(treeFormat, treePath);
  const { grammar, format } = await loadGrammarFromFile(
    grammarPath,
    requestedFormat,
    startRule,
  );
  const input = await readUtf8File(inputPath).catch(() => {
    throw new CliError(
      `Unable to read file: ${inputPath}`,
      'Check the grammar and input paths, then rerun with the right format.',
    );
  });
  const result = grammar.parse(input, startRule);
  const root = result.node();
  if (root === null) {
    const error = result.error();
    throw new CliError(error?.message() ?? 'Parse failed.');
  }
  const document = new (
    await import('../../document/ParsedDocument')
  ).ParsedDocument(grammar, input, root);
  if (treeFormat === 'dot' && treePath !== undefined) {
    await writeUtf8File(treePath, new AstDotExporter().export(document.root()));
  }
  const matches =
    query === null ? [document.root()] : document.query(query).all();
  const exporter = new AstJsonExporter();
  const payload: Record<string, unknown> =
    jsonStyle === 'simple'
      ? { success: true, matches: exporter.exportCompactNodes(matches) }
      : {
          success: true,
          grammar: {
            path: grammarPath,
            format,
            startRule: grammar.startRule(),
          },
          input: { path: inputPath, length: input.length },
          parse: {
            finalOffset: result.finalOffset(),
            matchedText: result.matchedText(),
          },
          query: { selector: query, count: matches.length },
          matches: exporter.exportNodes(matches),
        };
  await writePayload(payload, outputPath, io.stdout);
  return 0;
}

/**
 * Checks that DOT export is requested with both a format and a destination path.
 */
function validateTreeOptions(
  format: string | null,
  path: string | undefined,
): void {
  if (format !== null && format !== 'dot') {
    throw new CliError(`Unsupported tree format "${format}". Use "dot".`);
  }
  if (format !== null && path === undefined) {
    throw new CliError(
      'Pass --tree-output=path/to/tree.dot when using --tree-format=dot.',
    );
  }
  if (format === null && path !== undefined) {
    throw new CliError('Pass --tree-format=dot when using --tree-output.');
  }
}
