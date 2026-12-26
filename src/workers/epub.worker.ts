import { configureEngine } from 'epubcheck-standalone';
import { blob } from 'epubcheck-standalone/plugins';
import engineUrl from 'epubcheck-standalone/epubcheck-engine.js?url';
import { checkEpub } from '../lib/engines';
import type { CheckRequest, CheckResponse } from '../lib/protocol';

configureEngine({ url: engineUrl });

// EPUBCheck needs randomUUID, which browsers only provide on HTTPS and localhost; getRandomValues is always there.
crypto.randomUUID ??= () => {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

self.onmessage = async ({ data: { file } }: MessageEvent<CheckRequest>) => {
  let response: CheckResponse;
  try {
    response = { report: await checkEpub(blob(file), file.name, file.size) };
  } catch (error) {
    response = { error: error instanceof Error ? error.message : String(error) };
  }
  self.postMessage(response);
};
