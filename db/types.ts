export interface AdEntry {
  ad_id: string;
  page_id: string;
  ad_creation_time?: string;
  is_active?: boolean;
  end_time?: string | null;
  raw?: any;
}
