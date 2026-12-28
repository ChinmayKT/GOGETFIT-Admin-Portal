/**
 * TEST FAKE of the Share Analytics endpoints: the same aggregates the backend
 * computes (share-event.service.js), over taps held in memory. Only tests use
 * it; it records every request so they can assert what the page sent.
 */
import { PAGE_SIZE } from "../../constants/pagination";
import type { ShareRankingParams } from "../../api/shareAnalytics";
import type {
  ShareAnalyticsDataset,
  ShareContent,
  ShareContentDetail,
  ShareContentRow,
  ShareCubeCell,
  ShareQuery,
  ShareTap,
  ShareUser,
  ShareUserDetail,
  ShareUserRow,
} from "../../types/shareAnalytics";

/** A tap with its business day as yyyy-mm-dd. */
export type FakeTap = Omit<ShareTap, "day"> & { date: string };

const DAY = 86_400_000;
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const daysIn = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY) + 1;
const monthsBack = (d: string, n: number) => {
  const [y, m] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 - n, 1)).toISOString().slice(0, 10);
};
const isApp = (t: FakeTap) => t.outcome === "shared" && t.destination !== "copy";
const TYPE_LABEL: Record<string, string> = {
  feed: "GOGETFEED Posts",
  talks: "Talks Videos",
  bodyReport: "Body Reports",
  visualStats: "Visual Stats / Transformations",
  ambassador: "Brand Ambassador Invites",
  coachCard: "Coach Promo Cards",
  calculator: "Calculators",
};
const TYPE_ORDER = Object.keys(TYPE_LABEL);
const ACTIVITY = { high: [10, Infinity], moderate: [3, 9], low: [1, 2] } as const;

function funnel(list: FakeTap[]) {
  let opened = 0;
  let cancelled = 0;
  let shared = 0;
  let copied = 0;
  for (const t of list) {
    if (t.outcome === "notOpened") continue;
    opened++;
    if (t.outcome === "cancelled") cancelled++;
    else if (isApp(t)) shared++;
    else copied++;
  }
  const rate = (n: number) => (opened ? (n / opened) * 100 : 0);
  return { clicks: list.length, opened, cancelled, shared, copied, completionRate: rate(shared), cancellationRate: rate(cancelled) };
}

function groupBy<K>(list: FakeTap[], key: (t: FakeTap) => K) {
  const out = new Map<K, FakeTap[]>();
  for (const t of list) {
    const k = key(t);
    const g = out.get(k);
    if (g) g.push(t);
    else out.set(k, [t]);
  }
  return out;
}

function cube(list: FakeTap[]): ShareCubeCell[] {
  return [...groupBy(list, (t) => `${t.date}|${t.contentType}|${t.platform}|${t.userType}|${t.outcome}|${t.destination}`)]
    .map(([, g]) => ({ date: g[0].date, contentType: g[0].contentType, platform: g[0].platform, userType: g[0].userType, outcome: g[0].outcome, destination: g[0].destination, n: g.length }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

const rankOrder = <T extends { shared: number; clicks: number; id: string }>(rows: T[]) =>
  [...rows].sort((a, b) => b.shared - a.shared || b.clicks - a.clicks || (a.id < b.id ? -1 : 1)).map((r, i) => ({ ...r, rank: i + 1 }));

function page<T extends { rank: number }>(rows: T[], p: ShareRankingParams | { page: number; sort?: string; dir?: string; search?: string }, searchOf: (r: T) => string, keyOf: Record<string, (r: T) => string | number>) {
  const q = p.search?.toLowerCase();
  const found = q ? rows.filter((r) => searchOf(r).toLowerCase().includes(q)) : rows;
  const key = keyOf[p.sort ?? "shared"] ?? keyOf.shared;
  const dir = p.dir === "asc" ? 1 : -1;
  const sorted = [...found].sort((a, b) => {
    const av = key(a);
    const bv = key(b);
    return (av < bv ? -1 : av > bv ? 1 : 0) * dir || a.rank - b.rank;
  });
  return { rows: sorted.slice((p.page - 1) * PAGE_SIZE, p.page * PAGE_SIZE), total: found.length };
}

export function createShareServer({ taps, users, contents, today, updatedAt = `${today}T10:00:00.000Z` }: { taps: FakeTap[]; users: ShareUser[]; contents: ShareContent[]; today: string; updatedAt?: string }) {
  const userById = new Map(users.map((u) => [u.id, u]));
  const titleOf = (id: string, type: string) => contents.find((c) => c.id === id)?.title || (type === "feed" ? "Feed Post" : id);
  const inPeriod = (q: ShareQuery) => (t: FakeTap) => t.date >= q.from && t.date <= q.to && (!q.contentType || t.contentType === q.contentType) && (!q.platform || t.platform === q.platform);
  const requests: { path: string; params: Record<string, unknown> }[] = [];

  function userRows(list: FakeTap[], opts: { activity?: keyof typeof ACTIVITY; onlyShared?: boolean } = {}): ShareUserRow[] {
    const rows = [...groupBy(list, (t) => t.userId)].map(([id, g]) => {
      const u = userById.get(id);
      const f = funnel(g);
      const byType = [...groupBy(g.filter(isApp), (t) => t.contentType)].sort((a, b) => b[1].length - a[1].length || TYPE_ORDER.indexOf(a[0]) - TYPE_ORDER.indexOf(b[0]));
      const type = u?.type ?? g[0].userType;
      return { id, name: u?.name ?? "Member", profilePicture: u?.profilePicture ?? null, type, typeLabel: type === "client" ? "Client" : "User", topContentType: byType[0]?.[0] ?? null, lastSharedAt: g.filter(isApp).at(-1)?.at ?? null, rank: 0, ...f };
    });
    const range = opts.activity ? ACTIVITY[opts.activity] : null;
    return rankOrder(rows.filter((r) => (range ? r.shared >= range[0] && r.shared <= range[1] : !opts.onlyShared || r.shared > 0)));
  }

  function contentRows(list: FakeTap[], onlyShared = false): ShareContentRow[] {
    const rows = [...groupBy(list, (t) => t.contentId)].map(([id, g]) => ({
      id,
      title: titleOf(id, g[0].contentType),
      type: g[0].contentType,
      typeLabel: TYPE_LABEL[g[0].contentType],
      uniqueSharers: new Set(g.filter(isApp).map((t) => t.userId)).size,
      rank: 0,
      ...funnel(g),
    }));
    return rankOrder(rows.filter((r) => !onlyShared || r.shared > 0));
  }

  const USER_KEYS: Record<string, (r: ShareUserRow) => string | number> = { name: (r) => r.name.toLowerCase(), typeLabel: (r) => r.typeLabel, shared: (r) => r.shared, clicks: (r) => r.clicks, opened: (r) => r.opened, cancelled: (r) => r.cancelled, completionRate: (r) => r.completionRate };
  const CONTENT_KEYS: Record<string, (r: ShareContentRow) => string | number> = { title: (r) => r.title.toLowerCase(), typeLabel: (r) => r.typeLabel, shared: (r) => r.shared, clicks: (r) => r.clicks, opened: (r) => r.opened, cancelled: (r) => r.cancelled, completionRate: (r) => r.completionRate };

  return {
    requests,
    async getShareAnalytics(q: ShareQuery): Promise<ShareAnalyticsDataset> {
      requests.push({ path: "", params: { ...q } });
      const n = daysIn(q.from, q.to);
      const prev = { ...q, from: addDays(q.from, -n), to: addDays(q.from, -1) };
      const granularity = n <= 45 ? "day" : n <= 200 ? "week" : "month";
      const cubeFrom = [prev.from, monthsBack(q.to, 6)].sort()[0];
      const cur = taps.filter(inPeriod(q));
      const app = cur.filter(isApp);
      const perUser = [...groupBy(app, (t) => t.userId)].map(([id, g]) => ({ id, n: g.length }));
      const sharerIds = new Set(app.map((t) => t.userId));
      const repeat = new Set(taps.filter((t) => isApp(t) && t.date < q.from && sharerIds.has(t.userId)).map((t) => t.userId)).size;
      const bucketKey = (d: string) => (granularity === "day" ? d : granularity === "month" ? d.slice(0, 7) : addDays(q.from, Math.floor((daysIn(q.from, d) - 1) / 7) * 7));
      const prevApp = taps.filter(inPeriod(prev)).filter(isApp);
      const activity = Object.fromEntries(
        (Object.keys(ACTIVITY) as (keyof typeof ACTIVITY)[]).map((k) => {
          const inB = perUser.filter((u) => u.n >= ACTIVITY[k][0] && u.n <= ACTIVITY[k][1]);
          return [k, { users: inB.length, shared: inB.reduce((s, u) => s + u.n, 0) }];
        }),
      ) as ShareAnalyticsDataset["current"]["activity"];
      return {
        updatedAt,
        today,
        firstDay: taps.length ? taps.map((t) => t.date).sort()[0] : null,
        from: q.from,
        to: q.to,
        prevFrom: prev.from,
        prevTo: prev.to,
        cubeFrom,
        granularity,
        cube: cube(taps.filter(inPeriod({ ...q, from: cubeFrom }))),
        current: {
          sharers: sharerIds.size,
          uniqueContent: new Set(app.map((t) => t.contentId)).size,
          contentByType: Object.fromEntries([...groupBy(app, (t) => t.contentType)].map(([t, g]) => [t, new Set(g.map((x) => x.contentId)).size])),
          sharersByUserType: Object.fromEntries([...groupBy(app, (t) => t.userType)].map(([t, g]) => [t, new Set(g.map((x) => x.userId)).size])),
          sharersByBucket: [...groupBy(app, (t) => bucketKey(t.date))].map(([key, g]) => ({ key, n: new Set(g.map((x) => x.userId)).size })),
          segments: { repeat, firstTime: sharerIds.size - repeat },
          activity,
          typeStats: TYPE_ORDER.flatMap((type) => {
            const g = app.filter((t) => t.contentType === type);
            if (!g.length) return [];
            const per = [...groupBy(g, (t) => t.userId)].map(([id, l]) => ({ id, n: l.length })).sort((a, b) => b.n - a.n || (a.id < b.id ? -1 : 1));
            const u = userById.get(per[0].id);
            return [{ type: type as ShareContentRow["type"], sharers: per.length, shares: g.length, top: { id: per[0].id, name: u?.name ?? "Member", profilePicture: u?.profilePicture ?? null, shares: per[0].n } }];
          }),
          topUsers: userRows(cur, { onlyShared: true }).slice(0, 10),
          topContent: contentRows(cur, true).slice(0, 10),
        },
        previous: { sharers: new Set(prevApp.map((t) => t.userId)).size, uniqueContent: new Set(prevApp.map((t) => t.contentId)).size },
      };
    },
    async listShareUsers(p: ShareRankingParams) {
      requests.push({ path: "/users", params: { ...p } });
      return page(userRows(taps.filter(inPeriod(p)), { activity: p.activity }), p, (r) => `${r.name} ${r.typeLabel} ${r.id}`, USER_KEYS);
    },
    async listShareContents(p: ShareRankingParams) {
      requests.push({ path: "/contents", params: { ...p } });
      return page(contentRows(taps.filter(inPeriod(p))), p, (r) => `${r.title} ${r.typeLabel} ${r.id}`, CONTENT_KEYS);
    },
    async getShareContent(id: string, q: ShareQuery): Promise<ShareContentDetail> {
      requests.push({ path: `/contents/${id}`, params: { ...q } });
      const list = taps.filter(inPeriod(q)).filter((t) => t.contentId === id);
      const type = id.split(":")[0] as ShareContentRow["type"];
      return {
        content: { id, type, title: list.length ? titleOf(id, type) : null },
        uniqueSharers: new Set(list.filter(isApp).map((t) => t.userId)).size,
        cube: cube(list),
        topSharers: userRows(list, { onlyShared: true }).slice(0, 5),
      };
    },
    async getShareUser(id: string, q: ShareQuery, pageNo = 1): Promise<ShareUserDetail> {
      requests.push({ path: `/users/${id}`, params: { ...q, page: pageNo } });
      const u = userById.get(id);
      if (!u) throw new Error("Member not found");
      const list = taps.filter(inPeriod(q)).filter((t) => t.userId === id);
      const newest = [...list].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : a.id < b.id ? 1 : -1));
      return {
        user: { id, name: u.name, profilePicture: u.profilePicture ?? null, type: u.type, platform: newest[0]?.platform ?? null, joinedAt: u.joinedAt },
        topContentType: userRows(list)[0]?.topContentType ?? null,
        cube: cube(list),
        history: newest.slice((pageNo - 1) * PAGE_SIZE, pageNo * PAGE_SIZE).map((t) => ({ id: t.id, at: t.at, contentId: t.contentId, title: titleOf(t.contentId, t.contentType), contentType: t.contentType, platform: t.platform, outcome: t.outcome, destination: t.destination })),
        pagination: { page: pageNo, pageSize: PAGE_SIZE, total: list.length, totalPages: Math.max(1, Math.ceil(list.length / PAGE_SIZE)), hasMore: pageNo * PAGE_SIZE < list.length },
      };
    },
  };
}

export type ShareFakeServer = ReturnType<typeof createShareServer>;
