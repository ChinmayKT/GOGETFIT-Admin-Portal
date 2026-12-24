import type { Announcement } from "../../types/announcements";

/**
 * SAMPLE announcements for designing the App Announcements module before the
 * backend exists. Counts (seen, impressions, clicks) are invented. Nothing here
 * reaches the app.
 */

/** A 1200 × 628 orange promotional banner with a gift, as an inline SVG. */
const OFFER_BANNER =
  "data:image/svg+xml;charset=utf-8," +
  encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 628">
<defs>
<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff8a2b"/><stop offset="1" stop-color="#c94400"/></linearGradient>
<radialGradient id="glow" cx="0.72" cy="0.45" r="0.5"><stop offset="0" stop-color="#ffd2a8" stop-opacity="0.55"/><stop offset="1" stop-color="#ffd2a8" stop-opacity="0"/></radialGradient>
</defs>
<rect width="1200" height="628" fill="url(#bg)"/>
<rect width="1200" height="628" fill="url(#glow)"/>
<g fill="#fff" opacity="0.16"><circle cx="140" cy="120" r="90"/><circle cx="1080" cy="560" r="140"/><circle cx="260" cy="540" r="40"/></g>
<g transform="translate(700 170)">
<rect x="0" y="120" width="300" height="230" rx="22" fill="#1a1a1a"/>
<rect x="-20" y="70" width="340" height="80" rx="18" fill="#262626"/>
<rect x="128" y="70" width="44" height="280" fill="#ff6a00"/>
<path d="M150 70 C 90 -10, 30 20, 70 70 Z" fill="#ff6a00"/>
<path d="M150 70 C 210 -10, 270 20, 230 70 Z" fill="#ff6a00"/>
</g>
<text x="90" y="300" font-family="Manrope, Arial, sans-serif" font-size="150" font-weight="800" fill="#fff">40%</text>
<text x="96" y="380" font-family="Manrope, Arial, sans-serif" font-size="58" font-weight="700" fill="#fff">OFF</text>
<text x="96" y="450" font-family="Manrope, Arial, sans-serif" font-size="32" font-weight="600" fill="#fff" opacity="0.85">on select GoGetFit plans</text>
</svg>`);

const PLAY = "https://play.google.com/store/apps/details?id=com.gogetfit.go_get_fit_2";
/** Placeholder: the real App Store link is set when the backend exists. */
const APP_STORE = "https://apps.apple.com/in/app/gogetfit/id0000000000";

const base = {
  imageUrl: null,
  secondaryText: "",
  secondaryAction: { type: "dismiss", target: "" },
  timezone: "Asia/Kolkata",
  createdAt: "2026-12-01T05:30:00.000Z",
  updatedAt: "2026-12-01T05:30:00.000Z",
} as const;

export const SAMPLE_ANNOUNCEMENTS: Announcement[] = [
  {
    ...base,
    id: "ann_offer_newyear",
    name: "New Year Special Offer 2027",
    type: "offer",
    badgeLabel: "SPECIAL OFFER",
    badgeColor: "orange",
    title: "New Year Special Offer!",
    message: "Kickstart your fitness journey with 40% off on select plans. Limited time only!",
    imageUrl: OFFER_BANNER,
    buttonLayout: "two",
    primaryText: "Grab Offer",
    primaryAction: { type: "offerScreen", target: "allCoaches" },
    secondaryText: "Maybe Later",
    secondaryAction: { type: "dismiss", target: "" },
    audience: "all",
    frequency: "oncePerUser",
    startsAt: "2026-12-31T18:30:00.000Z", // 01 Jan 2027, 12:00 AM IST
    endsAt: "2027-01-07T18:29:00.000Z", // 07 Jan 2027, 11:59 PM IST
    priority: "normal",
    state: "published",
    seen: 0,
    impressions: 0,
    clicks: 0,
    updatedAt: "2026-12-20T07:10:00.000Z",
  },
  {
    ...base,
    id: "ann_update_dec",
    name: "GoGetFit App Update December",
    type: "update",
    badgeLabel: "APP UPDATE",
    badgeColor: "blue",
    title: "GoGetFit Just Got Better!",
    message: "We've improved your fitness experience with new features, smoother sharing, and performance enhancements. Update now!",
    buttonLayout: "two",
    primaryText: "Update Now",
    primaryAction: { type: "storeByPlatform", target: APP_STORE, altTarget: PLAY },
    secondaryText: "Later",
    secondaryAction: { type: "dismiss", target: "" },
    audience: "all",
    frequency: "oncePerUser",
    startsAt: "2026-12-14T18:30:00.000Z",
    endsAt: "2027-01-15T18:29:00.000Z",
    priority: "important",
    state: "published",
    seen: 8412,
    impressions: 9950,
    clicks: 3127,
    updatedAt: "2026-12-14T09:00:00.000Z",
  },
  {
    ...base,
    id: "ann_maintenance_dec30",
    name: "Scheduled Platform Maintenance",
    type: "maintenance",
    badgeLabel: "MAINTENANCE",
    badgeColor: "red",
    title: "Scheduled Maintenance",
    message: "GoGetFit will be temporarily unavailable on December 30 from 1:00 AM to 2:00 AM IST due to scheduled maintenance.",
    buttonLayout: "one",
    primaryText: "Got It",
    primaryAction: { type: "dismiss", target: "" },
    secondaryAction: { type: "none", target: "" },
    audience: "all",
    frequency: "untilAcknowledged",
    startsAt: "2026-12-26T18:30:00.000Z", // 27 Dec 2026, 12:00 AM IST
    endsAt: "2026-12-29T20:30:00.000Z", // 30 Dec 2026, 02:00 AM IST
    priority: "critical",
    state: "published",
    seen: 0,
    impressions: 0,
    clicks: 0,
    updatedAt: "2026-12-22T11:45:00.000Z",
  },
  {
    ...base,
    id: "ann_feature_visualstats",
    name: "Visual Stats Feature Launch",
    type: "feature",
    badgeLabel: "NEW FEATURE",
    badgeColor: "green",
    title: "Your Fitness Progress, Visualized!",
    message: "Explore your new Visual Stats feature and track your fitness journey with clearer insights.",
    buttonLayout: "two",
    primaryText: "Explore Now",
    primaryAction: { type: "appScreen", target: "results" }, // Banners destination: Results Screen
    secondaryText: "Maybe Later",
    secondaryAction: { type: "dismiss", target: "" },
    audience: "all",
    frequency: "oncePerUser",
    startsAt: "2026-12-09T18:30:00.000Z",
    endsAt: "2027-01-31T18:29:00.000Z",
    priority: "normal",
    state: "published",
    seen: 5236,
    impressions: 5871,
    clicks: 2408,
    updatedAt: "2026-12-09T12:20:00.000Z",
  },
  {
    ...base,
    id: "ann_offer_diwali",
    name: "Diwali Festive Offer 2026",
    type: "offer",
    badgeLabel: "FESTIVE OFFER",
    badgeColor: "orange",
    title: "Celebrate Diwali with 30% Off!",
    message: "Light up your fitness goals this Diwali with 30% off on all coach plans.",
    buttonLayout: "two",
    primaryText: "View Plans",
    primaryAction: { type: "offerScreen", target: "allCoaches" },
    secondaryText: "Maybe Later",
    secondaryAction: { type: "dismiss", target: "" },
    audience: "android",
    frequency: "oncePerDay",
    startsAt: "2026-10-27T18:30:00.000Z",
    endsAt: "2026-11-05T18:29:00.000Z",
    priority: "normal",
    state: "published",
    seen: 12904,
    impressions: 31226,
    clicks: 4180,
    updatedAt: "2026-10-25T06:00:00.000Z",
  },
  {
    ...base,
    id: "ann_feature_challenges",
    name: "December Step Challenge",
    type: "feature",
    badgeLabel: "JUST LAUNCHED",
    badgeColor: "purple",
    title: "Join the December Step Challenge",
    message: "Walk 8,000 steps a day this December and climb the leaderboard with the GoGetFit community.",
    buttonLayout: "one",
    primaryText: "Join Now",
    primaryAction: { type: "appScreen", target: "g21d" }, // Banners destination: G21D Screen
    audience: "ios",
    frequency: "oncePerSession",
    startsAt: "2026-11-30T18:30:00.000Z",
    endsAt: "2026-12-31T18:29:00.000Z",
    priority: "normal",
    state: "paused",
    seen: 2140,
    impressions: 3388,
    clicks: 611,
    updatedAt: "2026-12-18T08:15:00.000Z",
  },
  {
    ...base,
    id: "ann_offer_republic",
    name: "Republic Day Offer 2027",
    type: "offer",
    badgeLabel: "LIMITED TIME",
    badgeColor: "orange",
    title: "Republic Day Fitness Sale",
    message: "Get 26% off on 90-day plans this Republic Day. Offer valid for three days only.",
    buttonLayout: "one",
    primaryText: "See Offer",
    primaryAction: { type: "offerScreen", target: "allCoaches" },
    audience: "all",
    frequency: "oncePerUser",
    startsAt: "2027-01-23T18:30:00.000Z",
    endsAt: "2027-01-26T18:29:00.000Z",
    priority: "normal",
    state: "draft",
    seen: 0,
    impressions: 0,
    clicks: 0,
    updatedAt: "2026-12-23T10:05:00.000Z",
  },
];
