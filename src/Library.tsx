import { useEffect, useState, useRef } from "react";
import {
  Plus,
  Upload,
  Search,
  Users,
  Files,
  FileText,
  ChevronsUpDown,
  Check,
  Ellipsis,
  Clock3,
  Trash2,
  Pencil,
  ArrowUpRight,
  Layers,
  ScrollText,
} from "lucide-react";
import { ids, people, type Item, type User } from "../shared";
import { api, importText, relative } from "./api";
import { Avatar, Brand, Modal } from "./ui";

type Props = {
  user: User;
  open: (id: string) => void;
  switchTo: (user: User) => void;
};
const tabs = ["All documents", "My documents", "Shared with me"];
export default function Library({ user, open, switchTo }: Props) {
  const [tab, setTab] = useState(0),
    [query, setQuery] = useState(""),
    [busy, setBusy] = useState(false),
    [menu, setMenu] = useState("");
  const [items, setItems] = useState<Item[]>(),
    [error, setError] = useState("");
  const [action, setAction] = useState<{
    kind: "rename" | "delete";
    item: Item;
  }>();
  const file = useRef<HTMLInputElement>(null);
  const loading = useRef(0);
  async function load() {
    const request = ++loading.current;
    try {
      const next = await api<Item[]>(user, "docs");
      if (request === loading.current) setItems(next);
    } catch (e: any) {
      if (request === loading.current) setError(e.message);
    }
  }
  useEffect(() => {
    void load();
    function clear() {
      setMenu("");
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") clear();
    }
    window.addEventListener("focus", load);
    window.addEventListener("click", clear);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("focus", load);
      window.removeEventListener("click", clear);
      window.removeEventListener("keydown", escape);
    };
  }, []);
  function toggle(e: React.MouseEvent, key: string) {
    e.stopPropagation();
    setMenu(menu === key ? "" : key);
  }
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  function create(source?: File) {
    void run(async () => {
      const data = source
        ? await importText(source)
        : { title: "Untitled document" };
      const { id } = await api<{ id: string }>(user, "docs", "POST", data);
      open(id);
    });
  }
  const list = (items || []).filter(
    (i) =>
      (!tab || (tab === 1 ? i.owner === user : i.owner !== user)) &&
      i.title.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const shared = items?.filter((i) => i.owner !== user).length;
  return (
    <div className="shell">
      <aside>
        <Brand />
        <nav>
          <small>Workspace</small>
          {tabs.map((t, i) => {
            const Icon = [Layers, Files, Users][i];
            return (
              <button
                key={t}
                className={tab === i ? "active" : ""}
                onClick={() => {
                  setTab(i);
                  setQuery("");
                }}
              >
                <Icon />
                {t}
                {i === 2 && !!shared && <span className="badge">{shared}</span>}
              </button>
            );
          })}
        </nav>
        <div className="account">
          <div className="demo">
            <span>Demo workspace</span>
            <p>Switch users below to try sharing. Use sample data only.</p>
          </div>
          <button
            className="profile"
            aria-label="Switch demo user"
            aria-expanded={menu === "users"}
            onClick={(e) => toggle(e, "users")}
          >
            <Avatar user={user} />
            <span>
              {people[user]}
              <small>Switch user</small>
            </span>
            <ChevronsUpDown />
          </button>
          {menu === "users" && (
            <div className="menu accounts">
              <small>View workspace as</small>
              {ids.map((u) => (
                <button disabled={busy} key={u} onClick={() => switchTo(u)}>
                  <Avatar user={u} />
                  {people[u]}
                  {user === u && <Check />}
                </button>
              ))}
            </div>
          )}
        </div>
      </aside>
      <main className="library">
        <div className="top">
          <div className="crumb">
            <Files />
            Workspace <span>/</span> <b>{tabs[tab]}</b>
          </div>
          <label className="search">
            <Search />
            <input
              type="search"
              placeholder="Search documents"
              aria-label="Search documents"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
        </div>
        <div className="wrap">
          <section className="hero">
            <div>
              <h1>Welcome back, {people[user].split(" ")[0]}.</h1>
              <p>Start something new or pick up where you left off.</p>
              <div className="actions">
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => create()}
                >
                  <Plus />
                  New document
                </button>
                <button
                  className="secondary"
                  title="Import UTF-8 plain text, up to 100 KB"
                  disabled={busy}
                  onClick={() => file.current?.click()}
                >
                  <Upload />
                  Import .txt
                </button>
              </div>
              <input
                hidden
                type="file"
                ref={file}
                accept=".txt,text/plain"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) create(f);
                  e.target.value = "";
                }}
              />
            </div>
            <img src="/paper.svg" alt="" />
          </section>
          {error && (
            <div className="notice" role="alert">
              {error}
              <button
                onClick={() => {
                  setError("");
                  void load();
                }}
              >
                Refresh
              </button>
            </div>
          )}
          <div className="sectionHead">
            <h2>
              {query ? "Search results" : tabs[tab]} <span>{list.length}</span>
            </h2>
            <div>
              <Clock3 />
              Last edited
            </div>
          </div>
          <section className="table">
            <div className="row columns">
              <span>Document name</span>
              <span>Owner</span>
              <span>Last edited</span>
              <span />
            </div>
            {!items && !error && <div className="center">Loading…</div>}
            {items && !list.length && (
              <div className="center">
                <ScrollText />
                {query
                  ? "No matching documents"
                  : tab === 2
                    ? "No documents shared with you yet."
                    : "Create your first document above."}
              </div>
            )}
            {list.map((i) => (
              <div className="row doc" key={i.id}>
                <button
                  disabled={busy}
                  className="titleBtn"
                  onClick={() => open(i.id)}
                >
                  <span className={"file " + i.owner}>
                    <FileText />
                  </span>
                  <strong>{i.title}</strong>
                  {i.shared && i.owner === user && (
                    <Users aria-label="Shared" />
                  )}
                  {i.owner !== user && <span className="role">{i.role}</span>}
                </button>
                <span className="owner">
                  <Avatar user={i.owner} />
                  {i.owner === user ? "You" : people[i.owner]}
                </span>
                <time title={new Date(i.updated).toLocaleString()}>
                  {relative(i.updated)}
                </time>
                <div className="more">
                  <button
                    aria-label={"Actions for " + i.title}
                    onClick={(e) => toggle(e, i.id)}
                  >
                    <Ellipsis />
                  </button>
                  {menu === i.id && (
                    <div className="menu">
                      <button onClick={() => open(i.id)}>
                        <ArrowUpRight />
                        Open document
                      </button>
                      {i.owner === user && (
                        <>
                          <button
                            onClick={() =>
                              setAction({ kind: "rename", item: i })
                            }
                          >
                            <Pencil />
                            Rename
                          </button>
                          <button
                            className="danger"
                            onClick={() =>
                              setAction({ kind: "delete", item: i })
                            }
                          >
                            <Trash2 />
                            Delete
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </section>
        </div>
      </main>
      {action && (
        <Modal
          title={
            action.kind === "rename" ? "Rename document" : "Delete document?"
          }
          close={() => !busy && setAction(undefined)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const title = String(
                new FormData(e.currentTarget).get("title") || "",
              ).trim();
              if (action.kind === "rename" && !title) return;
              void run(async () => {
                const path = "docs/" + action.item.id;
                setAction(undefined);
                if (action.kind === "delete") await api(user, path, "DELETE");
                else
                  await api(user, path, "PATCH", {
                    title,
                    version: action.item.version,
                  });
                await load();
              });
            }}
          >
            {action.kind === "rename" ? (
              <input
                aria-label="Document title"
                name="title"
                defaultValue={action.item.title}
                maxLength={120}
                autoFocus
                required
                pattern=".*\S.*"
              />
            ) : (
              <p>
                “{action.item.title}” will be permanently deleted for everyone.
              </p>
            )}
            <footer>
              <button type="button" onClick={() => setAction(undefined)}>
                Cancel
              </button>
              <button
                disabled={busy}
                className={action.kind === "rename" ? "primary" : "destructive"}
              >
                {action.kind === "rename" ? "Save name" : "Delete"}
              </button>
            </footer>
          </form>
        </Modal>
      )}
    </div>
  );
}
