import "server-only";
import { unstable_cache } from "next/cache";
import type { LibraryItem } from "./notion";

/**
 * The pictures and videos of each piece in «مكتبة المحتوى»: what its card
 * shows from outside, and what opens with it.
 *
 * In this order: pictures on the Notion row itself, the Drive files linked
 * on it, then what is inside its Drive folder. Drive is asked as anyone on
 * the web would be: only files that were already shared by link answer.
 * Nothing here signs in to Drive or changes who can open a file, so a piece
 * whose files are private needs its picture in the row's "Thumbnails".
 */

export type LibraryMedia = {
  kind: "image" | "video";
  /** Small, for the card and the strip; the next one is tried when one fails. */
  thumbs: string[];
  /** Large, for the opened piece. */
  full: string[];
  /** Drive's player, for a video. */
  player: string | null;
};

export type LibraryPiece = Omit<LibraryItem, "pictures" | "driveIds" | "folderIds" | "formatKnown" | "cover"> & {
  covers: string[];
  media: LibraryMedia[];
};

type FolderFile = { id: string; kind: "image" | "video" };

const MAX_FILES = 60;
const MAX_FOLDERS = 12;
const FOLDER_SECONDS = 30 * 60;

const thumbnail = (id: string, width: number) => `https://drive.google.com/thumbnail?id=${id}&sz=w${width}`;

const fromDrive = (id: string, kind: "image" | "video"): LibraryMedia => ({
  kind,
  thumbs: [thumbnail(id, 600)],
  full: [thumbnail(id, 1600)],
  player: kind === "video" ? `https://drive.google.com/file/d/${id}/preview` : null,
});

const fromNotion = (url: string): LibraryMedia => ({ kind: "image", thumbs: [url], full: [url], player: null });

/** One folder's page as Drive shows it to the web: a link and a file type for each entry. */
async function readFolder(id: string): Promise<{ files: FolderFile[]; folders: string[] }> {
  const res = await fetch(`https://drive.google.com/embeddedfolderview?id=${id}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
  // Private or gone: nothing to show, and nothing to ask for again soon.
  if (!res.ok) {
    if (res.status >= 500 || res.status === 429) throw new Error(`folder: HTTP ${res.status}`);
    return { files: [], folders: [] };
  }
  const files: FolderFile[] = [];
  const folders: string[] = [];
  for (const entry of (await res.text()).split('class="flip-entry"').slice(1)) {
    const entryId = entry.match(/id="entry-([\w-]{10,80})"/)?.[1];
    if (!entryId) continue;
    if (/\/drive\/(?:u\/\d+\/)?folders\//.test(entry)) folders.push(entryId);
    else {
      const kind = entry.match(/\/type\/(image|video)\//)?.[1];
      if (kind === "image" || kind === "video") files.push({ id: entryId, kind });
    }
  }
  return { files, folders };
}

/** The pictures and videos in a folder and the folders right inside it. */
const folderFiles = (id: string): Promise<FolderFile[]> =>
  unstable_cache(
    async () => {
      const top = await readFolder(id);
      const inner = await Promise.all(top.folders.slice(0, MAX_FOLDERS).map(readFolder));
      return [...top.files, ...inner.flatMap((f) => f.files)].slice(0, MAX_FILES);
    },
    ["portal-library-folder-v1", id],
    { revalidate: FOLDER_SECONDS },
  )().catch((err) => {
    console.error("[library] folder:", err instanceof Error ? err.message : err);
    return [];
  });

export async function withMedia(items: LibraryItem[]): Promise<LibraryPiece[]> {
  // A folder is opened only for a piece with nothing nearer to show.
  const wanted = (item: LibraryItem) => (item.pictures.length || item.driveIds.length ? [] : item.folderIds);
  const ids = [...new Set(items.flatMap(wanted))];
  const held = new Map(await Promise.all(ids.map(async (id) => [id, await folderFiles(id)] as const)));

  return items.map((item) => {
    const { pictures, driveIds, folderIds: _, formatKnown, cover: __, ...rest } = item;
    const inFolder = wanted(item).flatMap((id) => held.get(id) ?? []);
    // Nobody wrote what it is: its files say.
    const images = driveIds.length ? 0 : inFolder.length ? inFolder.filter((f) => f.kind === "image").length : pictures.length;
    const format =
      formatKnown || driveIds.length || !images || images < inFolder.length || (!inFolder.length && images < 2)
        ? item.format
        : "static";

    const own = pictures.map(fromNotion);
    const files = driveIds.map((id) => fromDrive(id, format === "video" ? "video" : "image"));
    const media =
      format === "video" ? (files.length ? files : own.length ? own : inFolder.map((f) => fromDrive(f.id, f.kind))) : own.length ? own : files.length ? files : inFolder.map((f) => fromDrive(f.id, f.kind));
    return {
      ...rest,
      format,
      covers: [...new Set([...pictures.slice(0, 1), ...media.slice(0, 2).flatMap((m) => m.thumbs)])],
      media,
    };
  });
}
