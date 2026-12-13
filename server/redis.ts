import "dotenv/config";
import { Redis } from "@upstash/redis";

const url = process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN;

const redisClient =
  url && token
    ? new Redis({ url, token })
    : null;

if (!redisClient) {
  console.warn("[Redis] UPSTASH_REDIS_REST_URL or UPSTASH_REDIS_REST_TOKEN missing; caching disabled.");
}

// Cache key prefixes
export const CACHE_KEYS = {
  SEARCH: "search:",
  TERM: "term:",
  RELATED: "related:",
  HOT_SEARCHES: "hot:searches",
} as const;

// Default TTL in seconds (1 hour for searches, 4 hours for hot searches)
export const DEFAULT_TTL = 60 * 60;
export const HOT_SEARCH_TTL = 60 * 60 * 4;

/**
 * Get cached data from Upstash Redis
 */
export async function getFromCache<T>(key: string): Promise<T | null> {
  if (!redisClient) return null;
  try {
    const cached = await redisClient.get<T | string>(key);
    if (cached === null || cached === undefined) return null;
    if (typeof cached === "string") {
      return JSON.parse(cached) as T;
    }
    return cached;
  } catch (error) {
    console.warn("[Redis] GET error:", error);
    return null;
  }
}

/**
 * Set data in Upstash Redis cache with TTL
 */
export async function setInCache<T>(
  key: string,
  data: T,
  ttlSeconds: number = DEFAULT_TTL,
): Promise<boolean> {
  if (!redisClient) return false;
  try {
    await redisClient.set(key, data, { ex: ttlSeconds });
    return true;
  } catch (error) {
    console.warn("[Redis] SET error:", error);
    return false;
  }
}

/**
 * Track query popularity in a Redis sorted set and extend TTL for hot queries
 */
export async function trackHotSearch(query: string, cacheKey?: string): Promise<number> {
  if (!redisClient || !query) return 0;
  try {
    const normalized = query.toLowerCase().trim().replace(/\s+/g, " ");
    const score = await redisClient.zincrby(CACHE_KEYS.HOT_SEARCHES, 1, normalized);
    // Keep hot search results cached longer in Upstash
    if (cacheKey && score >= 3) {
      await redisClient.expire(cacheKey, HOT_SEARCH_TTL);
    }
    return score;
  } catch (error) {
    console.warn("[Redis] Hot search tracking error:", error);
    return 0;
  }
}

/**
 * Return top N hot search queries from Upstash Redis
 */
export async function getHotSearches(limit: number = 10): Promise<string[]> {
  if (!redisClient) return [];
  try {
    return await redisClient.zrange<string[]>(CACHE_KEYS.HOT_SEARCHES, 0, limit - 1, { rev: true });
  } catch (error) {
    console.warn("[Redis] Hot searches fetch error:", error);
    return [];
  }
}

/**
 * Delete a key from cache
 */
export async function deleteFromCache(key: string): Promise<boolean> {
  if (!redisClient) return false;
  try {
    await redisClient.del(key);
    return true;
  } catch (error) {
    console.warn("[Redis] DEL error:", error);
    return false;
  }
}

/**
 * Clear all cached search results using SCAN
 */
export async function clearSearchCache(): Promise<boolean> {
  if (!redisClient) return false;
  try {
    let cursor = "0";
    do {
      const [nextCursor, keys] = await redisClient.scan(cursor, {
        match: `${CACHE_KEYS.SEARCH}*`,
        count: 100,
      });
      cursor = String(nextCursor);
      if (keys.length > 0) {
        await redisClient.del(...keys);
      }
    } while (cursor !== "0");
    return true;
  } catch (error) {
    console.warn("[Redis] clear search cache error:", error);
    return false;
  }
}

/**
 * Check if Upstash Redis is reachable
 */
export async function isRedisConnected(): Promise<boolean> {
  if (!redisClient) return false;
  try {
    const res = await redisClient.ping();
    return res === "PONG";
  } catch {
    return false;
  }
}

export default redisClient;