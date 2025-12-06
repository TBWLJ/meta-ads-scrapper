import path from 'path';
import fs from 'fs-extra';
import { AdEntry } from './types';

export async function loadAdsForPage(pageId: string): Promise<AdEntry[]> {
  const file = path.join(process.cwd(), 'database', pageId, 'ads.json');
  if (!(await fs.pathExists(file))) return [];
  return fs.readJson(file) as Promise<AdEntry[]>;
}

export async function loadMetaForPage(pageId: string): Promise<any> {
  const file = path.join(process.cwd(), 'database', pageId, 'meta.json');
  if (!(await fs.pathExists(file))) return null;
  return fs.readJson(file);
}
