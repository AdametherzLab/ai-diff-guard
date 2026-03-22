[![CI](https://github.com/AdametherzLab/ai-diff-guard/actions/workflows/ci.yml/badge.svg)](https://github.com/AdametherzLab/ai-diff-guard/actions) [![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue)](https://www.typescriptlang.org/) [![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

# ai-diff-guard 🛡️

Stop letting AI-generated code sneak architectural chaos into your codebase. This CLI scans your git diffs in milliseconds, catching duplicate functions, mystery imports, and pattern violations before they hit production.

## Features

- ⚡ **Blazing Fast**: Analyzes diffs in under 100ms — perfect for pre-commit hooks
- 🔍 **Smart Detection**: Finds copy-pasted functions, sneaky dependencies, and convention drift  
- 🎯 **CI/CD Ready**: Fails builds on architectural violations with configurable severity
- 🧩 **Zero Dependencies**: Pure TypeScript with zero external deps — just Node.js 20+ or Bun
- 🔧 **Flexible Output**: JSON, table, or human-readable formats for any workflow

## Installation

```bash
npm install -g @adametherzlab/ai-diff-guard
# or
bun add -g @adametherzlab/ai-diff-guard
```

## Quick Start

```bash
# Check staged changes before committing
ai-diff-guard --staged

# Fail CI if new imports or duplicates are detected
ai-diff-guard --staged --fail-on imports,duplicates --format json
```

## CLI Usage

### Basic Examples

```bash
# Analyze staged files (pre-commit hook)
ai-diff-guard --staged

# Compare two specific commits
ai-diff-guard --from abc123 --to def456

# Output as JSON for CI processing
ai-diff-guard --staged --format json

# Strict mode: fail on any imports, duplicates, or convention violations
ai-diff-guard --staged --fail-on imports,duplicates,conventions
```

### Sample Output

```
🛡️ ai-diff-guard Report
========================

📦 New Imports (2)
   src/utils.ts: import { someLib } from 'suspicious-package'
   src/api.ts: import * as crypto from 'node:crypto'

🔁 Duplicates Detected (1)
   src/helpers.ts: calculateTotal() matches src/cart.ts: calculateTotal() (94% similar)

✅ Convention Check: Passed
```

## Pre-commit Hook Setup

### Using Husky

```bash
npx husky add .husky/pre-commit "npx ai-diff-guard --staged --fail-on imports,duplicates"
```

### Raw Git Hook

Create `.git/hooks/pre-commit`:

```bash
#!/bin/sh
exec npx ai-diff-guard --staged --fail-on imports,duplicates
```

Don't forget to make it executable:
```bash
chmod +x .git/hooks/pre-commit
```

## CI Integration

### GitHub Actions

```yaml
name: Diff Guard
on: [pull_request]

jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: oven-sh/setup-bun@v1
      - run: bunx ai-diff-guard --from ${{ github.event.pull_request.base.sha }} --to ${{ github.event.pull_request.head.sha }} --fail-on imports,duplicates,conventions
```

### GitLab CI

```yaml
lint:diff:
  script:
    - npx ai-diff-guard --from $CI_MERGE_REQUEST_DIFF_BASE_SHA --to $CI_COMMIT_SHA --fail-on imports,duplicates
  only:
    - merge_requests
```

## Finding Categories

### 📦 Imports
New `import` or `require` statements introduced in the diff. Catches sneaky dependencies added by AI tools that might not be in your package.json or are from unexpected sources (e.g., a new HTTP client when you already use axios).

### 🔁 Duplicates  
### 📐 Conventions
## Configuration Options

| Flag | Description | Default |
|------|-------------|---------|
| `--staged` | Check staged changes only | `false` |
| `--from <hash>` | Base commit hash | `HEAD~1` |
| `--to <hash>` | Target commit hash | `HEAD` |
| `--fail-on <list>` | Comma-separated: imports,duplicates,conventions | (none) |
| `--format <type>` | Output format: human, json, table | `human` |
| `--threshold <0-1>` | Similarity threshold for duplicates | `0.8` |
| `--config <path>` | Path to config file | `.ai-diff-guard.json` |

## Programmatic API

```typescript
// REMOVED external import: import { parseDiff, extractNewImports, detectDuplicateFunctions, createFilePath } from '@adametherzlab/ai-diff-guard';
// REMOVED external import: import type { DiffFile, ImportFinding, DuplicateFinding } from '@adametherzlab/ai-diff-guard';

// Parse raw git diff output
const diffText: string = await Bun.$`git diff --staged`.text();
const files: DiffFile[] = parseDiff(diffText);

// Extract new imports from first file
if (files.length > 0) {
  const imports: ImportFinding[] = extractNewImports(
    files[0]!.hunks, 
    createFilePath('./src/index.ts')
  );
  console.log('New imports:', imports);
}

// Detect duplicate functions across all files
const duplicates: DuplicateFinding[] = detectDuplicateFunctions(files, {
  minSimilarityThreshold: 0.85
});
```

## API Reference

### `parseDiff(diffText: string): DiffFile[]`
```typescript
const files = parseDiff(await fs.readFile('diff.txt', 'utf-8'));
```

### `extractNewImports(hunks: DiffHunk[], filePath: FilePath): ImportFinding[]`
Extracts new import/require statements from added diff lines.
```typescript
const imports = extractNewImports(diffHunks, createFilePath('./src/app.ts'));
```

### `detectDuplicateFunctions(files: DiffFile[], config: DetectionConfig): DuplicateFinding[]`
```typescript
const dups = detectDuplicateFunctions(files, { minSimilarityThreshold: 0.8 });
```

### `runCli(): Promise<void>`
Executes the CLI interface. Parses `process.argv` and exits with code 1 if violations found (when `--fail-on` is used).
```typescript
await runCli(); // Usually called directly, not imported
```

### `createFilePath(path: string): FilePath`
```typescript
const path = createFilePath('./src/index.ts');
```

### `createCommitHash(hash: string): CommitHash`
```typescript
const hash = createCommitHash('abc123');
```

## Advanced Usage

```typescript
// REMOVED external import: import { parseDiff, checkConventions, createFilePath } from '@adametherzlab/ai-diff-guard';

const diff = parseDiff(process.stdin.read());

const violations = checkConventions(diff, {
  namingConvention: 'camelCase',
  maxLineLength: 100,
  forbiddenPatterns: [/console\.log/, /debugger;/]
});

if (violations.length > 0) {
  console.error('Convention violations:', violations);
  process.exit(1);
}
```

## Troubleshooting

**Git not found**
Ensure `git` is in your PATH. The tool shells out to `git diff` internally to fetch changes when `--staged` or commit ranges are specified.

**Empty diff / "No changes detected"**
- When using `--staged`: Ensure you have staged files (`git add .`)
- When using `--from`/`--to`: Verify the commit range is valid and exists
- Ensure you're running from within a git repository (check `git status`)

**False positives on duplicates**
Adjust the similarity threshold:
- `--threshold 0.95` for stricter matching (exact duplicates only)
- `--threshold 0.7` to catch more potential issues (similar logic patterns)

**ESM-only errors**
This package is ESM-only. If you see `ERR_REQUIRE_ESM`, ensure your `package.json` includes `"type": "module"` or use `.mjs` extensions.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md)

## License

MIT (c) [AdametherzLab](https://github.com/AdametherzLab)