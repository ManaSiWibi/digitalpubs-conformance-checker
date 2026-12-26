/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

declare module '@typfolio/verapdf-wasm/provenance' {
  const provenance: { verapdf: string };
  export default provenance;
}
