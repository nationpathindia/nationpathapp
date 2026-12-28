/**
 * NationPath shared reading-time utility.
 *
 * Single source of truth for reading-time calculation across the entire
 * website. All components and server routes must use this function.
 *
 * Calculation rules:
 *   1. Strip HTML tags, <script>, <style> and all markup before counting.
 *   2. Normalize whitespace and count actual readable words.
 *   3. Configurable reading speed (default 200 words per minute).
 *   4. Round up to the next whole minute (Math.ceil).
 *   5. Any non-empty article: minimum 1 min read — never 0.
 *   6. Empty/unavailable content: returns 0 (caller decides fallback).
 */
export const DEFAULT_WPM = 200;

function stripHtml(html: string): string {
  // Remove script and style blocks entirely (including their contents).
  let text = html.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, " ");
  text = text.replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, " ");
  // Remove all remaining HTML tags.
  text = text.replace(/<[^>]+>/g, " ");
  // Decode common HTML entities to avoid splitting on fragments like &nbsp;.
  text = text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&[a-z]+;/gi, " ");
  return text;
}

/**
 * Calculate reading time in minutes from article content.
 *
 * @param content - Raw article content (may contain HTML/markup).
 * @param wpm - Words per minute (default 200).
 * @returns Reading time in minutes. Returns 0 for empty content.
 *          Callers should treat 0 as "no content" and apply their own
 *          fallback (e.g. display "1 min read" for non-empty articles
 *          whose content is unavailable, or omit reading time entirely).
 */
export function calculateReadingTime(content: string | undefined | null, wpm: number = DEFAULT_WPM): number {
  if (!content || typeof content !== "string") return 0;

  const text = stripHtml(content);
  // Normalize whitespace: collapse runs of whitespace into single spaces,
  // trim, then split on spaces to count words.
  const words = text
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter((word) => word.length > 0);

  const wordCount = words.length;
  if (wordCount === 0) return 0;

  return Math.max(1, Math.ceil(wordCount / wpm));
}
