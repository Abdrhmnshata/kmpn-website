import { currentClient, portalData, portalAccess, sectionOpen } from "@/lib/portal/session";
import { getEditThreads, getMeetingNotes, meetingOf } from "@/lib/portal/notion";
import { NotLinked } from "@/components/portal/Bits";
import { ItemComments } from "@/components/portal/ItemComments";
import { MeetingNotes } from "@/components/portal/MeetingDetail";
import { MeetingsView } from "@/components/portal/Views";

import { Closed } from "@/components/portal/Closed";

export const metadata = { title: "الاجتماعات · بوابة العملاء" };

/** The client's meetings; ?open=<id> reads one's notes in its place in the list. */
export default async function MeetingsPage({ searchParams }: { searchParams: Promise<{ open?: string | string[] }> }) {
  if (!(await sectionOpen("meetings"))) return <Closed title="الاجتماعات" page="meetings" access={await portalAccess()} />;
  const [client, data, { open: asked }] = await Promise.all([currentClient(), portalData(), searchParams]);
  // Only one of this client's own meetings, signed off (an unconfirmed email has none).
  const meeting = typeof asked === "string" ? meetingOf(data, asked) : null;
  const [notes, threads] = meeting
    ? await Promise.all([getMeetingNotes(meeting), getEditThreads([meeting.id])])
    : [null, {} as Awaited<ReturnType<typeof getEditThreads>>];
  return (
    <>
      {!data.linked ? <NotLinked verified={client.verified} unread={data.unread} /> : null}
      <MeetingsView
        data={data}
        href={(id) => (id ? `/portal/meetings?open=${id}` : "/portal/meetings")}
        open={
          meeting && {
            id: meeting.id,
            body: (
              <MeetingNotes
                notes={notes}
                comments={<ItemComments kind="meeting" id={meeting.id} name={meeting.name} enabled initial={threads[meeting.id]} start />}
              />
            ),
          }
        }
        canComment={client.verified && data.linked}
      />
    </>
  );
}
