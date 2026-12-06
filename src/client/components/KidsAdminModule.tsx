import React, { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  Edit3,
  Plus,
  RefreshCw,
  Rocket,
  Save,
  Star,
  Trash2,
  X,
} from "lucide-react";
import type {
  KidsFlashcard,
  KidsLessonModule,
  KidsQuizQuestion,
} from "../../shared/types";

const SUBJECT_OPTIONS: Array<{
  id: KidsLessonModule["subject"];
  label: string;
  defaultCover: string;
}> = [
  { id: "space_science", label: "Space & Green Science", defaultCover: "/assets/kids/space.jpg" },
  { id: "civics_constitution", label: "Civics & Constitution", defaultCover: "/assets/kids/civics.jpg" },
  { id: "geography_atlas", label: "Geography & Rivers", defaultCover: "/assets/kids/atlas.jpg" },
  { id: "vedic_math", label: "Vedic Maths Lab", defaultCover: "/assets/kids/maths.jpg" },
  { id: "indian_history", label: "Indian Heritage", defaultCover: "/assets/kids/history.jpg" },
];

const COVER_PRESETS = [
  { label: "ISRO Space Illustration", url: "/assets/kids/space.jpg" },
  { label: "Constitution & Civics", url: "/assets/kids/civics.jpg" },
  { label: "India Atlas & Rivers", url: "/assets/kids/atlas.jpg" },
  { label: "Vedic Maths Lab", url: "/assets/kids/maths.jpg" },
  { label: "Harappa & Heritage", url: "/assets/kids/history.jpg" },
];

interface KidsAdminModuleProps {
  token: string;
  showToast: (msg: string) => void;
}

export function KidsAdminModule({ token, showToast }: KidsAdminModuleProps) {
  const [modules, setModules] = useState<KidsLessonModule[]>([]);
  const [sourceMode, setSourceMode] = useState<"supabase_postgres" | "memory_preview">("memory_preview");
  const [neonConfigured, setNeonConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Form State
  const [title, setTitle] = useState("");
  const [hindiTitle, setHindiTitle] = useState("");
  const [subject, setSubject] = useState<KidsLessonModule["subject"]>("space_science");
  const [ageGroup, setAgeGroup] = useState<KidsLessonModule["ageGroup"]>("10-14");
  const [readingMinutes, setReadingMinutes] = useState(4);
  const [coverImage, setCoverImage] = useState("/assets/kids/space.jpg");
  const [summary, setSummary] = useState("");
  const [hindiSummary, setHindiSummary] = useState("");
  const [content, setContent] = useState("");
  const [funFactsText, setFunFactsText] = useState("");
  const [isFeatured, setIsFeatured] = useState(false);
  const [flashcards, setFlashcards] = useState<KidsFlashcard[]>([
    { front: "", back: "" },
  ]);
  const [quiz, setQuiz] = useState<KidsQuizQuestion[]>([
    {
      id: `q-${Date.now()}`,
      question: "",
      options: ["", "", "", ""],
      correctIndex: 0,
      explanation: "",
    },
  ]);

  const loadModules = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/kids/modules");
      if (res.ok) {
        const json = await res.json();
        setModules((json.modules || []) as KidsLessonModule[]);
        if (json.source) setSourceMode(json.source);
        setNeonConfigured(Boolean(json.neonConfigured));
      } else {
        showToast("Failed to load Kids modules.");
      }
    } catch {
      showToast("Network error loading Kids modules.");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadModules();
  }, [loadModules]);

  const resetForm = () => {
    setEditingId(null);
    setTitle("");
    setHindiTitle("");
    setSubject("space_science");
    setAgeGroup("10-14");
    setReadingMinutes(4);
    setCoverImage("/assets/kids/space.jpg");
    setSummary("");
    setHindiSummary("");
    setContent("");
    setFunFactsText("");
    setIsFeatured(false);
    setFlashcards([{ front: "", back: "" }]);
    setQuiz([
      {
        id: `q-${Date.now()}`,
        question: "",
        options: ["", "", "", ""],
        correctIndex: 0,
        explanation: "",
      },
    ]);
  };

  const startEditing = (mod: KidsLessonModule) => {
    setEditingId(mod.id);
    setTitle(mod.title);
    setHindiTitle(mod.hindiTitle || "");
    setSubject(mod.subject);
    setAgeGroup(mod.ageGroup);
    setReadingMinutes(mod.readingMinutes || 3);
    setCoverImage(
      mod.coverImage ||
        SUBJECT_OPTIONS.find((s) => s.id === mod.subject)?.defaultCover ||
        "/assets/kids/space.jpg"
    );
    setSummary(mod.summary);
    setHindiSummary(mod.hindiSummary || "");
    setContent(mod.content);
    setFunFactsText((mod.funFacts || []).join("\n"));
    setIsFeatured(Boolean(mod.isFeatured));
    setFlashcards(
      mod.flashcards && mod.flashcards.length > 0
        ? mod.flashcards.map((fc) => ({ ...fc }))
        : [{ front: "", back: "" }]
    );
    setQuiz(
      mod.quiz && mod.quiz.length > 0
        ? mod.quiz.map((q) => ({
            ...q,
            options: [...q.options, "", "", "", ""].slice(0, Math.max(4, q.options.length)),
          }))
        : [
            {
              id: `q-${Date.now()}`,
              question: "",
              options: ["", "", "", ""],
              correctIndex: 0,
              explanation: "",
            },
          ]
    );
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 4 || summary.trim().length < 10 || content.trim().length < 20) {
      showToast("Provide a title (4+ chars), summary (10+ chars), and story body (20+ chars).");
      return;
    }

    const cleanFunFacts = funFactsText
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length >= 4)
      .slice(0, 6);

    const cleanFlashcards = flashcards
      .map((fc) => ({ front: fc.front.trim(), back: fc.back.trim() }))
      .filter((fc) => fc.front.length >= 2 && fc.back.length >= 2)
      .slice(0, 8);

    const cleanQuiz: KidsQuizQuestion[] = quiz
      .filter((q) => q.question.trim().length >= 5 && q.explanation.trim().length >= 4)
      .map((q, qIdx) => {
        const opts = q.options.map((o) => o.trim()).filter(Boolean);
        return {
          id: q.id || `kq-${Date.now()}-${qIdx}`,
          question: q.question.trim(),
          options: opts.length >= 2 ? opts : ["Option A", "Option B"],
          correctIndex: Math.min(Math.max(0, q.correctIndex), Math.max(0, opts.length - 1)),
          explanation: q.explanation.trim(),
        };
      })
      .slice(0, 10);

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        hindiTitle: hindiTitle.trim() || undefined,
        subject,
        ageGroup,
        readingMinutes: Math.max(1, Math.min(20, Number(readingMinutes) || 3)),
        coverImage: coverImage.trim() || undefined,
        summary: summary.trim(),
        hindiSummary: hindiSummary.trim() || undefined,
        content: content.trim(),
        funFacts: cleanFunFacts,
        flashcards: cleanFlashcards,
        quiz: cleanQuiz,
        isFeatured,
      };

      const url = editingId
        ? `/api/admin/kids/modules/${encodeURIComponent(editingId)}`
        : "/api/admin/kids/modules";
      const res = await fetch(url, {
        method: editingId ? "PATCH" : "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(json.error || "Unable to save Kids module.");
        return;
      }
      showToast(editingId ? "Kids lesson updated!" : "Kids lesson published!");
      resetForm();
      await loadModules();
    } catch {
      showToast("Network error saving Kids module.");
    } finally {
      setSaving(false);
    }
  };

  const toggleFeatured = async (mod: KidsLessonModule) => {
    try {
      const res = await fetch(`/api/admin/kids/modules/${encodeURIComponent(mod.id)}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ isFeatured: !mod.isFeatured }),
      });
      if (res.ok) {
        showToast(mod.isFeatured ? "Removed from featured" : "Marked as featured lesson");
        await loadModules();
      } else {
        showToast("Could not update featured state.");
      }
    } catch {
      showToast("Network error updating module.");
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/kids/modules/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        showToast("Kids module deleted.");
        setConfirmDeleteId(null);
        if (editingId === id) resetForm();
        await loadModules();
      } else {
        const json = await res.json().catch(() => ({}));
        showToast(json.error || "Failed to delete Kids module.");
      }
    } catch {
      showToast("Network error deleting Kids module.");
    }
  };

  return (
    <div className="space-y-6">
      {/* HEADER CARD */}
      <div className="admin-card p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--admin-primary)]">
            <Rocket size={15} />
            <span>NationPath Kids · Kids Learning Studio</span>
          </div>
          <h2 className="text-xl font-bold text-[#0f172a]">
            Bilingual Kids Curriculum, Flashcards &amp; Quizzes
          </h2>
          <p className="text-xs text-[#64748b] tabular-nums">
            Store: {sourceMode === "supabase_postgres" ? "Supabase PostgreSQL Connected" : "Preview Memory Store"}{" "}
            · Unified Supabase DB: {neonConfigured ? "Ready" : "Pending DATABASE_URL"} ·{" "}
            {modules.length} Active Modules
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="min-h-[40px] px-4 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
            >
              <X size={14} /> New Module
            </button>
          )}
          <button
            type="button"
            onClick={loadModules}
            className="min-h-[40px] px-4 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 hover:bg-slate-50"
          >
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </div>

      {/* CREATE / EDIT STUDIO FORM */}
      <form onSubmit={handleSave} className="admin-card p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h3 className="text-base font-bold text-[#0f172a] flex items-center gap-2">
            {editingId ? <Edit3 size={16} /> : <Plus size={16} />}
            <span>{editingId ? "Edit Kids Lesson Module" : "Publish New Kids Lesson Module"}</span>
          </h3>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={isFeatured}
              onChange={(e) => setIsFeatured(e.target.checked)}
              className="w-4 h-4 rounded"
            />
            <span>Featured on Kids Desk</span>
          </label>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">English Title *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Gaganyaan: India's First Human Spaceflight"
              className="w-full min-h-[40px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Hindi Title (हिन्दी शीर्षक)</label>
            <input
              type="text"
              value={hindiTitle}
              onChange={(e) => setHindiTitle(e.target.value)}
              placeholder="e.g., गगनयान: भारत का पहला मानव अंतरिक्ष मिशन"
              className="w-full min-h-[40px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="grid sm:grid-cols-4 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Subject Desk</label>
            <select
              value={subject}
              onChange={(e) => {
                const nextSubj = e.target.value as KidsLessonModule["subject"];
                setSubject(nextSubj);
                const def = SUBJECT_OPTIONS.find((s) => s.id === nextSubj)?.defaultCover;
                if (def && !editingId) setCoverImage(def);
              }}
              className="w-full min-h-[40px] rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {SUBJECT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Age Band</label>
            <select
              value={ageGroup}
              onChange={(e) => setAgeGroup(e.target.value as KidsLessonModule["ageGroup"])}
              className="w-full min-h-[40px] rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="6-9">Junior (6–9 yrs)</option>
              <option value="10-14">Explorers (10–14 yrs)</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Read Minutes</label>
            <input
              type="number"
              min={1}
              max={20}
              value={readingMinutes}
              onChange={(e) => setReadingMinutes(Number(e.target.value) || 3)}
              className="w-full min-h-[40px] rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Artwork Preset</label>
            <select
              value={COVER_PRESETS.some((p) => p.url === coverImage) ? coverImage : ""}
              onChange={(e) => {
                if (e.target.value) setCoverImage(e.target.value);
              }}
              className="w-full min-h-[40px] rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="">Custom Cover URL</option>
              {COVER_PRESETS.map((p) => (
                <option key={p.url} value={p.url}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-4 items-center">
          <div className="md:col-span-2 space-y-1">
            <label className="text-xs font-semibold text-slate-700">
              Cover Image Path or Public HTTPS URL
            </label>
            <input
              type="text"
              value={coverImage}
              onChange={(e) => setCoverImage(e.target.value)}
              placeholder="/assets/kids/space.jpg"
              className="w-full min-h-[40px] rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
            />
          </div>
          <div className="h-20 rounded-lg border border-slate-200 overflow-hidden bg-slate-100">
            <img
              src={coverImage || "/assets/kids/space.jpg"}
              alt="Kids Cover Preview"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">English Summary *</label>
            <textarea
              rows={2}
              required
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Short 1–2 sentence intro for young readers..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Hindi Summary (हिन्दी सारांश)</label>
            <textarea
              rows={2}
              value={hindiSummary}
              onChange={(e) => setHindiSummary(e.target.value)}
              placeholder="बच्चों के लिए संक्षिप्त परिचय..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">
              Full Story Content * (separate paragraphs with blank line)
            </label>
            <textarea
              rows={5}
              required
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write engaging kid-friendly educational paragraphs..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">
              Wonder Box Fun Facts (one per line, up to 6)
            </label>
            <textarea
              rows={5}
              value={funFactsText}
              onChange={(e) => setFunFactsText(e.target.value)}
              placeholder={"Fact 1: ...\nFact 2: ..."}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        {/* FLASHCARDS BUILDER */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Flip Flashcards ({flashcards.length}/8)
            </h4>
            <button
              type="button"
              onClick={() =>
                flashcards.length < 8 && setFlashcards([...flashcards, { front: "", back: "" }])
              }
              className="min-h-[34px] px-3 py-1 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-800 inline-flex items-center gap-1"
            >
              <Plus size={12} /> Add Card
            </button>
          </div>
          <div className="space-y-2.5">
            {flashcards.map((fc, idx) => (
              <div key={idx} className="grid sm:grid-cols-11 gap-2 items-center">
                <input
                  type="text"
                  value={fc.front}
                  onChange={(e) => {
                    const next = [...flashcards];
                    next[idx] = { ...next[idx], front: e.target.value };
                    setFlashcards(next);
                  }}
                  placeholder={`Card ${idx + 1} Front Question`}
                  className="sm:col-span-5 min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={fc.back}
                  onChange={(e) => {
                    const next = [...flashcards];
                    next[idx] = { ...next[idx], back: e.target.value };
                    setFlashcards(next);
                  }}
                  placeholder={`Card ${idx + 1} Back Answer`}
                  className="sm:col-span-5 min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() =>
                    setFlashcards(
                      flashcards.length > 1
                        ? flashcards.filter((_, i) => i !== idx)
                        : [{ front: "", back: "" }]
                    )
                  }
                  className="sm:col-span-1 min-h-[38px] rounded-lg border border-red-200 bg-white text-red-600 flex items-center justify-center"
                  aria-label="Remove flashcard"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* QUIZ BUILDER */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Interactive Quiz Questions ({quiz.length}/10)
            </h4>
            <button
              type="button"
              onClick={() =>
                quiz.length < 10 &&
                setQuiz([
                  ...quiz,
                  {
                    id: `kq-${Date.now()}-${quiz.length}`,
                    question: "",
                    options: ["", "", "", ""],
                    correctIndex: 0,
                    explanation: "",
                  },
                ])
              }
              className="min-h-[34px] px-3 py-1 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-800 inline-flex items-center gap-1"
            >
              <Plus size={12} /> Add Question
            </button>
          </div>
          <div className="space-y-3">
            {quiz.map((q, qIdx) => (
              <div key={q.id || qIdx} className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    value={q.question}
                    onChange={(e) => {
                      const next = [...quiz];
                      next[qIdx] = { ...next[qIdx], question: e.target.value };
                      setQuiz(next);
                    }}
                    placeholder={`Question ${qIdx + 1}...`}
                    className="flex-1 min-h-[38px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold"
                  />
                  <button
                    type="button"
                    onClick={() => setQuiz(quiz.filter((_, i) => i !== qIdx))}
                    className="min-h-[38px] px-2.5 rounded-lg border border-red-200 text-red-600 text-xs"
                    aria-label="Remove quiz question"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
                <div className="grid sm:grid-cols-2 gap-2">
                  {q.options.map((opt, oIdx) => (
                    <label
                      key={oIdx}
                      className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                    >
                      <input
                        type="radio"
                        name={`correct-${q.id || qIdx}`}
                        checked={q.correctIndex === oIdx}
                        onChange={() => {
                          const next = [...quiz];
                          next[qIdx] = { ...next[qIdx], correctIndex: oIdx };
                          setQuiz(next);
                        }}
                      />
                      <input
                        type="text"
                        value={opt}
                        onChange={(e) => {
                          const next = [...quiz];
                          const nextOpts = [...next[qIdx].options];
                          nextOpts[oIdx] = e.target.value;
                          next[qIdx] = { ...next[qIdx], options: nextOpts };
                          setQuiz(next);
                        }}
                        placeholder={`Option ${oIdx + 1}`}
                        className="flex-1 outline-none text-xs"
                      />
                    </label>
                  ))}
                </div>
                <input
                  type="text"
                  value={q.explanation}
                  onChange={(e) => {
                    const next = [...quiz];
                    next[qIdx] = { ...next[qIdx], explanation: e.target.value };
                    setQuiz(next);
                  }}
                  placeholder="Instant explanation shown after student answers..."
                  className="w-full min-h-[36px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="min-h-[42px] px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700"
            >
              Cancel Edit
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            className="min-h-[42px] px-6 py-2 rounded-lg bg-[#163C80] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 hover:bg-[#0f295c] disabled:opacity-50"
          >
            <Save size={15} />
            <span>
              {saving
                ? "Saving..."
                : editingId
                ? "Update Kids Module"
                : "Publish Kids Module"}
            </span>
          </button>
        </div>
      </form>

      {/* EXISTING MODULES DIRECTORY */}
      <div className="admin-card p-6 space-y-4">
        <h3 className="text-base font-bold text-[#0f172a] flex items-center gap-2">
          <BookOpen size={16} />
          <span>Published Kids Learning Modules ({modules.length})</span>
        </h3>

        {loading ? (
          <p className="text-xs text-slate-500">Loading Kids curriculum...</p>
        ) : modules.length === 0 ? (
          <p className="text-xs text-slate-500">No Kids lessons found yet.</p>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {modules.map((mod) => (
              <div
                key={mod.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start gap-3">
                  <img
                    src={mod.coverImage || "/assets/kids/space.jpg"}
                    alt={mod.title}
                    referrerPolicy="no-referrer"
                    className="w-24 h-16 rounded-lg object-cover border border-slate-200 shrink-0"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="text-[11px] font-semibold text-slate-500">
                      <span>{SUBJECT_OPTIONS.find((s) => s.id === mod.subject)?.label || mod.subject}</span>
                      <span> · Ages {mod.ageGroup} · {mod.readingMinutes}m</span>
                    </div>
                    <h4 className="text-sm font-bold text-[#0f172a] leading-snug line-clamp-2">
                      {mod.title}
                    </h4>
                    {mod.hindiTitle && (
                      <p className="text-xs text-slate-600 line-clamp-1">{mod.hindiTitle}</p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    {mod.quiz.length} Quiz · {(mod.flashcards || []).length} Flashcards ·{" "}
                    {mod.funFacts.length} Facts
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleFeatured(mod)}
                      className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 ${
                        mod.isFeatured
                          ? "bg-amber-50 border-amber-300 text-amber-800"
                          : "bg-white border-slate-200 text-slate-600"
                      }`}
                    >
                      <Star size={12} className={mod.isFeatured ? "fill-amber-500" : ""} />
                      <span>{mod.isFeatured ? "Featured" : "Feature"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => startEditing(mod)}
                      className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 inline-flex items-center gap-1 hover:border-[#163C80]"
                    >
                      <Edit3 size={12} /> Edit
                    </button>

                    {confirmDeleteId === mod.id ? (
                      <button
                        type="button"
                        onClick={() => handleDelete(mod.id)}
                        className="min-h-[34px] px-2.5 py-1 rounded-lg bg-red-600 text-white text-xs font-bold inline-flex items-center gap-1"
                      >
                        <CheckCircle2 size={12} /> Confirm
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(mod.id)}
                        className="min-h-[34px] px-2.5 py-1 rounded-lg border border-red-200 bg-white text-red-600 text-xs font-semibold inline-flex items-center gap-1"
                        aria-label="Delete module"
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
