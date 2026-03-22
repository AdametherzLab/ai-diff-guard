/**
 * AI Diff Guard - Public API
 * 
 * Programmatic interface for analyzing git diffs and detecting
 * architectural patterns, dependencies, and duplication in AI-generated code.
 * 
 * @example
 * ```typescript
 * import { parseDiff, extractNewImports, detectDuplicateFunctions } from "ai-diff-guard";
 * 
 * const diff = parseDiff(gitDiffOutput);
 * const imports = extractNewImports(diff);
 * const duplicates = detectDuplicateFunctions(diff);
 * ```
 */

export { parseDiff, extractAddedLines } from "./diff-parser.js";
export { extractNewImports, detectDuplicateFunctions } from "./pattern-detector.js";
export { runCli } from "./cli.js";
export type * from "./types.js";