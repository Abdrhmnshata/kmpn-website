"use client";

import { useState } from "react";

/**
 * A web deliverable (a landing page, a blog, a map) in a browser-like frame,
 * on a computer's width or a phone's, with a way out to a new tab.
 */
export function SiteFrame({ src, label, title }: { src: string; label: string; title: string }) {
  const [phone, setPhone] = useState(false);

  return (
    <div className="sf" data-phone={phone || undefined}>
      <div className="sf-bar">
        <span className="sf-dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span className="sf-url">
          <bdi>{label}</bdi>
        </span>
        <div className="sf-devices" role="group" aria-label="مقاس العرض">
          <button type="button" aria-pressed={!phone} onClick={() => setPhone(false)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="3" y="4" width="18" height="12" rx="2" />
              <path d="M8 20h8M12 16v4" />
            </svg>
            كمبيوتر
          </button>
          <button type="button" aria-pressed={phone} onClick={() => setPhone(true)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="7" y="2.5" width="10" height="19" rx="2" />
              <path d="M11 18.5h2" />
            </svg>
            موبايل
          </button>
        </div>
        <a href={src} target="_blank" rel="noopener" className="sf-open">
          افتح في صفحة جديدة
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
          </svg>
        </a>
      </div>
      <div className="sf-stage">
        <iframe src={src} title={title} className="sf-frame" loading="lazy" />
      </div>
    </div>
  );
}
