import { AstQueryError } from '../error/AstQueryError';
import { AstSelector } from './AstSelector';
import { AstSelectorStep } from './AstSelectorStep';

/**
 * Parses the CSS-like selector syntax used by AST queries.
 * The parsed steps describe how to find nodes in a separate evaluation pass.
 */
export class AstSelectorParser {
  /**
   * Reads a selector from left to right. Whitespace introduces a descendant
   * step and `>` introduces a direct-child step. A node name can be followed
   * by attribute equality filters and a positional pseudo-selector.
   *
   * @throws {AstQueryError} When the input is empty or contains an invalid
   * node name, attribute filter, or positional pseudo-selector.
   */
  static parse(source: string): AstSelector {
    const selector = source.trim();
    if (selector === '') throw new AstQueryError('Selector cannot be empty.');
    let offset = 0;
    let combinator = 'descendant';
    const steps: AstSelectorStep[] = [];
    while (offset < selector.length) {
      while (offset < selector.length && /\s/.test(selector[offset]!)) {
        offset++;
        if (combinator !== 'child') combinator = 'descendant';
      }
      if (selector[offset] === '>') {
        combinator = 'child';
        offset++;
        continue;
      }
      if (offset >= selector.length) break;
      const nameMatch = /^[A-Za-z_][A-Za-z0-9_]*/.exec(selector.slice(offset));
      if (!nameMatch)
        throw new AstQueryError(
          `Invalid selector near: ${selector.slice(offset)}`,
        );
      const name = nameMatch[0];
      offset += name.length;
      const attributes = Object.create(null) as Record<string, string>;
      let pseudo: string | null = null;
      let pseudoArgument: number | null = null;
      while (offset < selector.length) {
        if (selector[offset] === '[') {
          const end = selector.indexOf(']', offset);
          if (end < 0) throw new AstQueryError('Unclosed attribute selector.');
          const body = selector.slice(offset + 1, end);
          const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*"([^"]*)"\s*$/.exec(
            body,
          );
          if (!match)
            throw new AstQueryError(`Invalid attribute selector: [${body}]`);
          attributes[match[1]!] = match[2]!;
          offset = end + 1;
          continue;
        }
        if (selector[offset] === ':') {
          const remaining = selector.slice(offset);
          const nth = /^:nth-child\((\d+)\)/.exec(remaining);
          const simple = /^:(first|last)/.exec(remaining);
          if (nth) {
            pseudo = 'nth-child';
            pseudoArgument = Number(nth[1]);
            offset += nth[0].length;
            continue;
          }
          if (simple) {
            pseudo = simple[1]!;
            offset += simple[0].length;
            continue;
          }
          throw new AstQueryError(`Invalid pseudo selector near: ${remaining}`);
        }
        break;
      }
      steps.push(
        new AstSelectorStep(
          name,
          combinator,
          attributes,
          pseudo,
          pseudoArgument,
        ),
      );
      combinator = 'descendant';
    }
    return new AstSelector(steps);
  }
}
