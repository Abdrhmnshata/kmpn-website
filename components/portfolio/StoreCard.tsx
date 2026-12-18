import Image from "next/image";
import {
  countryLabel,
  displayHost,
  logoBackground,
  migrationLabel,
  type Store,
} from "@/lib/portfolio";
import { LogoMedia, PinIcon } from "./bits";

/**
 * Same card as on commerce.kmpn.agency: only the store's address and the arrow
 * are links, and only while the store is active.
 */
export function StoreCard({ store: s }: { store: Store }) {
  const active = s.status === "active";
  const country = countryLabel(s.country);
  const migration = migrationLabel(s.migratedFrom);

  return (
    <div className="work-card store-card">
      <span className={active ? "store-badge is-active" : "store-badge"}>
        <i aria-hidden="true" />
        {active ? "Active" : "Inactive"}
      </span>

      {s.image ? (
        <div className="work-media" style={{ background: s.image.color ?? "#0E1A1F" }}>
          <Image
            src={s.image.src}
            width={s.image.width}
            height={s.image.height}
            alt={`متجر ${s.name}`}
            sizes="(max-width: 720px) 100vw, (max-width: 1100px) 50vw, 380px"
          />
        </div>
      ) : s.logo ? (
        <LogoMedia logo={s.logo} alt={`شعار ${s.name}`} />
      ) : (
        <div className="work-media" style={{ background: "var(--sunk)" }} />
      )}

      <div className="work-body">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {s.logo && s.image && (
            <span className="work-avatar" style={{ background: logoBackground(s.logo) }}>
              <Image src={s.logo.src} width={s.logo.width} height={s.logo.height} alt="" sizes="36px" />
            </span>
          )}
          <h3 className="num work-title">{s.name}</h3>
        </div>

        <p className="store-industry">{s.industry}</p>

        <div className="work-meta">
          {country && (
            <span>
              <PinIcon />
              {country}
            </span>
          )}
          {s.year && <span className="num">{s.year}</span>}
          {migration && <span>{migration}</span>}
        </div>

        {active && s.url && (
          <a href={s.url} target="_blank" rel="noopener noreferrer" className="store-link">
            <bdi>{displayHost(s.url)}</bdi>
            <span aria-hidden="true">↗</span>
          </a>
        )}
      </div>
    </div>
  );
}
