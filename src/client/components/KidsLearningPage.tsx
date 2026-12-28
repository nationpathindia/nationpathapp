import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Gamepad2,
  Languages,
  Lightbulb,
  RefreshCw,
  Rocket,
  RotateCw,
  Search,
  Sparkles,
  Star,
  Trophy,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from "lucide-react";
import type { KidsLessonModule } from "../../shared/types";
import { useApp } from "../context/AppContext";
import { KidsGamesArcade } from "./KidsGamesArcade";

const KIDS_PROGRESS_STORAGE_KEY = "nationpath_kids_progress_v1";

const SUBJECT_META: Record<
  KidsLessonModule["subject"],
  {
    labelEn: string;
    labelHi: string;
    accent: string;
    softBg: string;
    defaultCover: string;
    badgeId: string;
    badgeNameEn: string;
    badgeNameHi: string;
  }
> = {
  space_science: {
    labelEn: "Space & Green Science",
    labelHi: "अंतरिक्ष और हरित विज्ञान",
    accent: "#1D4ED8",
    softBg: "#EFF6FF",
    defaultCover: "/assets/kids/space.webp",
    badgeId: "space_cadet",
    badgeNameEn: "Space Cadet",
    badgeNameHi: "अंतरिक्ष यात्री",
  },
  civics_constitution: {
    labelEn: "Civics & Constitution",
    labelHi: "नागरिक शास्त्र और संविधान",
    accent: "#B45309",
    softBg: "#FFFBEB",
    defaultCover: "/assets/kids/civics.webp",
    badgeId: "samvidhan_star",
    badgeNameEn: "Samvidhan Star",
    badgeNameHi: "संविधान रत्न",
  },
  geography_atlas: {
    labelEn: "Geography & Rivers",
    labelHi: "भूगोल और नदियाँ",
    accent: "#047857",
    softBg: "#ECFDF5",
    defaultCover: "/assets/kids/atlas.webp",
    badgeId: "atlas_explorer",
    badgeNameEn: "Atlas Explorer",
    badgeNameHi: "एटलस खोजकर्ता",
  },
  vedic_math: {
    labelEn: "Vedic Maths Lab",
    labelHi: "वैदिक गणित लैब",
    accent: "#6D28D9",
    softBg: "#F5F3FF",
    defaultCover: "/assets/kids/maths.webp",
    badgeId: "math_wizard",
    badgeNameEn: "Math Wizard",
    badgeNameHi: "गणित जादूगर",
  },
  indian_history: {
    labelEn: "Indian Heritage",
    labelHi: "भारतीय विरासत और इतिहास",
    accent: "#BE185D",
    softBg: "#FDF2F8",
    defaultCover: "/assets/kids/history.webp",
    badgeId: "heritage_detective",
    badgeNameEn: "Heritage Detective",
    badgeNameHi: "इतिहास अन्वेषक",
  },
};

type QuizSubmissionResult = {
  lessonId: string;
  totalQuestions: number;
  correctCount: number;
  scorePercent: number;
  persistedToNeon: boolean;
  feedback: Array<{
    questionId: string;
    selectedIndex: number;
    correctIndex: number;
    correct: boolean;
    explanation: string;
  }>;
};

interface KidsProgressState {
  xp: number;
  gamesWon: number;
  completedLessons: Record<string, { scorePercent: number; completedAt: string }>;
  unlockedBadges: string[];
}

const DEFAULT_PROGRESS: KidsProgressState = {
  xp: 0,
  gamesWon: 0,
  completedLessons: {},
  unlockedBadges: [],
};

function readStoredProgress(): KidsProgressState {
  try {
    const raw = window.localStorage.getItem(KIDS_PROGRESS_STORAGE_KEY);
    if (!raw) return DEFAULT_PROGRESS;
    const parsed = JSON.parse(raw) as Partial<KidsProgressState>;
    return {
      xp: typeof parsed.xp === "number" && Number.isFinite(parsed.xp) ? parsed.xp : 0,
      gamesWon: typeof parsed.gamesWon === "number" && Number.isFinite(parsed.gamesWon) ? parsed.gamesWon : 0,
      completedLessons:
        parsed.completedLessons && typeof parsed.completedLessons === "object"
          ? parsed.completedLessons
          : {},
      unlockedBadges: Array.isArray(parsed.unlockedBadges) ? parsed.unlockedBadges : [],
    };
  } catch {
    return DEFAULT_PROGRESS;
  }
}

export function KidsLearningPage() {
  const { showToast, route } = useApp();
  const [modules, setModules] = useState<KidsLessonModule[]>([]);
  const [sourceMode, setSourceMode] = useState<"supabase_postgres" | "memory_preview">("memory_preview");
  const [loading, setLoading] = useState(true);
  const [ageGroup, setAgeGroup] = useState<string>("all");
  const [subject, setSubject] = useState<string>(() => {
    if (typeof window === "undefined") return "all";
    const s = new URLSearchParams(window.location.search).get("subject");
    return s && Object.prototype.hasOwnProperty.call(SUBJECT_META, s) ? s : "all";
  });
  const [langMode, setLangMode] = useState<"en" | "hi">("en");
  const [kidsSectionMode, setKidsSectionMode] = useState<"stories" | "games">("stories");
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [libraryPage, setLibraryPage] = useState<number>(1);
  const STORIES_PER_PAGE = 8;

  useEffect(() => {
    const qPart = route.includes("?") ? route.split("?")[1] : window.location.search.replace(/^\?/, "");
    const nextSubj = new URLSearchParams(qPart).get("subject");
    if (nextSubj && Object.prototype.hasOwnProperty.call(SUBJECT_META, nextSubj)) {
      setSubject(nextSubj);
    } else if (!nextSubj && route === "/kids") {
      setSubject("all");
    }
  }, [route]);

  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submittingQuiz, setSubmittingQuiz] = useState(false);
  const [quizResult, setQuizResult] = useState<QuizSubmissionResult | null>(null);

  // Interactive Flashcard state
  const [flashcardIndex, setFlashcardIndex] = useState(0);
  const [flashcardFlipped, setFlashcardFlipped] = useState(false);

  // Audio narration state
  const [isSpeaking, setIsSpeaking] = useState(false);
  const speechSupported = typeof window !== "undefined" && "speechSynthesis" in window;
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  // Student Star XP & Explorer Badges
  const [progress, setProgress] = useState<KidsProgressState>(() =>
    typeof window !== "undefined" ? readStoredProgress() : DEFAULT_PROGRESS
  );
  const [showPassportPanel, setShowPassportPanel] = useState(false);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    try {
      window.localStorage.setItem(KIDS_PROGRESS_STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // Ignore quota errors in private browsing
    }
  }, [progress]);

  const stopNarration = () => {
    if (speechSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore browser speech errors
      }
    }
    utteranceRef.current = null;
    setIsSpeaking(false);
  };

  useEffect(() => {
    return () => stopNarration();
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const params = new URLSearchParams();
    if (ageGroup !== "all") params.set("ageGroup", ageGroup);
    if (subject !== "all") params.set("subject", subject);

    fetch(`/api/kids/modules?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (cancelled) return;
        const list = (json?.modules || []) as KidsLessonModule[];
        setModules(list);
        if (json?.source) setSourceMode(json.source);
        if (list.length > 0 && !list.some((m) => m.id === activeLessonId)) {
          setActiveLessonId(list[0].id);
          setAnswers({});
          setQuizResult(null);
          setFlashcardIndex(0);
          setFlashcardFlipped(false);
        }
      })
      .catch(() => {
        if (!cancelled) showToast("Unable to load Kids Learning modules.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [ageGroup, subject]);

  const filteredModules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return modules;
    return modules.filter((m) => {
      const meta = SUBJECT_META[m.subject];
      return (
        m.title.toLowerCase().includes(q) ||
        (m.hindiTitle || "").toLowerCase().includes(q) ||
        m.summary.toLowerCase().includes(q) ||
        (m.hindiSummary || "").toLowerCase().includes(q) ||
        (meta?.labelEn || "").toLowerCase().includes(q) ||
        (meta?.labelHi || "").toLowerCase().includes(q)
      );
    });
  }, [modules, searchQuery]);

  const totalLibraryPages = Math.max(1, Math.ceil(filteredModules.length / STORIES_PER_PAGE));
  const safeLibraryPage = Math.min(libraryPage, totalLibraryPages);
  const paginatedModules = useMemo(() => {
    const start = (safeLibraryPage - 1) * STORIES_PER_PAGE;
    return filteredModules.slice(start, start + STORIES_PER_PAGE);
  }, [filteredModules, safeLibraryPage]);

  useEffect(() => {
    setLibraryPage(1);
  }, [ageGroup, subject, searchQuery]);

  const activeLesson =
    filteredModules.find((m) => m.id === activeLessonId) ||
    modules.find((m) => m.id === activeLessonId) ||
    filteredModules[0] ||
    modules[0] ||
    null;
  const activeMeta = activeLesson
    ? SUBJECT_META[activeLesson.subject] || SUBJECT_META.space_science
    : SUBJECT_META.space_science;

  const activeFlashcards = useMemo(() => {
    if (!activeLesson) return [];
    if (activeLesson.flashcards && activeLesson.flashcards.length > 0) {
      return activeLesson.flashcards;
    }
    if (activeLesson.funFacts.length > 0) {
      return activeLesson.funFacts.map((fact, idx) => ({
        front: `Discovery Clue #${idx + 1}: ${activeLesson.title}`,
        back: fact,
      }));
    }
    return [];
  }, [activeLesson]);

  const selectLesson = (lesson: KidsLessonModule) => {
    stopNarration();
    setActiveLessonId(lesson.id);
    setAnswers({});
    setQuizResult(null);
    setFlashcardIndex(0);
    setFlashcardFlipped(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const toggleNarration = () => {
    if (!activeLesson) return;
    if (!speechSupported) {
      showToast(
        langMode === "hi"
          ? "इस ब्राउज़र में ऑडियो कहानी उपलब्ध नहीं है।"
          : "Audio narration is not supported in this browser."
      );
      return;
    }
    if (isSpeaking) {
      stopNarration();
      return;
    }

    const titleText =
      langMode === "hi" && activeLesson.hindiTitle ? activeLesson.hindiTitle : activeLesson.title;
    const summaryText =
      langMode === "hi" && activeLesson.hindiSummary ? activeLesson.hindiSummary : activeLesson.summary;
    const spokenScript =
      langMode === "hi"
        ? `${titleText}. ${summaryText}. ${activeLesson.content}`
        : `${titleText}. ${summaryText}. ${activeLesson.content}`;

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(spokenScript);
      utterance.lang = langMode === "hi" && activeLesson.hindiTitle ? "hi-IN" : "en-IN";
      utterance.rate = 0.96;
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);
      utteranceRef.current = utterance;
      setIsSpeaking(true);
      window.speechSynthesis.speak(utterance);
    } catch {
      setIsSpeaking(false);
      showToast("Unable to start story narration.");
    }
  };

  const handleSubmitQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLesson) return;
    if (Object.keys(answers).length < activeLesson.quiz.length) {
      showToast(
        langMode === "hi"
          ? "स्कोर देखने से पहले सभी प्रश्नों के उत्तर चुनें।"
          : "Answer all quiz questions before checking your score."
      );
      return;
    }
    setSubmittingQuiz(true);
    try {
      const res = await fetch("/api/kids/quiz-submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lessonId: activeLesson.id,
          answers,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        const result = json as QuizSubmissionResult;
        setQuizResult(result);

        // Award XP & unlock Explorer Badge
        const prevRecord = progress.completedLessons[activeLesson.id];
        const earnedXp = !prevRecord
          ? result.scorePercent === 100
            ? 75
            : result.scorePercent >= 50
            ? 50
            : 25
          : result.scorePercent > prevRecord.scorePercent
          ? 20
          : 5;

        const subjectBadgeId = (SUBJECT_META[activeLesson.subject] || SUBJECT_META.space_science).badgeId;
        const unlocksBadge =
          result.scorePercent >= 60 && !progress.unlockedBadges.includes(subjectBadgeId);

        setProgress((prev) => ({
          xp: prev.xp + earnedXp,
          gamesWon: prev.gamesWon || 0,
          completedLessons: {
            ...prev.completedLessons,
            [activeLesson.id]: {
              scorePercent: Math.max(prev.completedLessons[activeLesson.id]?.scorePercent || 0, result.scorePercent),
              completedAt: new Date().toISOString(),
            },
          },
          unlockedBadges: unlocksBadge
            ? [...prev.unlockedBadges, subjectBadgeId]
            : prev.unlockedBadges,
        }));

        const badgeLabel =
          langMode === "hi" ? activeMeta.badgeNameHi : activeMeta.badgeNameEn;
        showToast(
          unlocksBadge
            ? `${result.correctCount}/${result.totalQuestions} (${result.scorePercent}%) · +${earnedXp} XP · Unlocked "${badgeLabel}"!`
            : `${result.correctCount}/${result.totalQuestions} (${result.scorePercent}%) · +${earnedXp} Star XP!`
        );
      } else {
        showToast(json.error || "Could not grade quiz.");
      }
    } catch {
      showToast("Network error submitting quiz.");
    } finally {
      setSubmittingQuiz(false);
    }
  };

  const handleEarnGameXp = (earnedXp: number, gameName: string) => {
    const unlocksPuzzleBadge = !progress.unlockedBadges.includes("puzzle_champion");
    setProgress((prev) => ({
      ...prev,
      xp: prev.xp + earnedXp,
      gamesWon: (prev.gamesWon || 0) + 1,
      unlockedBadges: unlocksPuzzleBadge
        ? [...prev.unlockedBadges, "puzzle_champion"]
        : prev.unlockedBadges,
    }));
    showToast(
      unlocksPuzzleBadge
        ? `${gameName}: +${earnedXp} Star XP · Unlocked "Puzzle Champion"!`
        : `${gameName}: +${earnedXp} Star XP!`
    );
  };

  const completedCount = Object.keys(progress.completedLessons).length;
  const explorerRank =
    progress.xp >= 300
      ? langMode === "hi"
        ? "महा अन्वेषक (Master Scholar)"
        : "Master Scholar"
      : progress.xp >= 150
      ? langMode === "hi"
        ? "वरिष्ठ खोजकर्ता (Senior Explorer)"
        : "Senior Explorer"
      : langMode === "hi"
      ? "जूनियर कैडेट (Junior Cadet)"
      : "Junior Cadet";

  const copy = {
    kicker:
      langMode === "hi"
        ? "नेशनपाथ किड्स · छात्र ज्ञान व गेम्स प्रयोगशाला"
        : "NationPath Kids · Student Knowledge & Games Lab",
    heroTitle:
      langMode === "hi"
        ? "कौतुक डेस्क: अंतरिक्ष, संविधान, भूगोल और वैदिक गणित"
        : "Curiosity Desk: Space, Civics, Geography & Vedic Maths",
    heroDesc:
      langMode === "hi"
        ? "भारत के युवा पाठकों (6–14 वर्ष) के लिए सुरक्षित, विज्ञापन-मुक्त पाठ, फ्लैशकार्ड, ऑडियो कहानी और इंटरैक्टिव क्विज़।"
        : "Safe, ad-free learning modules crafted for young readers across India (Ages 6–14), complete with illustrated stories, flip flashcards, audio narration, and interactive quizzes.",
    ageLabel: langMode === "hi" ? "आयु वर्ग:" : "Age Band:",
    subjectLabel: langMode === "hi" ? "विषय:" : "Subject:",
    chooseLesson: langMode === "hi" ? "पाठ चुनें" : "Choose a Lesson",
    listenStory: langMode === "hi" ? "कहानी सुनें" : "Listen to Story",
    stopAudio: langMode === "hi" ? "रोकें" : "Stop Audio",
    wonderBox: langMode === "hi" ? "रोचक तथ्य: क्या आप जानते हैं?" : "Wonder Box: Did You Know?",
    flashcardsTitle: langMode === "hi" ? "इंटरैक्टिव फ्लैशकार्ड" : "Interactive Memory Flashcards",
    quizTitle: langMode === "hi" ? "त्वरित ज्ञान परीक्षा" : "Quick Brain Check",
    quizSubtitle:
      langMode === "hi"
        ? "क्विज़ पूरा करें और Star XP तथा Explorer बैज अनलॉक करें!"
        : "Complete the quiz to earn Star XP and unlock subject Explorer Badges!",
    resetBtn: langMode === "hi" ? "उत्तर रीसेट करें" : "Reset Answers",
    submitBtn: langMode === "hi" ? "स्कोर जांचें (+XP)" : "Check My Quiz Score (+XP)",
  };

  return (
    <main className="kids-theme min-h-screen bg-[#F4F8FF] text-[var(--kids-text)]">
      {/* HERO HEADER + EXPLORER PASSPORT */}
      <section className="border-b border-blue-200/80 bg-gradient-to-br from-[#EFF6FF] via-[#FFFDF7] to-[#FEF3C7]">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div className="space-y-2.5 max-w-3xl">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-[var(--kids-primary)]">
                <Rocket size={15} />
                <span>{copy.kicker}</span>
              </div>
              <h1 className="font-[var(--font-heading)] text-3xl sm:text-4xl font-bold text-[var(--kids-heading)] leading-tight text-balance">
                {copy.heroTitle}
              </h1>
              <p className="text-sm sm:text-base text-[var(--kids-text)] leading-relaxed">
                {copy.heroDesc}
              </p>
            </div>

            {/* LANGUAGE SWITCH + STAR XP PASSPORT */}
            <div className="flex flex-col sm:items-end gap-3 shrink-0">
              <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-white border border-blue-200 shadow-2xs">
                <span className="px-2 text-xs font-semibold text-[var(--kids-muted)] inline-flex items-center gap-1">
                  <Languages size={14} />
                </span>
                <button
                  type="button"
                  onClick={() => {
                    stopNarration();
                    setLangMode("en");
                  }}
                  className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-bold transition whitespace-nowrap ${
                    langMode === "en"
                      ? "bg-[var(--kids-primary)] text-white"
                      : "text-[var(--kids-heading)] hover:bg-blue-50"
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopNarration();
                    setLangMode("hi");
                  }}
                  className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-bold transition whitespace-nowrap ${
                    langMode === "hi"
                      ? "bg-[var(--kids-primary)] text-white"
                      : "text-[var(--kids-heading)] hover:bg-blue-50"
                  }`}
                >
                  हिन्दी
                </button>
              </div>

              <div className="rounded-xl border border-blue-200 bg-white px-4 py-3 text-xs space-y-2 shadow-2xs min-w-[260px]">
                <div className="flex items-center justify-between gap-4">
                  <span className="font-bold text-[var(--kids-heading)] inline-flex items-center gap-1.5">
                    <Star size={14} className="text-amber-500 fill-amber-400" />
                    <span className="tabular-nums">{progress.xp} Star XP</span>
                  </span>
                  <span className="text-[var(--kids-muted)]">·</span>
                  <span className="font-semibold text-[var(--kids-primary)] tabular-nums">
                    {progress.unlockedBadges.length}/6 {langMode === "hi" ? "बैज" : "Badges"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 text-[11px] text-[var(--kids-muted)]">
                  <span>{explorerRank}</span>
                  <button
                    type="button"
                    onClick={() => setShowPassportPanel((v) => !v)}
                    className="font-bold text-[var(--kids-primary)] hover:underline whitespace-nowrap"
                  >
                    {showPassportPanel
                      ? langMode === "hi"
                        ? "बंद करें"
                        : "Hide Badges"
                      : langMode === "hi"
                      ? "बैज देखें"
                      : "View Badges"}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* EXPANDABLE EXPLORER BADGES PASSPORT */}
          {showPassportPanel && (
            <div className="rounded-2xl border border-blue-200 bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <h2 className="text-sm font-bold text-[var(--kids-heading)] flex items-center gap-2">
                    <Award size={16} className="text-amber-500" />
                    <span>
                      {langMode === "hi"
                        ? "स्टूडेंट एक्सप्लोरर पासपोर्ट"
                        : "Student Explorer Passport"}
                    </span>
                  </h2>
                  <p className="text-xs text-[var(--kids-muted)] tabular-nums">
                    {completedCount} {langMode === "hi" ? "पाठ पूरे" : "lessons completed"} ·{" "}
                    {progress.xp} {langMode === "hi" ? "कुल Star XP" : "total Star XP"} ·{" "}
                    {sourceMode === "supabase_postgres" ? "Supabase PostgreSQL Sync" : "Classroom Ready"}
                  </p>
                </div>
                {progress.xp > 0 && (
                  <button
                    type="button"
                    onClick={() => setProgress(DEFAULT_PROGRESS)}
                    className="min-h-[36px] px-3 py-1.5 rounded-lg border border-blue-200 text-xs font-semibold text-[var(--kids-muted)] hover:text-[var(--kids-heading)] inline-flex items-center gap-1.5"
                  >
                    <RefreshCw size={12} />
                    <span>{langMode === "hi" ? "प्रगति रीसेट" : "Reset Progress"}</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {Object.entries(SUBJECT_META).map(([key, meta]) => {
                  const unlocked = progress.unlockedBadges.includes(meta.badgeId);
                  return (
                    <div
                      key={key}
                      className={`rounded-xl border p-3 text-center space-y-1.5 transition ${
                        unlocked
                          ? "bg-amber-50/80 border-amber-300"
                          : "bg-slate-50 border-slate-200 opacity-65"
                      }`}
                    >
                      <Award
                        size={22}
                        className={`mx-auto ${unlocked ? "text-amber-500" : "text-slate-400"}`}
                      />
                      <p className="text-xs font-bold text-[var(--kids-heading)]">
                        {langMode === "hi" ? meta.badgeNameHi : meta.badgeNameEn}
                      </p>
                      <p className="text-[11px] text-[var(--kids-muted)]">
                        {unlocked
                          ? langMode === "hi"
                            ? "अनलॉक हो गया"
                            : "Unlocked"
                          : langMode === "hi"
                          ? "क्विज़ पूरा करें"
                          : "Pass 60%+ Quiz"}
                      </p>
                    </div>
                  );
                })}
                {(() => {
                  const puzzleUnlocked = progress.unlockedBadges.includes("puzzle_champion");
                  return (
                    <div
                      className={`rounded-xl border p-3 text-center space-y-1.5 transition ${
                        puzzleUnlocked
                          ? "bg-amber-50/80 border-amber-300"
                          : "bg-slate-50 border-slate-200 opacity-65"
                      }`}
                    >
                      <Gamepad2
                        size={22}
                        className={`mx-auto ${puzzleUnlocked ? "text-amber-500" : "text-slate-400"}`}
                      />
                      <p className="text-xs font-bold text-[var(--kids-heading)]">
                        {langMode === "hi" ? "पज़ल चैंपियन" : "Puzzle Champion"}
                      </p>
                      <p className="text-[11px] text-[var(--kids-muted)]">
                        {puzzleUnlocked
                          ? langMode === "hi"
                            ? "अनलॉक हो गया"
                            : "Unlocked"
                          : langMode === "hi"
                          ? "गेम या पज़ल जीतें"
                          : "Win Any Puzzle Game"}
                      </p>
                    </div>
                  );
                })()}
              </div>
            </div>
          )}

          {/* KIDS LAB MODE SWITCHER + FILTERS */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-blue-200/60">
            <div className="inline-flex items-center gap-1.5 p-1 rounded-xl bg-white border border-blue-200 shadow-2xs">
              <button
                type="button"
                onClick={() => setKidsSectionMode("stories")}
                className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-2 transition whitespace-nowrap ${
                  kidsSectionMode === "stories"
                    ? "bg-[var(--kids-primary)] text-white"
                    : "text-[var(--kids-heading)] hover:bg-blue-50"
                }`}
              >
                <BookOpen size={15} />
                <span>
                  {langMode === "hi" ? `कहानियाँ और क्विज़ (${modules.length})` : `Stories & Quizzes (${modules.length})`}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  stopNarration();
                  setKidsSectionMode("games");
                }}
                className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-2 transition whitespace-nowrap ${
                  kidsSectionMode === "games"
                    ? "bg-amber-500 text-white"
                    : "text-[var(--kids-heading)] hover:bg-amber-50"
                }`}
              >
                <Gamepad2 size={15} />
                <span>
                  {langMode === "hi"
                    ? "ब्रेन गेम्स आर्केड (5 खेल · 3 लेवल)"
                    : "Brain Games Arcade (5 × 3 Levels)"}
                </span>
              </button>
            </div>

            {kidsSectionMode === "stories" && (
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { id: "all", labelEn: "All Ages", labelHi: "सभी आयु" },
                  { id: "6-9", labelEn: "6–9 yrs", labelHi: "6–9 वर्ष" },
                  { id: "10-14", labelEn: "10–14 yrs", labelHi: "10–14 वर्ष" },
                ].map((band) => (
                  <button
                    key={band.id}
                    type="button"
                    onClick={() => setAgeGroup(band.id)}
                    className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-bold border transition whitespace-nowrap ${
                      ageGroup === band.id
                        ? "bg-[var(--kids-primary)] text-white border-[var(--kids-primary)]"
                        : "bg-white text-[var(--kids-heading)] border-blue-200 hover:border-[var(--kids-primary)]"
                    }`}
                  >
                    {langMode === "hi" ? band.labelHi : band.labelEn}
                  </button>
                ))}
                <select
                  id="kids-subject-filter"
                  aria-label={copy.subjectLabel}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="min-h-[40px] rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-semibold text-[var(--kids-heading)]"
                >
                  <option value="all">{langMode === "hi" ? "सभी विषय" : "All Subjects"}</option>
                  {Object.entries(SUBJECT_META).map(([key, meta]) => (
                    <option key={key} value={key}>
                      {langMode === "hi" ? meta.labelHi : meta.labelEn}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* MAIN TWO-COLUMN WORKSPACE OR GAMES ARCADE */}
      <section className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {kidsSectionMode === "games" ? (
          <KidsGamesArcade langMode={langMode} onEarnGameXp={handleEarnGameXp} />
        ) : loading ? (
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-28 rounded-xl bg-white border border-blue-100 animate-pulse" />
              ))}
            </div>
            <div className="lg:col-span-8 h-96 rounded-2xl bg-white border border-blue-100 animate-pulse" />
          </div>
        ) : modules.length === 0 ? (
          <div className="rounded-2xl border border-blue-200 bg-white p-10 text-center space-y-3">
            <BookOpen size={28} className="mx-auto text-[var(--kids-primary)]" />
            <h2 className="text-lg font-bold text-[var(--kids-heading)]">
              {langMode === "hi" ? "इस फ़िल्टर में कोई पाठ नहीं मिला" : "No lessons match these filters"}
            </h2>
            <p className="text-sm text-[var(--kids-muted)]">
              {langMode === "hi"
                ? "सभी उपलब्ध पाठ देखने के लिए आयु वर्ग या विषय बदलें।"
                : "Reset the age band or subject dropdown to browse all available modules."}
            </p>
            <button
              type="button"
              onClick={() => {
                setAgeGroup("all");
                setSubject("all");
              }}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-[var(--kids-primary)] text-white text-xs font-bold"
            >
              {langMode === "hi" ? "सभी पाठ दिखाएं" : "Show All Lessons"}
            </button>
          </div>
        ) : (
          <div className="grid lg:grid-cols-12 gap-8 items-start">
            {/* LEFT LESSON PICKER */}
            <aside className="lg:col-span-4 space-y-3">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[var(--kids-muted)] px-1">
                <span>
                  {copy.chooseLesson} ({filteredModules.length})
                </span>
                <span className="inline-flex items-center gap-1">
                  <Compass size={12} /> {sourceMode === "supabase_postgres" ? "Supabase Live" : "Ready"}
                </span>
              </div>

              {/* SEARCH STORIES INPUT */}
              <div className="relative">
                <Search
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--kids-muted)] pointer-events-none"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    langMode === "hi"
                      ? "140+ कहानियों में खोजें (जैसे मंगल, अकबर, गणित)..."
                      : "Search 140+ stories (e.g., Mars, Birbal, Vedic)..."
                  }
                  className="w-full min-h-[40px] pl-9 pr-9 py-2 rounded-xl border border-blue-200 bg-white text-xs font-medium text-[var(--kids-heading)] placeholder:text-[var(--kids-muted)] focus:outline-none focus:border-[var(--kids-primary)]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear story search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--kids-muted)] hover:text-[var(--kids-heading)] p-1"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              {/* QUICK SUBJECT FILTER PILLS */}
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSubject("all")}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                    subject === "all"
                      ? "bg-[var(--kids-primary)] text-white border-[var(--kids-primary)]"
                      : "bg-white text-[var(--kids-muted)] border-blue-200 hover:border-[var(--kids-primary)]"
                  }`}
                >
                  {langMode === "hi" ? "सभी" : "All"}
                </button>
                {Object.entries(SUBJECT_META).map(([key, meta]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSubject(key)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                      subject === key
                        ? "text-white border-transparent"
                        : "bg-white text-[var(--kids-heading)] border-blue-200 hover:border-[var(--kids-primary)]"
                    }`}
                    style={subject === key ? { backgroundColor: meta.accent } : undefined}
                  >
                    {langMode === "hi" ? meta.labelHi.split(" ")[0] : meta.labelEn.split("&")[0].trim()}
                  </button>
                ))}
              </div>

              {filteredModules.length === 0 ? (
                <div className="rounded-xl border border-blue-200 bg-white p-6 text-center space-y-2">
                  <p className="text-xs font-bold text-[var(--kids-heading)]">
                    {langMode === "hi"
                      ? "इस खोज से मेल खाने वाली कोई कहानी नहीं मिली।"
                      : "No stories match this search keyword."}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setSubject("all");
                      setAgeGroup("all");
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[var(--kids-primary)] text-white text-xs font-bold"
                  >
                    {langMode === "hi" ? "खोज रीसेट करें" : "Reset Search"}
                  </button>
                </div>
              ) : (
                <>
                  {paginatedModules.map((mod) => {
                    const meta = SUBJECT_META[mod.subject] || SUBJECT_META.space_science;
                    const isSelected = activeLesson?.id === mod.id;
                    const coverSrc = mod.coverImage || meta.defaultCover;
                    const isCompleted = Boolean(progress.completedLessons[mod.id]);
                    const displayTitle =
                      langMode === "hi" && mod.hindiTitle ? mod.hindiTitle : mod.title;
                    const displaySummary =
                      langMode === "hi" && mod.hindiSummary ? mod.hindiSummary : mod.summary;

                    return (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() => selectLesson(mod)}
                        className={`w-full text-left rounded-xl border p-3.5 transition space-y-2.5 ${
                          isSelected
                            ? "bg-white border-[var(--kids-primary)] ring-2 ring-blue-500/15 shadow-sm"
                            : "bg-white/90 border-blue-200/80 hover:border-[var(--kids-primary)]"
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <div className="w-24 h-16 rounded-lg overflow-hidden shrink-0 bg-gradient-to-br from-blue-100 to-amber-100 border border-blue-100">
                            {!brokenImages[mod.id] ? (
                              <img
                                src={coverSrc}
                                alt={displayTitle}
                                loading="lazy"
                                decoding="async"
                                width={1200}
                                height={670}
                                referrerPolicy="no-referrer"
                                onError={() => setBrokenImages((prev) => ({ ...prev, [mod.id]: true }))}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[var(--kids-primary)]">
                                <Rocket size={18} />
                              </div>
                            )}
                          </div>

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--kids-muted)]">
                              <span style={{ color: meta.accent }}>
                                {langMode === "hi" ? meta.labelHi : meta.labelEn}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">Ages {mod.ageGroup}</span>
                            </div>
                            <h2 className="text-sm font-bold text-[var(--kids-heading)] leading-snug line-clamp-2">
                              {displayTitle}
                            </h2>
                          </div>
                        </div>

                        <p className="text-xs text-[var(--kids-muted)] line-clamp-2 leading-relaxed">
                          {displaySummary}
                        </p>

                        <div className="flex items-center justify-between pt-1 text-[11px] text-[var(--kids-muted)] font-medium">
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Clock size={12} /> {mod.readingMinutes} min
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            {isCompleted && (
                              <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                                <CheckCircle2 size={12} />{" "}
                                {progress.completedLessons[mod.id].scorePercent}%
                              </span>
                            )}
                            <span>{mod.quiz.length} Quiz · {(mod.flashcards || mod.funFacts).length} Cards →</span>
                          </span>
                        </div>
                      </button>
                    );
                  })}

                  {/* STORY PAGINATION BAR */}
                  {totalLibraryPages > 1 && (
                    <div className="flex items-center justify-between gap-2 pt-2">
                      <button
                        type="button"
                        disabled={safeLibraryPage <= 1}
                        onClick={() => setLibraryPage((p) => Math.max(1, p - 1))}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg border border-blue-200 bg-white text-xs font-bold text-[var(--kids-heading)] inline-flex items-center gap-1 disabled:opacity-45 hover:border-[var(--kids-primary)]"
                      >
                        <ChevronLeft size={14} />
                        <span>{langMode === "hi" ? "पिछला" : "Prev"}</span>
                      </button>
                      <span className="text-xs font-mono tabular-nums text-[var(--kids-muted)] font-bold">
                        {langMode === "hi" ? "पेज" : "Page"} {safeLibraryPage} / {totalLibraryPages}
                      </span>
                      <button
                        type="button"
                        disabled={safeLibraryPage >= totalLibraryPages}
                        onClick={() => setLibraryPage((p) => Math.min(totalLibraryPages, p + 1))}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg border border-blue-200 bg-white text-xs font-bold text-[var(--kids-heading)] inline-flex items-center gap-1 disabled:opacity-45 hover:border-[var(--kids-primary)]"
                      >
                        <span>{langMode === "hi" ? "अगला" : "Next"}</span>
                        <ChevronRight size={14} />
                      </button>
                    </div>
                  )}
                </>
              )}
            </aside>

            {/* RIGHT ACTIVE READER + FLASHCARDS + INTERACTIVE QUIZ */}
            {activeLesson && (
              <article className="lg:col-span-8 space-y-6">
                <div className="rounded-2xl border border-blue-200 bg-white overflow-hidden shadow-xs">
                  {/* ILLUSTRATED HERO BANNER */}
                  <div className="relative aspect-[16/9] max-h-[340px] w-full bg-gradient-to-br from-blue-900 to-indigo-900">
                    {!brokenImages[`hero-${activeLesson.id}`] ? (
                      <img
                        src={activeLesson.coverImage || activeMeta.defaultCover}
                        alt={activeLesson.title}
                        fetchPriority="high"
                        decoding="async"
                        width={1200}
                        height={670}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenImages((prev) => ({ ...prev, [`hero-${activeLesson.id}`]: true }))
                        }
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-white/85 gap-2">
                        <Rocket size={36} />
                        <span className="text-sm font-bold">{activeMeta.labelEn}</span>
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent" />
                    <div className="absolute inset-x-0 bottom-0 p-5 sm:p-7 text-white space-y-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-amber-200">
                        <span>{langMode === "hi" ? activeMeta.labelHi : activeMeta.labelEn}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">Ages {activeLesson.ageGroup}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Clock size={12} /> {activeLesson.readingMinutes} min read
                        </span>
                      </div>
                      <h2 className="font-[var(--font-heading)] text-2xl sm:text-3xl font-bold leading-snug text-balance">
                        {langMode === "hi" && activeLesson.hindiTitle
                          ? activeLesson.hindiTitle
                          : activeLesson.title}
                      </h2>
                    </div>
                  </div>

                  {/* LESSON SUMMARY, AUDIO NARRATION & STORY BODY */}
                  <div className="p-6 sm:p-8 space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-blue-100 pb-5">
                      <p className="text-sm sm:text-base font-medium text-[#1E3A8A]/90 leading-relaxed max-w-2xl">
                        {langMode === "hi" && activeLesson.hindiSummary
                          ? activeLesson.hindiSummary
                          : activeLesson.summary}
                      </p>

                      <button
                        type="button"
                        onClick={toggleNarration}
                        className={`min-h-[42px] px-4 py-2 rounded-lg border text-xs font-bold inline-flex items-center gap-2 transition whitespace-nowrap shrink-0 ${
                          isSpeaking
                            ? "bg-rose-50 border-rose-300 text-rose-800"
                            : "bg-[#EFF6FF] border-blue-200 text-[var(--kids-primary)] hover:bg-blue-100"
                        }`}
                      >
                        {isSpeaking ? <VolumeX size={15} /> : <Volume2 size={15} />}
                        <span>{isSpeaking ? copy.stopAudio : copy.listenStory}</span>
                      </button>
                    </div>

                    {/* STORY PARAGRAPHS */}
                    <div className="space-y-4 text-[15px] sm:text-base leading-relaxed text-[var(--kids-text)]">
                      {activeLesson.content.split(/\n\s*\n/).map((para, idx) => (
                        <p key={idx}>{para}</p>
                      ))}
                    </div>

                    {/* INTERACTIVE FLIP FLASHCARDS DECK */}
                    {activeFlashcards.length > 0 && (
                      <div className="rounded-2xl border border-blue-200 bg-[#F8FAFF] p-5 sm:p-6 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-sm font-bold text-[var(--kids-heading)] flex items-center gap-2">
                            <RotateCw size={15} className="text-[var(--kids-primary)]" />
                            <span>{copy.flashcardsTitle}</span>
                          </h3>
                          <span className="text-xs font-mono tabular-nums text-[var(--kids-muted)]">
                            Card {Math.min(flashcardIndex + 1, activeFlashcards.length)} / {activeFlashcards.length}
                          </span>
                        </div>

                        {(() => {
                          const currentCard =
                            activeFlashcards[Math.min(flashcardIndex, activeFlashcards.length - 1)];
                          return (
                            <button
                              type="button"
                              onClick={() => setFlashcardFlipped((f) => !f)}
                              className={`w-full min-h-[140px] rounded-xl border p-5 sm:p-6 text-left transition flex flex-col justify-between gap-4 ${
                                flashcardFlipped
                                  ? "bg-[#EFF6FF] border-[var(--kids-primary)] text-[var(--kids-heading)]"
                                  : "bg-white border-blue-200 text-[var(--kids-heading)] hover:border-[var(--kids-primary)]"
                              }`}
                            >
                              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[var(--kids-primary)]">
                                <span>
                                  {flashcardFlipped
                                    ? langMode === "hi"
                                      ? "उत्तर और ट्रिक"
                                      : "Answer & Key Insight"
                                    : langMode === "hi"
                                    ? "प्रश्न कार्ड (पलटने के लिए क्लिक करें)"
                                    : "Prompt Card (Click to Flip)"}
                                </span>
                                <RotateCw size={14} />
                              </div>
                              <p className="text-base sm:text-lg font-bold leading-snug">
                                {flashcardFlipped ? currentCard.back : currentCard.front}
                              </p>
                              <span className="text-xs text-[var(--kids-muted)] font-medium">
                                {flashcardFlipped
                                  ? langMode === "hi"
                                    ? "प्रश्न पर वापस जाने के लिए दबाएं"
                                    : "Tap card to return to question"
                                  : langMode === "hi"
                                  ? "उत्तर देखने के लिए कार्ड पर क्लिक करें"
                                  : "Tap card to reveal the answer"}
                              </span>
                            </button>
                          );
                        })()}

                        <div className="flex items-center justify-between gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              setFlashcardFlipped(false);
                              setFlashcardIndex((i) =>
                                i === 0 ? activeFlashcards.length - 1 : i - 1
                              );
                            }}
                            className="min-h-[40px] px-3.5 py-2 rounded-lg border border-blue-200 bg-white text-xs font-bold text-[var(--kids-heading)] inline-flex items-center gap-1.5 hover:border-[var(--kids-primary)]"
                          >
                            <ArrowLeft size={14} />
                            <span>{langMode === "hi" ? "पिछला" : "Previous"}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setFlashcardFlipped((f) => !f)}
                            className="min-h-[40px] px-4 py-2 rounded-lg bg-[var(--kids-primary)] text-white text-xs font-bold"
                          >
                            {flashcardFlipped
                              ? langMode === "hi"
                                ? "प्रश्न देखें"
                                : "Show Question"
                              : langMode === "hi"
                              ? "उत्तर देखें"
                              : "Flip Answer"}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setFlashcardFlipped(false);
                              setFlashcardIndex((i) => (i + 1) % activeFlashcards.length);
                            }}
                            className="min-h-[40px] px-3.5 py-2 rounded-lg border border-blue-200 bg-white text-xs font-bold text-[var(--kids-heading)] inline-flex items-center gap-1.5 hover:border-[var(--kids-primary)]"
                          >
                            <span>{langMode === "hi" ? "अगला" : "Next"}</span>
                            <ArrowRight size={14} />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* FUN FACTS */}
                    {activeLesson.funFacts.length > 0 && (
                      <div className="rounded-xl border border-amber-200 bg-[#FFFBEB] p-5 space-y-3">
                        <h3 className="text-sm font-bold text-amber-900 flex items-center gap-2">
                          <Lightbulb size={16} className="text-amber-600" />
                          <span>{copy.wonderBox}</span>
                        </h3>
                        <ul className="space-y-2 text-sm text-amber-950/90">
                          {activeLesson.funFacts.map((fact, idx) => (
                            <li key={idx} className="flex items-start gap-2.5">
                              <Sparkles size={14} className="text-amber-600 shrink-0 mt-1" />
                              <span>{fact}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>

                {/* INTERACTIVE QUIZ CARD */}
                {activeLesson.quiz.length > 0 && (
                  <form
                    onSubmit={handleSubmitQuiz}
                    className="rounded-2xl border border-blue-200 bg-white p-6 sm:p-8 shadow-xs space-y-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-100 pb-4">
                      <div>
                        <h3 className="text-lg font-bold text-[var(--kids-heading)] flex items-center gap-2">
                          <Trophy size={18} className="text-[var(--kids-secondary)]" />
                          <span>
                            {copy.quizTitle} ({activeLesson.quiz.length})
                          </span>
                        </h3>
                        <p className="text-xs text-[var(--kids-muted)]">{copy.quizSubtitle}</p>
                      </div>
                      {quizResult && (
                        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800 tabular-nums">
                          Score: {quizResult.correctCount} / {quizResult.totalQuestions} (
                          {quizResult.scorePercent}%)
                        </div>
                      )}
                    </div>

                    <div className="space-y-5">
                      {activeLesson.quiz.map((q, qIdx) => {
                        const feedback = quizResult?.feedback.find((f) => f.questionId === q.id);
                        return (
                          <div
                            key={q.id}
                            className="rounded-xl border border-blue-100 bg-[#F8FAFF] p-4 space-y-3"
                          >
                            <p className="text-sm font-bold text-[var(--kids-heading)]">
                              Q{qIdx + 1}. {q.question}
                            </p>
                            <div className="grid sm:grid-cols-2 gap-2.5">
                              {q.options.map((opt, optIdx) => {
                                const selected = answers[q.id] === optIdx;
                                const isCorrectOption = feedback && feedback.correctIndex === optIdx;
                                const isWrongPick = feedback && selected && !feedback.correct;

                                let styleClass =
                                  "bg-white border-blue-200 text-[var(--kids-heading)] hover:border-[var(--kids-primary)]";
                                if (feedback) {
                                  if (isCorrectOption) {
                                    styleClass =
                                      "bg-emerald-50 border-emerald-500 text-emerald-900 font-bold";
                                  } else if (isWrongPick) {
                                    styleClass = "bg-rose-50 border-rose-400 text-rose-900";
                                  }
                                } else if (selected) {
                                  styleClass =
                                    "bg-[var(--kids-primary)] text-white border-[var(--kids-primary)] font-bold";
                                }

                                return (
                                  <button
                                    key={optIdx}
                                    type="button"
                                    onClick={() => {
                                      setAnswers((prev) => ({ ...prev, [q.id]: optIdx }));
                                      if (quizResult) setQuizResult(null);
                                    }}
                                    className={`min-h-[42px] px-3.5 py-2 rounded-lg border text-left text-xs sm:text-sm transition flex items-center justify-between gap-2 ${styleClass}`}
                                  >
                                    <span>{opt}</span>
                                    {feedback && isCorrectOption && (
                                      <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                                    )}
                                    {feedback && isWrongPick && (
                                      <XCircle size={15} className="text-rose-600 shrink-0" />
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                            {feedback && (
                              <p
                                className={`text-xs pt-1 font-medium ${
                                  feedback.correct ? "text-emerald-800" : "text-rose-800"
                                }`}
                              >
                                {feedback.correct ? "Great job! " : "Good try! "}
                                {feedback.explanation}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setAnswers({});
                          setQuizResult(null);
                        }}
                        className="min-h-[42px] px-4 py-2 rounded-lg border border-blue-200 bg-white text-xs font-bold text-[var(--kids-heading)] inline-flex items-center gap-1.5"
                      >
                        <ArrowLeft size={14} /> {copy.resetBtn}
                      </button>
                      <button
                        type="submit"
                        disabled={submittingQuiz}
                        className="min-h-[42px] px-6 py-2 rounded-lg bg-[var(--kids-primary)] text-white text-xs sm:text-sm font-bold hover:opacity-95 disabled:opacity-50"
                      >
                        {submittingQuiz ? "Checking Answers..." : copy.submitBtn}
                      </button>
                    </div>
                  </form>
                )}
              </article>
            )}
          </div>
        )}
      </section>
    </main>
  );
}
