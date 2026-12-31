import { useCallback } from "react";
import { api } from "./api";
import { kwh, rupees } from "./logic";
import { useStore } from "./store";
import type { Notice } from "./types";
import { usePoll } from "./usePoll";

/** News for this person: finished charges, answers from support, and chargers that became free. */
export function useNotices(everyMs = 30_000) {
  const { notices, seenAt } = useStore();
  const { data, error, again } = usePoll(useCallback(async () => {
    const [s, t] = await Promise.all([api.sessions(), api.tickets()]);
    return [
      ...s.past.map((x): Notice => ({ id: x.id, session: x.id, at: x.endedAt ?? x.createdAt, title: x.state === "failed" ? "Charge did not start" : "Charging finished",
        text: x.state === "failed" ? `${x.stationName}. You paid nothing.` : `${x.stationName}. ${kwh(x.wh)} kWh, ${rupees(x.totalPaise)}${x.test ? ", test" : ""}.` })),
      ...t.tickets.flatMap((x): Notice[] => (x.reply && x.closedAt ? [{ id: `t${x.id}`, at: x.closedAt, title: "Answer from support", text: x.reply }] : [])),
    ];
  }, []), undefined, everyMs);
  const list = [...(data ?? []), ...notices].sort((a, b) => b.at.localeCompare(a.at));
  return { list, unread: list.some((n) => n.at > seenAt), loaded: data !== undefined, error, again };
}
