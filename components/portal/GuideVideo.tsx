"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

/**
 * The large player of a guide («الأدلة الإرشادية»).
 *
 * Notion's file addresses stop working an hour after they were read. A guide
 * is watched with pauses, so when the address dies the page is read again
 * for a new one, and the video goes on from where it stopped. The address is
 * otherwise kept as it was first given: the page is also read again when a
 * comment is sent, and that must not restart the video.
 */
export function GuideVideo({ src, title }: { src: string; title: string }) {
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const [current, setCurrent] = useState(src);
  const [state, setState] = useState<"ok" | "renewing" | "failed">("ok");
  const resume = useRef<{ at: number; play: boolean } | null>(null);
  /** Chrome pauses a video before it reports the error, and says so after it. */
  const playing = useRef(false);

  // The page came back with a new address.
  useEffect(() => {
    if (state === "renewing" && src !== current) setCurrent(src);
  }, [state, src, current]);

  // No new address, or it does not play either.
  useEffect(() => {
    if (state !== "renewing") return;
    const timer = setTimeout(() => setState("failed"), 15_000);
    return () => clearTimeout(timer);
  }, [state]);

  return (
    <>
      <video
        ref={video}
        className="g-video"
        src={current}
        title={title}
        controls
        playsInline
        preload="metadata"
        onPlay={() => {
          playing.current = true;
        }}
        onPause={() => {
          playing.current = false;
        }}
        onError={() => {
          if (state !== "ok") return setState("failed");
          resume.current ??= { at: video.current?.currentTime ?? 0, play: playing.current };
          // The page may already hold a newer address, from a comment sent since.
          if (src !== current) return setCurrent(src);
          setState("renewing");
          router.refresh();
        }}
        onLoadedMetadata={() => {
          const el = video.current;
          const back = resume.current;
          resume.current = null;
          setState("ok");
          if (!el || !back) return;
          el.currentTime = back.at;
          if (back.play) void el.play().catch(() => {});
        }}
      />
      {state === "failed" ? (
        <p className="p-meta" role="status" style={{ margin: 0 }}>
          تعذّر تشغيل الفيديو هنا. حدّث الصفحة، أو افتحه من الرابط بالأسفل.
        </p>
      ) : null}
    </>
  );
}
