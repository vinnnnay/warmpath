import type {
  Claim,
  EmailCandidate,
  Person,
  Startup,
} from "@/lib/types";

export interface BundleMeta {
  generated_at: string;
  counts: {
    startups: number;
    people: number;
    claims: number;
    email_candidates: number;
    rejected_examples: number;
    email_status: Record<string, number>;
  };
  embedding_dim: number;
  embedding_index: Record<string, number>;
}

export interface RejectedStartup {
  id: string;
  name: string;
  url: string;
  city: string;
  total_score: number;
  rejection_reason: string;
}

export interface LoadedBundle {
  startups: Startup[];
  people: Person[];
  claims: Claim[];
  emailCandidates: EmailCandidate[];
  rejectedStartups: RejectedStartup[];
  meta: BundleMeta;
  embeddingsBin: ArrayBuffer | null;
}

let cachedBundle: Promise<LoadedBundle> | null = null;

export function loadStaticBundle(): Promise<LoadedBundle> {
  if (!cachedBundle) {
    cachedBundle = (async () => {
      const [
        startupsRes,
        peopleRes,
        claimsRes,
        emailsRes,
        rejectedRes,
        metaRes,
        binRes,
      ] = await Promise.all([
        fetch("/data/startups.json"),
        fetch("/data/people.json"),
        fetch("/data/claims.json"),
        fetch("/data/email_candidates.json"),
        fetch("/data/rejected_startups.json"),
        fetch("/data/bundle_meta.json"),
        fetch("/data/embeddings.bin"),
      ]);

      if (!startupsRes.ok || !peopleRes.ok || !claimsRes.ok) {
        throw new Error("Failed to load Warmpath static startup bundle.");
      }

      const [
        startups,
        people,
        claims,
        emailCandidates,
        rejectedStartups,
        meta,
        embeddingsBin,
      ] = await Promise.all([
        startupsRes.json() as Promise<Startup[]>,
        peopleRes.json() as Promise<Person[]>,
        claimsRes.json() as Promise<Claim[]>,
        emailsRes.json() as Promise<EmailCandidate[]>,
        rejectedRes.ok ? (rejectedRes.json() as Promise<RejectedStartup[]>) : Promise.resolve([]),
        metaRes.json() as Promise<BundleMeta>,
        binRes.ok ? binRes.arrayBuffer() : Promise.resolve(null),
      ]);

      return {
        startups,
        people,
        claims,
        emailCandidates,
        rejectedStartups,
        meta,
        embeddingsBin,
      };
    })();
  }
  return cachedBundle;
}
