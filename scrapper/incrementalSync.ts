import { loadAdsForPage, loadMetaForPage } from '../db/loadDb';
import { initialSync } from './initialSync';
import { saveAdsForPage, saveMetaForPage } from '../db/saveAd';
import { AdEntry } from '../db/types';
import { info, warn } from '../utils/logger';

/**
 * Basic incremental sync algorithm:
 * 1. Load existing ads and meta (including last_synced)
 * 2. Re-fetch latest ads (limited) using initialSync (can be replaced by a targeted GraphQL query)
 * 3. Compare by ad_id and update existing ads or append new ads
 * 4. Save updated ads and update meta.last_synced
 *
 * Note: For production, replace the re-fetch with GraphQL queries using cursors / since filters.
 */
export async function incrementalSync(pageId: string) {
  const existing = await loadAdsForPage(pageId);
  const meta = await loadMetaForPage(pageId);
  if (!meta) {
    warn('No meta found for page; running initialSync');
    await initialSync(`https://www.facebook.com/ads/library/?view_all_page_id=${pageId}`);
    return;
  }

  info(`Loaded ${existing.length} existing ads for ${pageId}. Last synced: ${meta.last_synced}`);

  // Re-fetch a batch of latest ads (200 limit)
  const res = await initialSync(`https://www.facebook.com/ads/library/?view_all_page_id=${pageId}`, 200);
  const fetchedPageId = (res as any)?.pageId || pageId;
  const fetchedAds = await loadAdsForPage(fetchedPageId);

  const existingMap = new Map<string, AdEntry>();
  for (const a of existing) if (a.ad_id) existingMap.set(a.ad_id, a);

  let updatedCount = 0;
  for (const a of fetchedAds) {
    const id = a.ad_id;
    if (!id) continue;
    const ex = existingMap.get(id);
    if (!ex) {
      existingMap.set(id, a);
      updatedCount++;
    } else {
      let changed = false;
      if (a.is_active !== undefined && a.is_active !== ex.is_active) { ex.is_active = a.is_active; changed = true; }
      if (a.end_time !== ex.end_time) { ex.end_time = a.end_time; changed = true; }
      ex.raw = { ...ex.raw, ...a.raw };
      if (changed) updatedCount++;
    }
  }

  const merged = Array.from(existingMap.values());
  await saveAdsForPage(pageId, merged);
  await saveMetaForPage(pageId, { last_synced: new Date().toISOString(), count: merged.length });

  info(`Incremental sync for ${pageId} complete. ${updatedCount} new/updated ads.`);
}
