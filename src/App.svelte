<script lang="ts">
  import { flavours } from '@typfolio/verapdf-wasm';
  import { registerSW } from 'virtual:pwa-register';
  import type { Profile } from './lib/engines';
  import type { CheckResponse } from './lib/protocol';
  import { flavourName, toHtml, type Report } from './lib/report';
  import { cancel, check, kindOf } from './lib/runner';

  interface Item {
    id: number;
    file: File;
    profile: Profile;
    status: 'queued' | 'checking' | 'done';
    response?: CheckResponse;
  }

  let items = $state<Item[]>([]);
  let profile = $state<Profile>('auto');
  let dragging = $state(false);
  let offlineReady = $state(false);
  let running = false;
  let nextId = 0;

  registerSW({ onOfflineReady: () => (offlineReady = true) });
  navigator.serviceWorker?.ready.then(() => (offlineReady = true));

  function add(files: FileList | null | undefined) {
    for (const file of files ?? []) {
      const item: Item = { id: nextId++, file, profile, status: 'queued' };
      if (!kindOf(file.name)) {
        item.status = 'done';
        item.response = { error: 'Only .pdf and .epub files can be checked.' };
      }
      items.push(item);
    }
    void drain();
  }

  async function drain() {
    if (running) return;
    running = true;
    let item: Item | undefined;
    while ((item = items.find((i) => i.status === 'queued'))) {
      item.status = 'checking';
      // $state.snapshot would clone the File; it is a host object and is passed through as is.
      item.response = await check(kindOf(item.file.name)!, { file: item.file, profile: item.profile });
      item.status = 'done';
    }
    running = false;
  }

  function download(report: Report, format: 'json' | 'html') {
    const body = format === 'json' ? JSON.stringify(report, null, 2) : toHtml(report);
    const type = format === 'json' ? 'application/json' : 'text/html';
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([body], { type }));
    link.download = `${report.file}.report.${format}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 0);
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    dragging = false;
    add(event.dataTransfer?.files);
  }
</script>

<svelte:window
  ondragover={(e) => {
    e.preventDefault();
    dragging = true;
  }}
  ondragleave={(e) => {
    if (!e.relatedTarget) dragging = false;
  }}
  ondrop={drop}
/>

<main>
  <h1>PDF and EPUB conformance checker</h1>
  <p>Files are checked on your device and are never uploaded.</p>
  <p class="muted" role="status">
    {#if !isSecureContext}
      Offline use needs HTTPS.
    {:else if offlineReady}
      Ready to work offline.
    {:else}
      Offline use is available once the checkers finish downloading.
    {/if}
  </p>

  <label class={['drop', { dragging }]}>
    <strong>Drop .pdf or .epub files here</strong>
    <span>or choose files</span>
    <input
      type="file"
      accept=".pdf,.epub"
      multiple
      onchange={(e) => {
        add(e.currentTarget.files);
        e.currentTarget.value = '';
      }}
    />
  </label>

  <label>
    PDF standard
    <select bind:value={profile}>
      <option value="auto">Automatic (what the file declares)</option>
      {#each flavours as flavour (flavour)}
        <option value={flavour}>{flavourName(flavour)}</option>
      {/each}
    </select>
  </label>

  {#each items.toReversed() as item (item.id)}
    <article aria-busy={item.status !== 'done'}>
      {const report = $derived(item.response && 'report' in item.response ? item.response.report : undefined)}
      <h2>{item.file.name}</h2>
      {#if item.status === 'queued'}
        <p>Waiting…</p>
      {:else if item.status === 'checking'}
        <p role="status">Checking… <button onclick={cancel}>Cancel</button></p>
      {:else if item.response && 'error' in item.response}
        <p class="fail" role="alert">Could not check: {item.response.error}</p>
      {:else if report}
        <p class="muted">{report.engine}</p>
        {#each report.notes as note (note)}
          <p class="muted">{note}</p>
        {/each}
        {#each report.sections as section (section.standard)}
          <h3 class={[section.passed ? 'pass' : 'fail']}>
            {section.standard}: {section.passed ? 'passed' : 'failed'}
          </h3>
          {#each section.findings as finding, index (index)}
            <details>
              <summary>
                <span class={finding.severity}>{finding.severity}</span>
                <code>{finding.code}</code>
                {finding.message}
                <span class="muted">×{finding.count}</span>
              </summary>
              <ul>
                {#each finding.locations as location, i (i)}
                  <li><code>{location}</code></li>
                {/each}
              </ul>
              {#if finding.count > finding.locations.length && finding.locations.length}
                <p class="muted">First {finding.locations.length} of {finding.count} shown.</p>
              {/if}
            </details>
          {/each}
        {/each}
        <p>
          <button onclick={() => download(report, 'html')}>Download HTML report</button>
          <button onclick={() => download(report, 'json')}>Download JSON report</button>
        </p>
      {/if}
    </article>
  {/each}

  <footer class="muted">
    Uses <a href="https://www.w3.org/publishing/epubcheck/">EPUBCheck</a> and
    <a href="https://verapdf.org/">veraPDF</a>.
    <a href="/licenses/index.txt">Third-party licences</a>
  </footer>
</main>
