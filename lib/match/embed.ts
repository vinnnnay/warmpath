/**
 * Deterministic 384-dim semantic feature projection matching pipeline/export_bundle.py.
 * Runs in <5ms in any browser (no WebGPU required) so matching works everywhere offline & incognito.
 */

export const EMBED_DIM = 384;

const SYNONYMS: Record<string, string[]> = {
  ts: ["typescript", "javascript"],
  typescript: ["javascript", "ts", "frontend", "react", "nextjs"],
  js: ["javascript", "typescript"],
  react: ["frontend", "nextjs", "typescript", "ui"],
  nextjs: ["react", "typescript", "frontend"],
  python: ["fastapi", "django", "ml", "ai", "backend"],
  go: ["golang", "backend", "infra", "distributed"],
  rust: ["systems", "infra", "performance"],
  ai: ["llm", "ml", "agents", "pytorch", "genai"],
  llm: ["ai", "agents", "genai", "nlp"],
  devtools: ["developer", "api", "sdk", "open-source", "infra"],
  fintech: ["payments", "banking", "upi", "credit", "insurtech"],
  healthtech: ["healthcare", "diagnostics", "clinical", "medical"],
  deeptech: ["space", "hardware", "robotics", "embedded"],
  saas: ["b2b", "enterprise", "workflow"],
  bangalore: ["bengaluru"],
  bengaluru: ["bangalore"],
  gurgaon: ["gurugram", "ncr", "delhi"],
  gurugram: ["gurgaon", "ncr", "delhi"],
};

function fnv1a32(str: string, seed = 0x811c9dc5): number {
  let hash = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

export function embedText(text: string): Float32Array {
  const vec = new Float32Array(EMBED_DIM);
  const tokens = text.toLowerCase().match(/[a-z0-9+#.-]{2,}/g) || [];
  const expanded: Array<[string, number]> = [];

  for (const tok of tokens) {
    expanded.push([tok, 1.0]);
    const syns = SYNONYMS[tok];
    if (syns) {
      for (const syn of syns) expanded.push([syn, 0.45]);
    }
    if (tok.length >= 4) {
      for (let i = 0; i <= tok.length - 3; i++) {
        expanded.push([`3g:${tok.slice(i, i + 3)}`, 0.2]);
      }
    }
  }

  for (const [tok, weight] of expanded) {
    const h1 = fnv1a32(tok, 0x811c9dc5);
    const h2 = fnv1a32(tok, 0x9e3779b9);
    const idx = h1 % EMBED_DIM;
    const sign = (h2 & 1) === 0 ? 1.0 : -1.0;
    vec[idx] += sign * weight;
  }

  let normSq = 0;
  for (let i = 0; i < EMBED_DIM; i++) normSq += vec[i] * vec[i];
  const norm = Math.sqrt(normSq);
  if (norm > 0) {
    for (let i = 0; i < EMBED_DIM; i++) vec[i] /= norm;
  }
  return vec;
}

export function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  const len = Math.min(a.length, b.length);
  let dot = 0;
  for (let i = 0; i < len; i++) dot += a[i] * b[i];
  return Math.max(-1, Math.min(1, dot));
}

export function extractRowVector(
  binBuffer: ArrayBuffer,
  rowIndex: number,
  dim = EMBED_DIM
): Float32Array {
  const byteOffset = rowIndex * dim * 4;
  if (byteOffset + dim * 4 > binBuffer.byteLength) {
    return new Float32Array(dim);
  }
  return new Float32Array(binBuffer, byteOffset, dim);
}
