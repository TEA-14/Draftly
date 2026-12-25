import { useEffect, useRef, useState } from "react";
import type { JSONContent } from "@tiptap/react";
import type { DocumentData, User } from "../shared";
import { api, Failure } from "./api";

type Change = { title?: string; content?: JSONContent };
export function useSave(doc: DocumentData, user: User) {
  // Only retain edits interrupted by navigation, scoped to this document and demo user.
  const key = "draftly.pending." + user + "." + doc.id;
  const [{ recovered, same }] = useState<{ recovered: Change; same: boolean }>(
    () => {
      const none = { recovered: {}, same: true };
      if (doc.role === "viewer") return none;
      try {
        const saved = JSON.parse(sessionStorage.getItem(key) || "null");
        if (!saved) return none;
        const changes: Change = {};
        if (doc.role === "owner" && saved.title && saved.title !== doc.title)
          changes.title = saved.title;
        if (
          saved.content &&
          JSON.stringify(saved.content) !== JSON.stringify(doc.content)
        )
          changes.content = saved.content;
        return { recovered: changes, same: saved.version === doc.version };
      } catch {
        return none;
      }
    },
  );
  const pending = useRef<Change>({ ...recovered });
  const inflight = useRef<Change>({});
  function forget() {
    sessionStorage.removeItem(key);
  }
  const hadRecovery = Object.keys(recovered).length > 0;
  const version = useRef(doc.version);
  const timer = useRef<number>(0);
  const active = useRef<Promise<boolean> | null>(null);
  const [state, setState] = useState(hadRecovery ? "Unsaved" : "Saved");
  const [error, setError] = useState<Failure | undefined>(() => {
    if (!hadRecovery) return;

    return new Failure(
      same
        ? "Recovered unsaved edits in this tab. Retry to save."
        : "Recovered edits from an older version. Copy them before reloading.",
      same ? 0 : 409,
    );
  });
  const dirty = () =>
    !!active.current || Object.keys(pending.current).length > 0;
  // One writer per editor. New changes accumulate separately while a snapshot is in flight.
  async function drain() {
    while (Object.keys(pending.current).length) {
      const snapshot = pending.current;
      inflight.current = snapshot;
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
        inflight.current = {};
      } catch (e) {
        pending.current = { ...snapshot, ...pending.current };
        inflight.current = {};
        window.clearTimeout(timer.current);
        setState("Unsaved");
        blocked.current = (e as Failure).status === 409;
        setError(e as Failure);
        return false;
      }
    }
    forget();
    setState("Saved");
    return true;
  }
  const blocked = useRef(error?.status === 409);
  function flush() {
    if (blocked.current) return Promise.resolve(false);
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
    forget();
    function stash() {
      if (!dirty()) return;
      try {
        sessionStorage.setItem(
          key,
          JSON.stringify({
            ...inflight.current,
            ...pending.current,
            version: blocked.current ? -1 : version.current,
          }),
        );
      } catch {
        /* The unload warning remains when storage is full. */
      }
    }
    window.addEventListener("pagehide", stash);
    function warn(e: BeforeUnloadEvent) {
      if (dirty()) {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    function hidden() {
      if (document.hidden) {
        stash();
        void flush();
      }
    }
    function shortcut(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void flush();
      }
    }
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("beforeunload", warn);
    window.addEventListener("keydown", shortcut);
    return () => {
      window.clearTimeout(timer.current);
      window.removeEventListener("pagehide", stash);
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("beforeunload", warn);
      window.removeEventListener("keydown", shortcut);
    };
  }, []);
  return { change, state, error, flush, recovered, forget };
}
