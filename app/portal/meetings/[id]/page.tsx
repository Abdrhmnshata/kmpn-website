import { notFound } from "next/navigation";
import { portalData, portalAccess, sectionOpen } from "@/lib/portal/session";
import { getEditThreads, getMeetingNotes, meetingOf } from "@/lib/portal/notion";
import { ItemComments } from "@/components/portal/ItemComments";
import { MeetingDetail } from "@/components/portal/MeetingDetail";
import { Closed } from "@/components/portal/Closed";

export const metadata = { title: "الاجتماع · بوابة العملاء" };

/** One meeting whose notes are signed off: its Notion page as text. */
export default async function MeetingPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await sectionOpen("meetings"))) return <Closed title="الاجتماعات" page="meetings" access={await portalAccess()} />;
  const [{ id }, data] = await Promise.all([params, portalData()]);
  // Only one of this client's own meetings, signed off (an unconfirmed email has none).
  const meeting = meetingOf(data, id);
  if (!meeting) notFound();
  const [notes, threads] = await Promise.all([getMeetingNotes(meeting), getEditThreads([meeting.id])]);
  return (
    <MeetingDetail
      meeting={meeting}
      notes={notes}
      back="/portal/meetings"
      comments={<ItemComments kind="meeting" id={meeting.id} name={meeting.name} enabled initial={threads[meeting.id]} start />}
    />
  );
}
