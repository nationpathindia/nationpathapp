import { useEffect, useState } from "react";
import { useApp } from "../context/AppContext";
import { LinkIcon, UserIcon, ClockIcon } from "lucide-react";

export function AuthorProfilePage({ slug }: { slug: string }) {
  const { route } = useApp();
  const [author, setAuthor] = useState<any>(null);
  const [articles, setArticles] = useState<any[]>([]);
  const [totalArticles, setTotalArticles] = useState(0);
  const [page, setPage] = useState(1);
  const [pageLimit] = useState(10);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const clean = route.split("?")[0].replace(/\/+$/, "") || "/";

  useEffect(() => {
    const match = clean.match(/^\/authors\/([^/]+)$/);
    if (!match) return;
    const authorSlug = decodeURIComponent(match[1]);
    if (authorSlug !== slug) return;

    setLoading(true);
    setError(null);
    Promise.all([
      fetch(`/api/news/authors/${encodeURIComponent(slug)}`)
        .then((res) => res.ok ? res.json() : null),
      fetch(`/api/news/authors/${encodeURIComponent(slug)}?page=${page}&limit=${pageLimit}`)
        .then((res) => res.ok ? res.json() : null),
    ])
      .then(([authorJson, articlesJson]) => {
        if (authorJson) {
          setAuthor(authorJson.author ?? null);
        }
        if (articlesJson) {
          setArticles(articlesJson.articles ?? []);
          setTotalArticles(articlesJson.total ?? 0);
        }
      })
      .catch(() => setError("Failed to load author profile."))
      .finally(() => setLoading(false));
  }, [clean, slug, page, pageLimit]);

  if (loading) {
    return (
      <main className="news-container py-10 max-w-3xl mx-auto">
        <h1 className="news-display mb-6">Author Profile</h1>
        <div className="space-y-2">
          <div className="h-32 rounded-xl bg-[#E7DFD2]/40 animate-pulse" />
          <div className="h-6 rounded-xl bg-[#E7DFD2]/40 animate-pulse w-3/4" />
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-48 rounded-xl bg-[#E7DFD2]/40 animate-pulse" />
          ))}
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="news-container py-10 max-w-3xl mx-auto text-center">
        <h1 className="news-display">Author Not Found</h1>
        <p className="text-red-700 text-sm mt-2">{error}</p>
      </main>
    );
  }

  if (!author) {
    return (
      <main className="news-container py-10 max-w-3xl mx-auto text-center">
        <h1 className="news-display">Author Not Found</h1>
        <p className="text-[#5f6368] mt-2">This author does not have a public profile.</p>
      </main>
    );
  }

  return (
    <main className="news-container py-10 max-w-3xl mx-auto">
      {/* Author Header */}
      <div className="rounded-xl border border-[#E7DFD2] bg-white p-6 mb-8">
        <div className="flex items-start gap-4">
          <div className="w-16 h-16 rounded-full bg-[#163C80] text-white font-bold text-xl flex items-center justify-center shrink-0 overflow-hidden">
            {author.avatar ? (
              <img src={author.avatar} alt={author.name} className="w-full h-full object-cover" />
            ) : (
              author.name.split(/\s+/).slice(0, 2).map((p: string) => p[0]).join("").toUpperCase()
            )}
          </div>
          <div>
            <h1 className="text-2xl font-bold text-[#111111]">{author.name}</h1>
            {author.designation && <p className="text-sm text-[#163C80] font-medium">{author.designation}</p>}
            {author.beat && (
              <p className="text-xs text-[#5f6368] mt-1"><ClockIcon className="w-3 h-3 mr-1" /> {author.beat}</p>
            )}
            {author.userId && (
              <p className="text-xs text-[#5f6368] mt-1"><UserIcon className="w-3 h-3 mr-1" /> Editorial Team Member</p>
            )}
            {!author.userId && (
              <p className="text-xs text-[#5f6368] mt-1">External / Guest Contributor</p>
            )}
          </div>
        </div>
        {author.bio && (
          <div className="mt-4">
            <p className="text-sm text-[#374151] leading-relaxed">{author.bio}</p>
          </div>
        )}
        {(author.expertise || author.location || (author.socialLinks && Object.keys(author.socialLinks).length > 0)) && (
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#374151]">
            {author.expertise && <p><span className="font-semibold">Expertise:</span> {author.expertise}</p>}
            {author.location && <p><span className="font-semibold">Location:</span> {author.location}</p>}
            {author.socialLinks && Object.keys(author.socialLinks).length > 0 && (
              <div className="sm:col-span-2">
                <p className="font-semibold">Social links</p>
                <div className="mt-1 flex flex-wrap gap-3">
                  {Object.entries(author.socialLinks).map(([platform, value]) => {
                    const href = /^https?:\/\//i.test(value)
                      ? value
                      : /^@/i.test(value)
                        ? `https://twitter.com/${value.replace(/^@/, "")}`
                        : platform.toLowerCase() === "linkedin"
                          ? `https://linkedin.com/in/${String(value).replace(/^in\//, "")}`
                          : value.startsWith("www.")
                            ? `https://${value}`
                            : null;
                    return href ? (
                      <a key={platform} href={href} target="_blank" rel="noreferrer" className="text-[#163C80] hover:underline">{platform}</a>
                    ) : (
                      <span key={platform} className="text-[#5f6368]">{platform}</span>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
        <div className="flex items-center justify-between mt-4 text-xs text-[#5f6368]">
          <span><LinkIcon className="w-3 h-3 mr-1" /> {totalArticles} published article(s)</span>
          <span className="text-[10px] border border-[#E7DFD2] rounded px-2 py-0.5 text-[#163C80] bg-[#E7F7FE]">Public Profile</span>
        </div>
      </div>

      {/* Published Articles */}
      <div className="mb-8">
        <h2 className="text-lg font-bold text-[#111111] mb-4">Published Articles</h2>
        {articles.length === 0 ? (
          <div className="rounded-xl border border-[#E7DFD2] bg-[#FAF7F1] p-8 text-center">
            <p className="text-[#5f6368]">No published articles yet.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {articles.map((a: any) => (
              <a key={a.id} href={`/news/${a.categoryId ? "" : "india"}/${a.slug}`} className="block rounded-xl border border-[#E7DFD2] bg-white p-4 hover:border-[#163C80] transition hover:shadow-sm">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-full bg-[#163C80] text-white font-bold text-xs flex items-center justify-center shrink-0 overflow-hidden">
                    {author.avatar ? (
                      <img src={author.avatar} alt="" className="w-full h-full object-cover" />
                    ) : (
                      author.name.split(/\s+/).slice(0, 2).map((p: string) => p[0]).join("").toUpperCase()
                    )}
                  </div>
                  <div className="flex-1">
                    <h3 className="text-sm font-bold text-[#111111] group-hover:text-[#163C80]">{a.title || "Untitled"}</h3>
                    {a.excerpt && <p className="text-xs text-[#5f6368] mt-1 line-clamp-2">{a.excerpt}</p>}
                    <div className="flex items-center gap-2 mt-2 text-[10px] text-[#5f6368]">
                      <span>{a.status}</span>
                      <span aria-hidden="true">·</span>
                      <span>{a.views ?? 0} views</span>
                      <span aria-hidden="true">·</span>
                      <span>{a.publishedAt ? new Date(a.publishedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "-"}</span>
                    </div>
                  </div>
                </div>
              </a>
            ))}
          </div>
        )}
      </div>

      {totalArticles > pageLimit && (
        <div className="flex items-center justify-center">
          <button
            onClick={() => setPage((p) => p + 1)}
            disabled={page * pageLimit >= totalArticles}
            className="px-6 py-2.5 rounded-lg border border-[#E7DFD2] text-xs font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Load more articles
          </button>
        </div>
      )}
    </main>
  );
}
