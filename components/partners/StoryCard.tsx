import Link from "next/link";
import type { Partner } from "@/lib/partners";
import type { PartnerStory } from "@/lib/partner-stories";

/** Logos drawn inside a padded white square; the rest fill their tile. */
const CONTAINED = new Set(["arba7"]);

export function PartnerLogo({ p, size, radius }: { p: Partner; size: number; radius: number }) {
  const contained = CONTAINED.has(p.slug);
  return (
    <span
      role="img"
      aria-label={p.name}
      className="p-logo"
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        backgroundImage: `url("${p.logo}")`,
        backgroundSize: contained ? "contain" : "cover",
        padding: contained ? Math.round(size * 0.16) : 0,
      }}
    />
  );
}

/** One joint project: the picture, who did what, and where it stands. */
export function StoryCard({ s, partner }: { s: PartnerStory; partner: Partner }) {
  const roles = [
    { who: "كامبين", items: s.ours },
    { who: partner.name, items: s.theirs },
  ];
  return (
    <article className="p-story">
      <div className="p-story-pic" style={{ background: s.image.bg }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={s.image.src} alt={s.image.alt} draggable={false} style={s.image.fit ? { objectFit: s.image.fit } : undefined} />
      </div>
      <div className="p-story-body">
        <div className="p-story-who">
          <PartnerLogo p={partner} size={44} radius={12} />
          <span>
            <b dir="ltr" className="num">{partner.name}</b>
            <small>مع {s.client}</small>
          </span>
        </div>
        <h3>{s.title}</h3>
        <p>{s.summary}</p>
        <div className="p-story-roles">
          {roles.map((r) => (
            <div key={r.who}>
              <h4>{r.who}</h4>
              <ul>
                {r.items.map((i) => (
                  <li key={i}>{i}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        {s.facts.length > 0 && (
          <dl className="p-story-facts">
            {s.facts.map((f) => (
              <div key={f.label}>
                <dd dir="ltr" className="num">{f.value}</dd>
                <dt>{f.label}</dt>
              </div>
            ))}
          </dl>
        )}
        {(s.status || s.href) && (
          <div className="p-story-foot">
            <span>{s.status}</span>
            {s.href && <Link href={s.href}>القصة كاملة ←</Link>}
          </div>
        )}
      </div>
    </article>
  );
}
