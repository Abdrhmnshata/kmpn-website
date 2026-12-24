import { PageHead } from "@/components/portal/Bits";
import { LeaveRequestForm } from "@/components/hr/LeaveRequest";
import { requireEmployee } from "@/lib/hr/me";
import { listHolidays, listLeaves } from "@/lib/hr/store";
import { addDays, today } from "@/lib/hr/types";

export default async function NewLeavePage() {
  const me = await requireEmployee();
  const [leaves, holidays] = await Promise.all([listLeaves(), listHolidays()]);
  const now = today();
  const manager = me.people.find((p) => p.id === me.person.managerId);
  return (
    <>
      <PageHead title="طلب إجازة" />
      <LeaveRequestForm
        person={me.person}
        leaves={leaves.filter((l) => l.employeeId === me.person.id)}
        holidays={holidays}
        today={now}
        oldest={addDays(now, -30)}
        goesTo={manager ? `${manager.name}، مديرك المباشر` : "المدير العام"}
      />
    </>
  );
}
