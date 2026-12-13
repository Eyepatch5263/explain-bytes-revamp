import "dotenv/config";
import Typesense from "typesense";
import {
  type EngineeringTerm,
  searchTermsLocally,
  getTermBySlug as localGetTermBySlug,
  getRelatedTerms as localGetRelatedTerms,
} from "../data/sample-terms";
import { CACHE_KEYS, DEFAULT_TTL, getFromCache, setInCache, trackHotSearch } from "./redis";
export interface SearchTermsInput {
  query: string;
  category?: string;
  limit?: number;
}

export interface SearchResult {
  items: EngineeringTerm[];
  terms: EngineeringTerm[];
  total: number;
  engine: "typesense" | "starter-index";
  source: "typesense" | "local" | "cache";
  cache: "hit" | "miss" | "unavailable";
}

const COLLECTION_NAME = process.env.TYPESENSE_COLLECTION || "engineering_terms";
const TYPESENSE_HOST = process.env.TYPESENSE_HOST || "";
const TYPESENSE_PORT = Number(process.env.TYPESENSE_PORT || (process.env.TYPESENSE_PROTOCOL === "https" ? 443 : 8108));
const TYPESENSE_PROTOCOL = (process.env.TYPESENSE_PROTOCOL || "http") as "http" | "https";
const TYPESENSE_API_KEY = process.env.TYPESENSE_API_KEY || "";

const isConfigured = Boolean(TYPESENSE_HOST && TYPESENSE_API_KEY);

const client = isConfigured
  ? new Typesense.Client({
      nodes: [
        {
          host: TYPESENSE_HOST,
          port: TYPESENSE_PORT,
          protocol: TYPESENSE_PROTOCOL,
        },
      ],
      apiKey: TYPESENSE_API_KEY,
      connectionTimeoutSeconds: 5,
    })
  : null;

const SEARCH_CACHE_TTL = DEFAULT_TTL;
const TERM_CACHE_TTL = 60 * 60 * 24;
const RELATED_CACHE_TTL = 60 * 60 * 24;

function getSearchCacheKey(query: string, category?: string, limit?: number): string {
  const normQuery = query.toLowerCase().trim().replace(/\s+/g, " ");
  const cat = category || "all";
  const lim = limit || 16;
  return `${CACHE_KEYS.SEARCH}${cat}:${lim}:${encodeURIComponent(normQuery)}`;
}

function getTermCacheKey(slug: string): string {
  return `${CACHE_KEYS.TERM}${slug.toLowerCase().trim()}`;
}

function getRelatedCacheKey(termSlug: string): string {
  return `${CACHE_KEYS.RELATED}${termSlug.toLowerCase().trim()}`;
}

function escapeFilterValue(value: string): string {
  return `\`${value.replace(/`/g, "\\`")}\``;
}

function generateSlug(term: string): string {
  return term
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function normalizeTermFromTypesense(doc: any): EngineeringTerm {
  const termName = doc.term || doc.name || "Unknown Term";
  const definition = doc.definition || doc.description || "";
  const slug = doc.slug || generateSlug(termName);
  const summary =
    doc.summary ||
    (definition.length > 150 ? `${definition.slice(0, 147).trimEnd()}…` : definition);

  return {
    id: doc.id || slug,
    term: termName,
    slug,
    definition,
    summary,
    category: doc.category || "System Design",
    tags: Array.isArray(doc.tags) ? doc.tags : [],
    aliases: Array.isArray(doc.aliases)
      ? doc.aliases
      : doc.abbreviation
        ? [doc.abbreviation]
        : [],
    context: doc.context || "A practical note from the engineering index.",
    relatedTerms: Array.isArray(doc.relatedTerms) ? doc.relatedTerms : [],
    ...(doc.chapterSlug ? { chapterSlug: doc.chapterSlug } : {}),
  } as any;
}

function fallbackLocalSearch(query: string, category?: string, limit = 16) {
  let matches = searchTermsLocally(query);
  if (category && category !== "All terms") {
    matches = matches.filter((t) => t.category.toLowerCase() === category.toLowerCase());
  }
  return {
    items: matches.slice(0, limit),
    total: matches.length,
  };
}

export async function searchTerms(input: string | SearchTermsInput): Promise<SearchResult> {
  const query = typeof input === "string" ? input.trim() : (input.query || "").trim();
  const category = typeof input === "object" ? input.category : undefined;
  const limit = typeof input === "object" && input.limit ? input.limit : 16;

  const cacheKey = getSearchCacheKey(query, category, limit);

  try {
  const cached = await getFromCache<SearchResult>(cacheKey);
  if (cached) {
    // Refresh popularity & extend TTL for repeated hot searches (non-blocking)
    void trackHotSearch(query, cacheKey);
    return {
      ...cached,
      engine: cached.engine || (cached.source === "typesense" ? "typesense" : "starter-index"),
      source: "cache",
      cache: "hit",
    };
  }
} catch (err) {
  console.warn("[Search] Redis cache lookup failed:", err);
}

  if (!client) {
    const fallback = fallbackLocalSearch(query, category, limit);
    return {
      items: fallback.items,
      terms: fallback.items,
      total: fallback.total,
      engine: "starter-index",
      source: "local",
      cache: "miss",
    };
  }

  try {
    const filterBy =
      category && category !== "All terms" ? `category:=${escapeFilterValue(category)}` : undefined;

    const response = await client
      .collections(COLLECTION_NAME)
      .documents()
      .search({
        q: query || "*",
        query_by: "term,tags,category,definition",
        query_by_weights: "8,4,3,1",
        ...(filterBy ? { filter_by: filterBy } : {}),
        per_page: limit,
        num_typos: 2,
      });

    const terms = (response.hits ?? []).map((hit) => normalizeTermFromTypesense(hit.document));
    const result: SearchResult = {
      items: terms,
      terms,
      total: response.found ?? terms.length,
      engine: "typesense",
      source: "typesense",
      cache: "miss",
    };

    await setInCache(cacheKey, result, SEARCH_CACHE_TTL).catch((err) => {
  console.warn("[Search] Redis caching failed:", err);
});
void trackHotSearch(query, cacheKey);
    return result;
  } catch (error) {
    console.warn("[Search] Typesense query failed, falling back to local glossary:", error);
    const fallback = fallbackLocalSearch(query, category, limit);
    return {
      items: fallback.items,
      terms: fallback.items,
      total: fallback.total,
      engine: "starter-index",
      source: "local",
      cache: "unavailable",
    };
  }
}

export async function getTermBySlug(slug: string): Promise<EngineeringTerm | null> {
  const normSlug = slug.toLowerCase().trim();
  const cacheKey = getTermCacheKey(normSlug);

  try {
    const cached = await getFromCache<EngineeringTerm>(cacheKey);
    if (cached) return cached;
  } catch (err) {
    console.warn("[Search] Redis cache error for slug:", err);
  }

  if (!client) {
    const localTerm = localGetTermBySlug(normSlug) || null;
    if (localTerm) await setInCache(cacheKey, localTerm, TERM_CACHE_TTL).catch(() => undefined);
    return localTerm;
  }

  try {
    const response = await client
      .collections(COLLECTION_NAME)
      .documents()
      .search({
        q: "*",
        filter_by: `slug:=${escapeFilterValue(normSlug)}`,
        per_page: 1,
      });

    const hit = response.hits?.[0];
    if (hit) {
      const term = normalizeTermFromTypesense(hit.document);
      await setInCache(cacheKey, term, TERM_CACHE_TTL).catch(() => undefined);
      return term;
    }

    const localTerm = localGetTermBySlug(normSlug) || null;
    if (localTerm) await setInCache(cacheKey, localTerm, TERM_CACHE_TTL).catch(() => undefined);
    return localTerm;
  } catch (error) {
    console.warn("[Search] Typesense get by slug failed, using local fallback:", error);
    return localGetTermBySlug(normSlug) || null;
  }
}

export async function getRelatedTerms(
  term: { term: string; slug: string; tags: string[]; id?: string },
  limit = 3
): Promise<EngineeringTerm[]> {
  const cacheKey = getRelatedCacheKey(term.slug);

  try {
    const cached = await getFromCache<EngineeringTerm[]>(cacheKey);
    if (cached) return cached;
  } catch (err) {
    console.warn("[Search] Redis cache error for related terms:", err);
  }

  if (!client || !term.tags?.length) {
    const localRelated = localGetRelatedTerms(term as any, limit);
    await setInCache(cacheKey, localRelated, RELATED_CACHE_TTL).catch(() => undefined);
    return localRelated;
  }

  try {
    const tagList = term.tags.map(escapeFilterValue).join(",");
    const response = await client
      .collections(COLLECTION_NAME)
      .documents()
      .search({
        q: "*",
        filter_by: `tags:[${tagList}] && slug:!=${escapeFilterValue(term.slug)}`,
        per_page: limit,
      });

    const hits = response.hits ?? [];
    if (hits.length > 0) {
      const related = hits.map((hit) => normalizeTermFromTypesense(hit.document));
      await setInCache(cacheKey, related, RELATED_CACHE_TTL).catch(() => undefined);
      return related;
    }

    const localRelated = localGetRelatedTerms(term as any, limit);
    await setInCache(cacheKey, localRelated, RELATED_CACHE_TTL).catch(() => undefined);
    return localRelated;
  } catch (error) {
    console.warn("[Search] Typesense related terms failed, using local fallback:", error);
    return localGetRelatedTerms(term as any, limit);
  }
}

export const searchEngineeringTerms = searchTerms;
export default {
  searchTerms,
  searchEngineeringTerms,
  getTermBySlug,
  getRelatedTerms,
};