import type { ClientMemoryRecord, ResearchRecord } from "../sales-hud/types.ts";

const PUBLIC_TECH_KEYWORDS = new Set([
  "api", "sdk", "oauth", "sso", "saml", "webhook", "webhooks", "rest", "graphql",
  "grpc", "postgres", "postgresql", "sqlite", "mysql", "mongodb", "redis",
  "docker", "kubernetes", "aws", "azure", "gcp", "cloudflare", "vercel",
  "react", "typescript", "javascript", "rust", "tauri", "python", "node",
  "nodejs", "fastapi", "django", "nextjs", "llm", "rag", "embeddings",
  "gdpr", "soc2", "hipaa", "iso27001", "encryption", "tls", "jwt",
  "hubspot", "salesforce", "quickbooks", "stripe", "shopify", "sap", "erp",
  "crm", "saas", "b2b", "fintech", "healthcare", "logistics", "ecommerce",
  "automation", "workflow", "rate", "limit", "limits", "latency", "security",
  "compliance", "architecture", "database", "integration", "integrations",
  "micro", "microservices", "serverless", "websocket", "websockets", "wasapi",
]);

function isStrictLocalOnlyMode(): boolean {
  try {
    return (
      typeof localStorage !== "undefined" &&
      localStorage.getItem("callpilot_strict_local_only") === "true"
    );
  } catch {
    return false;
  }
}

/**
 * Privacy Guard: strips client names, company names, emails, phones, URLs,
 * and raw proprietary/requirement prose. Builds queries strictly from generic,
 * public-safe industry/technology keywords when possible.
 */
export function anonymizeResearchQuery(
  rawQuery: string,
  client?: ClientMemoryRecord | null
): string {
  let sanitized = rawQuery
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, "")
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/\+?\d[\d\s\-()]{7,}\d/g, "");

  if (client) {
    const piiTokens = [
      client.clientName,
      client.clientCompany,
      ...(client.clientName ? client.clientName.split(/\s+/) : []),
      ...(client.clientCompany ? client.clientCompany.split(/\s+/) : []),
    ]
      .map((t) => t.trim())
      .filter((t) => t.length >= 2);

    for (const token of piiTokens) {
      const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      sanitized = sanitized.replace(new RegExp(`\\b${escaped}\\b`, "gi"), "");
    }
  }

  const words = sanitized
    .replace(/[^a-zA-Z0-9\s-]/g, " ")
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 2);

  const techWords = words.filter((w) =>
    PUBLIC_TECH_KEYWORDS.has(w.toLowerCase())
  );

  if (techWords.length >= 2) {
    return Array.from(new Set(techWords)).slice(0, 6).join(" ");
  }

  // Fallback: keep only non-capitalized generic words (drops proper nouns/names)
  const genericWords = words.filter(
    (w) => w === w.toLowerCase() && w.length >= 3
  );
  const chosen = techWords.length > 0 ? [...techWords, ...genericWords] : genericWords;
  return Array.from(new Set(chosen)).slice(0, 6).join(" ").trim().slice(0, 120);
}

/**
 * Builds a strictly anonymized public-safe query from client industry/businessModel/techStack
 * (never sends raw clientRequirements, clientName, or clientCompany).
 */
export function buildSafeIndustryQuery(client?: ClientMemoryRecord | null): string {
  if (!client) return "";
  const raw = [client.industry, client.businessModel, client.existingTechStack]
    .filter(Boolean)
    .join(" ");
  return anonymizeResearchQuery(raw, client);
}

async function safeHttpGetJson(
  url: string,
  signal?: AbortSignal
): Promise<any> {
  if (signal?.aborted || isStrictLocalOnlyMode()) return null;
  try {
    const isTauri =
      typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
    if (isTauri) {
      const { fetch: tauriFetch } = await import("@tauri-apps/plugin-http");
      const res = await tauriFetch(url, { method: "GET", signal });
      if (!res.ok) return null;
      return await res.json();
    }
    const res = await fetch(url, { signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

/**
 * Selective anonymized web research against public reference endpoints.
 * Respects Strict Local-Only Mode and AbortSignal, and tags every record with clientId.
 */
export async function runSelectiveWebResearch(params: {
  query: string;
  client?: ClientMemoryRecord | null;
  signal?: AbortSignal;
}): Promise<ResearchRecord[]> {
  if (params.signal?.aborted || isStrictLocalOnlyMode()) {
    return [];
  }

  const anonymizedQuery = anonymizeResearchQuery(params.query, params.client);
  if (!anonymizedQuery || anonymizedQuery.length < 3) {
    return [];
  }

  const clientId = params.client?.id || "";
  const now = Date.now();
  const records: ResearchRecord[] = [];

  // 1. DuckDuckGo Instant Answer API (no API key, JSON)
  const ddgUrl = `https://api.duckduckgo.com/?q=${encodeURIComponent(
    anonymizedQuery
  )}&format=json&no_html=1&skip_disambig=1`;
  const ddg = await safeHttpGetJson(ddgUrl, params.signal);
  if (params.signal?.aborted) return [];

  if (ddg && (ddg.AbstractText || ddg.Heading)) {
    if (ddg.AbstractText && ddg.AbstractURL) {
      records.push({
        id: `res_${now}_ddg`,
        clientId,
        query: anonymizedQuery,
        anonymizedQuery,
        sourceTitle: ddg.Heading || ddg.AbstractSource || "DuckDuckGo Reference",
        sourceUrl: ddg.AbstractURL,
        publicationDate: "",
        supportingEvidence: ddg.AbstractText,
        aiAnalysis:
          "Public reference retrieved for technical/market verification.",
        assumptions:
          "Verify version-specific API limits or pricing directly in official vendor docs.",
        retrievedAt: now,
      });
    }
  }

  // 2. Wikipedia OpenSearch API fallback for technical/industry concepts
  if (records.length === 0 && !params.signal?.aborted) {
    const wikiUrl = `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(
      anonymizedQuery
    )}&limit=2&namespace=0&format=json&origin=*`;
    const wiki = await safeHttpGetJson(wikiUrl, params.signal);
    if (params.signal?.aborted) return [];

    if (Array.isArray(wiki) && Array.isArray(wiki[1]) && wiki[1].length > 0) {
      for (let i = 0; i < Math.min(2, wiki[1].length); i++) {
        const title = String(wiki[1][i] || "");
        const desc = String(wiki[2]?.[i] || "");
        const link = String(wiki[3]?.[i] || "");
        if (title && link) {
          records.push({
            id: `res_${now}_wiki_${i}`,
            clientId,
            query: anonymizedQuery,
            anonymizedQuery,
            sourceTitle: title,
            sourceUrl: link,
            publicationDate: "",
            supportingEvidence: desc || `Reference entry for ${title}`,
            aiAnalysis:
              "General reference context; verify implementation specifics against primary documentation.",
            assumptions: "May not reflect latest vendor release notes.",
            retrievedAt: now,
          });
        }
      }
    }
  }

  return records;
}
