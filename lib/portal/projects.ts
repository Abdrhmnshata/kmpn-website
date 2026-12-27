import { isDoneProject, isRunningProject } from "./format";
import type { Project } from "./notion";

/**
 * A client's projects as a tree: main projects with their sub-projects, to
 * any depth ("Parent project" in Notion). A project whose parent the client
 * does not see stands as a main one.
 */
export type ProjectTree = {
  /** Main projects: under way, then not started, then done; by start date in each. */
  top: Project[];
  children: (id: string) => Project[];
  /** From the main project down to the one right above it. */
  parents: (project: Project) => Project[];
  /** The project itself and everything under it. */
  within: (project: Project) => Project[];
  /**
   * The pieces of work a project comes down to, each once: a parent with
   * open work under it stands aside for what is under it; any other stands
   * for itself and all it holds. In the order of `top`.
   */
  units: (project: Project) => Project[];
};

export function projectTree(projects: Project[]): ProjectTree {
  const byId = new Map(projects.map((p) => [p.id, p]));
  const above = (p: Project) => (p.parentId ? byId.get(p.parentId) : undefined);
  /** Two projects set as each other's parent would show nowhere: the loop is cut. */
  const looped = (p: Project) => {
    const seen = new Set<string>();
    for (let at: Project | undefined = p; at; at = above(at)) {
      if (seen.has(at.id)) return true;
      seen.add(at.id);
    }
    return false;
  };
  const parentOf = new Map(projects.map((p) => [p.id, looped(p) ? undefined : above(p)]));

  const under = new Map<string, Project[]>();
  const top: Project[] = [];
  for (const p of projects) {
    const parent = parentOf.get(p.id);
    if (parent) under.set(parent.id, [...(under.get(parent.id) ?? []), p]);
    else top.push(p);
  }
  const rank = (p: Project) => (isDoneProject(p.status) ? 2 : isRunningProject(p.status) ? 0 : 1);
  const order = (a: Project, b: Project) =>
    rank(a) - rank(b) ||
    (a.start ?? "9").localeCompare(b.start ?? "9");
  top.sort(order);
  under.forEach((list) => list.sort(order));

  const children = (id: string) => under.get(id) ?? [];
  const parents = (p: Project): Project[] => {
    const parent = parentOf.get(p.id);
    return parent ? [...parents(parent), parent] : [];
  };
  const within = (p: Project): Project[] => [p, ...children(p.id).flatMap(within)];
  const pieces = (p: Project): Project[] =>
    within(p).slice(1).every((x) => isDoneProject(x.status)) ? [p] : children(p.id).flatMap(pieces);
  return { top, children, parents, within, units: (p) => pieces(p).sort(order) };
}

/** The work still open, each project once (ProjectTree.units). */
export function openWork(projects: Project[]): Project[] {
  const tree = projectTree(projects);
  return tree.top.flatMap(tree.units).filter((p) => !isDoneProject(p.status));
}
