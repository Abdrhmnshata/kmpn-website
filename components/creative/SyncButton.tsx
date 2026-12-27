"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

export type SyncState = { ok: boolean; more: boolean; message: string };

/** A history of months takes many rounds; this many is far past any real one. */
const MAX_ROUNDS = 60;

/** «حدّث دلوقتي»: asks Meta for the newest days, and keeps going while older ones are still to come. */
export function SyncButton({ action, first }: { action: () => Promise<SyncState>; first?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);

  async function run() {
    setBusy(true);
    setNote({ ok: true, text: "بنجيب الأرقام من ميتا…" });
    try {
      for (let round = 1; round <= MAX_ROUNDS && here.current; round++) {
        const r = await action();
        if (!here.current) return;
        setNote({ ok: r.ok, text: r.message });
        router.refresh();
        if (!r.ok || !r.more) break;
        // React holds the new numbers back while an action is running: a breath between rounds lets them show.
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }
    } catch {
      setNote({ ok: false, text: "الاتصال اتقطع. اللي اتحمّل محفوظ، دوس تاني يكمل." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="cx-sync">
      <button type="button" className={first ? "btn-primary p-small-btn" : "btn-outline p-small-btn"} onClick={run} disabled={busy}>
        {busy ? "بيتحدّث…" : first ? "هات الأرقام من ميتا" : "حدّث دلوقتي"}
      </button>
      <span role="status" className={note && !note.ok ? "cx-sync-note is-bad" : "cx-sync-note"}>
        {note?.text}
      </span>
    </div>
  );
}
