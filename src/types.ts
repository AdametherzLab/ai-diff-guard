/**
 * Central type definitions for ai-diff-guard.
 * Core data structures for diff parsing, analysis results, and configuration.
 * @module
 */

/** Severity levels for findings, ordered from lowest to highest impact. */
export enum Severity {
  Info = 'info',
  Warning = 'warning',
  Error = 'error',
}

/** Represents a single line within a diff hunk. */
export interface DiffLine {
  readonly type: 'added' | 'removed' | 'context';
  readonly content: string;
  readonly lineNumberInFile: number;
  readonly lineNumberInHunk: number;
}

/** Represents a hunk (contiguous block of changes) within a file diff. */
export interface DiffHunk {
  readonly oldStart: number;
  readonly oldLines: number;
  readonly newStart: number;
  readonly newLines: number;
  readonly header: string;
  readonly lines: readonly DiffLine[];
}

/** Represents the diff of a single file, including metadata and change hunks. */
export interface DiffFile {
  readonly oldPath: string | null;
  readonly newPath: string | null;
  readonly isNew: boolean;
  readonly isDeleted: boolean;
  readonly isRename: boolean;
  readonly hunks: readonly DiffHunk[];
}

/** Base properties shared by all finding types. */
interface BaseFinding {
  readonly severity: Severity;
  readonly message: string;
  readonly filePath: string;
  readonly lineNumber: number;
}

/** Finding indicating a new import/require statement was added. */
export interface ImportFinding extends BaseFinding {
  readonly type: 'import';
  readonly moduleName: string;
  readonly importType: 'esm' | 'cjs' | 'dynamic';
}

/** Finding indicating potentially duplicated logic detected. */
export interface DuplicateFinding extends BaseFinding {
  readonly type: 'duplicate';
  readonly similarityScore: number;
  readonly matchedFilePath: string;
  readonly matchedLineNumber: number;
  readonly functionName?: string;
}

/** Finding indicating a deviation from established conventions. */
export interface ConventionFinding extends BaseFinding {
  readonly type: 'convention';
  readonly conventionType: 'naming' | 'structure' | 'pattern';
  readonly expectedPattern: string;
  readonly actualPattern: string;
}

/** Discriminated union of all possible analysis findings. */
export type Finding = ImportFinding | DuplicateFinding | ConventionFinding;

/** Summary statistics for an analysis run. */
export interface AnalysisSummary {
  readonly totalFiles: number;
  readonly totalAdditions: number;
  readonly totalDeletions: number;
  readonly importsAdded: number;
  readonly duplicatesFound: number;
  readonly conventionViolations: number;
}

/** Complete analysis report containing all findings from a diff scan. */
export interface AnalysisReport {
  readonly scannedFiles: readonly string[];
  readonly findings: readonly Finding[];
  readonly summary: AnalysisSummary;
  readonly generatedAt: Date;
  readonly durationMs: number;
}

/** Rule definition for convention checking. */
export interface ConventionRule {
  readonly id: string;
  readonly type: 'naming' | 'structure' | 'pattern';
  readonly pattern: RegExp;
  readonly description: string;
  readonly severity: Severity;
}

/** Configuration options for the diff analyzer. */
export interface AnalyzerConfig {
  readonly rootDir: string;
  readonly includePatterns: readonly string[];
  readonly excludePatterns: readonly string[];
  readonly minSimilarityThreshold: number;
  readonly maxLineLength: number;
  readonly conventionRules: readonly ConventionRule[];
}

/** CLI command line options interface. */
export interface CliOptions {
  readonly staged: boolean;
  readonly fromRef?: string;
  readonly toRef?: string;
  readonly configPath?: string;
  readonly outputFormat: 'json' | 'pretty' | 'silent';
  readonly failOnError: boolean;
  readonly failOnWarning: boolean;
}

/** Branded type for validated file paths. */
export type FilePath = string & { readonly __brand: 'FilePath' };

/** Branded type for git commit hashes. */
export type CommitHash = string & { readonly __brand: 'CommitHash' };

/**
 * Creates a branded FilePath type from a string.
 * @param path - The file path string to brand
 * @returns Branded FilePath type
 * @example
 * const path = createFilePath('./src/index.ts');
 */
export function createFilePath(path: string): FilePath {
  return path as FilePath;
}

/**
 * Creates a branded CommitHash type from a string.
 * @param hash - The commit hash string to brand
 * @returns Branded CommitHash type
 * @example
 * const hash = createCommitHash('abc123');
 */
export function createCommitHash(hash: string): CommitHash {
  return hash as CommitHash;
}