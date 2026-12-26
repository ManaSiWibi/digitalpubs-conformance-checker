import { createValidator, type Validator } from '@typfolio/verapdf-wasm';
import wasmUrl from '@typfolio/verapdf-wasm/verapdf.wasm?url';
import provenance from '@typfolio/verapdf-wasm/provenance';
import { checkPdf } from '../lib/engines';
import type { CheckRequest, CheckResponse } from '../lib/protocol';

let validator: Promise<Validator> | undefined;

async function start(): Promise<Validator> {
  const response = await fetch(wasmUrl);
  if (!response.ok) throw new Error(`Could not load the PDF engine (HTTP ${response.status}).`);
  return createValidator({ wasm: await response.arrayBuffer() });
}

self.onmessage = async ({ data: { file, profile } }: MessageEvent<CheckRequest>) => {
  let response: CheckResponse;
  try {
    validator ??= start();
    const ready = await validator;
    const pdf = new Uint8Array(await file.arrayBuffer());
    response = { report: checkPdf(ready, pdf, file.name, profile, provenance.verapdf) };
  } catch (error) {
    response = { error: error instanceof Error ? error.message : String(error) };
  }
  self.postMessage(response);
};
