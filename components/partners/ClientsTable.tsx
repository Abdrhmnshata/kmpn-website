"use client";

import Link from "next/link";
import { useState } from "react";
import { Status } from "@/components/portal/Bits";
import { FIT_LABEL, STAGE_LABEL, STAGE_TONE, priorityLabel } from "@/lib/partners/labels";
import type { ClientRow } from "@/lib/partners/types";

const uniq = <T extends string>(list: (T | null)[]) => [...new Set(list.filter((v): v is T => v !== null))].sort();

export function ClientsTable({ rows, base, filters = false }: { rows: ClientRow[]; base: string; filters?: boolean }) {
  const [q, setQ] = useState("");
  const [country, setCountry] = useState("");
  const [year, setYear] = useState("");
  const [stage, setStage] = useState("");
  const shown = rows.filter(
    (r) =>
      r.name.toLowerCase().includes(q.trim().toLowerCase()) &&
      (!country || r.country === country) &&
      (!year || r.year === year) &&
      (!stage || r.stage === stage),
  );
  const pick = (label: string, all: string, value: string, set: (v: string) => void, options: [string, string][]) => (
    <select className="field" aria-label={label} value={value} onChange={(e) => set(e.target.value)}>
      <option value="">{all}</option>
      {options.map(([v, text]) => (
        <option key={v} value={v}>
          {text}
        </option>
      ))}
    </select>
  );
  const plain = (list: string[]) => list.map((v): [string, string] => [v, v]);

  return (
    <>
      {filters ? (
        <div className="pt-filters">
          <input type="search" className="field" placeholder="ابحث عن عميل" aria-label="ابحث عن عميل" value={q} onChange={(e) => setQ(e.target.value)} />
          {pick("الدولة", "كل الدول", country, setCountry, plain(uniq(rows.map((r) => r.country))))}
          {pick("السنة", "كل السنوات", year, setYear, plain(uniq(rows.map((r) => r.year)).reverse()))}
          {pick("الحالة", "كل الحالات", stage, setStage, uniq(rows.map((r) => r.stage)).map((s) => [s, STAGE_LABEL[s]]))}
        </div>
      ) : null}
      {shown.length ? (
        <table className="pt-table">
          <thead>
            <tr>
              <th>العميل</th>
              <th>الدولة</th>
              <th>الأولوية</th>
              <th>مناسب؟</th>
              <th>الخدمات المناسبة</th>
              <th>الحالة</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id}>
                <td data-label="العميل">
                  <Link href={`${base}&client=${r.id}`} prefetch={false} className="pt-name">
                    <bdi>{r.name}</bdi>
                  </Link>
                  {r.year ? <small>مع كامبين منذ {r.year}</small> : null}
                </td>
                <td data-label="الدولة">{r.country ?? "—"}</td>
                <td data-label="الأولوية">{priorityLabel(r.priority) ?? "—"}</td>
                <td data-label="مناسب؟">{r.feedback?.fit ? FIT_LABEL[r.feedback.fit] : "—"}</td>
                <td data-label="الخدمات المناسبة">{r.feedback?.services || "—"}</td>
                <td data-label="الحالة">
                  <Status label={STAGE_LABEL[r.stage]} tone={STAGE_TONE[r.stage]} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="p-meta">لا يوجد عملاء بهذه المواصفات.</p>
      )}
    </>
  );
}
