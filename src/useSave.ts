import { useEffect, useRef, useState } from "react";
import type { JSONContent } from "@tiptap/react";
import type { DocumentData, User } from "../shared";
import { api, Failure } from "./api";

type Change = { title?: string; content?: JSONContent };
export function useSave(doc: DocumentData, user: User) {
  const pending = useRef<Change>({});
  const version = useRef(doc.version);
  const timer = useRef<number>(0);
  const active = useRef<Promise<boolean> | null>(null);
  const [state, setState] = useState("Saved");
  const [error, setError] = useState<Failure>();
  const dirty = () =>
    !!active.current || Object.keys(pending.current).length > 0;
  // One writer per editor. New changes accumulate separately while a snapshot is in flight.
  async function drain() {
    while (Object.keys(pending.current).length) {
      const snapshot = pending.current;
      pending.current = {};
      setState("Saving…");
      try {
        const result = await api<{ version: number }>(
          user,
          "docs/" + doc.id,
          "PATCH",
          { ...snapshot, version: version.current },
        );
        version.current = result.version;
      } catch (e) {
        pending.current = { ...snapshot, ...pending.current };
        window.clearTimeout(timer.current);
        setState("Unsaved");
        setError(e as Failure);
        return false;
      }
    }
    setState("Saved");
    return true;
  }
  function flush() {
    window.clearTimeout(timer.current);
    if (active.current) return active.current;
    if (!dirty()) return Promise.resolve(true);
    setError(undefined);
    active.current = drain().finally(() => {
      active.current = null;
    });
    return active.current;
  }
  function change(update: Change) {
    Object.assign(pending.current, update);
    if (error) return;
    setState("Unsaved");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, 650);
  }
  useEffect(() => {
    function warn(e: BeforeUnloadEvent) {
      if (dirty()) {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    function hidden() {
      if (document.hidden) void flush();
    }
    function key(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void flush();
      }
    }
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("beforeunload", warn);
    window.addEventListener("keydown", key);
    return () => {
      window.clearTimeout(timer.current);
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("beforeunload", warn);
      window.removeEventListener("keydown", key);
    };
  }, []);
  return { change, state, error, flush };
}
