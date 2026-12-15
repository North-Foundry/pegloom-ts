# Code style

- Use single quotes for TypeScript string literals, including import paths.
- Use template literals for string interpolation.

# Test layout

- Place tests beside the code they exercise under `src/`.
- Use `<module>.test.ts` for tests that cover a module as a whole, such as `src/lake/lake.test.ts`.
- Use `<SourceFile>.test.ts` for tests focused on one source file. Match the source filename and casing, as in `src/lake/LakeAnalyzer.test.ts` for `src/lake/LakeAnalyzer.ts`.
- Keep repository-level suites, such as browser, package, and compatibility tests, under `tests/`.
