import { ArrowDownToLine, Gift, Sparkles, Wrench } from "lucide-react";
import type { Announcement, AnnouncementType } from "../../types/announcements";
import { badgeHex } from "./options";
import styles from "./AnnouncementPopup.module.css";

/** Everything the popup shows - the same fields the app will receive. */
export type PopupContent = Pick<
  Announcement,
  "type" | "badgeLabel" | "badgeColor" | "title" | "message" | "imageUrl" | "buttonLayout" | "primaryText" | "secondaryText" | "priority"
>;

const ILLUSTRATION: Record<AnnouncementType, typeof Gift> = { offer: Gift, update: ArrowDownToLine, maintenance: Wrench, feature: Sparkles };

/**
 * The one GoGetFit announcement popup. Every announcement type renders through
 * this same layout - only the content changes. No image: the type's default
 * illustration. No announcement has a close button: whatever its priority,
 * the member answers it with one of its buttons.
 */
export function AnnouncementPopup({ content }: { content: PopupContent }) {
  const color = badgeHex(content.badgeColor);
  const Icon = ILLUSTRATION[content.type];
  return (
    <div className={styles.popup} role="figure" aria-label="Announcement popup preview" data-testid="announcement-popup">
      <div className={styles.media}>
        {content.imageUrl ? (
          <img src={content.imageUrl} alt="" className={styles.image} />
        ) : (
          <div className={styles.illustration} style={{ background: `radial-gradient(circle at 70% 30%, ${color}55, transparent 60%), linear-gradient(135deg, ${color}33, #141414 75%)` }} data-testid="popup-illustration">
            <span className={styles.illustrationIcon} style={{ color, borderColor: `${color}66`, background: `${color}1f` }}>
              <Icon size={34} strokeWidth={1.8} aria-hidden="true" />
            </span>
          </div>
        )}
      </div>
      <div className={styles.body}>
        {content.badgeLabel.trim() && (
          <span className={styles.badge} style={{ color, background: `${color}24`, borderColor: `${color}55` }} data-testid="popup-badge">
            {content.badgeLabel}
          </span>
        )}
        <h3 className={styles.title}>{content.title.trim() || "Your announcement title"}</h3>
        <p className={styles.message}>{content.message.trim() || "The message users read appears here."}</p>
        <div className={styles.buttons}>
          <span className={styles.primary}>{content.primaryText.trim() || "Primary button"}</span>
          {content.buttonLayout === "two" && <span className={styles.secondary}>{content.secondaryText.trim() || "Secondary button"}</span>}
        </div>
      </div>
    </div>
  );
}

/**
 * A phone showing the popup over a dimmed GoGetFit home screen. Android and
 * iOS differ only in the phone around it - the popup is the same.
 */
export function PhonePreview({ content, platform, size = "md" }: { content: PopupContent; platform: "android" | "ios"; size?: "md" | "lg" }) {
  return (
    <div className={`${styles.phone} ${styles[platform]} ${size === "lg" ? styles.large : ""}`} data-testid={`phone-${platform}`}>
      <div className={styles.screen}>
        <div className={styles.statusBar}>
          <span>{platform === "ios" ? "9:41" : "12:30"}</span>
          {platform === "ios" ? <span className={styles.island} /> : <span className={styles.punch} />}
          <span className={styles.statusIcons} aria-hidden="true">
            <i />
            <i />
            <b />
          </span>
        </div>
        <div className={styles.app} aria-hidden="true">
          <div className={styles.appHeader}>
            <span className={styles.appAvatar} />
            <span>
              <i style={{ width: 70 }} />
              <i style={{ width: 110, opacity: 0.6 }} />
            </span>
          </div>
          <div className={styles.appHero} />
          <div className={styles.appRow}>
            <span />
            <span />
            <span />
          </div>
          <div className={styles.appCard} />
          <div className={styles.appCard} />
        </div>
        <div className={styles.scrim}>
          <AnnouncementPopup content={content} />
        </div>
        <span className={styles.homeBar} />
      </div>
    </div>
  );
}
