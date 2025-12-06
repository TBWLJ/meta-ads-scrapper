import path from 'path';
import fs from 'fs-extra';
import { AdEntry } from './types';

export async function saveAdsForPage(pageId: string, ads: AdEntry[]) {
  const folder = path.join(process.cwd(), 'database', pageId);
  await fs.ensureDir(folder);
  const file = path.join(folder, 'ads.json');
  await fs.writeJson(file, ads, { spaces: 2 });
}

export async function saveMetaForPage(pageId: string, meta: any) {
  const folder = path.join(process.cwd(), 'database', pageId);
  await fs.ensureDir(folder);
  const file = path.join(folder, 'meta.json');
  await fs.writeJson(file, meta, { spaces: 2 });
}
