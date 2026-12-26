import { EPUBCHECK_VERSION, validate, type ValidateSource } from 'epubcheck-standalone';
import type { Flavour, Validator } from '@typfolio/verapdf-wasm';
import { epubSection, flavourName, pdfSection, type Report } from './report';

/** `auto` checks what the file declares, falling back to these. */
export const FALLBACK_FLAVOURS: Flavour[] = ['ua1', '2b'];
export type Profile = 'auto' | Flavour;

export async function checkEpub(source: ValidateSource, name: string, size: number): Promise<Report> {
  const result = await validate(source, { name });
  // A crash inside the engine also exits non-zero, but with nothing to show for it: that is not a verdict.
  if (!result.valid && !result.messages.some((m) => m.severity === 'ERROR' || m.severity === 'FATAL')) {
    throw new Error(`EPUBCheck did not complete. ${result.stderr.trim().split('\n')[0]}`);
  }
  return {
    file: name,
    size,
    engine: `EPUBCheck ${EPUBCHECK_VERSION}`,
    checkedAt: new Date().toISOString(),
    sections: [epubSection(result)],
    notes: [],
  };
}

export function checkPdf(
  validator: Validator,
  pdf: Uint8Array,
  name: string,
  profile: Profile,
  veraVersion: string,
): Report {
  const notes: string[] = [];
  let flavours: Flavour[];
  if (profile !== 'auto') {
    flavours = [profile];
  } else {
    flavours = validator.detectFlavours(pdf);
    if (flavours.length === 0) {
      flavours = FALLBACK_FLAVOURS;
      notes.push(
        `The file declares no PDF/A or PDF/UA conformance, so it was checked against ${flavours.map(flavourName).join(' and ')}.`,
      );
    }
  }
  const results = flavours.map((flavour) => validator.validate(pdf, { flavour }));
  for (const result of results) {
    for (const log of result.logs) {
      const note = `veraPDF ${log.level.toLowerCase()}: ${log.message}`;
      if (!notes.includes(note)) notes.push(note);
    }
  }
  notes.push('Machine checks only: passing PDF/UA does not prove that a document is accessible.');
  return {
    file: name,
    size: pdf.byteLength,
    engine: `veraPDF ${veraVersion}`,
    checkedAt: new Date().toISOString(),
    sections: results.map(pdfSection),
    notes,
  };
}
