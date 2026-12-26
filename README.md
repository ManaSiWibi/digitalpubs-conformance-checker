# PDF and EPUB conformance checker

A static web app that checks files on the user's device. Nothing is uploaded.

- EPUB: [EPUBCheck](https://www.w3.org/publishing/epubcheck/), via `epubcheck-standalone`.
- PDF: [veraPDF](https://verapdf.org/) (PDF/A-1 to 4, PDF/UA-1 and 2, WTPDF), via `@typfolio/verapdf-wasm`.

Not covered: EPUB accessibility auditing (DAISY Ace). PDF/UA results are machine checks only.

## Develop

Needs [Bun](https://bun.sh).

```sh
bun install
bun run dev
bun run check      # types
bun test src       # report logic and both engines
bunx playwright install chromium firefox webkit
bun run e2e        # builds, then tests in real browsers
```

## Deploy

`bun run build` writes a static site to `dist/`. Serve it over HTTPS from the root of a domain.

`public/_headers` holds the security headers in Netlify's format. On another server, send the same headers on
**every** response (the workers need the Content-Security-Policy too), and serve `.wasm` as `application/wasm`
with compression on. The first visit downloads both checkers, about 14 MB compressed.

## Browser support

The PDF checker needs WebAssembly exception handling with `exnref` (recent Chrome, Firefox and Safari).

## Licence limits
The Unlicense in `LICENSE` covers this project's own code only. EPUBCheck, veraPDF and everything else it depends on
keep their own licences.


The veraPDF binary contains Oracle's GraalVM runtime under the GraalVM Free Terms and Conditions: free to use and
redistribute unmodified, **but not as part of something a fee is charged for**. Replace the PDF engine before
charging for this app. Notices are published at `/licenses/index.txt`.
