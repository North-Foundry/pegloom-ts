import type { Grammar } from '../Grammar';
import { isNullable, collectLeftCorners } from './functions';

/**
 * Detects direct and indirect recursion that can revisit a rule before
 * consuming input.
 */
export class LeftRecursionAnalyzer {
  /**
   * Builds a graph of rule calls that can occur at the same input offset.
   * Returns whether the graph contains a cycle among defined rules.
   */
  static detect(grammar: Grammar): boolean {
    const rules = Object.values(grammar.rules());
    const nullable = new Set<string>();
    let previousSize: number;

    // Repeat until no new rule can match without consuming input.
    do {
      previousSize = nullable.size;
      for (const rule of rules) {
        if (
          !nullable.has(rule.name()) &&
          isNullable(rule.expression(), nullable)
        ) {
          nullable.add(rule.name());
        }
      }
    } while (nullable.size !== previousSize);

    const edges = new Map<string, Set<string>>();
    const indegree = new Map(rules.map((rule) => [rule.name(), 0]));
    for (const rule of rules) {
      const neighbors = new Set<string>();
      collectLeftCorners(rule.expression(), nullable, neighbors);
      edges.set(rule.name(), neighbors);
      for (const neighbor of neighbors) {
        const degree = indegree.get(neighbor);
        if (degree !== undefined) {
          indegree.set(neighbor, degree + 1);
        }
      }
    }

    // Remove incoming edges in topological order. A cycle leaves rules unprocessed.
    const ready = [...indegree]
      .filter(([, degree]) => degree === 0)
      .map(([name]) => name);
    for (let index = 0; index < ready.length; index++) {
      const name = ready[index];
      if (name === undefined) {
        continue;
      }
      for (const neighbor of edges.get(name) ?? []) {
        const degree = indegree.get(neighbor);
        if (degree === undefined) {
          continue;
        }
        indegree.set(neighbor, degree - 1);
        if (degree === 1) {
          ready.push(neighbor);
        }
      }
    }
    return ready.length !== rules.length;
  }
}
