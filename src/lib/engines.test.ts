import { describe, expect, test } from 'bun:test';
import { createValidator } from '@typfolio/verapdf-wasm';
import { memory } from 'epubcheck-standalone/plugins';
import { epub, pdf } from '../../tests/fixtures';
import { checkEpub, checkPdf } from './engines';
import { epubSection, MAX_LOCATIONS, toHtml } from './report';

const checkBook = (bytes: Uint8Array) => checkEpub(memory(bytes), 'book.epub', bytes.byteLength);

describe('EPUB', () => {
  test('a conforming book passes', async () => {
    const report = await checkBook(epub());
    expect(report.sections[0]).toMatchObject({ passed: true, findings: [] });
  }, 30_000);

  test('a broken link fails with its location', async () => {
    const section = (await checkBook(epub('<p><a href="missing.xhtml">x</a></p>'))).sections[0]!;
    expect(section.passed).toBe(false);
    const finding = section.findings.find((f) => f.code === 'RSC-007')!;
    expect(finding.locations[0]).toStartWith('nav.xhtml:1:');
  }, 30_000);

  test('a file that is not a zip fails', async () => {
    const report = await checkBook(new TextEncoder().encode('not a book'));
    expect(report.sections[0]!.passed).toBe(false);
  }, 30_000);

  test('an engine crash is an error, not a verdict', async () => {
    const { randomUUID } = crypto;
    crypto.randomUUID = undefined as never;
    try {
      await expect(checkBook(epub())).rejects.toThrow('EPUBCheck did not complete');
    } finally {
      crypto.randomUUID = randomUUID;
    }
  }, 30_000);

  test('repeated messages are counted exactly and their locations capped; fatal sorts first', () => {
    const base = { id: 'X-1', message: 'm', path: 'p', line: 1, column: 1 };
    const warnings = Array.from({ length: MAX_LOCATIONS + 5 }, () => ({ ...base, severity: 'WARNING' }));
    const messages = [...warnings, { ...base, severity: 'USAGE' }, { ...base, severity: 'FATAL', path: '' }];
    const { findings } = epubSection({ valid: false, messages: messages as never });
    expect(findings.map((f) => [f.severity, f.count, f.locations.length])).toEqual([
      ['fatal', 1, 0],
      ['warning', MAX_LOCATIONS + 5, MAX_LOCATIONS],
    ]);
  });
});

describe('PDF', () => {
  const loading = Bun.file(Bun.resolveSync('@typfolio/verapdf-wasm/verapdf.wasm', import.meta.dir))
    .arrayBuffer()
    .then((wasm) => createValidator({ wasm }));

  test('automatic mode falls back to PDF/UA-1 and PDF/A-2b; a chosen standard is used alone', async () => {
    const validator = await loading;
    const auto = checkPdf(validator, pdf(), 'a.pdf', 'auto', 'v');
    expect(auto.sections.map((s) => [s.standard, s.passed])).toEqual([
      ['PDF/UA-1', false],
      ['PDF/A-2b', false],
    ]);
    expect(auto.notes[0]).toContain('declares no PDF/A or PDF/UA conformance');
    const chosen = checkPdf(validator, pdf(), 'a.pdf', '1b', 'v');
    expect(chosen.sections.map((s) => s.standard)).toEqual(['PDF/A-1b']);
  }, 30_000);

  test('an unreadable file is an error, not a verdict', async () => {
    const validator = await loading;
    expect(() => checkPdf(validator, new TextEncoder().encode('nope'), 'a.pdf', 'auto', 'v')).toThrow();
  }, 30_000);
});

test('the HTML report escapes text taken from the checked file', () => {
  const html = toHtml({
    file: '<img src=x onerror=alert(1)>.pdf',
    size: 1,
    engine: 'e',
    checkedAt: 'now',
    notes: ['<script>'],
    sections: [
      {
        standard: 's',
        passed: false,
        findings: [{ severity: 'error', code: '"c"', message: '<b>m</b>', count: 1, locations: ['<i>'] }],
      },
    ],
  });
  for (const raw of ['<img', '<script>', '<b>m', '<i>']) expect(html).not.toContain(raw);
});
