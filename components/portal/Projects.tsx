import Link from "next/link";
import { customerIdsFor, type PortalData, type Project } from "@/lib/portal/notion";
import {
  deliverableStatus,
  formatDay,
  formatDays,
  isDoneProject,
  isPendingResource,
  isRunningProject,
  projectStatus,
} from "@/lib/portal/format";
import { meetingOpens } from "@/lib/portal/layer";
import { projectTree, type ProjectTree } from "@/lib/portal/projects";
import { Empty, PageHead, Status } from "./Bits";
import { ProjectsTimeline } from "./ClientDeliveries";
import { deliveryPlaces, type DeliveryView } from "./Deliveries";
import { ItemComments } from "./ItemComments";
import { meetingAnchor, resourceAnchor } from "./Views";

/** Where the page's links go: the client's own pages, or the team's view of them. */
export type ProjectLinks = {
  resources: string;
  meetings: string;
  meeting: (id: string) => string;
  delivery: (view: DeliveryView) => string;
};

/** The client's own addresses (/portal/…). */
export const PORTAL_PROJECT_LINKS: ProjectLinks = {
  resources: "/portal/resources",
  meetings: "/portal/meetings",
  meeting: (id) => `/portal/meetings?open=${id}#${meetingAnchor(id)}`,
  delivery: (view) => (view === "library" ? "/portal/deliverables/library" : `/portal/deliverables?d=${view}`),
};

/** What belongs to a project, or to anything under it. */
type Linked = Pick<PortalData, "resources" | "deliverables" | "meetings">;

const some = (l: Linked) => l.resources.length + l.deliverables.length + l.meetings.length > 0;

/** Chips shown on one line before «عرض الكل». */
const SHOWN = 8;

/**
 * «المشاريع» on one page. First what is asked of the client; then each main
 * project as a line its pieces of work hang on (ProjectTree.units), one
 * opening in place at a time: asked, delivered, met about, sub-projects.
 * What is done folds into the line's last stop, and opens the same way.
 *
 * `canComment`: the signed-in client; not the team's view.
 */
export function ProjectsView({
  data,
  links,
  canComment = false,
}: {
  data: PortalData;
  links: ProjectLinks;
  canComment?: boolean;
}) {
  const tree = projectTree(data.projects);
  // Only what this account already sees is in `data`, so nothing withheld shows here.
  const asked = data.resources
    .filter((r) => isPendingResource(r.status))
    .sort((a, b) => (a.due ?? "9").localeCompare(b.due ?? "9"));
  const linked = (projects: Project[]): Linked => {
    const ids = new Set(projects.map((p) => p.id));
    const here = (row: { projects: string[] }) => row.projects.some((id) => ids.has(id));
    return {
      resources: asked.filter(here),
      deliverables: data.deliverables.filter(here),
      meetings: data.meetings.filter(here),
    };
  };

  const lines = tree.top.map((main) => ({ main, units: tree.units(main) }));
  // A main project that is one piece of work needs no title above it.
  const single = lines.filter(({ main, units }) => units[0] === main).map(({ main }) => main);
  const parted = lines.filter(({ main, units }) => units[0] !== main);
  const first = [...single, ...parted.flatMap(({ units }) => units)].find(
    (p) => !isDoneProject(p.status) && (some(linked(tree.within(p))) || tree.children(p.id).length > 0),
  );

  const shared = { tree, linked, canComment, links, place: deliveryPlaces(data), first };
  return (
    <>
      <PageHead title="المشاريع" lead="مراحل العمل التي ينفذها فريق كامبين معك، وحالة كل مرحلة." />
      <div className="pj">
        {asked.length ? (
          <details className="pj-asked">
            <summary>
              <span className="pj-main">
                <span className="pj-name">مطلوب منك</span>
              </span>
              <span className="pj-count num">{asked.length}</span>
              <Chevron />
            </summary>
            <ul>
              {asked.map((r) => (
                <li key={r.id}>
                  <span className="pj-main">
                    <bdi>{r.name}</bdi>
                    {r.due ? <small>الموعد {formatDay(r.due)}</small> : null}
                  </span>
                  <Link
                    href={`${links.resources}#${resourceAnchor(r.id)}`}
                    prefetch={false}
                    className="pj-send"
                    aria-label={`إرسال ${r.name}`}
                  >
                    إرسال
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        ) : null}

        {single.length ? <Line projects={single} {...shared} /> : null}
        {parted.map(({ main, units }) => (
          <Line key={main.id} main={main} projects={units} {...shared} />
        ))}
        {data.projects.length ? null : <Empty>ليس لديك أي مشاريع حتى الآن.</Empty>}
      </div>
      <ProjectsTimeline
        customerIds={customerIdsFor(data, "projects")}
        stages={tree.top.length === 1 && parted.length ? tree.children(tree.top[0].id) : tree.top}
      />
    </>
  );
}

type Shared = {
  tree: ProjectTree;
  linked: (projects: Project[]) => Linked;
  canComment: boolean;
  links: ProjectLinks;
  place: ReturnType<typeof deliveryPlaces>;
  /** The project open from the start. */
  first: Project | undefined;
};

/** A main project's pieces of work on one line; without `main`, the projects that stand alone. */
function Line({ main, projects, ...shared }: { main?: Project; projects: Project[] } & Shared) {
  const { tree, linked, canComment } = shared;
  const open = projects.filter((p) => !isDoneProject(p.status));
  const done = projects.filter((p) => isDoneProject(p.status));

  // What is on the main project itself, or on a parent between it and its pieces.
  const covered = new Set(projects.flatMap(tree.within).map((p) => p.id));
  const rest = main ? linked(tree.within(main).filter((p) => !covered.has(p.id))) : null;
  const loose = (row: { projects: string[] }) => !row.projects.some((id) => covered.has(id));
  const general: Linked | null = rest && {
    resources: rest.resources.filter(loose),
    deliverables: rest.deliverables.filter(loose),
    meetings: rest.meetings.filter(loose),
  };

  return (
    <section className="pj-line" aria-label={main ? undefined : "مشاريع"}>
      {main ? (
        <header>
          <h2>
            <bdi>{main.name}</bdi>
          </h2>
          <span className="p-meta">
            تم <span className="num">{done.length}</span> من <span className="num">{projects.length}</span>
          </span>
        </header>
      ) : null}
      <ul>
        {open.map((p) => (
          <Stop key={p.id} project={p} {...shared} />
        ))}
        {main && general && (some(general) || canComment) ? (
          <li className="pj-stop">
            <details name="pj">
              <summary>
                <span className="pj-dot pj-dot-none" aria-hidden="true" />
                <span className="pj-main">
                  <span className="pj-name">عام للمشروع كله</span>
                </span>
                <Asked count={general.resources.length} />
                <Chevron />
              </summary>
              <Inside project={main} items={general} subs={[]} {...shared} />
            </details>
          </li>
        ) : null}
        {done.length ? (
          <li className="pj-stop">
            <details>
              <summary>
                <Dot tone="done" />
                <span className="pj-main">
                  <span className="pj-name">تم إنجازه</span>
                </span>
                <span className="pj-count num">{done.length}</span>
                <Chevron />
              </summary>
              <ul className="pj-done">
                {done.map((p) => (
                  <Finished key={p.id} project={p} {...shared} />
                ))}
              </ul>
            </details>
          </li>
        ) : null}
      </ul>
    </section>
  );
}

/** One piece of work on the line; it opens when there is something in it. */
function Stop({ project, ...shared }: { project: Project } & Shared) {
  const { tree, linked, canComment, first } = shared;
  const items = linked(tree.within(project));
  const subs = tree.children(project.id);
  const above = tree.parents(project).slice(1);
  const head = (
    <>
      <Dot tone={isRunningProject(project.status) ? "doing" : "todo"} />
      <span className="pj-main">
        <bdi className="pj-name">{project.name}</bdi>
        {above.length ? (
          <small>
            ضمن{" "}
            {above.map((p, i) => (
              <span key={p.id}>
                {i ? " › " : ""}
                <bdi>{p.name}</bdi>
              </span>
            ))}
          </small>
        ) : null}
        <small>{[projectStatus(project.status)[0], formatDays(project.start, project.end)].filter(Boolean).join(" · ")}</small>
      </span>
    </>
  );
  return (
    <li className="pj-stop">
      {some(items) || subs.length || canComment ? (
        <details name="pj" open={project === first}>
          <summary>
            {head}
            <Asked count={items.resources.length} />
            <Chevron />
          </summary>
          <Inside project={project} items={items} subs={subs} {...shared} />
        </details>
      ) : (
        <div className="pj-flat">{head}</div>
      )}
    </li>
  );
}

/** A finished one, with the names of what was under it. */
function Finished({ project, ...shared }: { project: Project } & Shared) {
  const { tree, linked, canComment } = shared;
  const items = linked(tree.within(project));
  const under = tree.within(project).slice(1);
  const head = (
    <>
      <Tick />
      <span className="pj-main">
        <bdi>{project.name}</bdi>
        {under.length ? (
          <small>
            {under.map((p, i) => (
              <span key={p.id}>
                {i ? "، " : ""}
                <bdi>{p.name}</bdi>
              </span>
            ))}
          </small>
        ) : null}
      </span>
    </>
  );
  return (
    <li>
      {some(items) || canComment ? (
        <details name="pj-done">
          <summary>
            {head}
            <Asked count={items.resources.length} />
            <Chevron />
          </summary>
          <Inside project={project} items={items} subs={[]} {...shared} />
        </details>
      ) : (
        <div className="pj-flat">{head}</div>
      )}
    </li>
  );
}

/** What opens under a project. */
function Inside({
  project,
  items,
  subs,
  links,
  place,
  canComment,
}: { project: Project; items: Linked; subs: Project[] } & Shared) {
  const { resources, deliverables, meetings } = items;
  return (
    <div className="pj-in">
      {resources.length ? (
        <Chips title="مطلوب منك" more={resources.length > SHOWN ? links.resources : null} asked>
          {resources.slice(0, SHOWN).map((r) => (
            <li key={r.id}>
              <Link href={`${links.resources}#${resourceAnchor(r.id)}`} prefetch={false} className="pj-chip pj-chip-asked">
                <Send />
                <bdi>{r.name}</bdi>
              </Link>
            </li>
          ))}
        </Chips>
      ) : null}
      {deliverables.length ? (
        <Chips
          title="التسليمات"
          more={deliverables.length > SHOWN ? links.delivery(place(deliverables[0]).view) : null}
        >
          {deliverables.slice(0, SHOWN).map((d) => {
            const { view, title } = place(d);
            const [state, tone] = deliverableStatus(d.status);
            return (
              <li key={d.id}>
                <Link href={links.delivery(view)} prefetch={false} className="pj-chip">
                  <bdi>{title}</bdi>
                  {tone === "ok" ? null : <Status label={state} tone={tone} />}
                  {d.date ? <small>{formatDay(d.date)}</small> : null}
                </Link>
              </li>
            );
          })}
        </Chips>
      ) : null}
      {meetings.length ? (
        <Chips title="الاجتماعات" more={meetings.length > SHOWN ? links.meetings : null}>
          {meetings.slice(0, SHOWN).map((m) => (
            <li key={m.id}>
              <Link
                href={meetingOpens(m.status) ? links.meeting(m.id.replace(/-/g, "")) : links.meetings}
                prefetch={false}
                className="pj-chip"
              >
                <bdi>{m.name}</bdi>
                {m.date ? <small>{formatDay(m.date)}</small> : null}
              </Link>
            </li>
          ))}
        </Chips>
      ) : null}
      {subs.length ? (
        <Chips title="المشاريع الفرعية" more={null}>
          {subs.map((p) => {
            const [label, tone] = projectStatus(p.status);
            return (
              <li key={p.id} className="pj-chip">
                <bdi>{p.name}</bdi>
                <Status label={label} tone={tone} />
              </li>
            );
          })}
        </Chips>
      ) : null}
      {canComment ? (
        <div className="pj-talk">
          <ItemComments kind="project" id={project.id} name={project.name} enabled />
        </div>
      ) : null}
    </div>
  );
}

function Chips({
  title,
  more,
  asked = false,
  children,
}: {
  title: string;
  /** The section's page, for what the line leaves out. */
  more: string | null;
  asked?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className={asked ? "pj-row pj-row-asked" : "pj-row"}>
      <h3>{title}</h3>
      <ul>
        {children}
        {more ? (
          <li>
            <Link href={more} prefetch={false} className="p-link">
              عرض الكل ←
            </Link>
          </li>
        ) : null}
      </ul>
    </section>
  );
}

/** «مطلوب منك 2» on a closed line. */
function Asked({ count }: { count: number }) {
  return count ? (
    <span className="pj-want">
      <span>مطلوب منك</span> <span className="num">{count}</span>
    </span>
  ) : null;
}

function Dot({ tone }: { tone: "doing" | "todo" | "done" }) {
  return (
    <span className={`pj-dot pj-dot-${tone}`} aria-hidden="true">
      {tone === "done" ? <Tick /> : null}
    </span>
  );
}

const ICON = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

const Chevron = () => (
  <svg className="pj-chev" width="20" height="20" {...ICON}>
    <path d="m6 9 6 6 6-6" />
  </svg>
);

const Tick = () => (
  <svg className="pj-tick" width="20" height="20" {...ICON}>
    <path d="m5 13 4 4L19 7" />
  </svg>
);

const Send = () => (
  <svg width="17" height="17" {...ICON}>
    <path d="M12 15V4m0 0L8 8m4-4 4 4" />
    <path d="M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4" />
  </svg>
);
