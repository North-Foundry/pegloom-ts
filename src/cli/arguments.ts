import { CliError } from './CliError';

/**
 * Options parsed from the command line.
 * Flags are booleans, value options are strings, and repeated modes form a list.
 */
export type CliOptions = Readonly<
  Record<string, string | boolean | readonly string[]>
>;

/**
 * Reads the command and its options from a list of CLI arguments.
 * Value options accept `--name value` or `--name=value`. The aliases
 * `-i` and `-o` stand for `--input` and `--output`.
 *
 * @throws {CliError} When a command is missing or an option is malformed.
 */
export function parseArguments(args: readonly string[]): {
  command: string;
  options: CliOptions;
} {
  const [command, ...rest] = args;
  if (!command || command.startsWith('-')) {
    throw new CliError(
      'A command is required. Use parse, trace, step, benchmark, or benchmark:compare.',
    );
  }

  const options: Record<string, string | boolean | readonly string[]> = {};
  for (let index = 0; index < rest.length; index += 1) {
    const token = rest[index];
    if (token === undefined || !token.startsWith('-')) {
      throw new CliError(`Unexpected argument "${token ?? ''}".`);
    }

    const equals = token.indexOf('=');
    const rawName = token.slice(
      token.startsWith('--') ? 2 : 1,
      equals < 0 ? undefined : equals,
    );
    const name =
      rawName === 'i' ? 'input' : rawName === 'o' ? 'output' : rawName;
    if (!name) {
      throw new CliError(`Invalid option "${token}".`);
    }

    const inlineValue = equals < 0 ? undefined : token.slice(equals + 1);
    const valueOption = [
      'grammar',
      'input',
      'output',
      'tree-format',
      'tree-output',
      'grammar-format',
      'start-rule',
      'query',
      'json-style',
      'trace',
      'step',
      'grammar-view',
      'mode',
      'iterations',
      'scale',
      'filter',
    ].includes(name);
    if (!valueOption) {
      if (inlineValue !== undefined) {
        throw new CliError(`Option "${token}" does not take a value.`);
      }
      options[name] = true;
      continue;
    }

    const value = inlineValue ?? rest[index + 1];
    if (
      value === undefined ||
      (inlineValue === undefined && value.startsWith('-'))
    ) {
      throw new CliError(`Option "--${name}" requires a value.`);
    }
    if (inlineValue === undefined) {
      index += 1;
    }
    if (name === 'mode') {
      const prior = options[name];
      options[name] = [
        ...(Array.isArray(prior)
          ? prior
          : prior === undefined
            ? []
            : [String(prior)]),
        value,
      ];
    } else {
      options[name] = value;
    }
  }

  return { command, options };
}

/**
 * Returns a nonempty string value when the named option has one.
 */
export function optionString(
  options: CliOptions,
  name: string,
): string | undefined {
  const value = options[name];
  return typeof value === 'string' && value !== '' ? value : undefined;
}

/**
 * Returns the path supplied for a required option.
 *
 * @throws {CliError} When the path is missing or empty.
 */
export function requiredOption(options: CliOptions, name: string): string {
  const value = optionString(options, name);
  if (value === undefined) {
    throw new CliError(
      `Missing required ${name} path.`,
      'Check the grammar and input paths, then rerun with the right format.',
    );
  }
  return value;
}

/**
 * Returns a list of values for a repeatable option.
 * A single string becomes a one-element list. An absent value or flag
 * produces an empty list.
 */
export function optionValues(
  options: CliOptions,
  name: string,
): readonly string[] {
  const value = options[name];
  if (Array.isArray(value)) {
    return value;
  }
  return typeof value === 'string' ? [value] : [];
}
