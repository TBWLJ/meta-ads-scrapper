// src/scraper/initialSync.ts
import path from 'path';
import fs from 'fs-extra';
import { launchBrowser } from './browser';
import { captureGraphQLResponses } from './adsFetcher';
import { sleep } from '../utils/sleep';
import { info, warn } from '../utils/logger';
import { AdEntry } from '../db/types';
import { saveAdsForPage, saveMetaForPage } from '../db/saveAd';

// Normalizer: attempt to extract ad entries from a raw GraphQL payload
export function normalizePayload(payload: any): AdEntry[] {
  if (!payload) return [];
  const results: AdEntry[] = [];

  function pushAd(raw: any) {
    if (!raw || typeof raw !== 'object') return;
    const ad_id =
      raw.id ||
      raw.ad_id ||
      raw.adId ||
      raw.adcreative_id ||
      raw.ad_creative_id ||
      (raw.node && raw.node.id) ||
      undefined;
    const page_id =
      raw.page_id ||
      raw.pageId ||
      (raw.page && (raw.page.id || raw.pageId)) ||
      raw.owner_id ||
      raw.page_owner_id ||
      undefined;

    if (!ad_id) return;
    const entry: AdEntry = {
      ad_id: String(ad_id),
      page_id: String(page_id ?? 'unknown'),
      ad_creation_time: raw.ad_creation_time || raw.creation_time || raw.created_time || undefined,
      is_active: raw.active ?? raw.is_active ?? raw.isActive ?? undefined,
      end_time: raw.end_time || raw.end_date || null,
      raw
    };
    results.push(entry);
  }

  const json = payload?.json ?? payload;
  if (!json) return results;

  // If there's a top-level data object, inspect it
  if (json.data) {
    const d = json.data;
    if (Array.isArray(d)) {
      for (const item of d) pushAd(item);
    } else if (typeof d === 'object') {
      for (const k of ['ads', 'ad_archive', 'nodes', 'results', 'adcreatives', 'items']) {
        const arr = d[k];
        if (Array.isArray(arr)) {
          for (const it of arr) pushAd(it);
        }
      }
      walkAndCollect(d, pushAd);
    }
  } else {
    walkAndCollect(json, pushAd);
  }

  return results;
}

function walkAndCollect(obj: any, push: (o: any) => void) {
  if (!obj || typeof obj !== 'object') return;
  if (obj.id && (obj.ad_creation_time || obj.ad_creative || obj.body || obj.title || obj.ad_id)) {
    push(obj);
  }
  for (const k of Object.keys(obj)) {
    try { walkAndCollect(obj[k], push); } catch { /* ignore */ }
  }
}

export async function initialSync(url: string, max?: number) {
  await fs.ensureDir(path.join(process.cwd(), 'database'));

  const browser = await launchBrowser();
  const page = await browser.newPage();
  const collectedRaw: any[] = [];

  captureGraphQLResponses(page, (data) => {
    if (data) collectedRaw.push(data);
  }).catch(err => warn('captureGraphQLResponses error', err));

  try {
    info('Opening URL', url);
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 });

    let lastHeight = await page.evaluate('document.body.scrollHeight');
    while (true) {
      if (max && collectedRaw.length >= max) break;
      await page.evaluate('window.scrollTo(0, document.body.scrollHeight)');
      await sleep(1200);
      const newHeight = await page.evaluate('document.body.scrollHeight');
      if (newHeight === lastHeight) break;
      lastHeight = newHeight;
    }

    const normalized: Map<string, AdEntry> = new Map();
    for (const r of collectedRaw) {
      const ads = normalizePayload(r);
      for (const a of ads) {
        if (!a.ad_id) continue;
        if (!normalized.has(a.ad_id)) normalized.set(a.ad_id, a);
        else {
          const existing = normalized.get(a.ad_id)!;
          existing.raw = { ...existing.raw, ...a.raw };
          if (!existing.is_active && a.is_active) existing.is_active = a.is_active;
        }
        if (max && normalized.size >= max) break;
      }
      if (max && normalized.size >= max) break;
    }

    const adsArray = Array.from(normalized.values());
    const pageId = extractPageIdFromUrl(url) || (adsArray[0]?.page_id ?? 'unknown_page');

    await saveAdsForPage(pageId, adsArray);
    await saveMetaForPage(pageId, { last_synced: new Date().toISOString(), count: adsArray.length });

    info(`Saved ${adsArray.length} ads for page ${pageId}`);
    return { pageId, count: adsArray.length };
  } catch (err) {
    warn('initialSync failed', err);
    throw err;
  } finally {
    await browser.close();
  }
}

function extractPageIdFromUrl(url: string) {
  try {
    const u = new URL(url);
    return u.searchParams.get('view_all_page_id') || null;
  } catch (e) {
    return null;
  }
}
