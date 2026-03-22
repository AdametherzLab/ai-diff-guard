import * as path from 'path';
import type {
  DiffHunk,
  DiffFile,
  DiffLine,
  ImportFinding,
  DuplicateFinding,
  ConventionFinding,
  AnalyzerConfig,
  ConventionRule,
  Severity,
  FilePath,
} from '../types.js';

/**
 * Extract new import/require statements from added diff lines.
 * @param hunks - Diff hunks to analyze for import statements
 * @param filePath - Path of the file being analyzed (for context)
 * @returns Array of import findings with module names and import types
 * @example
 * const findings = extractImports(diffHunks, createFilePath('./src/index.ts'));
 */
export function extractImports(
  hunks: readonly DiffHunk[],
  filePath: FilePath
): readonly ImportFinding[] {
  const findings: ImportFinding[] = [];
  
  if (!hunks.length) return findings;

  const patterns = [
    { regex: /import\s+.*?from\s+['"]([^'"]+)['"]/g, type: 'esm' as const },
    { regex: /import\s*\(\s*['"]([^'"]+)['"]\s*\)/g, type: 'dynamic' as const },
    { regex: /require\s*\(\s*['"]([^'"]+)['"]\s*\)/g, type: 'cjs' as const },
  ];

  for (const hunk of hunks) {
    for (const line of hunk.lines) {
      if (line.type !== 'added') continue;

      for (const { regex, type } of patterns) {
        regex.lastIndex = 0;
        let match: RegExpExecArray | null;
        while ((match = regex.exec(line.content)) !== null) {
          if (match[1]) {
            findings.push({
              type: 'import',
              severity: Severity.Info,
              filePath,
              lineNumber: line.lineNumberInFile,
              message: `New ${type} import detected: ${match[1]}`,
              moduleName: match[1],
              importType: type,
            } satisfies ImportFinding);
          }
        }
      }
    }
  }

  return findings;
}

/**
 * Normalize code content for similarity comparison by removing whitespace.
 */
function normalizeContent(content: string): string {
  return content.replace(/\s+/g, '').toLowerCase();
}

/**
 * Calculate similarity ratio between two strings using Levenshtein distance.
 * @returns Similarity score between 0 (completely different) and 1 (identical)
 */
function calculateSimilarity(a: string, b: string): number {
  if (a === b) return 1;
  if (!a.length || !b.length) return 0;
  
  const matrix: number[][] = Array(b.length + 1).fill(null).map(() => []);
  
  for (let i = 0; i <= b.length; i++) matrix[0][i] = i;
  for (let j = 0; j <= a.length; j++) matrix[j][0] = j;
  
  for (let j = 1; j <= a.length; j++) {
    for (let i = 1; i <= b.length; i++) {
      const cost = a[j - 1] === b[i - 1] ? 0 : 1;
      matrix[j][i] = Math.min(
        matrix[j][i - 1] + 1,
        matrix[j - 1][i] + 1,
        matrix[j - 1][i - 1] + cost
      );
    }
  }
  
  const distance = matrix[a.length][b.length];
  return 1 - distance / Math.max(a.length, b.length);
}

/**
 * Extract function name from a code line using common patterns.
 * @returns Function name or undefined if no function pattern matched
 */
function extractFunctionName(line: string): string | undefined {
  const patterns = [
    /function\s+(\w+)/,
    /(\w+)\s*=\s*.*=>/,
    /(\w+)\s*\([^)]*\)\s*{/,
    /async\s+function\s+(\w+)/,
  ];
  
  for (const pattern of patterns) {
    const match = line.match(pattern);
    if (match?.[1]) return match[1];
  }
  return undefined;
}

/**
 * Detect duplicate or highly similar functions across diff files.
 * Compares normalized content of added lines against previously seen signatures.
 * @param files - Diff files containing added code to analyze
 * @param config - Configuration including minSimilarityThreshold (0-1)
 * @returns Array of duplicate findings with similarity scores
 * @throws {RangeError} If minSimilarityThreshold is outside valid range [0, 1]
 * @example
 * const duplicates = detectDuplicates(diffFiles, { minSimilarityThreshold: 0.8, ... });
 */
export function detectDuplicates(
  files: readonly DiffFile[],
  config: AnalyzerConfig
): readonly DuplicateFinding[] {
  if (config.minSimilarityThreshold < 0 || config.minSimilarityThreshold > 1) {
    throw new RangeError('minSimilarityThreshold must be between 0 and 1');
  }

  const findings: DuplicateFinding[] = [];
  const signatures = new Map<string, { content: string; path: string; line: number; name?: string }>();

  for (const file of files) {
    if (!file.newPath) continue;

    for (const hunk of file.hunks) {
      for (const line of hunk.lines) {
        if (line.type !== 'added') continue;
        
        const content = line.content.trim();
        if (content.length < 10) continue;
        
        const normalized = normalizeContent(content);
        const funcName = extractFunctionName(content);

        for (const [, existing] of signatures) {
          const similarity = calculateSimilarity(normalized, existing.content);
          if (similarity >= config.minSimilarityThreshold) {
            findings.push({
              type: 'duplicate',
              severity: similarity > 0.9 ? Severity.Error : Severity.Warning,
              filePath: file.newPath as FilePath,
              lineNumber: line.lineNumberInFile,
              message: `Similar to ${existing.name || 'function'} in ${path.basename(existing.path)}:${existing.line} (${(similarity * 100).toFixed(0)}% match)`,
              similarityScore: Math.round(similarity * 100) / 100,
              matchedFilePath: existing.path,
              matchedLineNumber: existing.line,
              functionName: funcName,
            } satisfies DuplicateFinding);
          }
        }

        signatures.set(`${file.newPath}:${line.lineNumberInFile}`, {
          content: normalized,
          path: file.newPath,
          line: line.lineNumberInFile,
          name: funcName,
        });
      }
    }
  }

  return findings;
}

/**
 * Check added lines against convention rules for pattern violations.
 * Reports lines that do not match the expected convention patterns.
 * @param files - Diff files to analyze
 * @param rules - Convention rules to validate against
 * @returns Array of convention violation findings
 * @example
 * const violations = checkConventions(diffFiles, conventionRules);
 */
export function checkConventions(
  files: readonly DiffFile[],
  rules: readonly ConventionRule[]
): readonly ConventionFinding[] {
  const findings: ConventionFinding[] = [];

  for (const file of files) {
    if (!file.newPath) continue;

    for (const hunk of file.hunks) {
      for (const line of hunk.lines) {
        if (line.type !== 'added') continue;

        for (const rule of rules) {
          if (rule.pattern.test(line.content)) continue;
          
          findings.push({
            type: 'convention',
            conventionType: rule.type,
            expectedPattern: rule.pattern.source,
            actualPattern: line.content.trim().slice(0, 50),
            severity: rule.severity,
            filePath: file.newPath as FilePath,
            lineNumber: line.lineNumberInFile,
            message: `${rule.description} at line ${line.lineNumberInFile}`,
          } satisfies ConventionFinding);
        }
      }
    }
  }

  return findings;
}