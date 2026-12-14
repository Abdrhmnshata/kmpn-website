import { notFound } from "next/navigation";
import { portalData, sectionOpen } from "@/lib/portal/session";
import { getMeetingNotes, meetingOf } from "@/lib/portal/notion";
import { MeetingDetail } from "@/components/portal/MeetingDetail";
import { ComingSoon } from "@/components/portal/V1Views";

export const metadata = { title: "الاجتماع · بوابة العملاء" };

/** One meeting whose notes are signed off: its Notion page as text. */
export default async function MeetingPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await sectionOpen("meetings"))) return <ComingSoon title="الاجتماعات" />;
  const [{ id }, data] = await Promise.all([params, portalData()]);
  // Only one of this client's own meetings, signed off (an unconfirmed email has none).
  const meeting = meetingOf(data, id);
  if (!meeting) notFound();
  const notes = await getMeetingNotes(meeting);
  return <MeetingDetail meeting={meeting} notes={notes} back="/portal/meetings" />;
}
