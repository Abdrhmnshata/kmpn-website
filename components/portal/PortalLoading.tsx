/** The portal's first load, while its Notion data is read. Later pages open over the one that is showing (NavProgress). */
export function PortalLoading() {
  return (
    <div className="p-loading" role="status" aria-live="polite">
      <span className="p-spinner" aria-hidden="true" />
      <span>جارٍ تحميل بياناتك…</span>
    </div>
  );
}
