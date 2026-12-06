import React, { useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  Brain,
  Calculator,
  CheckCircle2,
  Delete,
  Flame,
  Gamepad2,
  Grid3X3,
  Hash,
  Lightbulb,
  RefreshCw,
  Sparkles,
  SpellCheck,
  Star,
  Trophy,
  XCircle,
} from "lucide-react";

interface KidsGamesArcadeProps {
  langMode: "en" | "hi";
  onEarnGameXp: (xp: number, gameName: string) => void;
}

type ArcadeTab = "sliding" | "number_puzzle" | "memory_match" | "word_scramble" | "math_sprint";
type GameLevel = 1 | 2 | 3;

const LEVEL_META: Record<
  GameLevel,
  {
    nameEn: string;
    nameHi: string;
    xp: number;
    badgeCls: string;
  }
> = {
  1: {
    nameEn: "Level 1 · Starter",
    nameHi: "लेवल 1 · शुरुआत",
    xp: 30,
    badgeCls: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  2: {
    nameEn: "Level 2 · Explorer",
    nameHi: "लेवल 2 · खोजी",
    xp: 50,
    badgeCls: "bg-blue-100 text-blue-800 border-blue-200",
  },
  3: {
    nameEn: "Level 3 · Master",
    nameHi: "लेवल 3 · चैंपियन",
    xp: 75,
    badgeCls: "bg-amber-100 text-amber-800 border-amber-300",
  },
};

// ============================================================================
// GAME 1: 3x3 & 4x4 SLIDING NUMBER PUZZLE (100% SOLVABLE SCRAMBLE)
// ============================================================================
function createSolvableSlideBoard(level: GameLevel): number[] {
  const size = level === 3 ? 4 : 3;
  const total = size * size;
  const steps = level === 1 ? 16 : level === 2 ? 48 : 75;
  const board = Array.from({ length: total }, (_, i) => (i === total - 1 ? 0 : i + 1));
  let emptyIdx = total - 1;
  let prevIdx = -1;

  for (let step = 0; step < steps; step++) {
    const r = Math.floor(emptyIdx / size);
    const c = emptyIdx % size;
    const neighbors: number[] = [];
    if (r > 0) neighbors.push(emptyIdx - size);
    if (r < size - 1) neighbors.push(emptyIdx + size);
    if (c > 0) neighbors.push(emptyIdx - 1);
    if (c < size - 1) neighbors.push(emptyIdx + 1);
    const filtered = neighbors.filter((n) => n !== prevIdx);
    const pick = filtered[Math.floor(Math.random() * filtered.length)] ?? neighbors[0];
    board[emptyIdx] = board[pick];
    board[pick] = 0;
    prevIdx = emptyIdx;
    emptyIdx = pick;
  }

  if (board.every((v, i) => v === (i === total - 1 ? 0 : i + 1))) {
    board[total - 1] = board[total - 2];
    board[total - 2] = 0;
  }
  return board;
}

function isSlideSolved(board: number[]): boolean {
  const last = board.length - 1;
  return board.every((v, i) => v === (i === last ? 0 : i + 1));
}

// ============================================================================
// GAME 2: VEDIC NUMBER LOGIC & PATTERN PUZZLES (3 LEVELS)
// ============================================================================
interface NumberPuzzleQuestion {
  id: string;
  level: GameLevel;
  promptEn: string;
  promptHi: string;
  visualGrid?: string[];
  options: number[];
  answer: number;
  hintEn: string;
  hintHi: string;
}

const NUMBER_PUZZLE_BANK: NumberPuzzleQuestion[] = [
  // Level 1: Starter
  {
    id: "np-1",
    level: 1,
    promptEn: "Spot the pattern & find the missing number: 5, 10, 15, 20, ?",
    promptHi: "पैटर्न पहचानें और छूटी संख्या चुनें: 5, 10, 15, 20, ?",
    options: [22, 25, 30, 24],
    answer: 25,
    hintEn: "Count up by 5 each step: 20 + 5 = 25!",
    hintHi: "हर कदम में 5 जोड़ें: 20 + 5 = 25!",
  },
  {
    id: "np-2",
    level: 1,
    promptEn: "Doubling Rocket! Find the next number: 2, 4, 8, 16, ?",
    promptHi: "दोगुना रॉकेट! अगली संख्या क्या होगी: 2, 4, 8, 16, ?",
    options: [24, 30, 32, 36],
    answer: 32,
    hintEn: "Multiply the previous number by 2: 16 × 2 = 32!",
    hintHi: "पिछली संख्या को 2 से गुणा करें: 16 × 2 = 32!",
  },
  {
    id: "np-3",
    level: 1,
    promptEn: "Vedic ×11 Trick: What is 43 × 11 in your head?",
    promptHi: "वैदिक ×11 ट्रिक: बिना पेन के 43 × 11 कितना होगा?",
    options: [463, 473, 483, 443],
    answer: 473,
    hintEn: "Place 4 + 3 = 7 right between 4 and 3 -> 473!",
    hintHi: "4 और 3 के बीच में 4 + 3 = 7 रखें -> 473!",
  },
  {
    id: "np-4",
    level: 1,
    promptEn: "Missing Countdown: 100, 90, 80, ?, 60",
    promptHi: "उल्टी गिनती पूरी करें: 100, 90, 80, ?, 60",
    options: [75, 70, 65, 85],
    answer: 70,
    hintEn: "Subtract 10 each step: 80 − 10 = 70!",
    hintHi: "हर कदम पर 10 घटाएं: 80 − 10 = 70!",
  },
  {
    id: "np-5",
    level: 1,
    promptEn: "Magic Triangle: Each side must add to 12. Two corners hold 4 & 5. What sits between them?",
    promptHi: "मैजिक त्रिभुज: हर भुजा का योग 12 है। कोनों पर 4 और 5 हैं, बीच में क्या होगा?",
    options: [2, 3, 4, 6],
    answer: 3,
    hintEn: "4 + 5 = 9, and 12 − 9 = 3!",
    hintHi: "4 + 5 = 9, और 12 − 9 = 3!",
  },
  // Level 2: Explorer
  {
    id: "np-6",
    level: 2,
    promptEn: "3×3 Magic Square (Every row & col sums to 15): Find '?'",
    promptHi: "3×3 मैजिक स्क्वायर (हर पंक्ति का योग 15): '?' की जगह कौन सी संख्या आएगी?",
    visualGrid: ["8", "1", "6", "3", "?", "7", "4", "9", "2"],
    options: [3, 5, 7, 8],
    answer: 5,
    hintEn: "5 always sits in the center of a 1–9 Magic Square: 3 + 5 + 7 = 15!",
    hintHi: "1–9 मैजिक स्क्वायर के बीच में हमेशा 5 होता है: 3 + 5 + 7 = 15!",
  },
  {
    id: "np-7",
    level: 2,
    promptEn: "Ekadhikena Vedic Square: Calculate 75 × 75 mentally!",
    promptHi: "एकाधिकेन वैदिक वर्ग: मन ही मन 75 × 75 निकालें!",
    options: [4925, 5625, 6425, 5225],
    answer: 5625,
    hintEn: "7 × (7 + 1) = 7 × 8 = 56, attach 25 -> 5625!",
    hintHi: "7 × 8 = 56, और अंत में 25 जोड़ें -> 5625!",
  },
  {
    id: "np-8",
    level: 2,
    promptEn: "Pingala's Matrameru (Fibonacci): 1, 1, 2, 3, 5, 8, 13, 21, ?",
    promptHi: "पिंगल की मात्रा मेरु श्रृंखला: 1, 1, 2, 3, 5, 8, 13, 21, ?",
    options: [29, 32, 34, 38],
    answer: 34,
    hintEn: "Add the last two numbers: 13 + 21 = 34!",
    hintHi: "आखिरी दो संख्याएं जोड़ें: 13 + 21 = 34!",
  },
  {
    id: "np-9",
    level: 2,
    promptEn: "Square Number Sequence: 1, 4, 9, 16, 25, ?",
    promptHi: "वर्ग संख्या श्रृंखला: 1, 4, 9, 16, 25, ?",
    options: [30, 35, 36, 49],
    answer: 36,
    hintEn: "Squares of 1, 2, 3, 4, 5, 6 -> 6 × 6 = 36!",
    hintHi: "1 से 6 तक के वर्ग -> 6 × 6 = 36!",
  },
  {
    id: "np-10",
    level: 2,
    promptEn: "Speed Multiply: 105 × 105 using Ekadhikena Purvena!",
    promptHi: "तेज़ गुणा: एकाधिकेन सूत्र से 105 × 105 कितना होगा?",
    options: [10025, 11025, 11225, 12025],
    answer: 11025,
    hintEn: "10 × 11 = 110, attach 25 -> 11025!",
    hintHi: "10 × 11 = 110, और अंत में 25 -> 11025!",
  },
  // Level 3: Master
  {
    id: "np-11",
    level: 3,
    promptEn: "Nikhilam Subtraction (All from 9, Last from 10): 1,000 − 468 = ?",
    promptHi: "निखिलं वैदिक घटाव (सब 9 से, अंतिम 10 से): 1,000 − 468 = ?",
    options: [542, 532, 632, 432],
    answer: 532,
    hintEn: "(9−4)=5, (9−6)=3, (10−8)=2 -> 532!",
    hintHi: "(9−4)=5, (9−6)=3, (10−8)=2 -> 532!",
  },
  {
    id: "np-12",
    level: 3,
    promptEn: "Base-100 Vedic Lightning: Compute 96 × 97 mentally!",
    promptHi: "आधार-100 वैदिक ट्रिक: मन में 96 × 97 निकालें!",
    options: [9312, 9212, 9412, 9321],
    answer: 9312,
    hintEn: "Gaps −4 & −3: Left = 96−3 = 93, Right = 4×3 = 12 -> 9312!",
    hintHi: "अंतर −4 और −3: बायां = 96−3 = 93, दायां = 4×3 = 12 -> 9312!",
  },
  {
    id: "np-13",
    level: 3,
    promptEn: "Anchor 25 Square Trick: What is 54 × 54?",
    promptHi: "25 आधार वर्ग ट्रिक: 54 × 54 कितना होगा?",
    options: [2816, 2916, 2716, 3016],
    answer: 2916,
    hintEn: "54 is +4 above 50 -> (25+4)=29, 4²=16 -> 2916!",
    hintHi: "54, 50 से +4 अधिक है -> (25+4)=29 और 4²=16 -> 2916!",
  },
  {
    id: "np-14",
    level: 3,
    promptEn: "BODMAS Trap Check: What is 8 + 12 ÷ 4 × 3?",
    promptHi: "BODMAS नियम जांचें: 8 + 12 ÷ 4 × 3 का सही मान क्या है?",
    options: [9, 17, 15, 11],
    answer: 17,
    hintEn: "Divide/Multiply Left-to-Right first: (12÷4)×3 = 9, then 8 + 9 = 17!",
    hintHi: "पहले बाएँ से दाएँ ÷ व × करें: (12÷4)×3 = 9, फिर 8 + 9 = 17!",
  },
  {
    id: "np-15",
    level: 3,
    promptEn: "Binary Code (8-4-2-1): Decode '1101' into decimal!",
    promptHi: "बाइनरी कोड (8-4-2-1): '1101' को सामान्य संख्या में बदलें!",
    options: [11, 13, 14, 15],
    answer: 13,
    hintEn: "1×8 + 1×4 + 0×2 + 1×1 = 8 + 4 + 1 = 13!",
    hintHi: "1×8 + 1×4 + 0×2 + 1×1 = 13!",
  },
];

// ============================================================================
// GAME 3: INDIA DISCOVERY MEMORY MATCH (4, 6, OR 8 PAIRS)
// ============================================================================
interface MemoryCardItem {
  uid: string;
  pairId: string;
  labelEn: string;
  labelHi: string;
}

const ALL_MEMORY_PAIRS = [
  { pairId: "isro", aEn: "Chandrayaan-3", aHi: "चंद्रयान-3", bEn: "Moon South Pole", bHi: "चंद्रमा दक्षिणी ध्रुव" },
  { pairId: "majuli", aEn: "Majuli Island", aHi: "माजुली द्वीप", bEn: "Assam (Brahmaputra)", bHi: "असम (ब्रह्मपुत्र)" },
  { pairId: "raman", aEn: "C.V. Raman", aHi: "सी.वी. रमन", bEn: "National Science Day", bHi: "राष्ट्रीय विज्ञान दिवस" },
  { pairId: "zero", aEn: "Brahmagupta", aHi: "ब्रह्मगुप्त", bEn: "Rules of Zero (0)", bHi: "शून्य (0) के नियम" },
  { pairId: "konark", aEn: "Konark Temple", aHi: "कोणार्क मंदिर", bEn: "24 Sundial Wheels", bHi: "24 धूप-घड़ी पहिए" },
  { pairId: "narmada", aEn: "Narmada River", aHi: "नर्मदा नदी", bEn: "Arabian Sea (West)", bHi: "अरब सागर (पश्चिम)" },
  { pairId: "gir", aEn: "Sasan Gir", aHi: "सासन गिर", bEn: "Asiatic Lions (Gujarat)", bHi: "एशियाई शेर (गुजरात)" },
  { pairId: "roots", aEn: "Meghalaya Hills", aHi: "मेघालय पहाड़ियाँ", bEn: "Living Root Bridges", bHi: "जीवित जड़ों के पुल" },
];

function pairCountForLevel(level: GameLevel): number {
  return level === 1 ? 4 : level === 2 ? 6 : 8;
}

function createShuffledMemoryDeck(level: GameLevel): MemoryCardItem[] {
  const count = pairCountForLevel(level);
  const deck: MemoryCardItem[] = [];
  for (const p of ALL_MEMORY_PAIRS.slice(0, count)) {
    deck.push({ uid: `${p.pairId}-a`, pairId: p.pairId, labelEn: p.aEn, labelHi: p.aHi });
    deck.push({ uid: `${p.pairId}-b`, pairId: p.pairId, labelEn: p.bEn, labelHi: p.bHi });
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

// ============================================================================
// GAME 4: SPELL QUEST — WORD SCRAMBLE (3 LEVELS)
// ============================================================================
interface ScrambleWord {
  id: string;
  level: GameLevel;
  word: string;
  clueEn: string;
  clueHi: string;
}

const SCRAMBLE_BANK: ScrambleWord[] = [
  // Level 1 (4-5 letters)
  { id: "ws-1", level: 1, word: "ISRO", clueEn: "India's national space agency!", clueHi: "भारत की राष्ट्रीय अंतरिक्ष एजेंसी!" },
  { id: "ws-2", level: 1, word: "MOON", clueEn: "Where Vikram & Pragyan touched down in 2023!", clueHi: "जहाँ 2023 में विक्रम लैंडर और प्रज्ञान उतरे!" },
  { id: "ws-3", level: 1, word: "GANGA", clueEn: "Mighty Himalayan river flowing to the Bay of Bengal.", clueHi: "हिमालय से निकलने वाली भारत की पवित्र नदी!" },
  { id: "ws-4", level: 1, word: "LOTUS", clueEn: "India's National Flower blooming calmly on ponds.", clueHi: "तालाब में खिलने वाला भारत का राष्ट्रीय पुष्प!" },
  // Level 2 (6 letters)
  { id: "ws-5", level: 2, word: "SATURN", clueEn: "Golden gas giant famous for sparkling icy rings.", clueHi: "चमकदार बर्फीले छल्लों वाला अद्भुत ग्रह!" },
  { id: "ws-6", level: 2, word: "KONARK", clueEn: "Odisha Sun Temple built like a stone chariot with sundial wheels.", clueHi: "ओडिशा का सूर्य मंदिर जिसकी 24 पहियां धूप-घड़ी हैं!" },
  { id: "ws-7", level: 2, word: "MAJULI", clueEn: "World's largest inhabited river island in Assam.", clueHi: "असम में ब्रह्मपुत्र नदी पर विश्व का सबसे बड़ा नदी द्वीप!" },
  { id: "ws-8", level: 2, word: "PLANET", clueEn: "A round world orbiting a star — Earth is our third one!", clueHi: "सूर्य के चारों ओर घूमने वाला खगोलीय पिंड!" },
  // Level 3 (7-9 letters)
  { id: "ws-9", level: 3, word: "PRAGYAN", clueEn: "Name of the Chandrayaan-3 Moon rover (meaning Wisdom).", clueHi: "चंद्रयान-3 के चंद्र रोवर का नाम (अर्थ: बुद्धि)!" },
  { id: "ws-10", level: 3, word: "HIMALAYA", clueEn: "'Abode of Snow' — the mountain crown north of India.", clueHi: "'बर्फ का घर' — भारत के उत्तर की विशाल पर्वत श्रृंखला!" },
  { id: "ws-11", level: 3, word: "DHOLAVIRA", clueEn: "Harappan UNESCO city in Gujarat famed for rainwater reservoirs.", clueHi: "गुजरात का हड़प्पा कालीन शहर जो जल-जलाशयों के लिए प्रसिद्ध है!" },
  { id: "ws-12", level: 3, word: "TIRANGA", clueEn: "India's beloved three-coloured National Flag with 24 spokes.", clueHi: "भारत का गौरवशाली तीन रंगों वाला राष्ट्रीय ध्वज!" },
];

function scrambleWordTiles(word: string): Array<{ id: string; ch: string }> {
  const letters = word.split("").map((ch, idx) => ({ id: `${idx}-${ch}`, ch }));
  for (let attempt = 0; attempt < 6; attempt++) {
    for (let i = letters.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [letters[i], letters[j]] = [letters[j], letters[i]];
    }
    if (letters.map((l) => l.ch).join("") !== word) break;
  }
  return letters;
}

// ============================================================================
// GAME 5: MENTAL MATH LIGHTNING SPRINT (+ - x ÷ Target) (3 LEVELS)
// ============================================================================
interface SprintQuestion {
  prompt: string;
  options: number[];
  answer: number;
}

function generateSprintDeck(level: GameLevel): SprintQuestion[] {
  const deck: SprintQuestion[] = [];
  for (let i = 0; i < 8; i++) {
    let prompt = "";
    let answer = 0;

    if (level === 1) {
      const isAdd = i % 2 === 0;
      const a = 12 + Math.floor(Math.random() * 38);
      const b = 7 + Math.floor(Math.random() * 25);
      if (isAdd) {
        prompt = `${a} + ${b} = ?`;
        answer = a + b;
      } else {
        const hi = Math.max(a, b) + 15;
        const lo = Math.min(a, b);
        prompt = `${hi} − ${lo} = ?`;
        answer = hi - lo;
      }
    } else if (level === 2) {
      const isMul = i % 3 !== 2;
      if (isMul) {
        const a = 4 + Math.floor(Math.random() * 9);
        const b = 6 + Math.floor(Math.random() * 11);
        prompt = `${a} × ${b} = ?`;
        answer = a * b;
      } else {
        const q = 6 + Math.floor(Math.random() * 12);
        const d = 3 + Math.floor(Math.random() * 7);
        prompt = `${q * d} ÷ ${d} = ?`;
        answer = q;
      }
    } else {
      // Master Vedic & Missing-Factor Sprint
      const mode = i % 4;
      if (mode === 0) {
        const tens = 2 + Math.floor(Math.random() * 8);
        const num = tens * 10 + 5;
        prompt = `${num} × ${num} = ?`;
        answer = num * num;
      } else if (mode === 1) {
        const a = 12 + Math.floor(Math.random() * 7);
        const b = 12 + Math.floor(Math.random() * 7);
        prompt = `${a} × ${b} = ?`;
        answer = a * b;
      } else if (mode === 2) {
        const sub = 125 + Math.floor(Math.random() * 680);
        prompt = `1,000 − ${sub} = ?`;
        answer = 1000 - sub;
      } else {
        const x = 11 + Math.floor(Math.random() * 14);
        const y = 7 + Math.floor(Math.random() * 6);
        prompt = `? × ${y} = ${x * y}`;
        answer = x;
      }
    }

    const opts = new Set<number>([answer]);
    const offsets = level === 3 ? [-10, 10, -2, 2, -20, 20, -4, 4] : [-2, 2, -5, 5, -1, 1, 10, -10];
    for (const off of offsets) {
      if (opts.size >= 4) break;
      const candidate = answer + off;
      if (candidate > 0) opts.add(candidate);
    }
    while (opts.size < 4) {
      opts.add(answer + opts.size * 3 + 1);
    }
    const shuffled = Array.from(opts).sort(() => Math.random() - 0.5);
    deck.push({ prompt, options: shuffled, answer });
  }
  return deck;
}

export function KidsGamesArcade({ langMode, onEarnGameXp }: KidsGamesArcadeProps) {
  const [activeGame, setActiveGame] = useState<ArcadeTab>("sliding");
  const [level, setLevel] = useState<GameLevel>(1);

  const currentLevelMeta = LEVEL_META[level];

  // --- GAME 1: Sliding Puzzle State ---
  const [slideBoard, setSlideBoard] = useState<number[]>(() => createSolvableSlideBoard(1));
  const [slideMoves, setSlideMoves] = useState(0);
  const [slideBestByLevel, setSlideBestByLevel] = useState<Partial<Record<GameLevel, number>>>({});
  const [slideWonAwarded, setSlideWonAwarded] = useState(false);

  const slideGridSize = level === 3 ? 4 : 3;
  const slideSolved = useMemo(() => isSlideSolved(slideBoard), [slideBoard]);

  const resetSlidePuzzle = (nextLvl: GameLevel = level) => {
    setSlideBoard(createSolvableSlideBoard(nextLvl));
    setSlideMoves(0);
    setSlideWonAwarded(false);
  };

  const moveTile = (idx: number) => {
    if (slideSolved) return;
    const emptyIdx = slideBoard.indexOf(0);
    const r1 = Math.floor(idx / slideGridSize);
    const c1 = idx % slideGridSize;
    const r2 = Math.floor(emptyIdx / slideGridSize);
    const c2 = emptyIdx % slideGridSize;
    if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) return;

    const next = [...slideBoard];
    next[emptyIdx] = next[idx];
    next[idx] = 0;
    const nextMoves = slideMoves + 1;
    setSlideBoard(next);
    setSlideMoves(nextMoves);

    if (isSlideSolved(next)) {
      setSlideBestByLevel((prev) => ({
        ...prev,
        [level]: prev[level] === undefined ? nextMoves : Math.min(prev[level]!, nextMoves),
      }));
      if (!slideWonAwarded) {
        setSlideWonAwarded(true);
        onEarnGameXp(
          LEVEL_META[level].xp,
          langMode === "hi"
            ? `${slideGridSize}×${slideGridSize} नंबर पज़ल (लेवल ${level})`
            : `${slideGridSize}×${slideGridSize} Slide Puzzle (L${level})`
        );
      }
    }
  };

  // --- GAME 2: Vedic Number Logic State ---
  const tierQuestions = useMemo(
    () => NUMBER_PUZZLE_BANK.filter((q) => q.level === level),
    [level]
  );
  const [numIdx, setNumIdx] = useState(0);
  const [pickedNum, setPickedNum] = useState<number | null>(null);
  const [numScore, setNumScore] = useState(0);
  const [numRoundDone, setNumRoundDone] = useState(false);

  const currentNumQ = tierQuestions[numIdx] || tierQuestions[0];

  const resetNumberRound = () => {
    setNumIdx(0);
    setPickedNum(null);
    setNumScore(0);
    setNumRoundDone(false);
  };

  const handlePickNumberOption = (val: number) => {
    if (pickedNum !== null || !currentNumQ) return;
    setPickedNum(val);
    if (val === currentNumQ.answer) setNumScore((s) => s + 1);
  };

  const nextNumberQuestion = () => {
    if (numIdx + 1 >= tierQuestions.length) {
      setNumRoundDone(true);
      onEarnGameXp(
        LEVEL_META[level].xp,
        langMode === "hi" ? `वैदिक नंबर पज़ल (लेवल ${level})` : `Vedic Number Logic (L${level})`
      );
    } else {
      setNumIdx((i) => i + 1);
      setPickedNum(null);
    }
  };

  // --- GAME 3: Memory Match State ---
  const [memDeck, setMemDeck] = useState<MemoryCardItem[]>(() => createShuffledMemoryDeck(1));
  const [flippedUids, setFlippedUids] = useState<string[]>([]);
  const [matchedPairs, setMatchedPairs] = useState<string[]>([]);
  const [memMoves, setMemMoves] = useState(0);
  const [memLocked, setMemLocked] = useState(false);

  const totalMemPairs = pairCountForLevel(level);
  const memoryWon = matchedPairs.length === totalMemPairs;

  const resetMemoryGame = (nextLvl: GameLevel = level) => {
    setMemDeck(createShuffledMemoryDeck(nextLvl));
    setFlippedUids([]);
    setMatchedPairs([]);
    setMemMoves(0);
    setMemLocked(false);
  };

  const handleFlipCard = (card: MemoryCardItem) => {
    if (memLocked) return;
    if (matchedPairs.includes(card.pairId) || flippedUids.includes(card.uid)) return;
    const nextFlipped = [...flippedUids, card.uid];
    setFlippedUids(nextFlipped);

    if (nextFlipped.length === 2) {
      setMemMoves((m) => m + 1);
      const first = memDeck.find((c) => c.uid === nextFlipped[0]);
      const second = memDeck.find((c) => c.uid === nextFlipped[1]);
      if (first && second && first.pairId === second.pairId) {
        const nextMatched = [...matchedPairs, first.pairId];
        setMatchedPairs(nextMatched);
        setFlippedUids([]);
        if (nextMatched.length === totalMemPairs) {
          onEarnGameXp(
            LEVEL_META[level].xp,
            langMode === "hi" ? `मेमोरी मैच (लेवल ${level})` : `India Memory Match (L${level})`
          );
        }
      } else {
        setMemLocked(true);
        setTimeout(() => {
          setFlippedUids([]);
          setMemLocked(false);
        }, 700);
      }
    }
  };

  // --- GAME 4: Word Scramble Quest State ---
  const scrambleWords = useMemo(
    () => SCRAMBLE_BANK.filter((w) => w.level === level),
    [level]
  );
  const [wordIdx, setWordIdx] = useState(0);
  const currentScramble = scrambleWords[wordIdx] || scrambleWords[0];
  const [availableTiles, setAvailableTiles] = useState<Array<{ id: string; ch: string }>>(() =>
    scrambleWordTiles(SCRAMBLE_BANK[0].word)
  );
  const [pickedTileIds, setPickedTileIds] = useState<string[]>([]);
  const [wordStatus, setWordStatus] = useState<"playing" | "correct" | "wrong">("playing");
  const [wordsSolvedCount, setWordsSolvedCount] = useState(0);
  const [wordRoundDone, setWordRoundDone] = useState(false);

  const loadWordForLevel = (nextLvl: GameLevel, idx: number) => {
    const bank = SCRAMBLE_BANK.filter((w) => w.level === nextLvl);
    const target = bank[idx] || bank[0];
    setAvailableTiles(scrambleWordTiles(target.word));
    setPickedTileIds([]);
    setWordStatus("playing");
  };

  const resetWordQuest = (nextLvl: GameLevel = level) => {
    setWordIdx(0);
    setWordsSolvedCount(0);
    setWordRoundDone(false);
    loadWordForLevel(nextLvl, 0);
  };

  const handleTapScrambleTile = (tileId: string) => {
    if (wordStatus === "correct" || pickedTileIds.includes(tileId)) return;
    const nextPicked = [...pickedTileIds, tileId];
    setPickedTileIds(nextPicked);
    setWordStatus("playing");

    if (nextPicked.length === currentScramble.word.length) {
      const formed = nextPicked
        .map((id) => availableTiles.find((t) => t.id === id)?.ch || "")
        .join("");
      if (formed === currentScramble.word) {
        setWordStatus("correct");
        setWordsSolvedCount((c) => c + 1);
      } else {
        setWordStatus("wrong");
      }
    }
  };

  const nextScrambleWord = () => {
    if (wordIdx + 1 >= scrambleWords.length) {
      setWordRoundDone(true);
      onEarnGameXp(
        LEVEL_META[level].xp,
        langMode === "hi" ? `स्पेलिंग पज़ल (लेवल ${level})` : `Spell Quest (L${level})`
      );
    } else {
      const nextI = wordIdx + 1;
      setWordIdx(nextI);
      loadWordForLevel(level, nextI);
    }
  };

  // --- GAME 5: Mental Math Lightning Sprint ---
  const [sprintDeck, setSprintDeck] = useState<SprintQuestion[]>(() => generateSprintDeck(1));
  const [sprintIdx, setSprintIdx] = useState(0);
  const [sprintPicked, setSprintPicked] = useState<number | null>(null);
  const [sprintScore, setSprintScore] = useState(0);
  const [sprintStreak, setSprintStreak] = useState(0);
  const [sprintDone, setSprintDone] = useState(false);

  const currentSprintQ = sprintDeck[sprintIdx] || sprintDeck[0];

  const resetMathSprint = (nextLvl: GameLevel = level) => {
    setSprintDeck(generateSprintDeck(nextLvl));
    setSprintIdx(0);
    setSprintPicked(null);
    setSprintScore(0);
    setSprintStreak(0);
    setSprintDone(false);
  };

  const handleSprintPick = (val: number) => {
    if (sprintPicked !== null || !currentSprintQ) return;
    setSprintPicked(val);
    if (val === currentSprintQ.answer) {
      setSprintScore((s) => s + 1);
      setSprintStreak((st) => st + 1);
    } else {
      setSprintStreak(0);
    }
  };

  const nextSprintStep = () => {
    if (sprintIdx + 1 >= sprintDeck.length) {
      setSprintDone(true);
      onEarnGameXp(
        LEVEL_META[level].xp,
        langMode === "hi" ? `स्पीड गणित (लेवल ${level})` : `Mental Math Sprint (L${level})`
      );
    } else {
      setSprintIdx((i) => i + 1);
      setSprintPicked(null);
    }
  };

  // Global Level Switch Handler resets current rounds cleanly
  const handleSelectLevel = (nextLvl: GameLevel) => {
    setLevel(nextLvl);
    resetSlidePuzzle(nextLvl);
    setNumIdx(0);
    setPickedNum(null);
    setNumScore(0);
    setNumRoundDone(false);
    resetMemoryGame(nextLvl);
    resetWordQuest(nextLvl);
    resetMathSprint(nextLvl);
  };

  const gameTabs: Array<{
    id: ArcadeTab;
    icon: React.ElementType;
    titleEn: string;
    titleHi: string;
    subEn: string;
    subHi: string;
  }> = [
    {
      id: "sliding",
      icon: Grid3X3,
      titleEn: level === 3 ? "4×4 Master Slide" : "3×3 Slide Puzzle",
      titleHi: level === 3 ? "4×4 मास्टर पज़ल" : "3×3 नंबर स्लाइड",
      subEn: "Order tiles 1 to N cleanly",
      subHi: "क्रम में टाइल्स सजाएं",
    },
    {
      id: "number_puzzle",
      icon: Hash,
      titleEn: "Vedic Logic Grid",
      titleHi: "वैदिक लॉजिक पहेली",
      subEn: "Magic squares & sutures",
      subHi: "मैजिक स्क्वायर व ट्रिक्स",
    },
    {
      id: "memory_match",
      icon: Brain,
      titleEn: "India Memory Match",
      titleHi: "भारत मेमोरी मैच",
      subEn: `${totalMemPairs} card pairs to pair up`,
      subHi: `${totalMemPairs} जोड़े कार्ड मिलाएं`,
    },
    {
      id: "word_scramble",
      icon: SpellCheck,
      titleEn: "Spell Quest",
      titleHi: "शब्द पहेली (Spell)",
      subEn: "Unscramble Science & India words",
      subHi: "अक्षर जोड़कर सही शब्द बनाएं",
    },
    {
      id: "math_sprint",
      icon: Calculator,
      titleEn: "Math Speed Sprint",
      titleHi: "स्पीड गणित दौड़",
      subEn: "8 rapid mental rounds",
      subHi: "8 तेज़ मानसिक सवाल",
    },
  ];

  return (
    <section className="space-y-6">
      {/* DIFFICULTY LEVEL BAR (3 PROGRESSIVE TIERS) */}
      <div className="rounded-2xl border border-blue-200 bg-white p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 shadow-2xs">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--kids-primary)]">
            <Star size={14} className="fill-amber-400 text-amber-500" />
            <span>
              {langMode === "hi"
                ? "कठिनाई स्तर चुनें (हर स्तर पर अधिक XP!)"
                : "Choose Challenge Level Across All 5 Games"}
            </span>
          </div>
          <p className="text-xs text-[var(--kids-muted)]">
            {langMode === "hi"
              ? "लेवल 1 से शुरू करें या मास्टर लेवल 3 में +75 XP जीतें!"
              : "Start warm in Level 1 (+30 XP), advance through Level 2 (+50 XP), or conquer Level 3 (+75 XP)!"}
          </p>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#EFF6FF] border border-blue-200">
          {([1, 2, 3] as GameLevel[]).map((lvl) => {
            const m = LEVEL_META[lvl];
            const active = level === lvl;
            return (
              <button
                key={lvl}
                type="button"
                onClick={() => handleSelectLevel(lvl)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap flex items-center gap-1.5 ${
                  active
                    ? "bg-[var(--kids-primary)] text-white shadow-2xs"
                    : "text-[var(--kids-heading)] hover:bg-white"
                }`}
              >
                <span>{langMode === "hi" ? m.nameHi : m.nameEn}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${
                    active ? "bg-white/20 text-white" : "bg-amber-100 text-amber-900"
                  }`}
                >
                  +{m.xp} XP
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 5-GAME SELECTOR DECK */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {gameTabs.map((g) => {
          const Icon = g.icon;
          const active = activeGame === g.id;
          return (
            <button
              key={g.id}
              type="button"
              onClick={() => setActiveGame(g.id)}
              className={`rounded-2xl border p-3.5 text-left transition space-y-1.5 ${
                active
                  ? "bg-white border-[var(--kids-primary)] ring-2 ring-blue-500/20 shadow-sm"
                  : "bg-white/90 border-blue-200 hover:border-[var(--kids-primary)]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--kids-primary)]">
                  <Icon size={15} />
                  <span className="truncate">{langMode === "hi" ? g.titleHi : g.titleEn}</span>
                </span>
              </div>
              <p className="text-[11px] text-[var(--kids-muted)] line-clamp-1">
                {langMode === "hi" ? g.subHi : g.subEn}
              </p>
              <span
                className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded border tabular-nums ${currentLevelMeta.badgeCls}`}
              >
                +{currentLevelMeta.xp} XP · L{level}
              </span>
            </button>
          );
        })}
      </div>

      {/* GAME 1: 3x3 & 4x4 SLIDING TILE PUZZLE */}
      {activeGame === "sliding" && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl border border-blue-200 bg-white p-6 sm:p-8 shadow-xs grid lg:grid-cols-12 gap-8 items-center"
        >
          <div className="lg:col-span-5 space-y-4">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--kids-primary)]">
              <Gamepad2 size={15} />
              <span>
                {langMode === "hi" ? `पहेली बोर्ड · लेवल ${level}` : `Logic Board · Level ${level}`}
              </span>
            </div>
            <h2 className="font-[var(--font-heading)] text-2xl font-bold text-[var(--kids-heading)]">
              {level === 3
                ? langMode === "hi"
                  ? "4×4 मास्टर नंबर स्लाइड पज़ल (1–15)"
                  : "4×4 Master Slide Puzzle (1–15)"
                : langMode === "hi"
                ? "1 से 8 नंबर स्लाइड पज़ल"
                : "1–8 Number Slide Puzzle"}
            </h2>
            <p className="text-sm text-[var(--kids-text)] leading-relaxed">
              {langMode === "hi"
                ? "खाली जगह के बगल वाले नंबर पर क्लिक करके उसे खिसकाएं। जब सभी टाइल्स सही क्रम में लग जाएं, तो आप Star XP जीतेंगे!"
                : `Tap any numbered tile adjacent to the empty slot to slide it into order (1 to ${
                    slideGridSize * slideGridSize - 1
                  }). Green tiles mean right position!`}
            </p>
            <div className="flex flex-wrap items-center gap-3 text-xs font-bold tabular-nums">
              <span className="px-3 py-1.5 rounded-lg bg-blue-50 text-[var(--kids-heading)] border border-blue-200">
                {langMode === "hi" ? "चालें:" : "Moves:"} {slideMoves}
              </span>
              {slideBestByLevel[level] !== undefined && (
                <span className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200">
                  {langMode === "hi" ? "सर्वश्रेष्ठ:" : "Best:"} {slideBestByLevel[level]}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => resetSlidePuzzle(level)}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-[var(--kids-primary)] text-white text-xs font-bold inline-flex items-center gap-2 hover:opacity-95"
            >
              <RefreshCw size={14} />
              <span>{langMode === "hi" ? "नया पज़ल शुरू करें" : "New Solvable Shuffle"}</span>
            </button>

            {slideSolved && (
              <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm font-bold text-emerald-900 flex items-center gap-2.5">
                <Trophy size={20} className="text-amber-500 shrink-0" />
                <span>
                  {langMode === "hi"
                    ? `शाबाश! लेवल ${level} सिर्फ ${slideMoves} चालों में हल किया (+${currentLevelMeta.xp} Star XP)!`
                    : `Awesome! Level ${level} solved in ${slideMoves} moves (+${currentLevelMeta.xp} Star XP)!`}
                </span>
              </div>
            )}
          </div>

          <div className="lg:col-span-7 flex justify-center">
            <div
              className={`grid gap-2.5 p-4 rounded-2xl bg-[#EFF6FF] border-2 border-blue-200 w-full aspect-square ${
                slideGridSize === 4 ? "grid-cols-4 max-w-[360px]" : "grid-cols-3 max-w-[330px]"
              }`}
            >
              {slideBoard.map((tile, idx) => {
                if (tile === 0) {
                  return (
                    <div
                      key="empty"
                      className="rounded-xl border-2 border-dashed border-blue-300/70 bg-blue-100/40"
                    />
                  );
                }
                const inRightPlace = tile === idx + 1;
                return (
                  <button
                    key={tile}
                    type="button"
                    onClick={() => moveTile(idx)}
                    className={`rounded-xl border-2 font-mono font-bold transition transform active:scale-95 flex items-center justify-center shadow-2xs ${
                      slideGridSize === 4 ? "text-lg sm:text-xl" : "text-2xl sm:text-3xl"
                    } ${
                      inRightPlace
                        ? "bg-emerald-500 text-white border-emerald-600"
                        : "bg-white text-[var(--kids-heading)] border-blue-300 hover:border-[var(--kids-primary)]"
                    }`}
                  >
                    {tile}
                  </button>
                );
              })}
            </div>
          </div>
        </motion.div>
      )}

      {/* GAME 2: VEDIC NUMBER LOGIC PUZZLES */}
      {activeGame === "number_puzzle" && currentNumQ && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl border border-blue-200 bg-white p-6 sm:p-8 shadow-xs space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-blue-100 pb-4">
            <div>
              <h2 className="font-[var(--font-heading)] text-2xl font-bold text-[var(--kids-heading)] flex items-center gap-2">
                <Sparkles size={20} className="text-amber-500" />
                <span>
                  {langMode === "hi"
                    ? `वैदिक नंबर पज़ल · लेवल ${level}`
                    : `Vedic Number Logic · Level ${level}`}
                </span>
              </h2>
              <p className="text-xs text-[var(--kids-muted)] tabular-nums">
                {langMode === "hi" ? "राउंड" : "Puzzle"} {numIdx + 1} / {tierQuestions.length} · Score:{" "}
                {numScore}
              </p>
            </div>
            <button
              type="button"
              onClick={resetNumberRound}
              className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-blue-200 text-xs font-bold text-[var(--kids-heading)] inline-flex items-center gap-1.5 hover:border-[var(--kids-primary)]"
            >
              <RefreshCw size={13} />
              <span>{langMode === "hi" ? "रीस्टार्ट" : "Restart"}</span>
            </button>
          </div>

          {numRoundDone ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center space-y-4">
              <Trophy size={36} className="mx-auto text-amber-500" />
              <h3 className="text-xl font-bold text-emerald-950">
                {langMode === "hi"
                  ? `बढ़िया! आपने लेवल ${level} में ${numScore}/${tierQuestions.length} पहेलियाँ हल कीं (+${currentLevelMeta.xp} Star XP)!`
                  : `Brilliant! You solved ${numScore}/${tierQuestions.length} Level ${level} puzzles (+${currentLevelMeta.xp} Star XP)!`}
              </h3>
              <button
                type="button"
                onClick={resetNumberRound}
                className="min-h-[42px] px-5 py-2 rounded-lg bg-[var(--kids-primary)] text-white text-xs font-bold inline-flex items-center gap-2"
              >
                <RefreshCw size={14} />
                <span>{langMode === "hi" ? "फिर से खेलें" : "Play Level Again"}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              <p className="text-lg font-bold text-[var(--kids-heading)]">
                {langMode === "hi" ? currentNumQ.promptHi : currentNumQ.promptEn}
              </p>

              {currentNumQ.visualGrid && (
                <div className="grid grid-cols-3 gap-2 w-48">
                  {currentNumQ.visualGrid.map((cell, cIdx) => (
                    <div
                      key={cIdx}
                      className={`h-12 rounded-lg border flex items-center justify-center font-mono text-lg font-bold ${
                        cell === "?"
                          ? "bg-amber-100 border-amber-400 text-amber-900"
                          : "bg-[#F8FAFF] border-blue-200 text-[var(--kids-heading)]"
                      }`}
                    >
                      {cell}
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {currentNumQ.options.map((opt) => {
                  const isPicked = pickedNum === opt;
                  const isCorrect = opt === currentNumQ.answer;
                  let cls =
                    "bg-[#F8FAFF] border-blue-200 text-[var(--kids-heading)] hover:border-[var(--kids-primary)]";
                  if (pickedNum !== null) {
                    if (isCorrect) cls = "bg-emerald-50 border-emerald-500 text-emerald-900";
                    else if (isPicked) cls = "bg-rose-50 border-rose-400 text-rose-900";
                  }
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => handlePickNumberOption(opt)}
                      className={`min-h-[54px] rounded-xl border-2 font-mono text-lg font-bold flex items-center justify-center gap-2 transition ${cls}`}
                    >
                      <span>{opt}</span>
                      {pickedNum !== null && isCorrect && (
                        <CheckCircle2 size={16} className="text-emerald-600" />
                      )}
                      {pickedNum !== null && isPicked && !isCorrect && (
                        <XCircle size={16} className="text-rose-600" />
                      )}
                    </button>
                  );
                })}
              </div>

              {pickedNum !== null && (
                <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-blue-100">
                  <p className="text-sm font-medium text-[var(--kids-heading)]">
                    {pickedNum === currentNumQ.answer
                      ? langMode === "hi"
                        ? "सही जवाब! "
                        : "Correct! "
                      : langMode === "hi"
                      ? "सीखने की ट्रिक: "
                      : "Quick Trick: "}
                    {langMode === "hi" ? currentNumQ.hintHi : currentNumQ.hintEn}
                  </p>
                  <button
                    type="button"
                    onClick={nextNumberQuestion}
                    className="min-h-[40px] px-5 py-2 rounded-lg bg-[var(--kids-primary)] text-white text-xs font-bold"
                  >
                    {numIdx + 1 >= tierQuestions.length
                      ? langMode === "hi"
                        ? "स्कोर देखें"
                        : "Finish Level"
                      : langMode === "hi"
                      ? "अगला सवाल →"
                      : "Next Puzzle →"}
                  </button>
                </div>
              )}
            </div>
          )}
        </motion.div>
      )}

      {/* GAME 3: INDIA DISCOVERY MEMORY MATCH */}
      {activeGame === "memory_match" && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl border border-blue-200 bg-white p-6 sm:p-8 shadow-xs space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-blue-100 pb-4">
            <div>
              <h2 className="font-[var(--font-heading)] text-2xl font-bold text-[var(--kids-heading)]">
                {langMode === "hi"
                  ? `भारत खोज मेमोरी मैच (${totalMemPairs} जोड़े · लेवल ${level})`
                  : `India Explorer Memory Match (${totalMemPairs} Pairs · Level ${level})`}
              </h2>
              <p className="text-xs text-[var(--kids-muted)] tabular-nums">
                {langMode === "hi" ? "मिले जोड़े:" : "Pairs Found:"} {matchedPairs.length}/
                {totalMemPairs} · {langMode === "hi" ? "प्रयास:" : "Moves:"} {memMoves}
              </p>
            </div>
            <button
              type="button"
              onClick={() => resetMemoryGame(level)}
              className="min-h-[40px] px-4 py-2 rounded-lg border border-blue-200 text-xs font-bold text-[var(--kids-heading)] inline-flex items-center gap-1.5 hover:border-[var(--kids-primary)]"
            >
              <RefreshCw size={14} />
              <span>{langMode === "hi" ? "कार्ड फिर से फेंटें" : "Shuffle New Board"}</span>
            </button>
          </div>

          {memoryWon && (
            <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm font-bold text-emerald-900 flex items-center gap-2.5">
              <Trophy size={20} className="text-amber-500 shrink-0" />
              <span>
                {langMode === "hi"
                  ? `कमाल कर दिया! लेवल ${level} के सभी ${totalMemPairs} जोड़े ${memMoves} प्रयासों में ढूंढे (+${currentLevelMeta.xp} Star XP)!`
                  : `Super memory! All ${totalMemPairs} Level ${level} pairs matched in ${memMoves} moves (+${currentLevelMeta.xp} Star XP)!`}
              </span>
            </div>
          )}

          <div
            className={`grid gap-3 ${
              totalMemPairs === 8
                ? "grid-cols-2 sm:grid-cols-4"
                : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4"
            }`}
          >
            {memDeck.map((card) => {
              const isMatched = matchedPairs.includes(card.pairId);
              const isFlipped = flippedUids.includes(card.uid) || isMatched;
              return (
                <button
                  key={card.uid}
                  type="button"
                  onClick={() => handleFlipCard(card)}
                  disabled={isMatched}
                  className={`min-h-[92px] rounded-xl border-2 p-3 text-center flex items-center justify-center transition ${
                    isMatched
                      ? "bg-emerald-50 border-emerald-400 text-emerald-950 font-bold"
                      : isFlipped
                      ? "bg-[#EFF6FF] border-[var(--kids-primary)] text-[var(--kids-heading)] font-bold"
                      : "bg-gradient-to-br from-[#163C80] to-[#2563EB] border-[#1E3A8A] text-white hover:opacity-95"
                  }`}
                >
                  {isFlipped ? (
                    <span className="text-xs sm:text-sm leading-snug">
                      {langMode === "hi" ? card.labelHi : card.labelEn}
                    </span>
                  ) : (
                    <span className="text-xs font-bold uppercase tracking-widest opacity-85">
                      {langMode === "hi" ? "खोलें ?" : "Flip Card"}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </motion.div>
      )}

      {/* GAME 4: SPELL QUEST — WORD SCRAMBLE */}
      {activeGame === "word_scramble" && currentScramble && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl border border-blue-200 bg-white p-6 sm:p-8 shadow-xs space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-blue-100 pb-4">
            <div>
              <h2 className="font-[var(--font-heading)] text-2xl font-bold text-[var(--kids-heading)] flex items-center gap-2">
                <SpellCheck size={20} className="text-[var(--kids-primary)]" />
                <span>
                  {langMode === "hi"
                    ? `स्पेलिंग क्वेस्ट · लेवल ${level}`
                    : `India & Science Spell Quest · Level ${level}`}
                </span>
              </h2>
              <p className="text-xs text-[var(--kids-muted)] tabular-nums">
                {langMode === "hi" ? "शब्द" : "Word"} {wordIdx + 1} / {scrambleWords.length} ·{" "}
                {langMode === "hi" ? "सही हल:" : "Solved:"} {wordsSolvedCount}
              </p>
            </div>
            <button
              type="button"
              onClick={() => resetWordQuest(level)}
              className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-blue-200 text-xs font-bold text-[var(--kids-heading)] inline-flex items-center gap-1.5"
            >
              <RefreshCw size={13} />
              <span>{langMode === "hi" ? "नया दौर" : "New Round"}</span>
            </button>
          </div>

          {wordRoundDone ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center space-y-4">
              <Trophy size={36} className="mx-auto text-amber-500" />
              <h3 className="text-xl font-bold text-emerald-950">
                {langMode === "hi"
                  ? `बहुत बढ़िया! लेवल ${level} के ${wordsSolvedCount}/${scrambleWords.length} शब्द सही जोड़े (+${currentLevelMeta.xp} Star XP)!`
                  : `Word Wizard! Unscrambled ${wordsSolvedCount}/${scrambleWords.length} Level ${level} words (+${currentLevelMeta.xp} Star XP)!`}
              </h3>
              <button
                type="button"
                onClick={() => resetWordQuest(level)}
                className="min-h-[42px] px-5 py-2 rounded-lg bg-[var(--kids-primary)] text-white text-xs font-bold inline-flex items-center gap-2"
              >
                <RefreshCw size={14} />
                <span>{langMode === "hi" ? "फिर खेलें" : "Play Again"}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="rounded-xl border border-amber-200 bg-[#FFFBEB] p-4 flex items-start gap-2.5">
                <Lightbulb size={18} className="text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800 block">
                    {langMode === "hi" ? "संकेत (Clue)" : "Discovery Clue"}
                  </span>
                  <p className="text-sm font-bold text-amber-950">
                    {langMode === "hi" ? currentScramble.clueHi : currentScramble.clueEn}
                  </p>
                </div>
              </div>

              {/* ANSWER SLOTS */}
              <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
                {currentScramble.word.split("").map((_, slotIdx) => {
                  const tileId = pickedTileIds[slotIdx];
                  const tileObj = tileId ? availableTiles.find((t) => t.id === tileId) : null;
                  return (
                    <div
                      key={slotIdx}
                      className={`w-11 h-12 sm:w-13 sm:h-14 rounded-xl border-2 font-mono text-xl sm:text-2xl font-bold flex items-center justify-center transition ${
                        wordStatus === "correct"
                          ? "bg-emerald-50 border-emerald-500 text-emerald-800"
                          : wordStatus === "wrong"
                          ? "bg-rose-50 border-rose-400 text-rose-800"
                          : tileObj
                          ? "bg-[#EFF6FF] border-[var(--kids-primary)] text-[var(--kids-heading)]"
                          : "bg-slate-50 border-dashed border-blue-300 text-slate-400"
                      }`}
                    >
                      {tileObj ? tileObj.ch : ""}
                    </div>
                  );
                })}
              </div>

              {/* SCRAMBLED LETTER BANK */}
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {availableTiles.map((tile) => {
                  const used = pickedTileIds.includes(tile.id);
                  return (
                    <button
                      key={tile.id}
                      type="button"
                      disabled={used || wordStatus === "correct"}
                      onClick={() => handleTapScrambleTile(tile.id)}
                      className={`w-12 h-12 rounded-xl border-2 font-mono text-lg font-bold transition shadow-2xs ${
                        used
                          ? "bg-slate-100 border-slate-200 text-slate-300 cursor-not-allowed"
                          : "bg-white border-blue-300 text-[var(--kids-heading)] hover:border-[var(--kids-primary)] hover:-translate-y-0.5 active:scale-95"
                      }`}
                    >
                      {tile.ch}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-blue-100">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={pickedTileIds.length === 0 || wordStatus === "correct"}
                    onClick={() => {
                      setPickedTileIds((prev) => prev.slice(0, -1));
                      setWordStatus("playing");
                    }}
                    className="min-h-[40px] px-3.5 py-2 rounded-lg border border-blue-200 text-xs font-bold text-[var(--kids-heading)] inline-flex items-center gap-1.5 disabled:opacity-40"
                  >
                    <Delete size={14} />
                    <span>{langMode === "hi" ? "अक्षर हटाएं" : "Backspace"}</span>
                  </button>
                  <button
                    type="button"
                    disabled={pickedTileIds.length === 0 || wordStatus === "correct"}
                    onClick={() => {
                      setPickedTileIds([]);
                      setWordStatus("playing");
                    }}
                    className="min-h-[40px] px-3.5 py-2 rounded-lg border border-blue-200 text-xs font-bold text-[var(--kids-heading)] disabled:opacity-40"
                  >
                    {langMode === "hi" ? "साफ करें" : "Clear"}
                  </button>
                </div>

                {wordStatus === "wrong" && (
                  <span className="text-xs font-bold text-rose-700">
                    {langMode === "hi"
                      ? "थोड़ा अलग क्रम आजमाएं — Backspace दबाएं!"
                      : "Not quite — hit Backspace or Clear to rearrange!"}
                  </span>
                )}

                {wordStatus === "correct" && (
                  <button
                    type="button"
                    onClick={nextScrambleWord}
                    className="min-h-[40px] px-5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <CheckCircle2 size={14} />
                    <span>
                      {wordIdx + 1 >= scrambleWords.length
                        ? langMode === "hi"
                          ? "राउंड पूरा करें (+XP)"
                          : "Collect XP!"
                        : langMode === "hi"
                        ? "अगला शब्द →"
                        : "Next Word →"}
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}
        </motion.div>
      )}

      {/* GAME 5: MENTAL MATH SPEED SPRINT */}
      {activeGame === "math_sprint" && currentSprintQ && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl border border-blue-200 bg-white p-6 sm:p-8 shadow-xs space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-blue-100 pb-4">
            <div>
              <h2 className="font-[var(--font-heading)] text-2xl font-bold text-[var(--kids-heading)] flex items-center gap-2">
                <Calculator size={20} className="text-[var(--kids-primary)]" />
                <span>
                  {langMode === "hi"
                    ? `स्पीड गणित दौड़ · लेवल ${level}`
                    : `Mental Math Speed Sprint · Level ${level}`}
                </span>
              </h2>
              <p className="text-xs text-[var(--kids-muted)] tabular-nums flex items-center gap-3">
                <span>
                  {langMode === "hi" ? "सवाल" : "Question"} {sprintIdx + 1}/{sprintDeck.length}
                </span>
                <span>· Score: {sprintScore}</span>
                {sprintStreak >= 2 && (
                  <span className="inline-flex items-center gap-1 text-amber-600 font-bold">
                    <Flame size={13} /> {sprintStreak} Streak!
                  </span>
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => resetMathSprint(level)}
              className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-blue-200 text-xs font-bold text-[var(--kids-heading)] inline-flex items-center gap-1.5"
            >
              <RefreshCw size={13} />
              <span>{langMode === "hi" ? "नए सवाल" : "New Sprint"}</span>
            </button>
          </div>

          {sprintDone ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center space-y-4">
              <Trophy size={36} className="mx-auto text-amber-500" />
              <h3 className="text-xl font-bold text-emerald-950">
                {langMode === "hi"
                  ? `सुपर स्पीड! लेवल ${level} में ${sprintScore}/${sprintDeck.length} सही उत्तर (+${currentLevelMeta.xp} Star XP)!`
                  : `Lightning Fast! You nailed ${sprintScore}/${sprintDeck.length} on Level ${level} (+${currentLevelMeta.xp} Star XP)!`}
              </h3>
              <button
                type="button"
                onClick={() => resetMathSprint(level)}
                className="min-h-[42px] px-5 py-2 rounded-lg bg-[var(--kids-primary)] text-white text-xs font-bold inline-flex items-center gap-2"
              >
                <RefreshCw size={14} />
                <span>{langMode === "hi" ? "फिर से दौड़ें" : "Run Another Sprint"}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="rounded-2xl bg-[#EFF6FF] border border-blue-200 py-8 px-4 text-center">
                <span className="text-xs font-bold uppercase tracking-widest text-[var(--kids-primary)] block mb-2">
                  {level === 1
                    ? langMode === "hi"
                      ? "तेज़ जोड़ और घटाव"
                      : "Quick Add & Subtract"
                    : level === 2
                    ? langMode === "hi"
                      ? "तेज़ गुणा और भाग"
                      : "Fast Multiply & Divide"
                    : langMode === "hi"
                    ? "वैदिक चैंपियन कैलकुलेशन"
                    : "Vedic Champion Calculation"}
                </span>
                <p className="font-mono text-3xl sm:text-4xl font-bold text-[var(--kids-heading)] tabular-nums">
                  {currentSprintQ.prompt}
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {currentSprintQ.options.map((opt) => {
                  const isPicked = sprintPicked === opt;
                  const isCorrect = opt === currentSprintQ.answer;
                  let cls =
                    "bg-white border-blue-200 text-[var(--kids-heading)] hover:border-[var(--kids-primary)]";
                  if (sprintPicked !== null) {
                    if (isCorrect) cls = "bg-emerald-50 border-emerald-500 text-emerald-900";
                    else if (isPicked) cls = "bg-rose-50 border-rose-400 text-rose-900";
                  }
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => handleSprintPick(opt)}
                      className={`min-h-[58px] rounded-xl border-2 font-mono text-xl font-bold flex items-center justify-center gap-2 transition ${cls}`}
                    >
                      <span>{opt}</span>
                      {sprintPicked !== null && isCorrect && (
                        <CheckCircle2 size={18} className="text-emerald-600" />
                      )}
                      {sprintPicked !== null && isPicked && !isCorrect && (
                        <XCircle size={18} className="text-rose-600" />
                      )}
                    </button>
                  );
                })}
              </div>

              {sprintPicked !== null && (
                <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-blue-100">
                  <p className="text-sm font-bold text-[var(--kids-heading)]">
                    {sprintPicked === currentSprintQ.answer
                      ? langMode === "hi"
                        ? "सटीक जवाब! शाबाश!"
                        : "Spot on! Fast thinking!"
                      : langMode === "hi"
                      ? `सही उत्तर ${currentSprintQ.answer} है।`
                      : `Exact answer is ${currentSprintQ.answer}.`}
                  </p>
                  <button
                    type="button"
                    onClick={nextSprintStep}
                    className="min-h-[40px] px-5 py-2 rounded-lg bg-[var(--kids-primary)] text-white text-xs font-bold"
                  >
                    {sprintIdx + 1 >= sprintDeck.length
                      ? langMode === "hi"
                        ? "स्कोर देखें (+XP)"
                        : "Finish Sprint (+XP)"
                      : langMode === "hi"
                      ? "अगला सवाल →"
                      : "Next Question →"}
                  </button>
                </div>
              )}
            </div>
          )}
        </motion.div>
      )}
    </section>
  );
}
