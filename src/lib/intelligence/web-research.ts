import type { ClientMemoryRecord, ResearchRecord } from "../sales-hud/types.ts";

/**
 * Privacy Guard: strips client names, company names, emails, phones, and URLs
 * before any query is sent to a public web search endpoint.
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
      .filter((t) => t.length >= 3);

    for (const token of piiTokens) {
      const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      sanitized = sanitized.replace(new RegExp(`\\b${escaped}\\b`, "gi"), "");
    }
  }

  return sanitized.replace(/\s+/g, " ").trim().slice(0, 160);
}

async function safeHttpGetJson(url: string): Promise<any> {
  try {
    // Use Tauri HTTP plugin when running inside Tauri, fallback to global fetch in tests/browser
    const isTauri =
      typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
    if (isTauri) {
      const { fetch: tauriFetch } = await import("@tauri-apps/plugin-http");
      const res = await tauriFetch(url, { method: "GET" });
      if (!res.ok) return null;
      return await res.json();
    }
    const res = await fetch(url);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

/**
 * Selective anonymized web research against public reference endpoints.
 * Separates retrieved supporting evidence from AI analysis and assumptions.
 */
export async function runSelectiveWebResearch(params: {
  query: string;
  client?: ClientMemoryRecord | null;
}): Promise<ResearchRecord[]> {
  const anonymizedQuery = anonymizeResearchQuery(params.query, params.client);
  if (!anonymizedQuery || anonymizedQuery.length < 3) {
    return [];
  }

  const now = Date.now();
  const records: ResearchRecord[] = [];

  // 1. DuckDuckGo Instant Answer API (no API key, JSON)
  const ddgUrl = `https://api.duckduckgo.com/?q=${encodeURIComponent(anonymizedQuery)}&format=json&no_html=1&skip_disambig=1`;
  const ddg = await safeHttpGetJson(ddgUrl);
  if (ddg && (ddg.AbstractText || ddg.Heading)) {
    if (ddg.AbstractText && ddg.AbstractURL) {
      records.push({
        id: `res_${now}_ddg`,
        clientId: params.client?.id || "",
        query: params.query,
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
  if (records.length === 0) {
    const wikiUrl = `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(
      anonymizedQuery
    )}&limit=2&namespace=0&format=json&origin=*`;
    const wiki = await safeHttpGetJson(wikiUrl);
    if (Array.isArray(wiki) && Array.isArray(wiki[1]) && wiki[1].length > 0) {
      for (let i = 0; i < Math.min(2, wiki[1].length); i++) {
        const title = String(wiki[1][i] || "");
        const desc = String(wiki[2]?.[i] || "");
        const link = String(wiki[3]?.[i] || "");
        if (title && link) {
          records.push({
            id: `res_${now}_wiki_${i}`,
            clientId: params.client?.id || "",
            query: params.query,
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
