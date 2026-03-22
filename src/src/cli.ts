import * as path from "path";
import * as fs from "fs";
import { spawn } from "child_process";
import type { CliOptions, AnalysisReport, AnalyzerConfig, Severity, Finding } from "./types.js";

const Colors = { reset: "\x1b[0m", red: "\x1b[31m", yellow: "\x1b[33m", blue: "\x1b[34m", green: "\x1b[32m", gray: "\x1b[90m", bold: "\x1b[1m" } as const;

function parseArgs(args: readonly string[]): CliOptions {
  let staged = false, fromRef: string | undefined, toRef: string | undefined, configPath: string | undefined;
  let outputFormat: 'json' | 'pretty' | 'silent' = 'pretty';
  let failOnError = false, failOnWarning = false;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--staged') staged = true;
    else if (arg === '--from') fromRef = args[++i];
    else if (arg === '--to') toRef = args[++i];
    else if (arg === '--config') configPath = args[++i];
    else if (arg === '-o' || arg === '--output') outputFormat = args[++i] as typeof outputFormat;
    else if (arg === '--fail-on') {
      const sev = args[++i];
      if (sev === 'error') failOnError = true;
      else if (sev === 'warning') { failOnWarning = true; failOnError = true; }
    }
    else if (arg === '--help') {
      console.log('Usage: ai-diff-guard [--staged|--from ref [--to ref]] [--config path] [-o json|pretty|silent] [--fail-on error|warning]');
      process.exit(0);
    }
  }
  
  if (staged && (fromRef || toRef)) throw new Error('Cannot use --staged with --from or --to');
  
  return { staged, fromRef, toRef, configPath, outputFormat, failOnError, failOnWarning } satisfies CliOptions;
}

async function readStdin(): Promise<string> {
  if (process.stdin.isTTY) return '';
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf-8');
}

async function getGitDiff(options: CliOptions): Promise<string> {
  const args = ['diff'];
  if (options.staged) args.push('--staged');
  else if (options.fromRef) args.push(options.toRef ? `${options.fromRef}..${options.toRef}` : options.fromRef);
  
  return new Promise((resolve, reject) => {
    const child = spawn('git', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = '';
    child.stdout.on('data', d => stdout += d);
    child.stderr.on('data', d => stderr += d);
    child.on('close', c => c === 0 ? resolve(stdout) : reject(new Error(`git diff failed: ${stderr}`)));
  });
}

function loadConfig(configPath?: string): AnalyzerConfig {
  const defaults: AnalyzerConfig = {
    rootDir: process.cwd(),
    includePatterns: ['**/*.ts', '**/*.tsx', '**/*.js', '**/*.jsx'],
    excludePatterns: ['node_modules/**', 'dist/**', 'build/**'],
    minSimilarityThreshold: 0.8,
    maxLineLength: 120,
    conventionRules: []
  };
  
  if (!configPath) return defaults;
  
  const fullPath = path.resolve(configPath);
  if (!fs.existsSync(fullPath)) throw new Error(`Config file not found: ${fullPath}`);
  
  const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf-8')) as Partial<AnalyzerConfig>;
  return {
    ...defaults,
    ...parsed,
    conventionRules: parsed.conventionRules?.map(r => ({ ...r, pattern: new RegExp(r.pattern) })) ?? []
  } satisfies AnalyzerConfig;
}

function formatPretty(report: AnalysisReport): string {
  if (report.findings.length === 0) return `${Colors.green}✓ No issues found${Colors.reset}`;
  
  const lines: string[] = [`${Colors.bold}AI Diff Guard Report${Colors.reset}`, ''];
  const bySeverity = new Map<Severity, Finding[]>();
  
  for (const f of report.findings) {
    const arr = bySeverity.get(f.severity) ?? [];
    arr.push(f);
    bySeverity.set(f.severity, arr);
  }
  
  for (const sev of ['error', 'warning', 'info'] as Severity[]) {
    const findings = bySeverity.get(sev) ?? [];
    if (findings.length === 0) continue;
    
    const color = sev === 'error' ? Colors.red : sev === 'warning' ? Colors.yellow : Colors.blue;
    const icon = sev === 'error' ? '✗' : sev === 'warning' ? '⚠' : 'ℹ';
    lines.push(`${color}${icon} ${sev.toUpperCase()} (${findings.length})${Colors.reset}`);
    
    for (const f of findings) {
      const msg = (f as Finding & { message: string }).message;
      const fp = (f as Finding & { filePath?: string }).filePath;
      const ln = (f as Finding & { lineNumber?: number }).lineNumber;
      lines.push(`  ${msg}${fp ? ` ${Colors.gray}${fp}:${ln ?? 1}${Colors.reset}` : ''}`);
    }
  }
  
  return lines.join('\n');
}

function getExitCode(report: AnalysisReport, options: CliOptions): number {
  if (!options.failOnError) return 0;
  if (report.findings.some(f => f.severity === 'error')) return 1;
  if (options.failOnWarning && report.findings.some(f => f.severity === 'warning')) return 1;
  return 0;
}

/**
 * Execute CLI analysis with provided arguments.
 * @param args - Command line arguments (excluding node path and script)
 * @returns Exit code (0 for success