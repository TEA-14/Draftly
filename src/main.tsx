import { createRoot } from "react-dom/client";
import { useEffect, useState, lazy, Suspense } from "react";
import { ids, type User, type DocumentData } from "../shared";
import { api } from "./api";
import { Loading } from "./ui";
import Library from "./Library";
import "./styles.css";
const Editor = lazy(() => import("./Editor"));
function App() {
  const [user, setUser] = useState<User>(
    () =>
      ids.find((u) => u === sessionStorage.getItem("draftly.user")) || "alex",
  );
  const [id, setId] = useState(() => location.hash.slice(1));
  const [doc, setDoc] = useState<DocumentData>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const [refresh, setRefresh] = useState(0);
  function go(next = "", who = user) {
    sessionStorage.setItem("draftly.user", who);
    setUser(who);
    // Replace the current entry so browser Back cannot bypass an unsaved editor.
    history.replaceState(
      null,
      "",
      location.pathname + (next ? "#" + next : ""),
    );
    setDoc(undefined);
    setBusy(true);
    setId(next);
    setRefresh((n) => n + 1);
  }
  useEffect(() => {
    // A same-page bookmark changes the fragment without remounting React.
    // Full navigation also triggers the unsaved-changes guard.
    const onHashChange = () => location.reload();
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);
  useEffect(() => {
    let alive = true;
    setError("");
    const load = async () => {
      if (!sessionStorage.getItem("draftly.started")) {
        await api(user, "workspace", "POST");
        sessionStorage.setItem("draftly.started", "yes");
      }
      if (id) {
        const value = await api<DocumentData>(
          user,
          "docs/" + encodeURIComponent(id),
        );
        if (alive) setDoc(value);
      }
    };
    load()
      .catch((e) => alive && setError(e.message))
      .finally(() => alive && setBusy(false));
    return () => {
      alive = false;
    };
  }, [refresh]);
  useEffect(() => {
    document.title = (doc?.title || "Documents") + " · Draftly";
  }, [doc]);
  if (busy) return <Loading />;
  if (error)
    return (
      <div className="center">
        <p>{error}</p>
        <button
          className="primary"
          onClick={() => {
            sessionStorage.removeItem("draftly.started");
            go();
          }}
        >
          Return to documents
        </button>
      </div>
    );
  if (doc)
    return (
      <Suspense fallback={<Loading />}>
        <Editor
          doc={doc}
          user={user}
          back={() => go()}
          reload={() => go(doc.id)}
        />
      </Suspense>
    );
  return (
    <Library
      user={user}
      open={(key) => go(key)}
      switchTo={(who) => go("", who)}
    />
  );
}
createRoot(document.getElementById("root")!).render(<App />);
