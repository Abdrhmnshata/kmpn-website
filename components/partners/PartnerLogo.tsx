import type { Partner } from "@/lib/partners";

/** Partner logo in a square tile; partners without a logo get their initial. */
export function PartnerLogo({ partner, size = 56 }: { partner: Partner; size?: number }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        flex: "none",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: Math.round(size * 0.28),
        border: "1px solid var(--card-border)",
        background: "var(--bg)",
        padding: Math.round(size * 0.18),
      }}
    >
      {partner.logo ? (
        <span
          role="img"
          aria-label={partner.name}
          style={{
            display: "block",
            width: "100%",
            height: "100%",
            background: "center/contain no-repeat",
            backgroundImage: `url("${partner.logo}")`,
          }}
        />
      ) : (
        <span
          aria-hidden="true"
          className="num"
          style={{
            fontSize: size * 0.42,
            fontWeight: 800,
            color: "var(--accent)",
            lineHeight: 1,
          }}
        >
          {partner.name.charAt(0)}
        </span>
      )}
    </div>
  );
}
