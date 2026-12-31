import React, { useState, useEffect, useMemo, useCallback } from 'react';

/* ============================================================================
 * LastSave — Spoiler-Safe Gaming Field Guide (Repository-Ready App.jsx)
 * ----------------------------------------------------------------------------
 * Stack: React 18/19 + Tailwind CSS (no external icon/UI dependencies required)
 * Mode : Local test mode (localStorage persistence, mocked Auth/Billing/MFA)
 *
 * PRODUCTION MIGRATION NOTES:
 * 1. Move SERVER_ONLY_SPOILER_VAULT into PostgreSQL behind a server endpoint
 *    (e.g., GET /api/guides/:slug/reveal?tier=2) so Tier 2 text never ships in
 *    the initial JS bundle, HTML, search index, or OG previews.
 * 2. Replace local account switching with Supabase Auth + PostgreSQL RLS
 *    (separate public editorial tables from private progress/runs/entitlements).
 * 3. Wire BillingWebhookVerifier logic to server-side Lahza & Stripe webhook
 *    route handlers using raw-body HMAC/signature verification + DB idempotency.
 * ========================================================================== */

// --- Config (kept configurable per brief) ---
const APP_CONFIG = {
  brandName: 'LastSave',
  pricing: {
    currency: 'USD',
    monthlyMinor: 399, // $3.99 / 30 days
    yearlyMinor: 2999, // $29.99 / 365 days
    displayMonthly: '$3.99',
    displayYearly: '$29.99',
  },
  providers: {
    lahzaConfigured: false,
    stripeConfigured: false,
  },
  editorTestMfaCode: '123456',
  requestRateLimitMax: 3,
};

// --- Minimal Inline SVG Icons (avoids extra icon-library installs) ---
const Icon = ({ name, className = 'w-4 h-4' }) => {
  const props = {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    className,
    'aria-hidden': true,
  };

  switch (name) {
    case 'bookmark':
      return (
        <svg {...props}>
          <path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z" />
          <path d="M9 9h6" />
          <path d="M12 6v6" />
        </svg>
      );
    case 'search':
      return (
        <svg {...props}>
          <circle cx="11" cy="11" r="7" />
          <path d="m21 21-4.35-4.35" />
        </svg>
      );
    case 'shield':
      return (
        <svg {...props}>
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      );
    case 'eye':
      return (
        <svg {...props}>
          <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      );
    case 'eyeOff':
      return (
        <svg {...props}>
          <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
          <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
          <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
          <line x1="2" y1="2" x2="22" y2="22" />
        </svg>
      );
    case 'alert':
      return (
        <svg {...props}>
          <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
          <line x1="12" y1="9" x2="12" y2="13" />
          <line x1="12" y1="17" x2="12.01" y2="17" />
        </svg>
      );
    case 'check':
      return (
        <svg {...props}>
          <polyline points="20 6 9 17 4 12" />
        </svg>
      );
    case 'undo':
      return (
        <svg {...props}>
          <path d="M3 7v6h6" />
          <path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" />
        </svg>
      );
    case 'share':
      return (
        <svg {...props}>
          <circle cx="18" cy="5" r="3" />
          <circle cx="6" cy="12" r="3" />
          <circle cx="18" cy="19" r="3" />
          <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
          <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
        </svg>
      );
    case 'flag':
      return (
        <svg {...props}>
          <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
          <line x1="4" y1="22" x2="4" y2="15" />
        </svg>
      );
    case 'globe':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="10" />
          <line x1="2" y1="12" x2="22" y2="12" />
          <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
        </svg>
      );
    case 'lock':
      return (
        <svg {...props}>
          <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </svg>
      );
    case 'arrowRight':
      return (
        <svg {...props}>
          <line x1="5" y1="12" x2="19" y2="12" />
          <polyline points="12 5 19 12 12 19" />
        </svg>
      );
    case 'download':
      return (
        <svg {...props}>
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" y1="15" x2="12" y2="3" />
        </svg>
      );
    case 'thumbUp':
      return (
        <svg {...props}>
          <path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3" />
        </svg>
      );
    case 'thumbDown':
      return (
        <svg {...props}>
          <path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3zm7-13h2.67A2.31 2.31 0 0 1 22 4v7a2.31 2.31 0 0 1-2.33 2H17" />
        </svg>
      );
    default:
      return null;
  }
};

// --- Bilingual UI Copy (EN + AR) ---
const UI_COPY = {
  en: {
    tagline: 'Spoiler-safe checkpoint field guide',
    nav: {
      check: 'Before You Continue',
      catalog: 'Games & Guides',
      planner: 'Pro Planner',
      pricing: 'Pricing & Billing',
      editor: 'Editor',
      account: 'Account',
    },
    heroQuestion: 'What are you about to do?',
    heroSub:
      'Pick a game mission, checkpoint, or boss. Get a spoiler-safe verdict in seconds—no sign-in required.',
    searchPlaceholder:
      'Try "rdr2 magicians missable", "elden ring leyndell demo", or ask in Arabic...',
    searchBtn: 'Check Checkpoint',
    continueRun: 'Continue your run',
    nextStep: 'Next step',
    quickExamples: 'Try an example:',
    unverifiedTitle: 'We haven’t verified this yet.',
    unverifiedBody:
      'LastSave only issues an all-clear when an editor has reviewed the exact checkpoint and scope. Try one of the verified or labeled demo checkpoints, or request this game in the Catalog.',
    missingPromptTitle: 'Which game and checkpoint are you at?',
    missingPromptBody:
      'Before checking what you could miss, pick a game and mission below so we do not guess.',
    revealTier1: 'Reveal hint (Tier 1)',
    revealTier2: 'Reveal detailed answer & sources (Tier 2)',
    hideSpoilers: 'Hide spoilers',
    spoilerSafeBadge: 'Spoiler-safe initial payload',
    markStarted: 'Mark mission started',
    missionStartedLabel: 'Mission started (does NOT mark optional pickup missed)',
    undo: 'Undo',
    done: 'Done',
    shareSafeHint: 'Share spoiler-safe hint',
    flagOutdated: 'Flag outdated advice',
    didHelp: 'Did this help?',
    offlineBanner: 'You are offline. Showing locally cached guides and saved progress.',
    englishOnly: 'English-only guide',
    localDemoBadge: 'LOCAL DEMO FIXTURE — pending source verification',
    recentGuides: 'Recently reviewed guides',
    scopeLabel: 'Verified coverage scope',
    verdictLabel: 'Verdict',
    stageLabels: {
      BEFORE: 'BEFORE STARTING',
      DURING: 'DURING MISSION',
      BEFORE_LEAVING: 'BEFORE LEAVING',
      OPTIONAL: 'OPTIONAL PREP',
    },
  },
  ar: {
    tagline: 'دليل مهام آمن من الحرق قبل المتابعة',
    nav: {
      check: 'قبل أن تتابع',
      catalog: 'الألعاب والأدلة',
      planner: 'مخطط المسار (Pro)',
      pricing: 'الأسعار والدفع',
      editor: 'المحررين',
      account: 'الحساب',
    },
    heroQuestion: 'شو لازم أعمل قبل ما أبدأ المهمة؟',
    heroSub:
      'ابحث باسم اللعبة أو المهمة أو الزعيم للحصول على تنبيه سريع بدون حرق وبدون تسجيل دخول.',
    searchPlaceholder:
      'جرّب "rdr2 magicians missable" أو "ماجيشنز" أو "شو لازم أعمل قبل ما أبدأ المهمة؟"...',
    searchBtn: 'تحقق من النقطة',
    continueRun: 'متابعة التقدم المحفوظ',
    nextStep: 'الخطوة التالية',
    quickExamples: 'أمثلة جاهزة:',
    unverifiedTitle: 'لم نتحقق من هذه النقطة بعد.',
    unverifiedBody:
      'لا يعرض LastSave علامة أمان إلا بعد مراجعة المحررين لنقطة الحفظ ونطاق التحقق. جرّب أحد الأدلة الجاهزة أو اطلب إضافة اللعبة من قسم الألعاب.',
    missingPromptTitle: 'أي لعبة وأي نقطة حفظ تقف عندها حالياً؟',
    missingPromptBody:
      'لكي نمنع الحرق ونخبرك بدقة بما قد يفوتك، اختر اللعبة والمهمة من القائمة أدناه.',
    revealTier1: 'إظهار التلميح الآمن (المستوى 1)',
    revealTier2: 'إظهار الجواب التفصيلي والمصادر (المستوى 2)',
    hideSpoilers: 'إخفاء التفاصيل',
    spoilerSafeBadge: 'عرض أولي آمن من الحرق',
    markStarted: 'تحديد المهمة كقيد التنفيذ',
    missionStartedLabel: 'بدأت المهمة (هذا لا يعني تفويت العنصر الاختياري)',
    undo: 'تراجع',
    done: 'تم',
    shareSafeHint: 'مشاركة تلميح آمن بدون حرق',
    flagOutdated: 'الإبلاغ عن معلومة قديمة',
    didHelp: 'هل ساعدك هذا؟',
    offlineBanner: 'أنت غير متصل بالإنترنت. يتم عرض الأدلة والتقدم المحفوظ محلياً.',
    englishOnly: 'هذا الدليل متاح بالإنجليزية فقط',
    localDemoBadge: 'بيانات تجريبية محلية — بانتظار التحقق من المصادر',
    recentGuides: 'أحدث الأدلة المراجعة',
    scopeLabel: 'نطاق التغطية المتحقق منها',
    verdictLabel: 'الخلاصة',
    stageLabels: {
      BEFORE: 'قبل البدء',
      DURING: 'أثناء المهمة',
      BEFORE_LEAVING: 'قبل المغادرة',
      OPTIONAL: 'تحضير اختياري',
    },
  },
};

// --- Games Catalog ---
const INITIAL_GAMES = [
  {
    id: 'rdr2',
    slug: 'red-dead-redemption-2',
    title: 'Red Dead Redemption 2',
    titleAr: 'ريد ديد ريدمبشن 2',
    progressionSystem: 'Chapters (Story Mode)',
    platforms: ['PC', 'Console'],
    genre: 'Open World',
    coveragePct: 45,
    coverageNote: 'First acceptance guide reviewed against provided references; additional guides seeded as local demos.',
    aliases: ['rdr2', 'red dead', 'red dead 2', 'ريد ديد', 'آرثر'],
  },
  {
    id: 'elden-ring',
    slug: 'elden-ring',
    title: 'Elden Ring',
    titleAr: 'إلدن رينج',
    progressionSystem: 'Regions & Legacy Dungeons',
    platforms: ['PC', 'Console'],
    genre: 'Action RPG',
    coveragePct: 20,
    coverageNote: 'Local demo fixtures only — verify against current patch notes before public launch.',
    aliases: ['er', 'elden', 'elden ring', 'إلدن', 'إلدن رينج'],
  },
  {
    id: 'rok',
    slug: 'rise-of-kingdoms',
    title: 'Rise of Kingdoms',
    titleAr: 'رايز أوف كينغدومز',
    progressionSystem: 'Tech Tiers & Kingdom Events',
    platforms: ['Mobile', 'PC'],
    genre: 'Strategy',
    coveragePct: 15,
    coverageNote: 'Local demo fixtures only — verify current event calendar before public launch.',
    aliases: ['rok', 'rise of kingdoms', 'رايز', 'ممالك'],
  },
];

// --- SERVER-ONLY SPOILER VAULT (Simulated boundary — move to API/DB in prod) ---
// Kept completely separate from public guide records, search index, and previews.
const SERVER_ONLY_SPOILER_VAULT = {
  'rdr2-magicians-for-sport': {
    itemName: 'Rare Rolling Block Rifle',
    itemNameAr: 'بندقية Rare Rolling Block Rifle',
    locationSummary:
      'During the barn encounter in Chapter 3’s "Magicians for Sport", an enemy drops this unique variant inside the barn before you wrap up the area. Pick it up before riding out or completing the mission.',
    locationSummaryAr:
      'أثناء مواجهة الحظيرة في مهمة "Magicians for Sport" بالفصل الثالث، يسقط أحد الخصوم هذه النسخة النادرة داخل الحظيرة قبل إنهاء المنطقة. التقطها قبل المغادرة أو إنهاء المهمة.',
    consequences:
      'Once you complete the mission and leave the area without grabbing it, you lose the chance to acquire this specific rifle variant on that Story Mode playthrough.',
    consequencesAr:
      'بمجرد إنهاء المهمة ومغادرة المنطقة دون التقاطها، تفقد فرصة الحصول على هذه النسخة الفريدة في نفس التختيمة.',
    sources: [
      {
        label: 'GTA Base — Rare Rolling Block Rifle',
        url: 'https://www.gtabase.com/red-dead-redemption-2/weapons/rare-rolling-block-rifle',
      },
      {
        label: 'Neoseeker — Chapter 3-13: Magicians for Sport',
        url: 'https://www.neoseeker.com/red-dead-redemption-2/walkthrough/Chapter_3-13%3A_Magicians_for_Sport',
      },
    ],
  },
  'er-leyndell-demo': {
    itemName: '[DEMO FIXTURE] Capital Area Collectible A',
    itemNameAr: '[بيانات تجريبية] عنصر منطقة العاصمة أ',
    locationSummary:
      'Placeholder demo detail: replace with verified patch-checked location and public source links before publishing.',
    locationSummaryAr: '',
    consequences: 'Placeholder demo consequence used to exercise the 3-tier spoiler reveal flow.',
    consequencesAr: '',
    sources: [],
  },
  'rok-kvk1-demo': {
    itemName: '[DEMO FIXTURE] Alliance Prep Milestone',
    itemNameAr: '[بيانات تجريبية] معلم تحضير التحالف',
    locationSummary:
      'Placeholder demo detail: align speedups and troop training with your kingdom’s actual verified event schedule.',
    locationSummaryAr: '',
    consequences: 'Placeholder demo consequence exercising tech-tier/event progression.',
    consequencesAr: '',
    sources: [],
  },
};

// --- Public Editorial Guide Seed (NO Tier 2 spoiler names in public fields!) ---
const INITIAL_GUIDES = [
  {
    id: 'rdr2-magicians-for-sport',
    gameId: 'rdr2',
    slug: 'magicians-for-sport-missable',
    status: 'published',
    revision: 2,
    isDemoFixture: false,
    hasArabic: true,
    type: 'Quest / Missable',
    checkpoint: 'Chapter 3 · "Magicians for Sport"',
    checkpointAr: 'الفصل 3 · مهمة "Magicians for Sport"',
    title: 'Before you start "Magicians for Sport"',
    titleAr: 'قبل أن تبدأ مهمة "Magicians for Sport"',
    shortAnswer: 'For this pickup, you can start the mission. Watch for one optional item along the way.',
    shortAnswerAr: 'بالنسبة لهذا العنصر، يمكنك بدء المهمة بأمان. انتبه فقط لعنصر اختياري واحد أثناء التقدم.',
    tier1Hint: 'Check the barn area carefully before leaving the mission site.',
    tier1HintAr: 'تفقد منطقة الحظيرة جيداً قبل مغادرة موقع المهمة.',
    coverageScope:
      '1 optional pickup check reviewed for Story Mode (Chapter 3). Other mission challenges/medals are not yet covered here.',
    coverageScopeAr:
      'فحص عنصر اختياري واحد في طور القصة (الفصل الثالث). باقي تحديات وميداليات المهمة غير مشمولة بعد.',
    platform: 'Console / PC (Story Mode)',
    edition: 'Standard / Ultimate',
    knownPatch: 'Story Mode reference check (reverify if re-edited)',
    reviewedAt: '2026-12-20',
    aliases: [
      'rdr2 magicians missable',
      'magicians for sport',
      'magicians',
      'chapter 3 missable',
      'ماجيشنز',
      'مهمة الفصل الثالث',
      'سلاح قابل للفوات',
    ],
    requirements: ['Story Mode progression to Chapter 3', 'Mission marker active in camp'],
    mistakes: ['Riding out immediately after finishing the barn encounter without checking the floor'],
    alternatives: ['If you plan a manual replay later, keep a pre-mission manual save slot'],
    tasks: [
      {
        id: 'rdr2-mfs-save-prep',
        stage: 'OPTIONAL',
        label: 'Keep a manual save before entering the mission area (recommended)',
        labelAr: 'احتفظ بملف حفظ يدوي قبل بدء المهمة (اختياري وموصى به)',
        blocksMissableWarning: false,
      },
      {
        id: 'rdr2-mfs-start',
        stage: 'BEFORE',
        label: 'Safe to start "Magicians for Sport" — starting does not lock this pickup',
        labelAr: 'يمكنك بدء المهمة — مجرد البدء لا يؤدي لتفويت العنصر',
        blocksMissableWarning: false,
      },
      {
        id: 'rdr2-mfs-barn-pickup',
        stage: 'BEFORE_LEAVING',
        label: 'Collect the optional pickup inside the barn before leaving',
        labelAr: 'التقط العنصر الاختياري داخل الحظيرة قبل المغادرة',
        blocksMissableWarning: true,
      },
    ],
    revisionLog: [
      { rev: 1, date: '2026-12-10', note: 'Initial draft with unsplit hint text', shortAnswer: 'Check the mission area before leaving.' },
      { rev: 2, date: '2026-12-20', note: 'Split Tier 1 hint and Tier 2 vault strictly per spoiler-safety policy', shortAnswer: 'For this pickup, you can start the mission. Watch for one optional item along the way.' },
    ],
  },
  {
    id: 'rdr2-pc-settings-demo',
    gameId: 'rdr2',
    slug: 'pc-settings-checklist-demo',
    status: 'published',
    revision: 1,
    isDemoFixture: true,
    hasArabic: false,
    type: 'PC Settings',
    checkpoint: 'Graphics Setup Checklist (Demo)',
    title: 'PC settings triage checklist (no invented benchmarks)',
    shortAnswer:
      'Adjust volumetric, lighting, and water physics separately from textures. No measured FPS numbers are listed here until bench-run logs are attached.',
    tier1Hint: 'Lower heavy simulation presets one notch before lowering base texture quality.',
    coverageScope: 'Demo template separating subjective recommendations from measured benchmarks.',
    platform: 'PC',
    edition: 'Any',
    knownPatch: 'Demo fixture — unverified',
    reviewedAt: '2026-12-18',
    aliases: ['rdr2 pc settings', 'graphics', 'fps', 'settings'],
    requirements: ['Target display resolution noted', 'Current driver version recorded'],
    mistakes: ['Treating community preset claims as measured hardware benchmarks'],
    alternatives: ['Record your own baseline using the built-in benchmark tool before tuning'],
    tasks: [
      { id: 'rdr2-pc-baseline', stage: 'BEFORE', label: 'Save a baseline run log before changing sliders', blocksMissableWarning: false },
      { id: 'rdr2-pc-volumetrics', stage: 'OPTIONAL', label: 'Document one change at a time (measured FPS: not yet submitted)', blocksMissableWarning: false },
    ],
    revisionLog: [{ rev: 1, date: '2026-12-18', note: 'Demo template created', shortAnswer: 'Adjust heavy presets separately from textures.' }],
  },
  {
    id: 'er-leyndell-demo',
    gameId: 'elden-ring',
    slug: 'leyndell-transition-demo',
    status: 'published',
    revision: 1,
    isDemoFixture: true,
    hasArabic: false,
    type: 'Quest / Missable',
    checkpoint: 'Late-Game Capital Transition [DEMO]',
    title: 'Before triggering a major region transition (Demo Fixture)',
    shortAnswer:
      'Partial coverage demo: confirm pending region sweeps before crossing the late-game trigger. Full item list pending editorial verification.',
    tier1Hint: 'Check uncollected capital rooftops and side paths before committing the transition.',
    coverageScope: 'LOCAL DEMO FIXTURE — incomplete coverage. Do not treat as an all-clear.',
    platform: 'PC / Console',
    edition: 'Base Game',
    knownPatch: 'Demo fixture — unverified',
    reviewedAt: '2026-12-15',
    aliases: ['elden ring leyndell ash missables', 'leyndell', 'elden ring demo', 'capital'],
    requirements: ['Demo prerequisite: late-game progression reached'],
    mistakes: ['Assuming unverified demo checkpoints cover every NPC questline'],
    alternatives: ['Wait for full verified editorial checklist before crossing'],
    tasks: [
      { id: 'er-leyndell-sweep', stage: 'BEFORE', label: 'Demo check: review unverified capital checklist before transition', blocksMissableWarning: true },
    ],
    revisionLog: [{ rev: 1, date: '2026-12-15', note: 'Local demo fixture', shortAnswer: 'Confirm pending region sweeps first.' }],
  },
  {
    id: 'er-boss-demo',
    gameId: 'elden-ring',
    slug: 'boss-counter-windows-demo',
    status: 'published',
    revision: 1,
    isDemoFixture: true,
    hasArabic: false,
    type: 'Boss',
    checkpoint: 'Boss Counter Sheet [DEMO]',
    title: 'Reading telegraphed cues & recovery windows (Demo Template)',
    shortAnswer:
      'Structure boss sheets around visual startup cues, safe punish windows, and greed traps rather than raw DPS claims.',
    tier1Hint: 'Identify delayed wind-ups before committing heavy attacks.',
    coverageScope: 'LOCAL DEMO FIXTURE — template only.',
    platform: 'PC / Console',
    edition: 'Base Game',
    knownPatch: 'Demo fixture — unverified',
    reviewedAt: '2026-12-12',
    aliases: ['boss cues', 'elden boss', 'windows'],
    requirements: ['Stable dodge roll equip load verified'],
    mistakes: ['Healing immediately in neutral instead of after a finished combo'],
    alternatives: ['Use spirit summons or defensive consumables if learning phase timings'],
    tasks: [
      { id: 'er-boss-cue', stage: 'DURING', label: 'Demo: log startup cue -> counter window -> safe punish count', blocksMissableWarning: false },
    ],
    revisionLog: [{ rev: 1, date: '2026-12-12', note: 'Template seeded', shortAnswer: 'Read visual cues first.' }],
  },
  {
    id: 'rok-kvk1-demo',
    gameId: 'rok',
    slug: 'kvk1-prep-checklist-demo',
    status: 'published',
    revision: 1,
    isDemoFixture: true,
    hasArabic: false,
    type: 'Collectible',
    checkpoint: 'Tech Tier / Event Prep · Pre-KvK [DEMO]',
    title: 'Event-cycle preparation checklist (Demo Fixture)',
    shortAnswer:
      'Strategy progression tracks tech tiers and timed events rather than story chapters. Verify your kingdom calendar before spending speedups.',
    tier1Hint: 'Hold universal speedups until a verified scoring window starts.',
    coverageScope: 'LOCAL DEMO FIXTURE — pending kingdom-specific calendar verification.',
    platform: 'Mobile / PC',
    edition: 'Live Service',
    knownPatch: 'Demo fixture — unverified',
    reviewedAt: '2026-12-10',
    aliases: ['rok kvk1 prep checklist', 'kvk1', 'rok prep', 'rise of kingdoms event'],
    requirements: ['Alliance schedule checked', 'Tech tier target chosen'],
    mistakes: ['Burning universal speedups outside overlapping event multipliers'],
    alternatives: ['Save resource tokens for alliance healing emergencies'],
    tasks: [
      { id: 'rok-kvk-calendar', stage: 'BEFORE', label: 'Demo: confirm kingdom event window date & time zone', blocksMissableWarning: true },
      { id: 'rok-kvk-hoard', stage: 'OPTIONAL', label: 'Demo: separate building/research speedups from training', blocksMissableWarning: false },
    ],
    revisionLog: [{ rev: 1, date: '2026-12-10', note: 'Demo fixture for strategy progression schema', shortAnswer: 'Check event calendar before spending.' }],
  },
];

// --- Seeded Test Accounts (Local Test Mode Only) ---
const TEST_ACCOUNTS = [
  { id: 'guest', email: null, label: 'Guest (Local Only)', role: 'guest', isPro: false, activeRunLimitPerGame: 1 },
  { id: 'acct-alex', email: 'alex@demo.local', label: 'Alex (Free Account)', role: 'player', isPro: false, activeRunLimitPerGame: 1 },
  { id: 'acct-pro', email: 'pro-reviewer@demo.local', label: 'Pro Reviewer (Seeded Pro)', role: 'player', isPro: true, activeRunLimitPerGame: 99 },
  { id: 'acct-editor', email: 'editor@demo.local', label: 'Editorial Staff (MFA Required)', role: 'editor', isPro: true, activeRunLimitPerGame: 99 },
];

// --- Pro Route Planner Sample Nodes ---
const PLANNER_SAMPLE_NODES = [
  { id: 't-save', label: 'Create pre-mission manual save', game: 'RDR2', deps: [], deadline: 1, conflictsWith: [] },
  { id: 't-camp', label: 'Check camp requests before chapter advance', game: 'RDR2', deps: ['t-save'], deadline: 2, conflictsWith: [] },
  { id: 't-mfs', label: 'Start "Magicians for Sport" & complete barn check', game: 'RDR2', deps: ['t-save'], deadline: 3, conflictsWith: [] },
  { id: 't-opt-a', label: 'Route Branch A: Prioritize early high-honor path', game: 'RDR2', deps: ['t-camp'], deadline: 4, conflictsWith: ['t-opt-b'] },
  { id: 't-opt-b', label: 'Route Branch B: Rush outlaw challenge before Ch.3', game: 'RDR2', deps: ['t-camp'], deadline: 4, conflictsWith: ['t-opt-a'] },
];

// --- Build Compare Sample (Same Patch Label, Demo Metrics) ---
const BUILD_COMPARE_SAMPLE = [
  {
    id: 'b-balanced',
    name: 'Balanced Field Build [DEMO]',
    patch: 'Demo Patch v1.0',
    reqs: 'Moderate stat spread',
    cost: 'Low upgrade mats',
    tradeoff: 'Consistent survival; lower peak burst',
    roles: 'Solo questing / exploring',
  },
  {
    id: 'b-burst',
    name: 'Glass Burst Build [DEMO]',
    patch: 'Demo Patch v1.0',
    reqs: 'High primary stat investment',
    cost: 'High upgrade mats',
    tradeoff: 'Short punish windows; punished by missed dodges',
    roles: 'Boss practice / repeat attempts',
  },
];

// --- Lightweight Search Normalization & Fuzzy Scorer ---
const normalize = (s) =>
  (s || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const isArabicGenericPrompt = (query) => {
  const n = normalize(query);
  return (
    n.includes('شو لازم اعمل قبل ما ابدا المهمه') ||
    n.includes('شو لازم أعمل قبل ما أبدأ المهمة') ||
    n === 'قبل المهمة' ||
    n === 'what should i do before starting'
  );
};

const tokenEditClose = (a, b) => {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1 || a.length < 4) return false;
  let diffs = 0;
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
    } else {
      diffs++;
      if (diffs > 1) return false;
      if (a.length > b.length) i++;
      else if (b.length > a.length) j++;
      else {
        i++;
        j++;
      }
    }
  }
  return true;
};

const scoreGuideSearch = (guide, game, query) => {
  const q = normalize(query);
  if (!q) return 0;
  const qTokens = q.split(' ').filter(Boolean);
  const haystack = normalize(
    [
      game?.title,
      game?.titleAr,
      ...(game?.aliases || []),
      guide.title,
      guide.titleAr,
      guide.checkpoint,
      guide.checkpointAr,
      guide.type,
      ...(guide.aliases || []),
    ].join(' ')
  );
  const hTokens = haystack.split(' ').filter(Boolean);

  let score = 0;
  if (haystack.includes(q)) score += 20;
  for (const qt of qTokens) {
    if (hTokens.some((ht) => ht === qt)) score += 6;
    else if (hTokens.some((ht) => ht.includes(qt) || tokenEditClose(qt, ht))) score += 3;
  }
  return score;
};

// --- Topological Route Planner (Kahn + Cycle/Conflict/Unknown Detection) ---
function runRoutePlanner(selectedIds, completedIds, allNodes) {
  const byId = new Map(allNodes.map((n) => [n.id, n]));
  const warnings = [];
  const unknownDeps = [];
  const conflicts = [];

  const activeSet = new Set(selectedIds.filter((id) => !completedIds.has(id)));

  // Gather missing shared prerequisites recursively
  const expanded = new Set(activeSet);
  const queue = [...activeSet];
  while (queue.length > 0) {
    const id = queue.shift();
    const node = byId.get(id);
    if (!node) {
      unknownDeps.push(id);
      continue;
    }
    for (const dep of node.deps || []) {
      if (!byId.has(dep)) {
        unknownDeps.push(`${node.id} → ${dep}`);
        continue;
      }
      if (!completedIds.has(dep) && !expanded.has(dep)) {
        expanded.add(dep);
        queue.push(dep);
      }
    }
  }

  // Mutual exclusion conflict check
  for (const id of expanded) {
    const node = byId.get(id);
    if (!node) continue;
    for (const c of node.conflictsWith || []) {
      if (expanded.has(c) && id < c) {
        conflicts.push(`${node.label} ↔ ${byId.get(c)?.label || c}`);
      }
    }
  }

  // Kahn's topological sort
  const inDegree = new Map();
  const adj = new Map();
  for (const id of expanded) {
    if (!byId.has(id)) continue;
    inDegree.set(id, 0);
    adj.set(id, []);
  }
  for (const id of expanded) {
    const node = byId.get(id);
    if (!node) continue;
    for (const dep of node.deps || []) {
      if (expanded.has(dep) && byId.has(dep)) {
        adj.get(dep).push(id);
        inDegree.set(id, (inDegree.get(id) || 0) + 1);
      }
    }
  }

  const ready = [...inDegree.entries()]
    .filter(([, d]) => d === 0)
    .map(([id]) => byId.get(id))
    .sort((a, b) => a.deadline - b.deadline);

  const ordered = [];
  while (ready.length > 0) {
    const current = ready.shift();
    ordered.push(current);
    for (const nxt of adj.get(current.id) || []) {
      const nd = inDegree.get(nxt) - 1;
      inDegree.set(nxt, nd);
      if (nd === 0) {
        ready.push(byId.get(nxt));
        ready.sort((a, b) => a.deadline - b.deadline);
      }
    }
  }

  const hasCycle = ordered.length < inDegree.size;
  if (hasCycle) warnings.push('CYCLE DETECTED: Circular prerequisite dependency prevents full ordering.');
  if (unknownDeps.length) warnings.push(`UNKNOWN REQUIREMENT: Missing node ID(s) — ${[...new Set(unknownDeps)].join(', ')}`);
  if (conflicts.length) warnings.push(`MUTUALLY EXCLUSIVE CONFLICT: ${conflicts.join(' | ')}`);

  return { ordered, hasCycle, unknownDeps, conflicts, warnings };
}

// --- Safe Local Storage Helper ---
const safeReadLS = (key, fallback) => {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

const safeWriteLS = (key, value) => {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors in demo mode
  }
};

// ============================================================================
// MAIN APPLICATION
// ============================================================================
export default function App() {
  const [lang, setLang] = useState(() => safeReadLS('lastsave:lang', 'en'));
  const t = UI_COPY[lang];
  const isRtl = lang === 'ar';

  const [view, setView] = useState('check'); // check | catalog | planner | pricing | editor | account
  const [isOffline, setIsOffline] = useState(typeof navigator !== 'undefined' ? !navigator.onLine : false);

  // Content state (editors can draft, publish, unpublish, rollback)
  const [games, setGames] = useState(() => safeReadLS('lastsave:games', INITIAL_GAMES));
  const [guides, setGuides] = useState(() => safeReadLS('lastsave:guides', INITIAL_GUIDES));

  // Search & active guide state
  const [searchInput, setSearchInput] = useState('');
  const [activeGuideId, setActiveGuideId] = useState(() => safeReadLS('lastsave:lastGuideId', 'rdr2-magicians-for-sport'));
  const [searchStatus, setSearchStatus] = useState('ready'); // ready | unverified | needsContext
  const [lastSanitizedUnanswered, setLastSanitizedUnanswered] = useState([]);

  // Spoiler progressive reveal (strictly reset on guide change!)
  const [revealTier, setRevealTier] = useState(0); // 0 = safe verdict, 1 = hint, 2 = vault decode
  const [vaultPayload, setVaultPayload] = useState(null);

  // Accounts & Scoped Progress Storage (prevents cross-account merges!)
  const [activeAccountId, setActiveAccountId] = useState(() => safeReadLS('lastsave:activeAccount', 'guest'));
  const activeAccount = useMemo(
    () => TEST_ACCOUNTS.find((a) => a.id === activeAccountId) || TEST_ACCOUNTS[0],
    [activeAccountId]
  );

  // Per-account store map
  const [accountStores, setAccountStores] = useState(() =>
    safeReadLS('lastsave:stores', {
      guest: { completedTasks: {}, startedMissions: {}, bookmarks: [], notes: {}, runsCount: { rdr2: 1 } },
      'acct-alex': { completedTasks: { 'rdr2-mfs-save-prep': true }, startedMissions: {}, bookmarks: ['rdr2-magicians-for-sport'], notes: {}, runsCount: { rdr2: 1 } },
      'acct-pro': { completedTasks: { 'rdr2-mfs-save-prep': true }, startedMissions: {}, bookmarks: ['rdr2-magicians-for-sport'], notes: {}, runsCount: { rdr2: 2 } },
      'acct-editor': { completedTasks: {}, startedMissions: {}, bookmarks: [], notes: {}, runsCount: { rdr2: 1 } },
    })
  );

  const currentStore = accountStores[activeAccountId] || {
    completedTasks: {},
    startedMissions: {},
    bookmarks: [],
    notes: {},
    runsCount: {},
  };

  // Last action undo banner
  const [undoAction, setUndoAction] = useState(null);

  // Conflict-preview merge modal state
  const [mergePreview, setMergePreview] = useState(null);

  // Feedback, moderation & missing-game requests
  const [reports, setReports] = useState(() => safeReadLS('lastsave:reports', []));
  const [gameRequests, setGameRequests] = useState(() => safeReadLS('lastsave:gameRequests', []));
  const [auditLog, setAuditLog] = useState(() => safeReadLS('lastsave:audit', []));
  const [metrics, setMetrics] = useState(() =>
    safeReadLS('lastsave:metrics', { helpfulYes: 0, helpfulNo: 0, safeShares: 0, unansweredTopics: [] })
  );
  const [toast, setToast] = useState(null);

  // Flag outdated modal
  const [flagModalOpen, setFlagModalOpen] = useState(false);
  const [flagReason, setFlagReason] = useState('');

  // Catalog filters & missing game request form
  const [filterPlatform, setFilterPlatform] = useState('All');
  const [filterGenre, setFilterGenre] = useState('All');
  const [filterType, setFilterType] = useState('All');
  const [reqGameName, setReqGameName] = useState('');

  // Pro Route Planner state
  const [plannerSelected, setPlannerSelected] = useState(['t-mfs', 't-opt-a']);
  const [plannerCompleted, setPlannerCompleted] = useState(['t-save']);
  const [plannerStressTest, setPlannerStressTest] = useState(false);

  // Editor MFA & Draft state
  const [editorMfaUnlocked, setEditorMfaUnlocked] = useState(false);
  const [mfaInput, setMfaInput] = useState('');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftGameId, setDraftGameId] = useState('rdr2');
  const [draftShortAnswer, setDraftShortAnswer] = useState('');
  const [draftCheckpoint, setDraftCheckpoint] = useState('');

  // Billing Webhook Fixture Simulator state
  const [webhookEvents, setWebhookEvents] = useState([]);
  const [processedEventIds, setProcessedEventIds] = useState([]);

  // Policy Draft Modal
  const [policyModal, setPolicyModal] = useState(null); // support | privacy | terms | refunds

  // --- Effects ---
  useEffect(() => safeWriteLS('lastsave:lang', lang), [lang]);
  useEffect(() => safeWriteLS('lastsave:games', games), [games]);
  useEffect(() => safeWriteLS('lastsave:guides', guides), [guides]);
  useEffect(() => safeWriteLS('lastsave:lastGuideId', activeGuideId), [activeGuideId]);
  useEffect(() => safeWriteLS('lastsave:activeAccount', activeAccountId), [activeAccountId]);
  useEffect(() => safeWriteLS('lastsave:stores', accountStores), [accountStores]);
  useEffect(() => safeWriteLS('lastsave:reports', reports), [reports]);
  useEffect(() => safeWriteLS('lastsave:gameRequests', gameRequests), [gameRequests]);
  useEffect(() => safeWriteLS('lastsave:audit', auditLog), [auditLog]);
  useEffect(() => safeWriteLS('lastsave:metrics', metrics), [metrics]);

  useEffect(() => {
    const goOnline = () => setIsOffline(false);
    const goOffline = () => setIsOffline(true);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  // Reset spoiler vault strictly whenever guide changes
  useEffect(() => {
    setRevealTier(0);
    setVaultPayload(null);
  }, [activeGuideId]);

  const showToast = useCallback((msg) => setToast(msg), []);

  const publishedGuides = useMemo(() => guides.filter((g) => g.status === 'published'), [guides]);

  const activeGuide = useMemo(
    () => publishedGuides.find((g) => g.id === activeGuideId) || guides.find((g) => g.id === activeGuideId) || publishedGuides[0],
    [publishedGuides, guides, activeGuideId]
  );

  const activeGame = useMemo(
    () => games.find((gm) => gm.id === activeGuide?.gameId) || games[0],
    [games, activeGuide]
  );

  const recentGuides = useMemo(
    () => [...publishedGuides].sort((a, b) => (b.reviewedAt || '').localeCompare(a.reviewedAt || '')).slice(0, 4),
    [publishedGuides]
  );

  // Search autocomplete (strictly excludes Tier 2 vault text!)
  const suggestions = useMemo(() => {
    const q = searchInput.trim();
    if (!q || isArabicGenericPrompt(q)) return [];
    return publishedGuides
      .map((g) => {
        const gm = games.find((x) => x.id === g.gameId);
        return { guide: g, game: gm, score: scoreGuideSearch(g, gm, q) };
      })
      .filter((r) => r.score >= 3)
      .sort((a, b) => b.score - a.score)
      .slice(0, 4);
  }, [searchInput, publishedGuides, games]);

  // Compute missable verdict dynamically from checked tasks & mission started flag
  const guideStatus = useMemo(() => {
    if (!activeGuide) return null;
    const missableTasks = activeGuide.tasks.filter((tk) => tk.blocksMissableWarning);
    const remainingMissables = missableTasks.filter((tk) => !currentStore.completedTasks[tk.id]);
    const nextUnfinished = activeGuide.tasks.find((tk) => !currentStore.completedTasks[tk.id]) || null;
    const isStarted = !!currentStore.startedMissions[activeGuide.id];
    const allMissablesDone = missableTasks.length > 0 && remainingMissables.length === 0;

    return {
      isStarted,
      remainingMissables,
      allMissablesDone,
      nextUnfinished,
      totalTasks: activeGuide.tasks.length,
      doneCount: activeGuide.tasks.filter((tk) => currentStore.completedTasks[tk.id]).length,
    };
  }, [activeGuide, currentStore]);

  // --- Handlers ---
  const logAudit = (action, target) => {
    setAuditLog((prev) => [
      { id: `aud-${Date.now()}`, at: new Date().toISOString().slice(0, 19).replace('T', ' '), actor: activeAccount.email || 'guest', action, target },
      ...prev.slice(0, 49),
    ]);
  };

  const runSearch = (rawQuery) => {
    const q = (rawQuery ?? searchInput).trim();
    setSearchInput(q);
    if (!q) return;

    if (isArabicGenericPrompt(q)) {
      setSearchStatus('needsContext');
      setView('check');
      return;
    }

    const matches = publishedGuides
      .map((g) => ({ g, score: scoreGuideSearch(g, games.find((x) => x.id === g.gameId), q) }))
      .filter((r) => r.score >= 3)
      .sort((a, b) => b.score - a.score);

    if (matches.length === 0) {
      setSearchStatus('unverified');
      const sanitized = normalize(q).split(' ').slice(0, 4).join(' ');
      setLastSanitizedUnanswered((prev) => [sanitized, ...prev.filter((x) => x !== sanitized)].slice(0, 5));
      setMetrics((m) => ({
        ...m,
        unansweredTopics: [sanitized, ...m.unansweredTopics.filter((x) => x !== sanitized)].slice(0, 8),
      }));
      return;
    }

    setSearchStatus('ready');
    setActiveGuideId(matches[0].g.id);
    setView('check');
  };

  const toggleTask = (taskId) => {
    const prevVal = !!currentStore.completedTasks[taskId];
    const nextVal = !prevVal;
    setAccountStores((prev) => ({
      ...prev,
      [activeAccountId]: {
        ...(prev[activeAccountId] || { completedTasks: {}, startedMissions: {}, bookmarks: [], notes: {}, runsCount: {} }),
        completedTasks: { ...(prev[activeAccountId]?.completedTasks || {}), [taskId]: nextVal },
      },
    }));
    setUndoAction({ taskId, prevVal, label: activeGuide?.tasks.find((x) => x.id === taskId)?.label || taskId });
  };

  const performUndo = () => {
    if (!undoAction) return;
    setAccountStores((prev) => ({
      ...prev,
      [activeAccountId]: {
        ...(prev[activeAccountId] || { completedTasks: {}, startedMissions: {}, bookmarks: [], notes: {}, runsCount: {} }),
        completedTasks: { ...(prev[activeAccountId]?.completedTasks || {}), [undoAction.taskId]: undoAction.prevVal },
      },
    }));
    setUndoAction(null);
    showToast(lang === 'ar' ? 'تم التراجع واستعادة التحذير.' : 'Undone — status restored.');
  };

  const toggleMissionStarted = (guideId) => {
    setAccountStores((prev) => {
      const store = prev[activeAccountId] || { completedTasks: {}, startedMissions: {}, bookmarks: [], notes: {}, runsCount: {} };
      return {
        ...prev,
        [activeAccountId]: {
          ...store,
          startedMissions: { ...store.startedMissions, [guideId]: !store.startedMissions[guideId] },
        },
      };
    });
  };

  const toggleBookmark = (guideId) => {
    setAccountStores((prev) => {
      const store = prev[activeAccountId] || { completedTasks: {}, startedMissions: {}, bookmarks: [], notes: {}, runsCount: {} };
      const exists = store.bookmarks.includes(guideId);
      return {
        ...prev,
        [activeAccountId]: {
          ...store,
          bookmarks: exists ? store.bookmarks.filter((id) => id !== guideId) : [...store.bookmarks, guideId],
        },
      };
    });
  };

  const handleSaveNote = (guideId, text) => {
    setAccountStores((prev) => {
      const store = prev[activeAccountId] || { completedTasks: {}, startedMissions: {}, bookmarks: [], notes: {}, runsCount: {} };
      return { ...prev, [activeAccountId]: { ...store, notes: { ...store.notes, [guideId]: text } } };
    });
  };

  const handleRevealTier = (tier) => {
    if (tier === 2 && activeGuide) {
      // Simulated server fetch boundary — only runs on explicit user click
      setVaultPayload(SERVER_ONLY_SPOILER_VAULT[activeGuide.id] || null);
    }
    setRevealTier(tier);
  };

  const handleShareSafeHint = async () => {
    if (!activeGuide) return;
    const hintText =
      lang === 'ar' && activeGuide.hasArabic
        ? `LastSave (${activeGuide.checkpointAr}): ${activeGuide.shortAnswerAr}${revealTier >= 1 ? ` — ${activeGuide.tier1HintAr}` : ''} [#${activeGuide.slug}]`
        : `LastSave (${activeGuide.checkpoint}): ${activeGuide.shortAnswer}${revealTier >= 1 ? ` — ${activeGuide.tier1Hint}` : ''} [#${activeGuide.slug}]`;
    try {
      await navigator.clipboard.writeText(hintText);
      showToast(lang === 'ar' ? 'تم نسخ تلميح آمن بدون حرق أو بيانات شخصية.' : 'Copied spoiler-safe hint (no private progress or Tier 2 secrets).');
    } catch {
      showToast(hintText);
    }
    setMetrics((m) => ({ ...m, safeShares: m.safeShares + 1 }));
  };

  const submitHelpful = (isYes) => {
    setMetrics((m) => ({
      ...m,
      helpfulYes: m.helpfulYes + (isYes ? 1 : 0),
      helpfulNo: m.helpfulNo + (!isYes ? 1 : 0),
    }));
    showToast(lang === 'ar' ? 'شكراً لتقييمك!' : 'Feedback recorded locally.');
  };

  const submitFlagReport = (e) => {
    e.preventDefault();
    if (!flagReason.trim() || !activeGuide) return;
    setReports((prev) => [
      { id: `rep-${Date.now()}`, guideId: activeGuide.id, guideTitle: activeGuide.title, reason: flagReason.trim(), status: 'open', at: new Date().toISOString().slice(0, 10) },
      ...prev,
    ]);
    setFlagReason('');
    setFlagModalOpen(false);
    showToast(lang === 'ar' ? 'تم إرسال البلاغ للمراجعة.' : 'Flag queued for editorial review.');
  };

  const submitMissingGameRequest = (e) => {
    e.preventDefault();
    const cleaned = reqGameName.trim();
    if (!cleaned) return;
    if (gameRequests.length >= APP_CONFIG.requestRateLimitMax) {
      showToast(`Rate limit reached (${APP_CONFIG.requestRateLimitMax} requests per local session).`);
      return;
    }
    setGameRequests((prev) => [{ id: `gr-${Date.now()}`, name: cleaned, at: new Date().toISOString().slice(0, 10) }, ...prev]);
    setReqGameName('');
    showToast('Game request added to editorial queue.');
  };

  // Switch accounts with conflict-preview import when moving from Guest with progress
  const handleSwitchAccount = (targetId) => {
    if (targetId === activeAccountId) return;
    const guestStore = accountStores.guest;
    const guestTaskIds = Object.keys(guestStore?.completedTasks || {}).filter((k) => guestStore.completedTasks[k]);
    if (activeAccountId === 'guest' && targetId !== 'guest' && guestTaskIds.length > 0) {
      const targetStore = accountStores[targetId] || { completedTasks: {} };
      const conflicts = guestTaskIds.map((tid) => ({
        taskId: tid,
        guestVal: !!guestStore.completedTasks[tid],
        acctVal: !!targetStore.completedTasks[tid],
        choice: 'guest',
      }));
      setMergePreview({ targetId, conflicts });
      return;
    }
    setActiveAccountId(targetId);
    setEditorMfaUnlocked(false);
    showToast(`Switched to ${TEST_ACCOUNTS.find((a) => a.id === targetId)?.label}`);
  };

  const confirmMergeImport = (importAccepted) => {
    if (!mergePreview) return;
    const { targetId, conflicts } = mergePreview;
    if (importAccepted) {
      setAccountStores((prev) => {
        const target = prev[targetId] || { completedTasks: {}, startedMissions: {}, bookmarks: [], notes: {}, runsCount: {} };
        const mergedTasks = { ...target.completedTasks };
        for (const row of conflicts) {
          if (row.choice === 'guest') mergedTasks[row.taskId] = row.guestVal;
        }
        return { ...prev, [targetId]: { ...target, completedTasks: mergedTasks } };
      });
      showToast('Guest progress merged into account with your choices.');
    } else {
      showToast('Switched without importing guest progress.');
    }
    setActiveAccountId(targetId);
    setMergePreview(null);
    setEditorMfaUnlocked(false);
  };

  const handleExportAccountData = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      account: { id: activeAccount.id, role: activeAccount.role, isPro: activeAccount.isPro },
      data: currentStore,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lastsave-export-${activeAccount.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Account data exported as JSON.');
  };

  const handleDeleteLocalProgress = () => {
    setAccountStores((prev) => ({
      ...prev,
      [activeAccountId]: { completedTasks: {}, startedMissions: {}, bookmarks: [], notes: {}, runsCount: {} },
    }));
    logAudit('delete_player_progress', activeAccountId);
    showToast('Local progress cleared. Billing records remain retained separately per policy.');
  };

  // --- Editor Operations (MFA-gated!) ---
  const handleUnlockMfa = (e) => {
    e.preventDefault();
    if (activeAccount.role !== 'editor') {
      showToast('Only authorized staff editors can unlock publishing.');
      return;
    }
    if (mfaInput.trim() === APP_CONFIG.editorTestMfaCode) {
      setEditorMfaUnlocked(true);
      logAudit('mfa_verified', activeAccount.email);
      showToast('Editor MFA verified for this local session.');
    } else {
      showToast('Invalid test MFA code (use 123456 in local test mode).');
    }
  };

  const createDraftGuide = (e) => {
    e.preventDefault();
    if (!draftTitle.trim() || !draftShortAnswer.trim()) return;
    const id = `draft-${Date.now()}`;
    const newGuide = {
      id,
      gameId: draftGameId,
      slug: id,
      status: 'draft',
      revision: 1,
      isDemoFixture: true,
      hasArabic: false,
      type: 'Quest / Missable',
      checkpoint: draftCheckpoint.trim() || 'New Checkpoint',
      title: draftTitle.trim(),
      shortAnswer: draftShortAnswer.trim(),
      tier1Hint: 'Editor draft — add verified Tier 1 hint before publish.',
      coverageScope: 'Draft — not visible to guests.',
      platform: 'PC / Console',
      edition: 'TBD',
      knownPatch: 'Pending verification',
      reviewedAt: new Date().toISOString().slice(0, 10),
      aliases: [draftTitle.trim().toLowerCase()],
      requirements: [],
      mistakes: [],
      alternatives: [],
      tasks: [{ id: `${id}-t1`, stage: 'BEFORE', label: 'Draft step (stable ID preserved across edits)', blocksMissableWarning: false }],
      revisionLog: [{ rev: 1, date: new Date().toISOString().slice(0, 10), note: 'Draft created', shortAnswer: draftShortAnswer.trim() }],
    };
    setGuides((prev) => [newGuide, ...prev]);
    setDraftTitle('');
    setDraftShortAnswer('');
    setDraftCheckpoint('');
    logAudit('create_draft', id);
    showToast('Draft created (hidden from public search until published).');
  };

  const setGuidePublishState = (guideId, nextStatus) => {
    setGuides((prev) =>
      prev.map((g) => (g.id === guideId ? { ...g, status: nextStatus, reviewedAt: new Date().toISOString().slice(0, 10) } : g))
    );
    logAudit(`guide_${nextStatus}`, guideId);
    showToast(`Guide ${nextStatus}. Player progress preserved via stable task IDs.`);
  };

  const rollbackGuideRevision = (guideId, revEntry) => {
    setGuides((prev) =>
      prev.map((g) =>
        g.id === guideId
          ? {
              ...g,
              revision: revEntry.rev,
              shortAnswer: revEntry.shortAnswer,
              reviewedAt: new Date().toISOString().slice(0, 10),
            }
          : g
      )
    );
    logAudit('guide_rollback', `${guideId}->r${revEntry.rev}`);
    showToast(`Rolled back to Rev ${revEntry.rev}. Task IDs and player checkmarks preserved.`);
  };

  // --- Isolated Billing Webhook Fixture Verifier (does NOT grant live Pro!) ---
  const fireWebhookFixture = (scenario) => {
    const scenarios = {
      lahza_valid: {
        id: 'evt_lahza_ok_1',
        provider: 'lahza',
        signed: true,
        amountMinor: 399,
        currency: 'USD',
        expectedAmountMinor: 399,
        status: 'success',
        type: 'charge.success',
      },
      stripe_sub_valid: {
        id: 'evt_stripe_sub_1',
        provider: 'stripe',
        signed: true,
        amountMinor: 2999,
        currency: 'USD',
        expectedAmountMinor: 2999,
        status: 'paid',
        type: 'invoice.paid',
      },
      unsigned: {
        id: `evt_bad_sig_${Date.now()}`,
        provider: 'stripe',
        signed: false,
        amountMinor: 399,
        currency: 'USD',
        expectedAmountMinor: 399,
        status: 'paid',
        type: 'invoice.paid',
      },
      wrong_amount: {
        id: `evt_bad_amt_${Date.now()}`,
        provider: 'lahza',
        signed: true,
        amountMinor: 100,
        currency: 'USD',
        expectedAmountMinor: 399,
        status: 'success',
        type: 'charge.success',
      },
      duplicate: {
        id: 'evt_lahza_ok_1',
        provider: 'lahza',
        signed: true,
        amountMinor: 399,
        currency: 'USD',
        expectedAmountMinor: 399,
        status: 'success',
        type: 'charge.success',
      },
      refund: {
        id: `evt_refund_${Date.now()}`,
        provider: 'stripe',
        signed: true,
        amountMinor: 399,
        currency: 'USD',
        expectedAmountMinor: 399,
        status: 'refunded',
        type: 'charge.refunded',
      },
    };
    const evt = scenarios[scenario];
    if (!evt) return;

    let outcome = 'ACCEPTED';
    let note = 'Entitlement window updated in isolated test ledger (real account unchanged).';
    if (!evt.signed) {
      outcome = 'REJECTED_SIGNATURE';
      note = 'HMAC / provider signature check failed — event discarded.';
    } else if (evt.amountMinor !== evt.expectedAmountMinor || evt.currency !== 'USD') {
      outcome = 'REJECTED_AMOUNT_MISMATCH';
      note = `Expected ${evt.expectedAmountMinor} USD minor units, got ${evt.amountMinor} ${evt.currency}.`;
    } else if (processedEventIds.includes(evt.id)) {
      outcome = 'IGNORED_DUPLICATE';
      note = `DB idempotency constraint caught duplicate event ID (${evt.id}).`;
    } else if (evt.type === 'charge.refunded') {
      outcome = 'REVOKED_REFUND';
      note = 'Refund processed: entitlement revoked; runs remain readable/exportable.';
      setProcessedEventIds((p) => [...p, evt.id]);
    } else {
      setProcessedEventIds((p) => [...p, evt.id]);
    }

    setWebhookEvents((prev) => [{ ...evt, outcome, note, ts: new Date().toLocaleTimeString() }, ...prev.slice(0, 9)]);
  };

  // --- Pro Planner Computation ---
  const plannerNodes = useMemo(() => {
    if (!plannerStressTest) return PLANNER_SAMPLE_NODES;
    return [
      ...PLANNER_SAMPLE_NODES,
      { id: 't-cycle-a', label: 'Cycle Test A (depends on B)', game: 'Demo', deps: ['t-cycle-b'], deadline: 5, conflictsWith: [] },
      { id: 't-cycle-b', label: 'Cycle Test B (depends on A)', game: 'Demo', deps: ['t-cycle-a'], deadline: 5, conflictsWith: [] },
      { id: 't-missing-dep', label: 'Broken Ref Test (unknown dep)', game: 'Demo', deps: ['t-nonexistent-id'], deadline: 6, conflictsWith: [] },
    ];
  }, [plannerStressTest]);

  const plannerResult = useMemo(() => {
    const sel = plannerStressTest ? [...plannerSelected, 't-opt-b', 't-cycle-a', 't-missing-dep'] : plannerSelected;
    return runRoutePlanner(sel, new Set(plannerCompleted), plannerNodes);
  }, [plannerSelected, plannerCompleted, plannerNodes, plannerStressTest]);

  const filteredGames = useMemo(
    () =>
      games.filter((g) => {
        if (filterPlatform !== 'All' && !g.platforms.includes(filterPlatform)) return false;
        if (filterGenre !== 'All' && g.genre !== filterGenre) return false;
        return true;
      }),
    [games, filterPlatform, filterGenre]
  );

  // Stage badge helper (non-color cues included)
  const stageBadgeClass = (stage) => {
    switch (stage) {
      case 'BEFORE':
        return 'bg-[#C8F135]/15 text-[#C8F135] border-[#C8F135]/40';
      case 'BEFORE_LEAVING':
        return 'bg-[#F5A524]/15 text-[#F5A524] border-[#F5A524]/40';
      case 'DURING':
        return 'bg-[#7BB6E8]/15 text-[#A9D1F5] border-[#7BB6E8]/40';
      default:
        return 'bg-[#2A333A] text-[#D7D4CC] border-[#3E4952]';
    }
  };

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="min-h-screen bg-[#0E1113] text-[#F4F1EA] font-sans antialiased selection:bg-[#C8F135] selection:text-[#111408]"
    >
      <style>{`
        .font-display {
          font-family: 'Barlow Condensed', 'Oswald', 'Arial Narrow', 'Tajawal', 'Noto Sans Arabic', system-ui, sans-serif;
          letter-spacing: 0.015em;
        }
        :focus-visible {
          outline: 2px solid #C8F135;
          outline-offset: 2px;
        }
        @media (prefers-reduced-motion: reduce) {
          *, *::before, *::after {
            animation-duration: 0.01ms !important;
            transition-duration: 0.01ms !important;
            scroll-behavior: auto !important;
          }
        }
      `}</style>

      {/* Skip Link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-[#C8F135] focus:px-4 focus:py-2 focus:text-[#111408] focus:font-semibold"
      >
        Skip to main content
      </a>

      {/* Offline Banner */}
      {isOffline && (
        <div role="status" className="bg-[#F5A524] text-[#171206] text-sm font-medium px-4 py-2 text-center">
          {t.offlineBanner}
        </div>
      )}

      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-[#2A333A] bg-[#0E1113]/95 backdrop-blur">
        <div className="mx-auto max-w-6xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setView('check')}
            className="flex items-center gap-2.5 text-left group"
          >
            <span className="inline-flex h-9 w-8 items-center justify-center rounded-sm bg-[#C8F135] text-[#111408]">
              <Icon name="bookmark" className="w-5 h-5" />
            </span>
            <div>
              <div className="font-display text-2xl font-bold leading-none text-[#F4F1EA]">
                {APP_CONFIG.brandName}
              </div>
              <div className="text-[11px] text-[#B7B3AA]">{t.tagline}</div>
            </div>
          </button>

          {/* Primary Nav */}
          <nav aria-label="Main navigation" className="flex flex-wrap items-center gap-1">
            {[
              ['check', t.nav.check],
              ['catalog', t.nav.catalog],
              ['planner', t.nav.planner],
              ['pricing', t.nav.pricing],
              ['editor', t.nav.editor],
              ['account', t.nav.account],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setView(id)}
                className={`rounded px-3 py-1.5 text-sm font-medium transition-colors ${
                  view === id
                    ? 'bg-[#C8F135] text-[#111408]'
                    : 'text-[#D7D4CC] hover:bg-[#1E252A] hover:text-[#F4F1EA]'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* Controls: Lang + Active Role */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLang(lang === 'en' ? 'ar' : 'en')}
              className="inline-flex items-center gap-1.5 rounded border border-[#2A333A] bg-[#161B1F] px-2.5 py-1.5 text-xs font-medium text-[#F4F1EA] hover:border-[#C8F135]"
              aria-label="Toggle language"
            >
              <Icon name="globe" className="w-3.5 h-3.5" />
              {lang === 'en' ? 'العربية' : 'EN'}
            </button>
            <button
              type="button"
              onClick={() => setView('account')}
              className="rounded border border-[#2A333A] bg-[#161B1F] px-2.5 py-1.5 text-xs text-[#D7D4CC] hover:border-[#C8F135]"
            >
              {activeAccount.role.toUpperCase()}
              {activeAccount.isPro ? ' · PRO' : ''}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="main-content" className="mx-auto max-w-6xl px-4 py-6 pb-28 lg:pb-12">
        {/* ================================================================= */}
        {/* VIEW 1: BEFORE YOU CONTINUE (Home + First Acceptance Flow)        */}
        {/* ================================================================= */}
        {view === 'check' && (
          <div className="space-y-8">
            {/* Search Hero */}
            <section className="rounded-lg border border-[#2A333A] bg-[#161B1F] p-5 sm:p-6">
              <div className="max-w-3xl">
                <span className="inline-flex items-center gap-1.5 rounded-sm border border-[#2A333A] bg-[#0E1113] px-2.5 py-0.5 text-[11px] font-medium text-[#C8F135]">
                  <Icon name="shield" className="w-3.5 h-3.5" />
                  {t.spoilerSafeBadge} · LOCAL TEST MODE
                </span>
                <h1 className="font-display mt-3 text-3xl sm:text-4xl font-bold text-[#F4F1EA]">
                  {t.heroQuestion}
                </h1>
                <p className="mt-1.5 text-sm sm:text-base text-[#B7B3AA]">{t.heroSub}</p>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    runSearch();
                  }}
                  className="mt-4 flex flex-col sm:flex-row gap-2"
                >
                  <div className="relative flex-1">
                    <Icon
                      name="search"
                      className={`w-4 h-4 text-[#B7B3AA] absolute top-1/2 -translate-y-1/2 ${isRtl ? 'right-3' : 'left-3'}`}
                    />
                    <input
                      type="search"
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      placeholder={t.searchPlaceholder}
                      aria-label={t.heroQuestion}
                      className={`w-full rounded border border-[#2A333A] bg-[#0E1113] py-3 text-sm text-[#F4F1EA] placeholder-[#7B838A] focus:border-[#C8F135] ${
                        isRtl ? 'pr-9 pl-3' : 'pl-9 pr-3'
                      }`}
                    />
                    {suggestions.length > 0 && (
                      <ul
                        role="listbox"
                        className="absolute left-0 right-0 top-full z-20 mt-1 rounded border border-[#2A333A] bg-[#161B1F] shadow-xl divide-y divide-[#2A333A]"
                      >
                        {suggestions.map(({ guide, game }) => (
                          <li key={guide.id}>
                            <button
                              type="button"
                              onClick={() => {
                                setSearchInput(guide.title);
                                setActiveGuideId(guide.id);
                                setSearchStatus('ready');
                              }}
                              className="w-full px-3 py-2.5 text-start text-sm hover:bg-[#1E252A] flex items-center justify-between gap-2"
                            >
                              <span>
                                <strong className="text-[#F4F1EA]">
                                  {lang === 'ar' && guide.hasArabic ? guide.checkpointAr : guide.checkpoint}
                                </strong>{' '}
                                <span className="text-[#B7B3AA]">— {lang === 'ar' ? game?.titleAr : game?.title}</span>
                              </span>
                              <span className="text-[10px] uppercase tracking-wide text-[#B7B3AA]">
                                {guide.isDemoFixture ? 'DEMO' : 'REVIEWED'}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <button
                    type="submit"
                    className="rounded bg-[#C8F135] px-5 py-3 text-sm font-bold text-[#111408] hover:bg-[#D5F858] transition-colors shrink-0"
                  >
                    {t.searchBtn}
                  </button>
                </form>

                {/* Quick Example Chips */}
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-[#B7B3AA]">{t.quickExamples}</span>
                  {[
                    'rdr2 magicians missable',
                    'elden ring leyndell demo',
                    'rok kvk1 prep checklist',
                    'شو لازم أعمل قبل ما أبدأ المهمة؟',
                  ].map((example) => (
                    <button
                      key={example}
                      type="button"
                      onClick={() => runSearch(example)}
                      className="rounded border border-[#2A333A] bg-[#0E1113] px-2.5 py-1 text-[#D7D4CC] hover:border-[#C8F135] hover:text-[#F4F1EA]"
                    >
                      {example}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Missing Context Prompt (for generic Arabic/English query) */}
            {searchStatus === 'needsContext' && (
              <section className="rounded-lg border border-[#F5A524]/60 bg-[#161B1F] p-5">
                <h2 className="font-display text-2xl font-bold text-[#F5A524]">{t.missingPromptTitle}</h2>
                <p className="mt-1 text-sm text-[#D7D4CC]">{t.missingPromptBody}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {publishedGuides.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => {
                        setActiveGuideId(g.id);
                        setSearchStatus('ready');
                      }}
                      className="rounded border border-[#2A333A] bg-[#0E1113] px-3 py-2 text-sm hover:border-[#C8F135]"
                    >
                      {lang === 'ar' && g.hasArabic ? g.checkpointAr : g.checkpoint}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Unverified Fallback */}
            {searchStatus === 'unverified' && (
              <section className="rounded-lg border border-[#F5A524] bg-[#161B1F] p-5">
                <div className="flex items-start gap-3">
                  <Icon name="alert" className="w-5 h-5 text-[#F5A524] shrink-0 mt-0.5" />
                  <div>
                    <h2 className="font-display text-2xl font-bold text-[#F5A524]">{t.unverifiedTitle}</h2>
                    <p className="mt-1 text-sm text-[#D7D4CC]">{t.unverifiedBody}</p>
                    <button
                      type="button"
                      onClick={() => setView('catalog')}
                      className="mt-3 rounded bg-[#1E252A] border border-[#2A333A] px-3 py-1.5 text-xs font-medium text-[#F4F1EA] hover:border-[#C8F135]"
                    >
                      {t.nav.catalog} →
                    </button>
                  </div>
                </div>
              </section>
            )}

            {/* Active Guide Split Layout (Desktop: Guide + Progress Sidebar) */}
            {searchStatus === 'ready' && activeGuide && guideStatus && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Main Verdict & Spoiler Reveal Panel */}
                <article className="lg:col-span-8 space-y-5">
                  <div className="rounded-lg border border-[#2A333A] bg-[#161B1F] p-5 sm:p-6">
                    {/* Metadata strip */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#B7B3AA]">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[#F4F1EA]">
                          {lang === 'ar' ? activeGame?.titleAr : activeGame?.title}
                        </span>
                        <span>·</span>
                        <span>{lang === 'ar' && activeGuide.hasArabic ? activeGuide.checkpointAr : activeGuide.checkpoint}</span>
                        <span>·</span>
                        <span>Rev {activeGuide.revision}</span>
                        <span>·</span>
                        <span>Reviewed {activeGuide.reviewedAt}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleBookmark(activeGuide.id)}
                        className={`rounded border px-2 py-0.5 text-xs ${
                          currentStore.bookmarks.includes(activeGuide.id)
                            ? 'border-[#C8F135] bg-[#C8F135]/15 text-[#C8F135]'
                            : 'border-[#2A333A] text-[#D7D4CC] hover:border-[#C8F135]'
                        }`}
                      >
                        {currentStore.bookmarks.includes(activeGuide.id) ? '★ Bookmarked' : '☆ Bookmark'}
                      </button>
                    </div>

                    {/* Warning / Language Badges */}
                    <div className="mt-3 flex flex-wrap gap-2">
                      {activeGuide.isDemoFixture && (
                        <span className="inline-flex items-center gap-1 rounded-sm border border-[#F5A524]/50 bg-[#F5A524]/15 px-2 py-0.5 text-[11px] font-semibold text-[#F5A524]">
                          <Icon name="alert" className="w-3 h-3" />
                          {t.localDemoBadge}
                        </span>
                      )}
                      {lang === 'ar' && !activeGuide.hasArabic && (
                        <span className="rounded-sm border border-[#2A333A] bg-[#0E1113] px-2 py-0.5 text-[11px] text-[#B7B3AA]">
                          {t.englishOnly}
                        </span>
                      )}
                      <span className="rounded-sm border border-[#2A333A] bg-[#0E1113] px-2 py-0.5 text-[11px] text-[#D7D4CC]">
                        {activeGuide.platform}
                      </span>
                    </div>

                    <h2 className="font-display mt-3 text-3xl font-bold text-[#F4F1EA]">
                      {lang === 'ar' && activeGuide.hasArabic ? activeGuide.titleAr : activeGuide.title}
                    </h2>

                    {/* Dynamic Verdict Banner */}
                    <div
                      role="status"
                      className={`mt-4 rounded border p-4 ${
                        guideStatus.allMissablesDone
                          ? 'border-[#C8F135]/50 bg-[#C8F135]/10'
                          : 'border-[#F5A524]/60 bg-[#F5A524]/10'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <Icon
                          name={guideStatus.allMissablesDone ? 'check' : 'alert'}
                          className={`w-5 h-5 shrink-0 mt-0.5 ${
                            guideStatus.allMissablesDone ? 'text-[#C8F135]' : 'text-[#F5A524]'
                          }`}
                        />
                        <div className="space-y-1">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-[#F4F1EA]">
                            {t.verdictLabel}:{' '}
                            {guideStatus.allMissablesDone
                              ? lang === 'ar'
                                ? 'تم تأمين العنصر الاختياري المتحقق منه'
                                : 'Verified optional pickup secured'
                              : lang === 'ar'
                              ? 'تحقق قبل مغادرة المهمة'
                              : 'Watch for optional pickup'}
                          </div>
                          <p className="text-base font-medium text-[#F4F1EA]">
                            {guideStatus.allMissablesDone
                              ? lang === 'ar'
                                ? 'ممتاز — قمت بتحديد العنصر الاختياري كمُلتقط. يمكنك متابعة القصة.'
                                : 'Warning cleared for this pickup — you marked it collected.'
                              : lang === 'ar' && activeGuide.hasArabic
                              ? activeGuide.shortAnswerAr
                              : activeGuide.shortAnswer}
                          </p>
                          {guideStatus.isStarted && (
                            <p className="text-xs text-[#C8F135] pt-1">
                              ● {t.missionStartedLabel}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Scope of verified coverage */}
                    <p className="mt-3 text-xs text-[#B7B3AA]">
                      <strong className="text-[#D7D4CC]">{t.scopeLabel}:</strong>{' '}
                      {lang === 'ar' && activeGuide.hasArabic ? activeGuide.coverageScopeAr : activeGuide.coverageScope}
                    </p>

                    {/* Action Controls */}
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleMissionStarted(activeGuide.id)}
                        className={`rounded border px-3 py-2 text-xs font-semibold transition-colors ${
                          guideStatus.isStarted
                            ? 'border-[#C8F135] bg-[#C8F135]/15 text-[#C8F135]'
                            : 'border-[#2A333A] bg-[#0E1113] text-[#F4F1EA] hover:border-[#C8F135]'
                        }`}
                      >
                        {guideStatus.isStarted ? '✓ ' : ''}
                        {t.markStarted}
                      </button>

                      {revealTier === 0 && (
                        <button
                          type="button"
                          onClick={() => handleRevealTier(1)}
                          className="inline-flex items-center gap-1.5 rounded bg-[#C8F135] px-3.5 py-2 text-xs font-bold text-[#111408] hover:bg-[#D5F858]"
                        >
                          <Icon name="eye" className="w-3.5 h-3.5" />
                          {t.revealTier1}
                        </button>
                      )}
                      {revealTier === 1 && (
                        <button
                          type="button"
                          onClick={() => handleRevealTier(2)}
                          className="inline-flex items-center gap-1.5 rounded bg-[#F5A524] px-3.5 py-2 text-xs font-bold text-[#171206] hover:brightness-105"
                        >
                          <Icon name="eye" className="w-3.5 h-3.5" />
                          {t.revealTier2}
                        </button>
                      )}
                      {revealTier > 0 && (
                        <button
                          type="button"
                          onClick={() => handleRevealTier(0)}
                          className="inline-flex items-center gap-1.5 rounded border border-[#2A333A] bg-[#0E1113] px-3 py-2 text-xs text-[#D7D4CC] hover:border-[#C8F135]"
                        >
                          <Icon name="eyeOff" className="w-3.5 h-3.5" />
                          {t.hideSpoilers}
                        </button>
                      )}
                    </div>

                    {/* Tier 1 Reveal Panel (Hint only) */}
                    {revealTier >= 1 && (
                      <div className="mt-4 rounded border border-[#2A333A] bg-[#0E1113] p-4">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[#C8F135]">
                          Tier 1 · Safe Hint (no item name)
                        </div>
                        <p className="mt-1 text-sm text-[#F4F1EA]">
                          {lang === 'ar' && activeGuide.hasArabic ? activeGuide.tier1HintAr : activeGuide.tier1Hint}
                        </p>
                      </div>
                    )}

                    {/* Tier 2 Reveal Panel (Vault decoded on demand + spoiler source URLs) */}
                    {revealTier === 2 && vaultPayload && (
                      <div className="mt-3 rounded border border-[#F5A524]/60 bg-[#0E1113] p-4 space-y-2.5">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[#F5A524]">
                          Tier 2 · Detailed Answer & Sources (Loaded on request)
                        </div>
                        <div className="text-lg font-bold text-[#F4F1EA]">
                          {lang === 'ar' && vaultPayload.itemNameAr ? vaultPayload.itemNameAr : vaultPayload.itemName}
                        </div>
                        <p className="text-sm text-[#D7D4CC]">
                          {lang === 'ar' && vaultPayload.locationSummaryAr
                            ? vaultPayload.locationSummaryAr
                            : vaultPayload.locationSummary}
                        </p>
                        <p className="text-xs text-[#B7B3AA]">
                          <strong className="text-[#F4F1EA]">Consequence:</strong>{' '}
                          {lang === 'ar' && vaultPayload.consequencesAr
                            ? vaultPayload.consequencesAr
                            : vaultPayload.consequences}
                        </p>
                        {vaultPayload.sources?.length > 0 && (
                          <div className="pt-2 border-t border-[#2A333A]">
                            <div className="text-[11px] font-semibold text-[#B7B3AA] mb-1">
                              Reference sources (kept hidden until Tier 2 reveal):
                            </div>
                            <ul className="space-y-1">
                              {vaultPayload.sources.map((src) => (
                                <li key={src.url}>
                                  <a
                                    href={src.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-xs text-[#C8F135] underline hover:text-[#D5F858] break-all"
                                  >
                                    {src.label}
                                  </a>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Thin Route-Line Checklist */}
                    <div className="mt-6">
                      <h3 className="font-display text-xl font-bold text-[#F4F1EA] mb-3">
                        {lang === 'ar' ? 'خطوات القائمة' : 'Checkpoint Checklist'}
                      </h3>
                      <ol className={`relative space-y-3 ${isRtl ? 'pr-6 border-r border-[#2A333A]' : 'pl-6 border-l border-[#2A333A]'}`}>
                        {activeGuide.tasks.map((task) => {
                          const checked = !!currentStore.completedTasks[task.id];
                          return (
                            <li key={task.id} className="relative">
                              <span
                                aria-hidden="true"
                                className={`absolute top-3 h-3 w-3 rounded-full border-2 ${
                                  isRtl ? '-right-[30px]' : '-left-[30px]'
                                } ${
                                  checked
                                    ? 'bg-[#C8F135] border-[#C8F135]'
                                    : task.blocksMissableWarning
                                    ? 'bg-[#0E1113] border-[#F5A524]'
                                    : 'bg-[#0E1113] border-[#5D6973]'
                                }`}
                              />
                              <label className="flex items-start justify-between gap-3 rounded border border-[#2A333A] bg-[#0E1113] p-3 cursor-pointer hover:border-[#3E4952]">
                                <div className="flex items-start gap-3">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleTask(task.id)}
                                    className="mt-1 h-4 w-4 accent-[#C8F135] cursor-pointer"
                                  />
                                  <div>
                                    <span
                                      className={`inline-block rounded-sm border px-1.5 py-0.5 text-[10px] font-bold tracking-wide mb-1 ${stageBadgeClass(
                                        task.stage
                                      )}`}
                                    >
                                      {t.stageLabels[task.stage] || task.stage}
                                    </span>
                                    <div className={`text-sm ${checked ? 'line-through text-[#8D9398]' : 'text-[#F4F1EA]'}`}>
                                      {lang === 'ar' && task.labelAr ? task.labelAr : task.label}
                                    </div>
                                  </div>
                                </div>
                                {checked && (
                                  <span className="text-[11px] font-semibold text-[#C8F135] shrink-0">{t.done}</span>
                                )}
                              </label>
                            </li>
                          );
                        })}
                      </ol>

                      {undoAction && (
                        <div
                          role="status"
                          className="mt-3 flex items-center justify-between gap-2 rounded border border-[#2A333A] bg-[#1E252A] px-3 py-2 text-xs"
                        >
                          <span className="text-[#F4F1EA] truncate">
                            Updated: {undoAction.label}
                          </span>
                          <button
                            type="button"
                            onClick={performUndo}
                            className="inline-flex items-center gap-1 rounded bg-[#C8F135] px-2.5 py-1 font-bold text-[#111408] shrink-0"
                          >
                            <Icon name="undo" className="w-3.5 h-3.5" />
                            {t.undo}
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Utility bar: Feedback, Share safe hint, Flag */}
                    <div className="mt-6 pt-4 border-t border-[#2A333A] flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-xs text-[#B7B3AA]">
                        <span>{t.didHelp}</span>
                        <button
                          type="button"
                          onClick={() => submitHelpful(true)}
                          className="rounded border border-[#2A333A] p-1.5 hover:border-[#C8F135] hover:text-[#C8F135]"
                          aria-label="Helpful yes"
                        >
                          <Icon name="thumbUp" className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => submitHelpful(false)}
                          className="rounded border border-[#2A333A] p-1.5 hover:border-[#F5A524] hover:text-[#F5A524]"
                          aria-label="Helpful no"
                        >
                          <Icon name="thumbDown" className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleShareSafeHint}
                          className="inline-flex items-center gap-1.5 rounded border border-[#2A333A] bg-[#0E1113] px-3 py-1.5 text-xs text-[#F4F1EA] hover:border-[#C8F135]"
                        >
                          <Icon name="share" className="w-3.5 h-3.5" />
                          {t.shareSafeHint}
                        </button>
                        <button
                          type="button"
                          onClick={() => setFlagModalOpen(true)}
                          className="inline-flex items-center gap-1.5 rounded border border-[#2A333A] bg-[#0E1113] px-3 py-1.5 text-xs text-[#D7D4CC] hover:border-[#F5A524]"
                        >
                          <Icon name="flag" className="w-3.5 h-3.5" />
                          {t.flagOutdated}
                        </button>
                      </div>
                    </div>
                  </div>
                </article>

                {/* Desktop Progress Sidebar */}
                <aside className="lg:col-span-4 space-y-4">
                  {/* Continue Your Run */}
                  <section className="rounded-lg border border-[#2A333A] bg-[#161B1F] p-4">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#C8F135]">
                      {t.continueRun}
                    </div>
                    <div className="mt-1 font-display text-xl font-bold text-[#F4F1EA]">
                      {lang === 'ar' && activeGuide.hasArabic ? activeGuide.checkpointAr : activeGuide.checkpoint}
                    </div>
                    <div className="mt-3 h-2 w-full rounded-full bg-[#0E1113] overflow-hidden border border-[#2A333A]">
                      <div
                        className="h-full bg-[#C8F135] transition-all"
                        style={{
                          width: `${guideStatus.totalTasks ? Math.round((guideStatus.doneCount / guideStatus.totalTasks) * 100) : 0}%`,
                        }}
                      />
                    </div>
                    <div className="mt-1.5 text-xs text-[#B7B3AA]">
                      {guideStatus.doneCount} / {guideStatus.totalTasks} steps checked ({activeAccount.label})
                    </div>
                    {guideStatus.nextUnfinished && (
                      <div className="mt-3 rounded border border-[#2A333A] bg-[#0E1113] p-2.5 text-xs">
                        <span className="font-semibold text-[#C8F135]">{t.nextStep}:</span>{' '}
                        <span className="text-[#F4F1EA]">
                          {lang === 'ar' && guideStatus.nextUnfinished.labelAr
                            ? guideStatus.nextUnfinished.labelAr
                            : guideStatus.nextUnfinished.label}
                        </span>
                      </div>
                    )}
                  </section>

                  {/* Private Notes (Scoped per account) */}
                  <section className="rounded-lg border border-[#2A333A] bg-[#161B1F] p-4">
                    <label htmlFor="private-note" className="text-xs font-bold uppercase tracking-wider text-[#D7D4CC]">
                      Private Run Note ({activeAccount.id})
                    </label>
                    <textarea
                      id="private-note"
                      rows={3}
                      value={currentStore.notes[activeGuide.id] || ''}
                      onChange={(e) => handleSaveNote(activeGuide.id, e.target.value)}
                      placeholder="Saved locally per account; never included in safe shares."
                      className="mt-2 w-full rounded border border-[#2A333A] bg-[#0E1113] p-2 text-xs text-[#F4F1EA] placeholder-[#7B838A]"
                    />
                  </section>

                  {/* Recently Reviewed Guides (Real review dates) */}
                  <section className="rounded-lg border border-[#2A333A] bg-[#161B1F] p-4">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#D7D4CC] mb-2">
                      {t.recentGuides}
                    </h3>
                    <ul className="space-y-2">
                      {recentGuides.map((g) => (
                        <li key={g.id}>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveGuideId(g.id);
                              setSearchStatus('ready');
                            }}
                            className="w-full text-start rounded border border-[#2A333A] bg-[#0E1113] px-3 py-2 text-xs hover:border-[#C8F135]"
                          >
                            <div className="font-semibold text-[#F4F1EA]">
                              {lang === 'ar' && g.hasArabic ? g.checkpointAr : g.checkpoint}
                            </div>
                            <div className="text-[11px] text-[#B7B3AA] flex justify-between mt-0.5">
                              <span>{g.reviewedAt}</span>
                              <span>{g.isDemoFixture ? 'Demo' : 'Reviewed'}</span>
                            </div>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                </aside>
              </div>
            )}
          </div>
        )}

        {/* ================================================================= */}
        {/* VIEW 2: GAMES & GUIDES CATALOG                                    */}
        {/* ================================================================= */}
        {view === 'catalog' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="font-display text-3xl font-bold">{t.nav.catalog}</h1>
                <p className="text-sm text-[#B7B3AA]">
                  Supports chapters, regions/dungeons, and strategy tech-tier/event schedules in one schema.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <select
                  aria-label="Filter by platform"
                  value={filterPlatform}
                  onChange={(e) => setFilterPlatform(e.target.value)}
                  className="rounded border border-[#2A333A] bg-[#161B1F] px-3 py-2 text-[#F4F1EA]"
                >
                  <option value="All">All Platforms</option>
                  <option value="PC">PC</option>
                  <option value="Console">Console</option>
                  <option value="Mobile">Mobile</option>
                </select>
                <select
                  aria-label="Filter by genre"
                  value={filterGenre}
                  onChange={(e) => setFilterGenre(e.target.value)}
                  className="rounded border border-[#2A333A] bg-[#161B1F] px-3 py-2 text-[#F4F1EA]"
                >
                  <option value="All">All Genres</option>
                  <option value="Open World">Open World</option>
                  <option value="Action RPG">Action RPG</option>
                  <option value="Strategy">Strategy</option>
                </select>
                <select
                  aria-label="Filter by guide type"
                  value={filterType}
                  onChange={(e) => setFilterType(e.target.value)}
                  className="rounded border border-[#2A333A] bg-[#161B1F] px-3 py-2 text-[#F4F1EA]"
                >
                  <option value="All">All Help Types</option>
                  <option value="Quest / Missable">Quest / Missable</option>
                  <option value="Boss">Boss</option>
                  <option value="Collectible">Collectible</option>
                  <option value="PC Settings">PC Settings</option>
                </select>
              </div>
            </div>

            {filteredGames.length === 0 ? (
              <div className="rounded-lg border border-[#2A333A] bg-[#161B1F] p-8 text-center text-sm text-[#B7B3AA]">
                No games match those filters. Clear a filter or request a missing game below.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {filteredGames.map((gm) => {
                  const gameGuides = publishedGuides.filter(
                    (g) => g.gameId === gm.id && (filterType === 'All' || g.type === filterType)
                  );
                  return (
                    <section key={gm.id} className="rounded-lg border border-[#2A333A] bg-[#161B1F] p-5 flex flex-col">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-[#C8F135]">
                        {gm.progressionSystem}
                      </div>
                      <h2 className="font-display text-2xl font-bold mt-1">
                        {lang === 'ar' ? gm.titleAr : gm.title}
                      </h2>
                      <div className="mt-1 text-xs text-[#B7B3AA]">
                        {gm.platforms.join(' · ')} · {gm.genre}
                      </div>
                      <p className="mt-2 text-xs text-[#D7D4CC]">{gm.coverageNote}</p>

                      <div className="mt-4 space-y-2 flex-1">
                        {gameGuides.length === 0 ? (
                          <div className="rounded border border-dashed border-[#2A333A] p-3 text-xs text-[#B7B3AA]">
                            No guides match this help type filter.
                          </div>
                        ) : (
                          gameGuides.map((g) => (
                            <button
                              key={g.id}
                              type="button"
                              onClick={() => {
                                setActiveGuideId(g.id);
                                setSearchStatus('ready');
                                setView('check');
                              }}
                              className="w-full text-start rounded border border-[#2A333A] bg-[#0E1113] p-2.5 text-xs hover:border-[#C8F135]"
                            >
                              <div className="font-semibold text-[#F4F1EA]">
                                {lang === 'ar' && g.hasArabic ? g.checkpointAr : g.checkpoint}
                              </div>
                              <div className="text-[10px] text-[#B7B3AA] flex justify-between mt-1">
                                <span>{g.type}</span>
                                <span>{g.isDemoFixture ? 'DEMO' : 'REVIEWED'}</span>
                              </div>
                            </button>
                          ))
                        )}
                      </div>
                    </section>
                  );
                })}
              </div>
            )}

            {/* Rate-Limited Missing Game Request Form */}
            <section className="rounded-lg border border-[#2A333A] bg-[#161B1F] p-5">
              <h2 className="font-display text-xl font-bold">Request a missing game</h2>
              <p className="text-xs text-[#B7B3AA] mt-0.5">
                Rate-limited locally to {APP_CONFIG.requestRateLimitMax} requests per session ({gameRequests.length}/{APP_CONFIG.requestRateLimitMax} used).
              </p>
              <form onSubmit={submitMissingGameRequest} className="mt-3 flex flex-col sm:flex-row gap-2 max-w-lg">
                <input
                  type="text"
                  value={reqGameName}
                  onChange={(e) => setReqGameName(e.target.value)}
                  placeholder="Game title & platform..."
                  className="flex-1 rounded border border-[#2A333A] bg-[#0E1113] px-3 py-2 text-sm text-[#F4F1EA]"
                />
                <button
                  type="submit"
                  className="rounded bg-[#C8F135] px-4 py-2 text-xs font-bold text-[#111408]"
                >
                  Submit Request
                </button>
              </form>
              {gameRequests.length > 0 && (
                <div className="mt-3 text-xs text-[#D7D4CC]">
                  Queued: {gameRequests.map((r) => r.name).join(', ')}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ================================================================= */}
        {/* VIEW 3: PRO ROUTE PLANNER & BUILD COMPARISON                      */}
        {/* ================================================================= */}
        {view === 'planner' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <span className="inline-block rounded-sm bg-[#C8F135]/15 border border-[#C8F135]/40 px-2 py-0.5 text-[10px] font-bold text-[#C8F135]">
                  INTERACTIVE PUBLIC SAMPLE
                </span>
                <h1 className="font-display text-3xl font-bold mt-1">
                  Personal Route Planner & Build Compare
                </h1>
                <p className="text-sm text-[#B7B3AA]">
                  All guides & warnings stay free. Saving multiple runs/custom routes requires Pro ({activeAccount.isPro ? 'Unlocked on this account' : 'Free tier preview'}).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPlannerStressTest((v) => !v)}
                className={`rounded border px-3 py-2 text-xs font-bold ${
                  plannerStressTest
                    ? 'border-[#F5A524] bg-[#F5A524] text-[#171206]'
                    : 'border-[#2A333A] bg-[#161B1F] text-[#F4F1EA] hover:border-[#F5A524]'
                }`}
              >
                {plannerStressTest ? 'Stop Cycle & Conflict Demo' : 'Test Cycle & Conflict Demo'}
              </button>
            </div>

            {plannerResult.warnings.length > 0 && (
              <div role="alert" className="rounded-lg border border-[#F26D6D]/70 bg-[#F26D6D]/10 p-4 space-y-1">
                {plannerResult.warnings.map((w) => (
                  <div key={w} className="text-xs font-semibold text-[#FCA5A5]">
                    ⚠ {w}
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Goal & Completed Selection */}
              <section className="rounded-lg border border-[#2A333A] bg-[#161B1F] p-5 space-y-3">
                <h2 className="font-display text-xl font-bold">1. Pick Goals & Completed Steps</h2>
                {plannerNodes.map((n) => (
                  <div key={n.id} className="rounded border border-[#2A333A] bg-[#0E1113] p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-semibold text-[#F4F1EA]">{n.label}</div>
                      <div className="text-[#B7B3AA]">
                        Deadline #{n.deadline} · Deps: {n.deps.length ? n.deps.join(', ') : 'none'}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <label className="inline-flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          className="accent-[#C8F135]"
                          checked={plannerSelected.includes(n.id)}
                          onChange={() =>
                            setPlannerSelected((prev) =>
                              prev.includes(n.id) ? prev.filter((x) => x !== n.id) : [...prev, n.id]
                            )
                          }
                        />
                        Goal
                      </label>
                      <label className="inline-flex items-center gap-1 cursor-pointer text-[#B7B3AA]">
                        <input
                          type="checkbox"
                          className="accent-[#F5A524]"
                          checked={plannerCompleted.includes(n.id)}
                          onChange={() =>
                            setPlannerCompleted((prev) =>
                              prev.includes(n.id) ? prev.filter((x) => x !== n.id) : [...prev, n.id]
                            )
                          }
                        />
                        Done
                      </label>
                    </div>
                  </div>
                ))}
              </section>

              {/* Computed Topological Order */}
              <section className="rounded-lg border border-[#2A333A] bg-[#161B1F] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-xl font-bold">2. Computed Route Order</h2>
                  <button
                    type="button"
                    onClick={() =>
                      activeAccount.isPro
                        ? showToast('Route saved to your Pro profile (local demo).')
                        : showToast('Saving custom multi-run routes requires Pro.')
                    }
                    className="rounded bg-[#C8F135] px-3 py-1.5 text-xs font-bold text-[#111408]"
                  >
                    {activeAccount.isPro ? 'Save Route' : 'Pro Required to Save'}
                  </button>
                </div>
                {plannerResult.ordered.length === 0 ? (
                  <p className="text-sm text-[#B7B3AA]">No unfinished goals remaining.</p>
                ) : (
                  <ol className="space-y-2">
                    {plannerResult.ordered.map((node, idx) => (
                      <li key={node.id} className="rounded border border-[#2A333A] bg-[#0E1113] p-3 text-xs flex items-center gap-3">
                        <span className="h-6 w-6 rounded-full bg-[#C8F135] text-[#111408] font-bold flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <div>
                          <div className="font-semibold text-[#F4F1EA]">{node.label}</div>
                          <div className="text-[#B7B3AA]">Shared prerequisites merged · Deadline #{node.deadline}</div>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            </div>

            {/* Side-by-Side Build Comparison */}
            <section className="rounded-lg border border-[#2A333A] bg-[#161B1F] p-5 overflow-x-auto">
              <h2 className="font-display text-xl font-bold mb-3">Side-by-Side Build Comparison (Same Patch)</h2>
              <table className="w-full text-left text-xs border-collapse min-w-[520px]">
                <thead>
                  <tr className="border-b border-[#2A333A] text-[#B7B3AA]">
                    <th className="py-2 pr-4">Field</th>
                    {BUILD_COMPARE_SAMPLE.map((b) => (
                      <th key={b.id} className="py-2 pr-4 text-[#F4F1EA] font-bold">{b.name}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2A333A]">
                  {['patch', 'reqs', 'cost', 'tradeoff', 'roles'].map((field) => (
                    <tr key={field}>
                      <td className="py-2.5 pr-4 uppercase text-[#B7B3AA]">{field}</td>
                      {BUILD_COMPARE_SAMPLE.map((b) => (
                        <td key={b.id} className="py-2.5 pr-4 text-[#D7D4CC]">{b[field]}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>
        )}

        {/* ================================================================= */}
        {/* VIEW 4: PRICING & BILLING WEBHOOK VERIFIER                        */}
        {/* ================================================================= */}
        {view === 'pricing' && (
          <div className="space-y-6">
            <div>
              <h1 className="font-display text-3xl font-bold">Pricing & Billing Architecture</h1>
              <p className="text-sm text-[#B7B3AA]">
                No client-side “become Pro” switch exists. Live checkouts stay disabled until server merchant credentials are configured.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <section className="rounded-lg border border-[#2A333A] bg-[#161B1F] p-6">
                <h2 className="font-display text-2xl font-bold">Free Forever</h2>
                <div className="mt-1 text-3xl font-bold text-[#F4F1EA]">$0</div>
                <ul className="mt-4 space-y-2 text-sm text-[#D7D4CC]">
                  <li>✓ All guides, spoiler controls & missable warnings</li>
                  <li>✓ Sync 1 active playthrough run per game</li>
                  <li>✓ Local guest progress & JSON data export</li>
                </ul>
              </section>

              <section className="rounded-lg border border-[#C8F135]/60 bg-[#161B1F] p-6">
                <h2 className="font-display text-2xl font-bold text-[#C8F135]">Pro (Test Prices)</h2>
                <div className="mt-1 text-3xl font-bold text-[#F4F1EA]">
                  {APP_CONFIG.pricing.displayMonthly}{' '}
                  <span className="text-sm font-normal text-[#B7B3AA]">/ 30 days prepaid</span>
                </div>
                <div className="text-xs text-[#B7B3AA]">
                  or {APP_CONFIG.pricing.displayYearly} / 365 days prepaid (no auto-renewal unless eligible subscription merchant enabled).
                </div>
                <ul className="mt-4 space-y-2 text-sm text-[#D7D4CC]">
                  <li>✓ Unlimited independent playthrough runs</li>
                  <li>✓ Saved topological route plans & conflict warnings</li>
                  <li>✓ Downgrade keeps all runs readable & exportable</li>
                </ul>
                <div className="mt-4 rounded border border-[#F5A524]/50 bg-[#F5A524]/10 p-3 text-xs text-[#F5A524]">
                  Checkout disabled: Lahza ({APP_CONFIG.providers.lahzaConfigured ? 'ON' : 'not configured'}) and Stripe ({APP_CONFIG.providers.stripeConfigured ? 'ON' : 'not configured'}). Use Account switcher → Seeded Pro Reviewer for QA.
                </div>
              </section>
            </div>

            {/* Isolated Billing Webhook Fixture Verifier */}
            <section className="rounded-lg border border-[#2A333A] bg-[#161B1F] p-5 space-y-4">
              <div>
                <h2 className="font-display text-xl font-bold">Isolated Webhook Fixture Verifier (QA Only)</h2>
                <p className="text-xs text-[#B7B3AA]">
                  Exercises signature validation, minor-unit integer amount matching, DB idempotency, and refund handling without altering real entitlements.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {[
                  ['lahza_valid', 'Lahza Valid Prepaid ($3.99)'],
                  ['stripe_sub_valid', 'Stripe Valid Sub ($29.99)'],
                  ['unsigned', 'Unsigned Webhook'],
                  ['wrong_amount', 'Wrong Amount ($1.00)'],
                  ['duplicate', 'Duplicate Event ID'],
                  ['refund', 'Refund Event'],
                ].map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => fireWebhookFixture(key)}
                    className="rounded border border-[#2A333A] bg-[#0E1113] px-3 py-1.5 text-xs font-medium hover:border-[#C8F135]"
                  >
                    {label}
                  </button>
                ))}
              </div>
              {webhookEvents.length === 0 ? (
                <div className="text-xs text-[#B7B3AA]">No fixture events fired yet.</div>
              ) : (
                <ul className="space-y-2">
                  {webhookEvents.map((ev, i) => (
                    <li key={`${ev.id}-${i}`} className="rounded border border-[#2A333A] bg-[#0E1113] p-3 text-xs flex flex-wrap justify-between gap-2">
                      <div>
                        <span className="font-bold text-[#F4F1EA]">{ev.provider.toUpperCase()} · {ev.type}</span>{' '}
                        <span className="text-[#B7B3AA]">({ev.id})</span>
                        <div className="text-[#D7D4CC] mt-0.5">{ev.note}</div>
                      </div>
                      <span
                        className={`rounded-sm px-2 py-0.5 font-bold self-start ${
                          ev.outcome === 'ACCEPTED'
                            ? 'bg-[#C8F135]/20 text-[#C8F135]'
                            : 'bg-[#F5A524]/20 text-[#F5A524]'
                        }`}
                      >
                        {ev.outcome}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}

        {/* ================================================================= */}
        {/* VIEW 5: MFA-GATED EDITORIAL DASHBOARD                             */}
        {/* ================================================================= */}
        {view === 'editor' && (
          <div className="space-y-6">
            <h1 className="font-display text-3xl font-bold">Editorial Dashboard & Moderation</h1>

            {activeAccount.role !== 'editor' || !editorMfaUnlocked ? (
              <section className="rounded-lg border border-[#2A333A] bg-[#161B1F] p-6 max-w-lg space-y-3">
                <div className="flex items-center gap-2 text-[#F5A524] font-semibold text-sm">
                  <Icon name="lock" className="w-4 h-4" />
                  Staff Editor Role + MFA Required
                </div>
                <p className="text-xs text-[#D7D4CC]">
                  Switch to <strong>editor@demo.local</strong> in the Account tab, then enter test MFA code <code>123456</code>.
                </p>
                {activeAccount.role === 'editor' && (
                  <form onSubmit={handleUnlockMfa} className="flex gap-2">
                    <input
                      type="text"
                      value={mfaInput}
                      onChange={(e) => setMfaInput(e.target.value)}
                      placeholder="6-digit test MFA (123456)"
                      className="flex-1 rounded border border-[#2A333A] bg-[#0E1113] px-3 py-2 text-sm text-[#F4F1EA]"
                    />
                    <button type="submit" className="rounded bg-[#C8F135] px-4 py-2 text-xs font-bold text-[#111408]">
                      Verify MFA
                    </button>
                  </form>
                )}
              </section>
            ) : (
              <div className="space-y-6">
                {/* Create Draft */}
                <section className="rounded-lg border border-[#2A333A] bg-[#161B1F] p-5">
                  <h2 className="font-display text-xl font-bold mb-3">Create New Draft Guide</h2>
                  <form onSubmit={createDraftGuide} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <select
                      value={draftGameId}
                      onChange={(e) => setDraftGameId(e.target.value)}
                      className="rounded border border-[#2A333A] bg-[#0E1113] px-3 py-2 text-sm text-[#F4F1EA]"
                    >
                      {games.map((gm) => (
                        <option key={gm.id} value={gm.id}>{gm.title}</option>
                      ))}
                    </select>
                    <input
                      value={draftCheckpoint}
                      onChange={(e) => setDraftCheckpoint(e.target.value)}
                      placeholder="Checkpoint / Chapter / Event"
                      className="rounded border border-[#2A333A] bg-[#0E1113] px-3 py-2 text-sm text-[#F4F1EA]"
                    />
                    <input
                      value={draftTitle}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      placeholder="Spoiler-safe title"
                      className="rounded border border-[#2A333A] bg-[#0E1113] px-3 py-2 text-sm text-[#F4F1EA] sm:col-span-2"
                    />
                    <textarea
                      value={draftShortAnswer}
                      onChange={(e) => setDraftShortAnswer(e.target.value)}
                      placeholder="Spoiler-safe short verdict..."
                      rows={2}
                      className="rounded border border-[#2A333A] bg-[#0E1113] px-3 py-2 text-sm text-[#F4F1EA] sm:col-span-2"
                    />
                    <button type="submit" className="rounded bg-[#C8F135] px-4 py-2 text-xs font-bold text-[#111408] w-fit">
                      Save Private Draft
                    </button>
                  </form>
                </section>

                {/* Guides Workflow & Rollback */}
                <section className="rounded-lg border border-[#2A333A] bg-[#161B1F] p-5 space-y-3">
                  <h2 className="font-display text-xl font-bold">Manage Guides & Revision Rollback</h2>
                  {guides.map((g) => (
                    <div key={g.id} className="rounded border border-[#2A333A] bg-[#0E1113] p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div>
                        <div className="font-bold text-[#F4F1EA]">
                          {g.title}{' '}
                          <span className="ml-1 uppercase text-[10px] text-[#C8F135]">[{g.status} · Rev {g.revision}]</span>
                        </div>
                        <div className="text-[#B7B3AA]">{g.checkpoint} · Task IDs stable</div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {g.status !== 'published' ? (
                          <button
                            type="button"
                            onClick={() => setGuidePublishState(g.id, 'published')}
                            className="rounded bg-[#C8F135] px-2.5 py-1 font-bold text-[#111408]"
                          >
                            Publish
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setGuidePublishState(g.id, 'draft')}
                            className="rounded border border-[#F5A524] px-2.5 py-1 text-[#F5A524]"
                          >
                            Unpublish
                          </button>
                        )}
                        {g.revisionLog?.length > 1 && (
                          <button
                            type="button"
                            onClick={() => rollbackGuideRevision(g.id, g.revisionLog[0])}
                            className="rounded border border-[#2A333A] px-2.5 py-1 text-[#D7D4CC] hover:border-[#C8F135]"
                          >
                            Rollback to Rev {g.revisionLog[0].rev}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </section>

                {/* Moderation Queue + Real Event Metrics + Audit Log */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <section className="rounded-lg border border-[#2A333A] bg-[#161B1F] p-4 space-y-2">
                    <h3 className="font-display text-lg font-bold">Flagged Reports ({reports.length})</h3>
                    {reports.length === 0 ? (
                      <p className="text-xs text-[#B7B3AA]">Queue empty.</p>
                    ) : (
                      reports.map((r) => (
                        <div key={r.id} className="rounded border border-[#2A333A] bg-[#0E1113] p-2 text-xs">
                          <div className="font-semibold text-[#F4F1EA]">{r.guideTitle}</div>
                          <div className="text-[#D7D4CC]">{r.reason}</div>
                        </div>
                      ))
                    )}
                  </section>

                  <section className="rounded-lg border border-[#2A333A] bg-[#161B1F] p-4 space-y-2 text-xs">
                    <h3 className="font-display text-lg font-bold">Real Local Telemetry</h3>
                    <div>Helpful votes: {metrics.helpfulYes} Yes / {metrics.helpfulNo} No</div>
                    <div>Spoiler-safe shares: {metrics.safeShares}</div>
                    <div>Unanswered sanitized topics: {metrics.unansweredTopics.join(', ') || 'None yet'}</div>
                    <div className="pt-2 border-t border-[#2A333A] text-[#B7B3AA]">
                      Audit log entries: {auditLog.length} (no sensitive payloads logged)
                    </div>
                  </section>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================================================================= */}
        {/* VIEW 6: ACCOUNTS, CONFLICT-PREVIEW IMPORT & EXPORT                */}
        {/* ================================================================= */}
        {view === 'account' && (
          <div className="space-y-6 max-w-3xl">
            <div>
              <h1 className="font-display text-3xl font-bold">Accounts & Local Sync Test Mode</h1>
              <p className="text-sm text-[#B7B3AA]">
                No real emails are sent. Progress is isolated per account key so shared devices do not merge across different users.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {TEST_ACCOUNTS.map((acct) => (
                <button
                  key={acct.id}
                  type="button"
                  onClick={() => handleSwitchAccount(acct.id)}
                  className={`rounded-lg border p-4 text-start transition-colors ${
                    acct.id === activeAccountId
                      ? 'border-[#C8F135] bg-[#C8F135]/10'
                      : 'border-[#2A333A] bg-[#161B1F] hover:border-[#C8F135]'
                  }`}
                >
                  <div className="font-bold text-sm text-[#F4F1EA]">{acct.label}</div>
                  <div className="text-xs text-[#B7B3AA]">{acct.email || 'Browser localStorage only'}</div>
                  <div className="mt-1 text-[10px] uppercase font-semibold text-[#C8F135]">
                    {acct.role} {acct.isPro ? '· Pro active' : `· ${acct.activeRunLimitPerGame} run/game`}
                  </div>
                </button>
              ))}
            </div>

            <section className="rounded-lg border border-[#2A333A] bg-[#161B1F] p-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleExportAccountData}
                className="inline-flex items-center gap-1.5 rounded bg-[#C8F135] px-4 py-2 text-xs font-bold text-[#111408]"
              >
                <Icon name="download" className="w-3.5 h-3.5" />
                Export My Data (JSON)
              </button>
              <button
                type="button"
                onClick={handleDeleteLocalProgress}
                className="rounded border border-[#F26D6D]/60 px-4 py-2 text-xs font-semibold text-[#FCA5A5] hover:bg-[#F26D6D]/10"
              >
                Delete My Account Progress
              </button>
            </section>
          </div>
        )}
      </main>

      {/* Mobile Sticky Bottom Next-Step Bar */}
      {view === 'check' && searchStatus === 'ready' && guideStatus?.nextUnfinished && (
        <div className="lg:hidden fixed bottom-0 left-0 right-0 z-20 border-t border-[#2A333A] bg-[#0E1113]/95 backdrop-blur px-4 py-2.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase text-[#C8F135]">{t.nextStep}</div>
            <div className="text-xs text-[#F4F1EA] truncate">
              {lang === 'ar' && guideStatus.nextUnfinished.labelAr
                ? guideStatus.nextUnfinished.labelAr
                : guideStatus.nextUnfinished.label}
            </div>
          </div>
          <button
            type="button"
            onClick={() => toggleTask(guideStatus.nextUnfinished.id)}
            className="rounded bg-[#C8F135] px-3.5 py-2 text-xs font-bold text-[#111408] shrink-0"
          >
            {t.done}
          </button>
        </div>
      )}

      {/* Flag Outdated Advice Modal */}
      {flagModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form onSubmit={submitFlagReport} className="w-full max-w-md rounded-lg border border-[#2A333A] bg-[#161B1F] p-5 space-y-3">
            <h2 className="font-display text-2xl font-bold">{t.flagOutdated}</h2>
            <p className="text-xs text-[#B7B3AA]">Do not include personal info or spoilers for unrelated missions.</p>
            <textarea
              required
              rows={3}
              value={flagReason}
              onChange={(e) => setFlagReason(e.target.value)}
              placeholder="What changed or needs re-verification?"
              className="w-full rounded border border-[#2A333A] bg-[#0E1113] p-2 text-sm text-[#F4F1EA]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFlagModalOpen(false)}
                className="rounded border border-[#2A333A] px-3 py-1.5 text-xs"
              >
                Cancel
              </button>
              <button type="submit" className="rounded bg-[#F5A524] px-3 py-1.5 text-xs font-bold text-[#171206]">
                Submit Report
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Conflict-Preview Guest Merge Modal */}
      {mergePreview && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-lg border border-[#C8F135]/50 bg-[#161B1F] p-5 space-y-4">
            <h2 className="font-display text-2xl font-bold">Preview Guest Progress Import</h2>
            <p className="text-xs text-[#D7D4CC]">
              You have local guest checkmarks. Choose whether to import them into your account:
            </p>
            <ul className="space-y-2 max-h-48 overflow-y-auto">
              {mergePreview.conflicts.map((row, idx) => (
                <li key={row.taskId} className="rounded border border-[#2A333A] bg-[#0E1113] p-2.5 flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#F4F1EA]">{row.taskId}</span>
                  <select
                    value={row.choice}
                    onChange={(e) =>
                      setMergePreview((prev) => ({
                        ...prev,
                        conflicts: prev.conflicts.map((c, i) => (i === idx ? { ...c, choice: e.target.value } : c)),
                      }))
                    }
                    className="rounded border border-[#2A333A] bg-[#161B1F] px-2 py-1 text-xs"
                  >
                    <option value="guest">Import Guest ({row.guestVal ? 'Done' : 'Open'})</option>
                    <option value="acct">Keep Account ({row.acctVal ? 'Done' : 'Open'})</option>
                  </select>
                </li>
              ))}
            </ul>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => confirmMergeImport(false)}
                className="rounded border border-[#2A333A] px-3 py-2 text-xs"
              >
                Skip Import
              </button>
              <button
                type="button"
                onClick={() => confirmMergeImport(true)}
                className="rounded bg-[#C8F135] px-4 py-2 text-xs font-bold text-[#111408]"
              >
                Confirm & Import
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Policy Draft Modal */}
      {policyModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-lg border border-[#2A333A] bg-[#161B1F] p-5 space-y-3">
            <div className="text-[10px] font-bold uppercase text-[#F5A524]">
              DRAFT — OWNER LEGAL REVIEW REQUIRED BEFORE LAUNCH
            </div>
            <h2 className="font-display text-2xl font-bold capitalize">{policyModal}</h2>
            <p className="text-xs text-[#D7D4CC]">
              {policyModal === 'privacy' && 'Minimized local telemetry. Accounts may export or delete progress at any time; anonymized billing logs remain retained as required.'}
              {policyModal === 'terms' && 'Guides are provided as informational field references. Unverified items are explicitly flagged.'}
              {policyModal === 'refunds' && 'Prepaid passes do not auto-renew. Refund handling and charge disputes revoke entitlement immediately while keeping saved runs readable and exportable.'}
              {policyModal === 'support' && 'Configure owner support email before launch. Never request payment card details or secrets in chat.'}
            </p>
            <button
              type="button"
              onClick={() => setPolicyModal(null)}
              className="rounded bg-[#C8F135] px-4 py-1.5 text-xs font-bold text-[#111408]"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-16 lg:bottom-5 left-1/2 -translate-x-1/2 z-50 rounded border border-[#C8F135]/60 bg-[#161B1F] px-4 py-2 text-xs font-medium text-[#F4F1EA] shadow-2xl"
        >
          {toast}
        </div>
      )}

      {/* Footer */}
      <footer className="border-t border-[#2A333A] bg-[#0E1113] py-6 px-4 text-xs text-[#B7B3AA]">
        <div className="mx-auto max-w-6xl flex flex-wrap items-center justify-between gap-3">
          <div>{APP_CONFIG.brandName} · Local Test Build (Demo data flagged)</div>
          <div className="flex flex-wrap gap-4">
            {['support', 'privacy', 'terms', 'refunds'].map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPolicyModal(p)}
                className="capitalize hover:text-[#C8F135] underline"
              >
                {p}
              </button>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
}
