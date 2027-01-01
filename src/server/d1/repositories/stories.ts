import { D1Repository } from "../repository";
import { toJsonText } from "../convert";
import type { NewsStory, StorySlide } from "../../../shared/types";

type StoryRow = {
  id: string;
  slug: string;
  title: string;
  category_slug: string | null;
  linked_article_slug: string | null;
  story_mode: "ephemeral_24h" | "evergreen";
  cover_image: string | null;
  status: "published" | "draft";
  views: number;
  shares: number;
  expires_at: string | null;
  created_by_id: string | null;
  published_at: string;
  legacy_mongo_id: string | null;
  source_payload: string | null;
};

type SlideRow = {
  id: string;
  story_id: string;
  slide_order: number;
  media_type: string;
  media_url: string | null;
  bg_color: string | null;
  kicker: string | null;
  headline: string;
  caption: string | null;
  cta_label: string | null;
  cta_url: string | null;
  poll_question: string | null;
  poll_options: string | null;
  duration_ms: number;
};

const parseJson = <T,>(value: unknown, fallback: T): T => {
  if (value === null || value === undefined) return fallback;
  if (typeof value !== "string") return value as T;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
};

const mapSlide = (row: SlideRow): StorySlide => ({
  id: row.id,
  slideOrder: Number(row.slide_order ?? 0),
  mediaType: row.media_type === "image" ? "image" : "gradient",
  mediaUrl: row.media_url ?? undefined,
  bgColor: row.bg_color || "#163C80",
  kicker: row.kicker ?? undefined,
  headline: row.headline ?? "",
  caption: row.caption ?? "",
  ctaLabel: row.cta_label ?? undefined,
  ctaUrl: row.cta_url ?? undefined,
  pollQuestion: row.poll_question ?? undefined,
  pollOptions: parseJson<Array<{ id: string; text: string; votes: number }>>(row.poll_options, []).map((option) => ({
    id: String(option?.id ?? ""),
    text: String(option?.text ?? ""),
    votes: Number(option?.votes ?? 0),
  })),
  durationMs: Number(row.duration_ms ?? 6000),
});

const mapStory = (row: StoryRow, slides: StorySlide[]): NewsStory => ({
  id: row.id,
  legacyMongoId: row.legacy_mongo_id ?? undefined,
  title: row.title,
  slug: row.slug,
  categorySlug: row.category_slug ?? "",
  linkedArticleSlug: row.linked_article_slug ?? undefined,
  storyMode: row.story_mode,
  coverImage: row.cover_image ?? undefined,
  status: row.status,
  views: Number(row.views ?? 0),
  shares: Number(row.shares ?? 0),
  expiresAt: row.expires_at ?? undefined,
  publishedAt: row.published_at,
  slides,
  sourcePayload: parseJson<Record<string, unknown> | undefined>(row.source_payload, undefined),
});

export class NewsStoriesRepository extends D1Repository {
  private async withSlides(rows: StoryRow[]): Promise<NewsStory[]> {
    if (rows.length === 0) return [];
    const ids = rows.map((row) => row.id);
    const placeholders = ids.map(() => "?").join(",");
    const rows2 = await this.all<SlideRow>(
      `SELECT id,story_id,slide_order,media_type,media_url,bg_color,kicker,headline,caption,cta_label,cta_url,poll_question,poll_options,duration_ms
       FROM news_story_slides
       WHERE story_id IN (${placeholders})
       ORDER BY story_id ASC, slide_order ASC`,
      ids,
    );
    const slidesByStory = new Map<string, StorySlide[]>();
    for (const row of rows2) {
      const storyId = row.story_id;
      const list = slidesByStory.get(storyId) ?? [];
      list.push(mapSlide(row));
      slidesByStory.set(storyId, list);
    }
    return rows.map((row) => mapStory(row, slidesByStory.get(row.id) ?? []));
  }

  async list(): Promise<any[]> {
    return this.all("SELECT id,slug,title,story_mode,status,views,shares,published_at FROM news_stories ORDER BY id DESC");
  }

  async listPublished(): Promise<NewsStory[]> {
    const rows = await this.all<StoryRow>(
      `SELECT id,slug,title,category_slug,linked_article_slug,story_mode,cover_image,status,views,shares,expires_at,created_by_id,published_at,legacy_mongo_id,source_payload
       FROM news_stories
       WHERE status='published'
       ORDER BY COALESCE(NULLIF(published_at,''), published_at) DESC, id DESC`,
    );
    return this.withSlides(rows);
  }

  async listAllWithSlides(): Promise<NewsStory[]> {
    const rows = await this.all<StoryRow>(
      `SELECT id,slug,title,category_slug,linked_article_slug,story_mode,cover_image,status,views,shares,expires_at,created_by_id,published_at,legacy_mongo_id,source_payload
       FROM news_stories
       ORDER BY status='draft' ASC, COALESCE(NULLIF(published_at,''), published_at) DESC, id DESC`,
    );
    return this.withSlides(rows);
  }

  async getWithSlides(id: string): Promise<NewsStory | null> {
    const row = await this.first<StoryRow>(
      `SELECT id,slug,title,category_slug,linked_article_slug,story_mode,cover_image,status,views,shares,expires_at,created_by_id,published_at,legacy_mongo_id,source_payload
       FROM news_stories WHERE id=?`,
      [id],
    );
    if (!row) return null;
    const slides = await this.slides(id);
    return mapStory(row, slides);
  }

  async get(id: string): Promise<any | null> { return this.first("SELECT * FROM news_stories WHERE id=?", [id]); }

  async upsert(s: any): Promise<void> {
    const id = s.id;
    const publishedAt = s.publishedAt ?? s.published_at ?? new Date().toISOString();
    await this.run(
      `INSERT INTO news_stories
        (id,slug,title,category_slug,linked_article_slug,story_mode,cover_image,status,views,shares,expires_at,created_by_id,published_at,legacy_mongo_id,source_payload)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET
        slug=excluded.slug,
        title=excluded.title,
        category_slug=excluded.category_slug,
        linked_article_slug=excluded.linked_article_slug,
        story_mode=excluded.story_mode,
        cover_image=excluded.cover_image,
        status=excluded.status,
        views=excluded.views,
        shares=excluded.shares,
        expires_at=excluded.expires_at,
        created_by_id=excluded.created_by_id,
        published_at=excluded.published_at,
        legacy_mongo_id=excluded.legacy_mongo_id,
        source_payload=excluded.source_payload`,
      [
        id,
        s.slug ?? id,
        s.title ?? "",
        s.categorySlug ?? s.category_slug ?? null,
        s.linkedArticleSlug ?? s.linked_article_slug ?? null,
        s.storyMode ?? "default",
        s.coverImage ?? s.cover_image ?? null,
        s.status ?? "draft",
        Number(s.views ?? 0),
        Number(s.shares ?? 0),
        s.expiresAt ?? s.expires_at ?? null,
        s.createdById ?? s.created_by_id ?? null,
        publishedAt,
        s.legacyMongoId ?? s.legacy_mongo_id ?? null,
        s.sourcePayload ? toJsonText(s.sourcePayload) : null,
      ],
    );

    const slideRows = Array.isArray(s.slides) ? s.slides : [];
    await this.run("DELETE FROM news_story_slides WHERE story_id=?", [id]);
    for (const [index, slide] of slideRows.entries()) {
      if (!slide || typeof slide !== "object") continue;
      const slideId = slide.id ?? `slide-${id}-${index}`;
      await this.run(
        `INSERT INTO news_story_slides
          (id,story_id,slide_order,media_type,media_url,bg_color,kicker,headline,caption,cta_label,cta_url,poll_question,poll_options,duration_ms)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [
          slideId,
          id,
          Number(slide.slideOrder ?? index),
          slide.mediaType === "image" ? "image" : "gradient",
          slide.mediaUrl ?? null,
          slide.bgColor ?? null,
          slide.kicker ?? null,
          slide.headline ?? "",
          slide.caption ?? null,
          slide.ctaLabel ?? null,
          slide.ctaUrl ?? null,
          slide.pollQuestion ?? null,
          slide.pollOptions ? toJsonText(slide.pollOptions) : null,
          Number(slide.durationMs ?? 6000),
        ],
      );
    }
  }

  async slides(storyId: string): Promise<any[]> {
    return this.all(
      `SELECT id,story_id,slide_order,media_type,media_url,bg_color,kicker,headline,caption,cta_label,cta_url,poll_question,poll_options,duration_ms
       FROM news_story_slides WHERE story_id=? ORDER BY slide_order ASC`,
      [storyId],
    ).then((rows) => rows.map(mapSlide));
  }

  async remove(id: string): Promise<number> {
    await this.run("DELETE FROM news_story_slides WHERE story_id=?", [id]);
    const r = await this.run("DELETE FROM news_stories WHERE id=?", [id]);
    return r.meta?.changes ?? 0;
  }
}