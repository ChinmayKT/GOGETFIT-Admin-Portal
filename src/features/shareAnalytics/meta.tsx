import { CONTENT_TYPE_COLOR, CONTENT_TYPE_ICON, DESTINATION_COLOR, DESTINATION_ICON } from "./palette";
import type { ShareContentType, ShareDestination } from "../../types/shareAnalytics";

export function ContentTypeIcon({ type, size = 16 }: { type: ShareContentType; size?: number }) {
  const Icon = CONTENT_TYPE_ICON[type];
  return <Icon size={size} color={CONTENT_TYPE_COLOR[type]} aria-hidden="true" />;
}

export function DestinationIcon({ destination, size = 22 }: { destination: ShareDestination; size?: number }) {
  const Icon = DESTINATION_ICON[destination];
  return (
    <span
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        background: DESTINATION_COLOR[destination],
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      <Icon size={Math.round(size * 0.55)} color="#000" strokeWidth={2.4} />
    </span>
  );
}
