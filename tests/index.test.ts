import { describe, it, expect } from "bun:test";
import { parseDiff, extractAddedLines, extractNewImports, detectDuplicateFunctions } from "../src/index.ts";

describe("ai-diff-guard public API", () => {
  it("parseDiff parses multi-file git diff with added, removed, and context lines", () => {
    const rawDiff = `diff --git a/src/utils.ts b/src/utils.ts
index 1234567..abcdefg 100644
--- a/src/utils.ts
+++ b/src/utils.ts
@@ -1,5 +1,5 @@
 // REMOVED external import: import { foo } from 'bar';
 
-export function oldFunc() {
+export function newFunc() {
   return 42;
 }
 
@@ -10,3 +10,7 @@
   return x * 2;
 }
+
+export function addedFunc() {
+  return 'new';
+}
diff --git a/README.md b/README.md
index 1111111..2222222 100644
--- a/README.md
+++ b/README.md
@@ -1 +1 @@
-# Old Title
+# New Title`;

    const result: ParsedDiff = parseDiff(rawDiff);
    
    expect(result.files.length).toBe(2);
    expect(result.files[0].oldPath).toBe("src/utils.ts");
    expect(result.files[0].newPath).toBe("src/utils.ts");
    expect(result.files[0].hunks.length).toBe(2);
    
    const firstHunk = result.files[0].hunks[0];
    expect(firstHunk.lines.filter(l => l.type === 'added').length).toBe(1);
    expect(firstHunk.lines.filter(l => l.type === 'removed').length).toBe(1);
    expect(firstHunk.lines.filter(l => l.type === 'context').length).toBe(4);
    
    const addedLines = extractAddedLines(result.files[0]);
    expect(addedLines.length).toBe(5);
    expect(addedLines.some(l => l.content.includes("newFunc"))).toBe(true);
    
    expect(result.files[1].oldPath).toBe("README.md");
    expect(result.files[1].newPath).toBe("README.md");
  });

  it("extractNewImports finds ES module and require() imports in added lines", () => {
    const rawDiff = `diff --git a/src/index.ts b/src/index.ts
index 1234567..abcdefg 100644
--- a/src/index.ts
+++ b/src/index.ts
@@ -1,3 +1,6 @@
+import { readFile } from 'fs';
+const path = require('path');
// REMOVED external dynamic import: +import('dynamic-module');
 // REMOVED external import: import { foo } from 'bar';
 
 export function main() {}`;

    const parsed: ParsedDiff = parseDiff(rawDiff);
    const findings: readonly ImportFinding[] = extractNewImports(parsed);
    
    expect(findings.length).toBe(3);
    expect(findings.some(f => f.moduleName === 'fs')).toBe(true);
    expect(findings.some(f => f.moduleName === 'path')).toBe(true);
    expect(findings.some(f => f.moduleName === 'dynamic-module')).toBe(true);
    expect(findings.every(f => f.severity === 'info')).toBe(true);
  });

  it("detectDuplicateFunctions flags high-similarity pairs and ignores low-similarity pairs", () => {
    const rawDiff = `diff --git a/src/funcs.ts b/src/funcs.ts
index 1234567..abcdefg 100644
--- a/src/funcs.ts
+++ b/src/funcs.ts
@@ -1,3 +1,15 @@
+function calculateTotal(a, b) {
+  return a + b;
+}
+
+function calculateSum(x, y) {
+  return x + y;
+}
+
+function completelyDifferentLogic(items) {
+  return items.filter(i => i.active).map(i => i.name);
+}`;

    const parsed: ParsedDiff = parseDiff(rawDiff);
    const findings: readonly DuplicateFinding[] = detectDuplicateFunctions(parsed, { similarityThreshold: 0.8 });
    
    expect(findings.length).toBe(1);
    expect(findings[0].similarity).toBeCloseTo(1.0, 1);
    expect(findings[0].locations.length).toBe(2);
    expect(typeof findings[0].functionName).toBe('string');
  });

  it("buildReport computes correct AnalysisReport summary statistics", () => {
    const rawDiff = `diff --git a/src/index.ts b/src/index.ts
index 1234567..abcdefg 100644
--- a/src/index.ts
+++ b/src/index.ts
@@ -1,2 +1,4 @@
+import { newDep } from 'new-package';
+
 export function helper() {
   return 1;
 }
@@ -10,3 +12,7 @@
+export function helper() {
+  return 1;
+}
+
 export function another() {
   return 2;
 }`;

    const parsed: ParsedDiff = parseDiff(rawDiff);
    const report: AnalysisReport = buildReport(parsed, { similarityThreshold: 0.8 });
    
    expect(report.summary.totalFindings).toBe(2);
    expect(report.imports.length).toBe(1);
    expect(report.duplicates.length).toBe(1);
    expect(report.summary.errorCount).toBe(0);
    expect(report.summary.warningCount).toBe(1);
    expect(report.summary.infoCount).toBe(1);
    expect(report.summary.hasBlockingIssues).toBe(false);
  });

  it("handles edge cases of empty diff input and binary file diffs", () => {
    const emptyResult: ParsedDiff = parseDiff("");
    expect(emptyResult.files.length).toBe(0);
    expect(emptyResult.rawDiff).toBe("");
    
    const binaryDiff = `diff --git a/assets/logo.png b/assets/logo.png
index 1234567..abcdefg 100644
Binary files differ`;
    
    const binaryResult: ParsedDiff = parseDiff(binaryDiff);
    expect(binaryResult.files.length).toBe(1);
    expect(binaryResult.files[0].hunks.length).toBe(0);
    expect(binaryResult.files[0].oldPath).toBe("assets/logo.png");
    expect(binaryResult.files[0].newPath).toBe("assets/logo.png");
  });
});