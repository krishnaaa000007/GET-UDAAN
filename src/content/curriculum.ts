/**
 * Canonical curriculum — single source of truth.
 * Import from seed.ts (DB population) and anywhere that needs counts/durations.
 * Worksheets have durationSec: 0 and isWorksheet: true; they appear in the module
 * list but are not counted as video lessons.
 */

export type LessonDef = {
  title: string;
  /** Seconds. 0 for worksheets (no video). */
  durationSec: number;
  isFreePreview?: boolean;
  isWorksheet?: boolean;
  /** Public MP4 on R2. When set, the lesson plays it (provider "r2"); when unset, a video set in Admin is kept. */
  videoUrl?: string;
};

const R2 = "https://pub-9e4ac3d519554bcd9873fd662b675f17.r2.dev/get-uddan-fullcource";

export type ModuleDef = {
  /** Display number: 0 = Module 0, 1 = Module 1, … */
  position: number;
  title: string;
  lessons: LessonDef[];
};

export const CURRICULUM: ModuleDef[] = [
  {
    position: 0,
    title: "Start Here",
    lessons: [
      { title: "Welcome: Get Udaan ka safar", durationSec: 180, isFreePreview: true, videoUrl: `${R2}/Lesson_0.1_Welcome.mp4` },
      { title: "Trend vs format: viral reel kaise padhein", durationSec: 180, videoUrl: `${R2}/Lesson_0.2_Trend_vs_Format.mp4` },
      { title: "Aapka 30-din ka Udaan plan", durationSec: 120, videoUrl: `${R2}/Lesson_0.3_30-Din_Ka_Udaan_Plan.mp4` },
    ],
  },
  {
    position: 1,
    title: "Apna Trend",
    lessons: [
      { title: "Phone setup + free tools ki list", durationSec: 180 },
      { title: "Apna niche chuno", durationSec: 180 },
      { title: "Story flow: setup, twist, payoff", durationSec: 180 },
      { title: "Pehle 3 second ka hook", durationSec: 180 },
      { title: "Worksheet 1: 10 reel ideas", durationSec: 0, isWorksheet: true },
    ],
  },
  {
    position: 2,
    title: "Apna Character",
    lessons: [
      { title: "Character bible: naam, look, voice, duniya", durationSec: 240 },
      { title: "Har reel mein same character", durationSec: 240 },
      { title: "Worksheet 2: character bible + character sheet", durationSec: 0, isWorksheet: true },
    ],
  },
  {
    position: 3,
    title: "Creation Studio",
    lessons: [
      { title: "30-second reel ki script", durationSec: 180 },
      { title: "Prompt se scenes: AI images", durationSec: 240 },
      { title: "Image se video: animation, camera, lip-sync", durationSec: 240 },
      { title: "AI voice: character ki awaaz", durationSec: 180 },
      { title: "Music, sound aur phone editing", durationSec: 240 },
      { title: "Cover, caption, posting aur AI label", durationSec: 180 },
      { title: "Ek poori reel: shuru se end tak (demo)", durationSec: 180 },
      { title: "Worksheet 3: pehli reel post karo", durationSec: 0, isWorksheet: true },
    ],
  },
  {
    position: 4,
    title: "Brand-friendly Theme",
    lessons: [
      { title: "Brands kaisa page dhoondte hain", durationSec: 240 },
      { title: "Page ko brand-ready banao", durationSec: 180 },
    ],
  },
  {
    position: 5,
    title: "Teen Income",
    lessons: [
      { title: "Brand promotion: rate card, pitch, media kit", durationSec: 240 },
      { title: "Deal pakki karna: brief, payment, #ad", durationSec: 180 },
      { title: "YouTube Shorts + Facebook", durationSec: 180 },
      { title: "Client work: pehla client aur pricing", durationSec: 240 },
      { title: "Worksheet 4: brand-ready profile + rate card", durationSec: 0, isWorksheet: true },
    ],
  },
  {
    position: 6,
    title: "Scale + Bonus",
    lessons: [
      { title: "Content calendar aur doosra page", durationSec: 180 },
      { title: "Prompts, AI Bundle aur certificate", durationSec: 120 },
    ],
  },
];

const _all = CURRICULUM.flatMap((m) => m.lessons);
/** 24 video lessons (worksheets excluded). */
export const VIDEO_LESSON_COUNT = _all.filter((l) => !l.isWorksheet).length;
/** 4 worksheets. */
export const WORKSHEET_COUNT = _all.filter((l) => l.isWorksheet).length;
/** 78 minutes (sum of video durationSec). */
export const TOTAL_MINUTES = Math.round(_all.filter((l) => !l.isWorksheet).reduce((s, l) => s + l.durationSec, 0) / 60);
