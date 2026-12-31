import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";

/** Asks again every few seconds while the screen is open. Keeps the last answer on screen if one request fails. */
export function usePoll<T>(run: () => Promise<T>, done?: (v: T) => boolean, everyMs = 2000) {
  const [data, setData] = useState<T>(), [error, setError] = useState(""), [turn, setTurn] = useState(0);
  useFocusEffect(useCallback(() => {
    let live = true, timer: ReturnType<typeof setTimeout> | undefined;
    const go = async () => {
      let stop = false;
      try {
        const v = await run();
        if (!live) return;
        setData(v);
        setError("");
        stop = done?.(v) ?? false;
      } catch (e) {
        if (!live) return;
        setError(e instanceof Error ? e.message : "Something went wrong.");
      }
      if (!stop) timer = setTimeout(go, everyMs);
    };
    void go();
    return () => { live = false; clearTimeout(timer); };
  }, [run, done, everyMs, turn]));
  return { data, error, setData, again: () => setTurn((n) => n + 1) };
}
