import { notFound, redirect } from "next/navigation";
import { meetingAnchor } from "@/components/portal/Views";

/** A meeting's old address: it opens in its place in the list now. */
export default async function MeetingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{32,36}$/i.test(id)) notFound();
  redirect(`/portal/meetings?open=${id}#${meetingAnchor(id)}`);
}
