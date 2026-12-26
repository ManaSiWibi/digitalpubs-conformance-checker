import type { EpubCheckResult } from 'epubcheck-standalone';
import type { ValidationReport } from '@typfolio/verapdf-wasm';

export type Severity = 'fatal' | 'error' | 'warning' | 'info';

export interface Finding {
  severity: Severity;
  code: string;
  message: string;
  /** Exact number of occurrences; `locations` may list fewer. */
  count: number;
  locations: string[];
}

export interface Section {
  standard: string;
  passed: boolean;
  findings: Finding[];
}

export interface Report {
  file: string;
  size: number;
  engine: string;
  checkedAt: string;
  sections: Section[];
  notes: string[];
}

export const MAX_LOCATIONS = 20;

const RANK: Record<Severity, number> = { fatal: 0, error: 1, warning: 2, info: 3 };
const SEVERITIES: Record<string, Severity> = { FATAL: 'fatal', ERROR: 'error', WARNING: 'warning', INFO: 'info' };

/** Groups EPUBCheck messages by id and text. USAGE and SUPPRESSED messages are dropped. */
export function epubSection(result: Pick<EpubCheckResult, 'valid' | 'messages'>): Section {
  const groups = new Map<string, Finding>();
  for (const m of result.messages) {
    const severity = SEVERITIES[m.severity];
    if (!severity) continue;
    const key = `${m.severity}\0${m.id}\0${m.message}`;
    let finding = groups.get(key);
    if (!finding) {
      finding = { severity, code: m.id, message: m.message, count: 0, locations: [] };
      groups.set(key, finding);
    }
    finding.count++;
    if (m.path && finding.locations.length < MAX_LOCATIONS) {
      finding.locations.push(m.line > 0 ? `${m.path}:${m.line}:${m.column}` : m.path);
    }
  }
  return {
    standard: 'EPUB (EPUBCheck)',
    passed: result.valid,
    findings: [...groups.values()].sort((a, b) => RANK[a.severity] - RANK[b.severity]),
  };
}

export function flavourName(flavour: string): string {
  if (flavour.startsWith('ua')) return `PDF/UA-${flavour.slice(2)}`;
  if (flavour.startsWith('wt')) return `WTPDF 1.0 ${flavour === 'wt1a' ? 'Accessibility' : 'Reuse'}`;
  return `PDF/A-${flavour}`;
}

export function pdfSection(report: ValidationReport): Section {
  return {
    standard: flavourName(report.flavour),
    passed: report.compliant,
    findings: report.failedRules.map((rule) => ({
      severity: 'error',
      code: `${rule.specification} ${rule.clause}-${rule.test}`,
      message: rule.message,
      count: rule.failedChecks,
      locations: rule.checks.map((c) => (c.error ? `${c.error} (${c.context})` : c.context)),
    })),
  };
}

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escape = (text: string) => text.replace(/[&<>"]/g, (c) => ESCAPES[c]!);

/** A standalone HTML document; every value taken from the checked file is escaped. */
export function toHtml(report: Report): string {
  const sections = report.sections
    .map((section) => {
      const items = section.findings
        .map(
          (f) =>
            `<li><b>${f.severity.toUpperCase()}</b> <code>${escape(f.code)}</code> (${f.count}×) ${escape(f.message)}` +
            `<ul>${f.locations.map((l) => `<li><code>${escape(l)}</code></li>`).join('')}</ul></li>`,
        )
        .join('');
      return `<h2>${escape(section.standard)}: ${section.passed ? 'passed' : 'failed'}</h2><ul>${items}</ul>`;
    })
    .join('');
  const notes = report.notes.map((n) => `<p>${escape(n)}</p>`).join('');
  return (
    `<!doctype html><html lang="en"><meta charset="utf-8"><title>Conformance report: ${escape(report.file)}</title>` +
    `<style>body{font:16px/1.5 system-ui;max-width:60rem;margin:2rem auto;padding:0 1rem;overflow-wrap:anywhere}</style>` +
    `<h1>${escape(report.file)}</h1><p>${escape(report.engine)}, checked ${escape(report.checkedAt)}</p>${notes}${sections}</html>`
  );
}
