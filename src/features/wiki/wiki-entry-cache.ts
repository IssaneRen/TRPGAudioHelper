import type { WikiEntryRecord } from "@/types/wiki";

let entryCache: Record<string, WikiEntryRecord> = {};
let owner: string | undefined;
export function selectWikiAccount(id?: string) {
  if (owner !== id) {
    owner = id;
    entryCache = {};
  }
}

export function getCachedWikiEntry(entryId: string): WikiEntryRecord | undefined {
  return entryCache[entryId];
}

export function setCachedWikiEntry(entry: WikiEntryRecord) {
  if (!entry.id.startsWith("report.")) entryCache[entry.id] = entry;
}

export function getWikiEntryCacheSnapshot(): Record<string, WikiEntryRecord> {
  return { ...entryCache };
}

export async function fetchWikiEntry(entryId: string): Promise<WikiEntryRecord> {
  const cached = entryCache[entryId];
  if (cached) return cached;

  const startedWith = entryCache;
  const response = await fetch(`/wiki/entities/entries/${entryId}.json`, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Failed to load wiki entry detail: ${response.status}`);
  }
  const data = (await response.json()) as WikiEntryRecord;
  if (entryCache === startedWith) setCachedWikiEntry(data);
  return data;
}
