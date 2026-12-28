import { D1Repository } from "../repository";
import { toSqliteTimestamp } from "../convert";

export class AdsRepository extends D1Repository {
  async placements(): Promise<any[]> { return this.all("SELECT id,code,name,section,device_scope,desktop_size,tablet_size,mobile_size,format,enabled,description,default_paragraph_index,default_live_interval,allow_political,allow_sponsored,supports_exclusive,target_category_slugs,sort_order,created_at,updated_at FROM ad_placements ORDER BY sort_order ASC"); }
  async campaigns(): Promise<any[]> { return this.all("SELECT id,advertiser_id,advertiser_name,name,objective,status,approval_status,is_political,is_sponsored,is_exclusive,sponsorship_scope,placement_codes,sections,target_category_slugs,target_page_paths,target_devices,target_regions,start_date,end_date FROM ad_campaigns"); }
  async creatives(): Promise<any[]> { return this.all("SELECT id,campaign_id,advertiser_id,title,type,desktop_image_url,tablet_image_url,mobile_image_url,alt_text,headline,description,cta_label,destination_url,adsense_slot_id,open_in_new_tab,status,impressions,unique_impressions,clicks FROM ad_creatives"); }
  async recordImpression(row: any): Promise<void> {
    const now = toSqliteTimestamp(new Date());
    await this.run("INSERT INTO ad_daily_stats (id,day,impressions,created_at,updated_at) VALUES (?,?,?,?,?)",
      [row.id, row.day, row.impressions ?? 1, row.created_at ?? now, now]);
  }
  async upsertPlacement(p: any): Promise<void> {
    const now = toSqliteTimestamp(new Date());
    await this.run("INSERT INTO ad_placements (id,code,name,section,device_scope,desktop_size,tablet_size,mobile_size,format,enabled,allow_political,allow_sponsored,supports_exclusive,target_category_slugs,sort_order,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,section=excluded.section,desktop_size=excluded.desktop_size,tablet_size=excluded.tablet_size,mobile_size=excluded.mobile_size,format=excluded.format,enabled=excluded.enabled,allow_political=excluded.allow_political,allow_sponsored=excluded.allow_sponsored,supports_exclusive=excluded.supports_exclusive,target_category_slugs=excluded.target_category_slugs,sort_order=excluded.sort_order,updated_at=excluded.updated_at",
      [p.id, p.code ?? p.id, p.name ?? "", p.section ?? "main", p.device_scope ?? "all", p.desktop_size ?? "300x250", p.tablet_size ?? "728x90", p.mobile_size ?? "320x50", p.format ?? "banner", p.enabled ?? 1, p.allow_political ?? 0, p.allow_sponsored ?? 0, p.supports_exclusive ?? 0, p.target_category_slugs ?? "[]", p.sort_order ?? 0, p.created_at ?? now, now]);
  }
}
