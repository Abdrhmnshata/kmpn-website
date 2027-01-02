/** Each portal page comes in softly (.p-enter); the shell around it stays still. */
export default function PortalTemplate({ children }: { children: React.ReactNode }) {
  return <div className="p-enter">{children}</div>;
}
