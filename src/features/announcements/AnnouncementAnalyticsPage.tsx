import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Eye, Hand, MousePointerClick, ShieldCheck, Users, XCircle } from "lucide-react";
import { PageHeader } from "../../components/layout/PageHeader";
import { Input } from "../../components/forms/Input";
import { Button } from "../../components/ui/Button";
import { ErrorState } from "../../components/feedback/ErrorState";
import { SkeletonForm } from "../../components/feedback/Skeleton";
import { CHART_SERIES } from "../../components/charts/chartTheme";
import type { AnnouncementAnalytics } from "../../api/announcements";
import type { Announcement } from "../../types/announcements";
import { KpiCard, KpiRow, Panel, TrendChart } from "../shareAnalytics/components";
import { getAnnouncement, getAnnouncementAnalytics, NotFoundError } from "./dataSource";
import { effectiveStatus, formatRange, isLocalTime, scheduleText, zoneAbbr } from "./logic";
import { TYPE_LABEL } from "./options";
import { AnnouncementStatusBadge } from "./shared";
import styles from "./Announcements.module.css";

const LIST = "/content/announcements";
const n = (v: number) => v.toLocaleString("en-IN");
const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

/**
 * One announcement's reach, from the users' recorded interactions: views,
 * button taps and acknowledgements, per platform and per day. (Popups close
 * only with a button, so there are no dismissals to show.)
 * An optional date range narrows every figure.
 */
export function AnnouncementAnalyticsPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const [announcement, setAnnouncement] = useState<Announcement | null>(null);
  const [data, setData] = useState<AnnouncementAnalytics | null>(null);
  const [error, setError] = useState<"notFound" | "failed" | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [attempt, setAttempt] = useState(0);
  const badRange = Boolean(from && to && from > to);

  useEffect(() => {
    let live = true;
    getAnnouncement(id)
      .then((a) => live && setAnnouncement(a))
      .catch((cause) => live && setError(cause instanceof NotFoundError ? "notFound" : "failed"));
    return () => {
      live = false;
    };
  }, [id, attempt]);

  useEffect(() => {
    if (badRange) return;
    let live = true;
    getAnnouncementAnalytics(id, { from: from || undefined, to: to || undefined })
      .then((d) => live && (setData(d), setError(null)))
      .catch(() => live && setError((e) => e ?? "failed"));
    return () => {
      live = false;
    };
  }, [id, from, to, badRange, attempt]);

  const back = (
    <button className={styles.backLink} onClick={() => navigate(LIST)}>
      <ArrowLeft size={14} /> App Announcements
    </button>
  );

  if (error) {
    return (
      <>
        {back}
        <ErrorState
          title={error === "notFound" ? "Announcement not found" : "Could not load analytics"}
          description={error === "notFound" ? "It may have been deleted." : "Check your connection and try again."}
          onRetry={error === "notFound" ? undefined : () => { setError(null); setAttempt((a) => a + 1); }}
        />
      </>
    );
  }
  if (!announcement || !data) return (<>{back}<SkeletonForm /></>);

  const t = data.totals;
  const clicks = t.primaryClicks + t.secondaryClicks;
  return (
    <>
      {back}
      <PageHeader
        title={`Analytics - ${announcement.name}`}
        breadcrumb={[{ label: "Content" }, { label: "App Announcements", path: LIST }, { label: "Analytics" }]}
        description={`${TYPE_LABEL[announcement.type]} · ${
          isLocalTime(announcement)
            ? scheduleText(announcement)
            : `${formatRange(announcement.startsAt, announcement.endsAt, announcement.timezone)}${announcement.startsAt ? ` ${zoneAbbr(announcement.timezone)}` : ""}`
        }`}
        actions={
          <div className={styles.headerActions}>
            <AnnouncementStatusBadge status={announcement.status ?? effectiveStatus(announcement)} />
            <Button size="sm" onClick={() => navigate(`${LIST}/${id}/edit`)}>Edit</Button>
          </div>
        }
      />

      <div className={styles.analyticsRange}>
        <label>
          <span>From</span>
          <Input type="date" aria-label="From date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          <span>To</span>
          <Input type="date" aria-label="To date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
        </label>
        {(from || to) && <Button size="sm" variant="ghost" onClick={() => { setFrom(""); setTo(""); }}>Whole run</Button>}
        {badRange && <p className={styles.fieldError} role="alert">From must be on or before To.</p>}
      </div>

      <KpiRow className={styles.kpis}>
        <KpiCard icon={<Eye size={20} />} label="Impressions" value={n(t.impressions)} info="Times the popup was shown." foot="All views" primary />
        <KpiCard icon={<Users size={20} />} label="Unique Users Reached" value={n(t.uniqueUsers)} info="Distinct users who saw it at least once." foot="Distinct users" />
        <KpiCard icon={<MousePointerClick size={20} />} label="Click-Through Rate" value={pct(t.ctr)} info="Button taps (primary + secondary) per impression." foot={`${n(clicks)} button taps`} />
        <KpiCard icon={<ShieldCheck size={20} />} label="Acknowledgement Rate" value={pct(t.ackRate)} info="Acknowledgements per user reached." foot={`${n(t.acknowledgements)} acknowledged`} />
      </KpiRow>
      <KpiRow className={styles.kpis}>
        <KpiCard icon={<Hand size={20} />} label="Primary Clicks" value={n(t.primaryClicks)} info={`Taps on "${announcement.primaryText}".`} foot="Primary button" />
        <KpiCard icon={<Hand size={20} />} label="Secondary Clicks" value={n(t.secondaryClicks)} info={announcement.buttonLayout === "two" ? `Taps on "${announcement.secondaryText}".` : "This popup has one button."} foot="Secondary button" />
        <KpiCard icon={<XCircle size={20} />} label="Navigation Failures" value={n(t.navigationFailures)} info="Taps whose screen or link could not be opened." foot="Failed opens" />
      </KpiRow>

      <div className={styles.analyticsGrid}>
        <Panel title="Daily activity" subtitle="Impressions and button taps per day">
          <TrendChart
            data={data.daily.map((d) => ({ label: `${d.day.slice(8, 10)}/${d.day.slice(5, 7)}`, impressions: d.impressions, clicks: d.clicks }))}
            series={[
              { key: "impressions", label: "Impressions", color: CHART_SERIES[0], area: true },
              { key: "clicks", label: "Button taps", color: CHART_SERIES[1] },
            ]}
          />
        </Panel>
        <Panel title="Platform breakdown" subtitle="Android and iOS">
          <table className={styles.platformTable}>
            <thead>
              <tr><th>Platform</th><th>Impressions</th><th>Users</th><th>Taps</th></tr>
            </thead>
            <tbody>
              {(["android", "ios"] as const).map((p) => (
                <tr key={p}>
                  <td>{p === "android" ? "Android" : "iOS"}</td>
                  <td>{n(data.platforms[p].impressions)}</td>
                  <td>{n(data.platforms[p].uniqueUsers)}</td>
                  <td>{n(data.platforms[p].clicks)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      </div>
    </>
  );
}
