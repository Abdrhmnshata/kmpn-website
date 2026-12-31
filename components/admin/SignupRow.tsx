"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import type { AccountAccess } from "@/lib/portal/access";
import { askLabel, plainName, type DoorRequest } from "@/lib/portal/doors";
import type { Section } from "@/lib/portal/layer";
import { Status } from "@/components/portal/Bits";
import { AccessForm } from "./AccessForm";
import { accessLabel } from "./AdminBits";
import { ClientsToggle, TeamToggle, UnlinkClient } from "./AdminForms";
import { RequestPanel } from "./RequestPanel";
import { SolutionPicks, type SolutionChoice } from "./SolutionPicks";

/** `ads`: its reports hold the ad figures (a performance sheet, lib/reports/clients.ts). */
export type ClientChoice = {
  id: string;
  company: string;
  open: Section[];
  ads: boolean;
  /** The solutions that hold its data. */
  solutions: Omit<SolutionChoice, "on">[];
};

export type SignupPerson = {
  id: string;
  name: string;
  email: string;
  verified: boolean;
  /** KMPN's team; `admin`, the director, cannot be taken off it. */
  team: boolean;
  admin: boolean;
  /** On the team and opens every client's portal. */
  clients: boolean;
  /** Phone, company and dates, shown only once the row is open. */
  details: string[];
  linked: { client: ClientChoice; access: AccountAccess | null }[];
  /** The partner whose portal it opens. */
  partner: string | null;
  /** That portal is a media buyer's. */
  buyer: boolean;
  /** Nothing of its own yet: it sees «الأبواب», and `request` is what it asked for there. */
  outside: boolean;
  request: DoorRequest | null;
  /** The solutions this account could have; empty when there are none for it. */
  solutions: SolutionChoice[];
  /** Ids of the solutions it was given, seen or not. */
  given: string[];
};

/**
 * «كل العملاء» in the list of clients: an account manager on KMPN's team, who
 * opens every portal from /team, one at a time. Not a link to each client: a portal of all of
 * them at once takes more calls than Notion allows.
 */
const EVERY = "every";

/**
 * One signed-up account on one line; a click opens, in place, the clients it
 * belongs to and what it sees of each. A closed row keeps the choices made in
 * it until the page is left.
 */
export function SignupRow({
  person,
  clients,
  partners,
  startOpen,
}: {
  person: SignupPerson;
  /** Every client it could be linked to. */
  clients: ClientChoice[];
  /** The partners' portals it could be let into. */
  partners: { slug: string; name: string }[];
  startOpen: boolean;
}) {
  const { id, name, email, verified, team, admin, linked, partner } = person;
  const request = person.outside ? person.request : null;
  const named = request?.role === "client" ? clients.find((c) => plainName(c.company) === plainName(request.company)) : undefined;
  const [open, setOpen] = useState(startOpen);
  const [seen, setSeen] = useState(startOpen);
  const [asked, setAsked] = useState(named?.id ?? "");
  const panel = useId();
  const row = useRef<HTMLElement>(null);

  useEffect(() => {
    if (startOpen) row.current?.scrollIntoView({ block: "center" });
  }, [startOpen]);

  const has = new Set(linked.map((l) => l.client.id));
  // Once it is linked, the client is in `linked`, and the choice is done.
  const all = admin || person.clients;
  if (asked && (has.has(asked) || (all && asked === EVERY))) setAsked("");
  const rest = clients.filter((c) => !has.has(c.id));
  const adding = rest.find((c) => c.id === asked);
  const waiting = request?.status === "sent";

  /** Chosen with the link itself; the ones it could have already are under its clients. */
  const withLink = (client: ClientChoice) =>
    team || admin
      ? []
      : client.solutions
          .filter((s) => !person.solutions.some((mine) => mine.id === s.id))
          .map((s) => ({ ...s, on: person.given.includes(s.id) }));

  /** What it sees of a client, in a few words: by its solutions when it has no section. */
  const sees = (client: ClientChoice, access: AccountAccess | null) => {
    const has = client.solutions.filter((s) => person.given.includes(s.id)).map((s) => s.label);
    return access && !access.sections.length && has.length ? `${has.join(" و")} بس` : accessLabel(access, client.open);
  };

  const block = (client: ClientChoice, access: AccountAccess | null, isLinked: boolean) => (
    <section key={client.id} className="a-person-client">
      {isLinked && (linked.length > 1 || adding || team || admin) ? <h3>{client.company}</h3> : null}
      <AccessForm email={email} client={client} access={access} linked={isLinked} solutions={isLinked ? [] : withLink(client)}>
        {isLinked ? <UnlinkClient clientId={client.id} email={email} /> : null}
      </AccessForm>
    </section>
  );

  return (
    <article ref={row} className="a-person">
      <div className="a-person-head">
        <h2>
          <button
            type="button"
            className="a-person-row"
            aria-expanded={open}
            aria-controls={panel}
            onClick={() => {
              setOpen(!open);
              setSeen(true);
            }}
          >
            <span className="a-person-face" aria-hidden="true">
              {[...name][0]?.toUpperCase()}
            </span>
            <span className="a-person-who">
              <bdi className="a-person-name">{name}</bdi>
              {verified ? null : <Status label="ما أكدش إيميله" tone="off" />}
              {request ? (
                <Status label={waiting ? `طلب: ${askLabel(request)}` : "مستني تعديله"} tone={waiting ? "warn" : "off"} />
              ) : person.outside ? (
                <Status label="ما اختارش باب" tone="off" />
              ) : null}
              {team || admin ? <Status label="الفريق" tone="info" /> : null}
              {request?.company ? (
                <span className="p-meta">
                  <bdi>{request.company}</bdi>
                </span>
              ) : null}
              {partner ? (
                <span className="p-meta">
                  {person.buyer ? "ميديا باير" : "شريك"} · <bdi>{partner}</bdi>
                </span>
              ) : null}
              {all || linked.length ? (
                <span className="p-meta">
                  {all ? `كل العملاء${linked.length ? "، " : ""}` : null}
                  {linked.length > 2
                    ? `${linked.length} عملاء`
                    : linked.map(({ client, access }, i) => (
                        <span key={client.id}>
                          {i ? "، " : ""}
                          <bdi>{client.company}</bdi> · {sees(client, access)}
                        </span>
                      ))}
                </span>
              ) : null}
            </span>
            {waiting && !open ? (
              <span className="btn-primary a-person-go">راجع</span>
            ) : (
              <span className="a-person-arrow" aria-hidden="true" />
            )}
          </button>
        </h2>
        {/* The director's own page is the one they are on. */}
        {admin ? null : (
          <Link href={`/admin/as/${id}`} prefetch={false} className="btn-outline a-person-view" aria-label={`معاينة صفحة ${name}`}>
            معاينة
          </Link>
        )}
      </div>

      {seen ? (
        <div id={panel} className="a-person-panel" hidden={!open}>
          {request ? (
            <RequestPanel key={request.at + request.status} id={id} name={name} email={email} request={request} partners={partners} matched={named && asked === named.id ? named.company : null} />
          ) : null}
          {/* One keyed list: the form just used to link stays in place, with its message. */}
          {[
            ...linked.map(({ client, access }) => block(client, access, true)),
            verified && rest.length ? (
              <select
                key="pick"
                className="field a-select"
                value={asked}
                onChange={(e) => setAsked(e.target.value)}
                aria-label={linked.length ? "عميل كمان" : "العميل"}
              >
                <option value="">{linked.length ? "+ عميل كمان" : "اختار العميل"}</option>
                {team || admin ? null : <option value={EVERY}>كل العملاء</option>}
                {rest.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.company}
                  </option>
                ))}
              </select>
            ) : null,
            adding ? block(adding, null, false) : null,
          ]}
          {/* One section before and after the save, so the form stays in place, with its message. */}
          {team || admin || asked === EVERY ? (
            <section className="a-person-client">
              <h3>بوابات العملاء</h3>
              {all ? (
                <p className="p-meta">
                  بيفتح بوابة أي عميل من{" "}
                  <Link href="/team" prefetch={false} className="p-link">
                    صفحة الفريق
                  </Link>
                  ، للقراءة، ومعاها سجل نشاط العملاء.
                </p>
              ) : (
                <p className="p-meta">
                  {team ? "مقفولة. " : null}للأكاونت مانجر بس: <bdi dir="ltr">{email}</bdi>{" "}
                  {team ? "هيشوف بوابات كل العملاء ونشاطهم." : "هيبقى من فريق كامبين ويشوف بوابات كل العملاء ونشاطهم."}
                </p>
              )}
              {admin ? null : <ClientsToggle id={id} clients={person.clients} />}
            </section>
          ) : null}
          {person.solutions.length ? (
            // A client linked just now can bring a solution, given with the link: start again from what is saved.
            <SolutionPicks key={person.solutions.map((s) => s.id).join()} account={id} solutions={person.solutions} />
          ) : null}
          <div className="a-person-foot">
            <p className="p-meta">
              <bdi dir="ltr">{email}</bdi>
              {person.details.map((d) => (
                <span key={d}>
                  {" "}
                  · <bdi>{d}</bdi>
                </span>
              ))}
            </p>
            {verified && !admin && asked !== EVERY ? <TeamToggle id={id} team={team} /> : null}
          </div>
        </div>
      ) : null}
    </article>
  );
}
