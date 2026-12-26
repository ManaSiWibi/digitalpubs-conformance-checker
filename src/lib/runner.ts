import EpubWorker from '../workers/epub.worker?worker';
import PdfWorker from '../workers/pdf.worker?worker';
import type { CheckRequest, CheckResponse } from './protocol';

export type Kind = 'epub' | 'pdf';

export function kindOf(name: string): Kind | undefined {
  const extension = name.slice(name.lastIndexOf('.') + 1).toLowerCase();
  return extension === 'epub' || extension === 'pdf' ? extension : undefined;
}

const workers: Partial<Record<Kind, Worker>> = {};
let cancelCurrent: (() => void) | undefined;

/** Runs one check; the caller must not start another before this one settles. */
export function check(kind: Kind, request: CheckRequest): Promise<CheckResponse> {
  const worker = (workers[kind] ??= kind === 'epub' ? new EpubWorker() : new PdfWorker());
  const { promise, resolve } = Promise.withResolvers<CheckResponse>();
  const finish = (response: CheckResponse, discard: boolean) => {
    cancelCurrent = undefined;
    // A failed, crashed or cancelled worker is dropped; the next check starts a fresh one.
    if (discard) {
      worker.terminate();
      delete workers[kind];
    }
    resolve(response);
  };
  worker.onmessage = (event: MessageEvent<CheckResponse>) => finish(event.data, 'error' in event.data);
  worker.onerror = (event) =>
    finish({ error: event.message || 'The checker crashed, possibly from lack of memory.' }, true);
  cancelCurrent = () => finish({ error: 'Cancelled.' }, true);
  worker.postMessage(request);
  return promise;
}

export function cancel(): void {
  cancelCurrent?.();
}
