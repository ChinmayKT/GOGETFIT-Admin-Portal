/**
 * MOCK DATA — Share Analytics UI prototype.
 *
 * Nothing here comes from the backend or the app. The Share Analytics page
 * reads GET /admin/share-analytics; the share part of this file is now only
 * a test fixture (MOCK_SHARE_DATASET), and the ambassador roster below still
 * feeds its own screens.
 *
 * Every number is derived from one list of share events, generated with a
 * fixed seed: the same figures on every render and every reload, and every
 * screen adds up against the others (a KPI, its chart and its table all
 * count the same events).
 *
 * The mock calendar runs from SHARE_MOCK_START to SHARE_MOCK_TODAY, and the
 * date filters treat SHARE_MOCK_TODAY as "today".
 */
import type {
  ShareAnalyticsDataset,
  ShareContent,
  ShareContentType,
  ShareDestination,
  ShareEvent,
  ShareOutcome,
  SharePlatform,
  ShareUser,
  ShareUserType,
} from "../../types/shareAnalytics";

export const SHARE_MOCK_START = "2026-06-01";
export const SHARE_MOCK_TODAY = "2026-12-22";
/** When the mock "last refreshed": shown in the page header. */
export const SHARE_MOCK_UPDATED_AT = "2026-12-22T16:03:00+05:30";

const DAY_MS = 86_400_000;
const START_MS = Date.UTC(2026, 5, 1);

/** yyyy-mm-dd for a day index of the mock calendar. */
export function dayToDate(day: number): string {
  return new Date(START_MS + day * DAY_MS).toISOString().slice(0, 10);
}

/** Day index for a yyyy-mm-dd date (may fall outside the mock calendar). */
export function dateToDay(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - START_MS) / DAY_MS);
}

export const SHARE_MOCK_LAST_DAY = dateToDay(SHARE_MOCK_TODAY);

// ---------------------------------------------------------------------------
// Seeded random numbers (mulberry32): deterministic across runs.
// ---------------------------------------------------------------------------

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = seeded(20261222);

/** Picks an index from cumulative weights. */
function pickIndex(cumulative: number[]): number {
  const target = rand() * cumulative[cumulative.length - 1];
  let lo = 0;
  let hi = cumulative.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cumulative[mid] < target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function cumulate(weights: number[]): number[] {
  let sum = 0;
  return weights.map((w) => (sum += w));
}

function pickWeighted<T extends string>(weights: Record<T, number>): T {
  const keys = Object.keys(weights) as T[];
  return keys[pickIndex(cumulate(keys.map((k) => weights[k])))];
}

// ---------------------------------------------------------------------------
// Users (mock members): logged-in users and clients with a plan.
// ---------------------------------------------------------------------------

const FIRST_NAMES = [
  "Priya", "Rohit", "Ananya", "Saurabh", "Neha", "Amit", "Kavita", "Vikram", "Pooja", "Arjun",
  "Sneha", "Rahul", "Divya", "Karan", "Meera", "Aditya", "Riya", "Nikhil", "Shreya", "Varun",
  "Ishita", "Manish", "Tanvi", "Siddharth", "Aishwarya", "Harsh", "Nandini", "Kunal", "Lakshmi", "Yash",
  "Deepika", "Abhishek", "Bhavana", "Chetan", "Gauri", "Hemant", "Jyoti", "Mohit", "Pallavi", "Rakesh",
  "Swati", "Tarun", "Uma", "Vivek", "Zoya", "Akash", "Farah", "Gautam", "Ira", "Naveen",
];
const LAST_NAMES = [
  "Sharma", "Kulkarni", "Desai", "Patil", "Joshi", "Verma", "Nair", "Singh", "Mehta", "Rao",
  "Iyer", "Reddy", "Gupta", "Shetty", "Menon", "Kapoor", "Bhat", "Pillai", "Chopra", "Hegde",
  "Kamath", "Malhotra", "Agarwal", "Banerjee", "Das", "Pandey", "Saxena", "Tiwari", "Gowda", "Naik",
  "Shah", "Jain", "Mishra", "Prabhu", "Kaur", "Thomas",
];

const USER_COUNT = 2400;

/** Day each mock member starts sharing: the established base first, then steady sign-ups. */
const activeFrom: number[] = [];

function buildUsers(): ShareUser[] {
  const pairs: string[] = [];
  for (const first of FIRST_NAMES) for (const last of LAST_NAMES) pairs.push(`${first} ${last}`);
  // Deterministic shuffle so neighbouring users do not share a first name.
  for (let i = pairs.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pairs[i], pairs[j]] = [pairs[j], pairs[i]];
  }
  return Array.from({ length: USER_COUNT }, (_, i) => {
    // Heavier sharers lean towards clients.
    const type: ShareUserType = rand() < (i < 200 ? 0.62 : 0.44) ? "client" : "user";
    const platform: SharePlatform = rand() < 0.61 ? "android" : "ios";
    // The 900 most active members were already here; the rest join over the calendar.
    const joinsDuringCalendar = i >= 900 && rand() < 0.75;
    const startDay = joinsDuringCalendar ? Math.floor(rand() * (SHARE_MOCK_LAST_DAY + 1)) : 0;
    activeFrom.push(startDay);
    const joinedMs = joinsDuringCalendar ? START_MS + startDay * DAY_MS : START_MS - Math.floor(rand() * 520) * DAY_MS;
    return {
      id: `usr_${String(i + 1).padStart(4, "0")}`,
      name: pairs[i],
      type,
      platform,
      joinedAt: new Date(joinedMs).toISOString().slice(0, 10),
    };
  });
}

export const MOCK_SHARE_USERS: ShareUser[] = buildUsers();

// ---------------------------------------------------------------------------
// Content (mock catalogue)
// ---------------------------------------------------------------------------

const FEED_TITLES = [
  "5 Simple Habits for Lasting Weight Loss", "Healthy Breakfast Ideas Under 10 Minutes", "The Right Way to Stay Consistent",
  "Protein-Rich Indian Meal Options", "How to Manage Cravings Effectively", "Smart Snacking Options", "Morning Mobility in 8 Minutes",
  "What 10,000 Steps Really Does", "Meal Prep Sunday: Full Week Plan", "Why Sleep Beats Supplements", "Home Workout, No Equipment",
  "Hydration Myths, Busted", "Desk Stretches for Office Days", "High-Protein Vegetarian Swaps", "Beginner Strength Plan: Week 1",
  "How Much Protein Do You Need?", "Festive Season Eating Guide", "Walking vs Running for Fat Loss", "Simple Post-Workout Meals",
  "Fix Your Posture in 5 Moves", "Ragi Recipes for Busy Mornings", "Plateau? Change These 3 Things", "Core Workout for Beginners",
  "Eating Out Without Guilt", "The 2-Minute Rule for Workouts", "Monsoon Fitness at Home", "Smart Swaps for Sweet Cravings",
  "Building a Habit That Sticks", "Low-Oil Cooking Tips", "Stress and Weight: The Link", "Stair Workout Challenge",
  "Healthy Tiffin Ideas", "Recovery Days Matter", "Fibre: The Underrated Nutrient", "Mindful Eating in Practice",
  "Weekend Family Workout", "How to Read a Food Label", "Pre-Workout Snacks That Work", "Staying Fit While Travelling", "Mobility for Runners",
];
const TALKS_TITLES = [
  "Hydration & Its Impact on Fitness", "Daily Movement for a Healthier You", "Sleep, Recovery and Weight Loss", "Mindset Tips for a Fitter You",
  "Understanding Your Metabolism", "Strength Training for Women", "Gut Health Basics", "Managing PCOS Through Lifestyle",
  "Fitness After 40", "Diabetes-Friendly Eating", "Building Muscle on a Vegetarian Diet", "The Truth About Crash Diets",
  "Heart Health Essentials", "Thyroid and Weight", "How Coaches Plan Your Week", "Motivation vs Discipline",
  "Desk Job, Healthy Body", "Eating for Energy", "Postpartum Fitness Journey", "Injury Prevention 101",
  "Family Nutrition Made Simple", "Stress, Cortisol and Belly Fat", "Real Client Stories: 90 Days", "Fasting: What Works",
];
const CALCULATOR_TITLES = [
  "BMI Calculator", "BMR / TDEE Calculator", "Body Fat (BMI Method)", "Body Fat (Navy Method)", "Calorie Goal Calculator",
  "Calories Burned Calculator", "Energy Converter", "Ideal Weight Calculator", "Lean Body Mass Calculator", "Macros Calculator",
];
const COACH_NAMES = [
  "Coach Arvind Rao", "Coach Sana Sheikh", "Coach Deepak Nair", "Coach Ritu Malhotra", "Coach Manoj Kumar", "Coach Fatima Khan",
  "Coach Suresh Iyer", "Coach Anjali Bhat", "Coach Pradeep Shetty", "Coach Nisha Thomas", "Coach Ganesh Hegde", "Coach Leena Das",
];
const AMBASSADOR_COUNT = 48;

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const FEED_CONTENT: ShareContent[] = FEED_TITLES.map((title, i) => ({ id: `post_${String(i + 1).padStart(3, "0")}`, title, type: "feed" }));
const TALKS_CONTENT: ShareContent[] = TALKS_TITLES.map((title, i) => ({ id: `talk_${String(i + 1).padStart(3, "0")}`, title, type: "talks" }));
const CALCULATOR_CONTENT: ShareContent[] = CALCULATOR_TITLES.map((title) => ({ id: `calc_${slug(title)}`, title, type: "calculator" }));
const COACH_CONTENT: ShareContent[] = COACH_NAMES.map((name, i) => ({ id: `coach_${String(i + 1).padStart(2, "0")}`, title: `Promo Card · ${name}`, type: "coachCard" }));

/** Body reports and transformations belong to the member who shares them. */
const BODY_REPORT_CONTENT: ShareContent[] = MOCK_SHARE_USERS.map((u) => ({ id: `br_${u.id}`, title: `Body Report · ${u.name}`, type: "bodyReport" }));
const VISUAL_STATS_CONTENT: ShareContent[] = MOCK_SHARE_USERS.map((u) => ({ id: `vs_${u.id}`, title: `Transformation · ${u.name}`, type: "visualStats" }));

/** Ambassadors are among the most active members; each shares their own invite code. */
const AMBASSADOR_USERS = MOCK_SHARE_USERS.slice(3, 3 + AMBASSADOR_COUNT * 7).filter((_, i) => i % 7 === 0);
const AMBASSADOR_CONTENT: ShareContent[] = AMBASSADOR_USERS.map((u) => {
  const code = `${u.name.split(" ")[0].toUpperCase()}${u.id.slice(-2)}`;
  return { id: `amb_${code.toLowerCase()}`, title: `Invite · ${code}`, type: "ambassador" };
});

export type AmbassadorTrajectory = "rising" | "steady" | "declining";

/** A Brand Ambassador of the mock calendar (MOCK DATA). */
export interface MockAmbassador {
  id: string;
  /** The share-content id of their invite card. */
  contentId: string;
  userId: string;
  name: string;
  code: string;
  /** yyyy-mm-dd the member became an ambassador. */
  joinedAt: string;
  /** First day index on which they can share (0 for those who joined before the calendar). */
  joinDay: number;
  status: "Active" | "Inactive";
  /** How much they share relative to the others; 0 = never shares. */
  weight: number;
  trajectory: AmbassadorTrajectory;
}

/** Roster attributes use their own seed so the rest of the share data keeps its shape. */
const rosterRand = seeded(4848);

export const MOCK_AMBASSADORS: MockAmbassador[] = AMBASSADOR_USERS.map((u, i) => {
  const content = AMBASSADOR_CONTENT[i];
  const code = content.title.replace("Invite · ", "");
  // 34 joined before the calendar; the rest joined during it.
  const joinDay = i < 34 ? 0 : 18 + Math.floor(rosterRand() * (SHARE_MOCK_LAST_DAY - 40));
  const joinedMs = joinDay === 0 ? START_MS - (30 + Math.floor(rosterRand() * 300)) * DAY_MS : START_MS + joinDay * DAY_MS;
  // Five have stopped (Inactive) and three are active on paper but never share.
  const inactive = [9, 17, 26, 38, 45].includes(i);
  const dormant = [21, 33, 41].includes(i);
  const roll = rosterRand();
  const trajectory: AmbassadorTrajectory = roll < 0.25 ? "rising" : roll < 0.4 ? "declining" : "steady";
  return {
    id: `amb_${String(i + 1).padStart(3, "0")}`,
    contentId: content.id,
    userId: u.id,
    name: u.name,
    code,
    joinedAt: new Date(joinedMs).toISOString().slice(0, 10),
    joinDay,
    status: inactive ? "Inactive" : "Active",
    weight: inactive || dormant ? 0 : 1 / Math.pow(i + 2, 0.45),
    trajectory,
  };
});

/** Ambassador weights on [day]: not before joining, and shaped by each one's trajectory. */
function ambassadorCumulative(day: number): number[] {
  const progress = day / SHARE_MOCK_LAST_DAY;
  return cumulate(
    MOCK_AMBASSADORS.map((a) => {
      if (day < a.joinDay || a.weight === 0) return 0;
      const shape = a.trajectory === "rising" ? 0.45 + progress : a.trajectory === "declining" ? 1.35 - progress : 1;
      return a.weight * shape;
    }),
  );
}

export const MOCK_SHARE_CONTENT: ShareContent[] = [
  ...FEED_CONTENT,
  ...TALKS_CONTENT,
  ...BODY_REPORT_CONTENT,
  ...VISUAL_STATS_CONTENT,
  ...AMBASSADOR_CONTENT,
  ...COACH_CONTENT,
  ...CALCULATOR_CONTENT,
];

export const SHARE_CONTENT_BY_ID = new Map(MOCK_SHARE_CONTENT.map((c) => [c.id, c]));
export const SHARE_USER_BY_ID = new Map(MOCK_SHARE_USERS.map((u) => [u.id, u]));

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

/** Share volume grows over the calendar, with a weekend lift and a slow wave. */
function clicksOnDay(day: number): number {
  const weekday = new Date(START_MS + day * DAY_MS).getUTCDay();
  const weekFactor = weekday === 0 || weekday === 6 ? 1.14 : weekday === 1 ? 0.94 : 1;
  const wave = 1 + 0.1 * Math.sin(day / 9);
  const noise = 0.9 + rand() * 0.2;
  return Math.round((105 + 0.78 * day) * weekFactor * wave * noise);
}

function typeWeights(progress: number): Record<ShareContentType, number> {
  return {
    feed: 0.25 + 0.09 * progress,
    talks: 0.24 + 0.02 * progress,
    bodyReport: 0.12,
    visualStats: 0.11,
    ambassador: 0.08,
    coachCard: 0.07,
    calculator: 0.1 - 0.02 * progress,
  };
}

const SHARE_RATE: Record<ShareContentType, number> = {
  feed: 0.85,
  talks: 0.87,
  bodyReport: 0.81,
  visualStats: 0.84,
  ambassador: 0.89,
  coachCard: 0.84,
  calculator: 0.41,
};

function destinationWeights(type: ShareContentType, progress: number): Record<Exclude<ShareDestination, "copy">, number> {
  if (type === "talks") return { whatsapp: 0.52, instagram: 0.25, facebook: 0.13 - 0.02 * progress, other: 0.1 };
  if (type === "calculator") return { whatsapp: 0.56, instagram: 0.1, facebook: 0.05, other: 0.29 };
  if (type === "ambassador") return { whatsapp: 0.56, instagram: 0.26, facebook: 0.12, other: 0.06 };
  return { whatsapp: 0.56, instagram: 0.22, facebook: 0.14 - 0.03 * progress, other: 0.08 };
}

/** Members' share activity follows a long tail: a few share a lot, most share rarely. */
const USER_CUMULATIVE = cumulate(MOCK_SHARE_USERS.map((_, i) => 1 / Math.pow(i + 40, 0.88)));

/** A member who has not joined yet on [day] is re-drawn. */
function pickUser(day: number): ShareUser {
  for (let tries = 0; tries < 12; tries++) {
    const i = pickIndex(USER_CUMULATIVE);
    if (activeFrom[i] <= day) return MOCK_SHARE_USERS[i];
  }
  return MOCK_SHARE_USERS[Math.floor(rand() * 900)];
}
const zipf = (n: number, s = 1.05) => cumulate(Array.from({ length: n }, (_, i) => 1 / Math.pow(i + 2, s)));
const CONTENT_CUMULATIVE: Partial<Record<ShareContentType, { items: ShareContent[]; cumulative: number[] }>> = {
  feed: { items: FEED_CONTENT, cumulative: zipf(FEED_CONTENT.length) },
  talks: { items: TALKS_CONTENT, cumulative: zipf(TALKS_CONTENT.length) },
  calculator: { items: CALCULATOR_CONTENT, cumulative: zipf(CALCULATOR_CONTENT.length, 0.8) },
  coachCard: { items: COACH_CONTENT, cumulative: zipf(COACH_CONTENT.length, 0.9) },
};
/** Evening-heavy hours (IST). */
const HOUR_CUMULATIVE = cumulate([1, 1, 1, 1, 1, 2, 4, 7, 8, 7, 6, 6, 7, 7, 6, 6, 7, 8, 10, 12, 13, 12, 8, 4]);

function buildEvents(): ShareEvent[] {
  const events: ShareEvent[] = [];
  let seq = 0;
  for (let day = 0; day <= SHARE_MOCK_LAST_DAY; day++) {
    const progress = day / SHARE_MOCK_LAST_DAY;
    const weights = typeWeights(progress);
    const date = dayToDate(day);
    const count = clicksOnDay(day);
    const ambassadorWeights = ambassadorCumulative(day);
    for (let n = 0; n < count; n++) {
      const contentType = pickWeighted(weights);
      let user: ShareUser;
      let content: ShareContent;
      if (contentType === "ambassador") {
        const i = pickIndex(ambassadorWeights);
        content = AMBASSADOR_CONTENT[i];
        user = AMBASSADOR_USERS[i];
      } else {
        user = pickUser(day);
        if (contentType === "bodyReport") content = BODY_REPORT_CONTENT[Number(user.id.slice(4)) - 1];
        else if (contentType === "visualStats") content = VISUAL_STATS_CONTENT[Number(user.id.slice(4)) - 1];
        else {
          const pool = CONTENT_CUMULATIVE[contentType]!;
          content = pool.items[pickIndex(pool.cumulative)];
        }
      }

      let outcome: ShareOutcome;
      if (rand() < 0.04) outcome = "notOpened";
      else {
        const rate = SHARE_RATE[contentType] + (user.type === "client" ? 0.025 : -0.025) + 0.03 * progress;
        outcome = rand() < rate ? "shared" : "cancelled";
      }

      const hour = pickIndex(HOUR_CUMULATIVE);
      const minute = Math.floor(rand() * 60);
      seq++;
      events.push({
        id: `shr_${String(seq).padStart(6, "0")}`,
        day,
        at: `${date}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00+05:30`,
        userId: user.id,
        contentId: content.id,
        contentType,
        platform: user.platform,
        userType: user.type,
        outcome,
        destination: outcome === "shared" ? pickWeighted(destinationWeights(contentType, progress)) : null,
      });
    }
  }
  return events;
}

/** Every share tap in the mock calendar, oldest first. */
export const MOCK_SHARE_EVENTS: ShareEvent[] = buildEvents();

/** The mock events as GET /admin/share-analytics returns them: test fixture. */
export const MOCK_SHARE_DATASET: ShareAnalyticsDataset = {
  updatedAt: SHARE_MOCK_UPDATED_AT,
  today: SHARE_MOCK_TODAY,
  events: MOCK_SHARE_EVENTS.map(({ day, ...e }) => ({ ...e, date: dayToDate(day) })),
  users: MOCK_SHARE_USERS,
  contents: MOCK_SHARE_CONTENT,
};
