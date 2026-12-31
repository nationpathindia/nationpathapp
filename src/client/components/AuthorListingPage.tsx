import { useEffect, useState } from "react";
import { useApp } from "../context/AppContext";
import { LinkIcon, UserIcon } from "lucide-react";

export function AuthorListingPage() {
  const { route } = useApp();
  const [authors, setAuthors] = useState<Array<{
    id: string; name: string; slug: string; designation?: string; bio?: string;
    beat?: string; avatar?: string; userId?: string; createdAt?: string;
  }>>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const clean = route.split("?")[0].replace(/\/+$/, "") || "/";

  useEffect(() => {
    if (clean !== "/authors") return;
    setLoading(true);
    setError(null);
    fetch(`/api/news/authors?page=${page}&limit=${limit}`)
      .then((res) => res.ok ? res.json() : null)
      .then((json) => {
        if (json) {
          setAuthors(json.authors ?? []);
          setTotal(json.total ?? 0);
        }
      })
      .catch(() => setError("Failed to load authors."))
      .finally(() => setLoading(false));
  }, [clean, page, limit]);

  if (loading) {
    return (
      <main className="news-container py-10 max-w-6xl mx-auto">
        <h1 className="news-display mb-6">Authors</h1>
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-48 rounded-xl bg-[#E7DFD2]/40 animate-pulse" />
          ))}
        </div>
      </main>
    );
  }

  return (
    <main className="news-container py-10 max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="news-display">Authors</h1>
          <p className="text-sm text-[#5f6368]">{total} contributor(s) with public profiles</p>
        </div>
      </div>

      {error && <p className="text-red-700 text-sm mb-6">{error}</p>}

      {authors.length === 0 ? (
        <div className="rounded-xl border border-[#E7DFD2] bg-[#FAF7F1] p-12 text-center">
          <p className="text-[#5f6368]">No authors with public profiles available.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {authors.map((a) => (
            <a key={a.id} href={`/authors/${a.slug}`} className="group block rounded-xl border border-[#E7DFD2] bg-white p-4 hover:border-[#163C80] transition hover:shadow-sm">
              <div className="flex items-start gap-3 mb-3">
                <div className="w-10 h-10 rounded-full bg-[#163C80] text-white font-bold text-xs flex items-center justify-center shrink-0">
                  {a.name.split(/\s+/).slice(0, 2).map((p) => p[0]).join("").toUpperCase()}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#111111] group-hover:text-[#163C80]">{a.name}</h3>
                  {a.designation && <p className="text-[10px] text-[#5f6368]">{a.designation}</p>}
                </div>
              </div>
              {a.beat && <p className="text-[11px] text-[#163C80] font-medium mb-2">{a.beat}</p>}
              <div className="flex items-center justify-between text-xs text-[#5f6368] mt-2">
                <span><UserIcon className="w-3 h-3 mr-1" /> {a.userId ? "Team member" : "Guest contributor"}</span>
                <span><LinkIcon className="w-3 h-3 mr-1" /> View profile</span>
              </div>
            </a>
          ))}
        </div>
      )}

      {total > limit && (
        <div className="flex items-center justify-center mt-8">
          <button
            onClick={() => setPage((p) => p + 1)}
            disabled={page * limit >= total}
            className="px-6 py-2.5 rounded-lg border border-[#E7DFD2] text-xs font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Load more
          </button>
        </div>
      )}
    </main>
  );
}
