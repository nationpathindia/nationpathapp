export function mergeFreshArticleViews<T extends { views?: number; article?: { views?: number } }>(article: T, views: number): T {
  const next: any = { ...article, views };
  if (next.article && typeof next.article === "object") {
    next.article = { ...next.article, views };
  }
  return next;
}