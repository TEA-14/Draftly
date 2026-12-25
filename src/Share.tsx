import { useState } from "react";
import {
  people,
  ids,
  type User,
  type Access,
  type DocumentData,
} from "../shared";
import { api } from "./api";
import { Avatar, Modal } from "./ui";
export function Share({
  doc,
  close,
  updated,
}: {
  updated: (grants: DocumentData["grants"]) => void;
  doc: DocumentData;
  close: () => void;
}) {
  const [roles, setRoles] = useState(doc.grants);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  async function assign(member: User, role: Access | "") {
    setBusy(true);
    try {
      await api(doc.owner, "docs/" + doc.id + "/access", "PUT", {
        member,
        role: role || null,
      });
      const next = { ...roles, [member]: role || undefined };
      setRoles(next);
      updated(next);
      setStatus(
        role
          ? people[member] +
              " can now " +
              (role === "editor" ? "edit" : "view") +
              " this document."
          : "Access removed.",
      );
    } catch (e: any) {
      setStatus(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title="Share document" close={() => !busy && close()}>
      <p>
        Choose who can open <b>{doc.title}</b>. Changes apply immediately.
      </p>
      {[doc.owner, ...ids.filter((u) => u !== doc.owner)].map((u) => (
        <div className="person" key={u}>
          <Avatar user={u} />
          <strong>{people[u]}</strong>
          {u === doc.owner ? (
            <span>Owner</span>
          ) : (
            <select
              disabled={busy}
              aria-label={people[u] + " access"}
              value={roles[u] || ""}
              onChange={(e) => assign(u, e.target.value as Access | "")}
            >
              <option value="">No access</option>
              <option value="viewer">Viewer</option>
              <option value="editor">Editor</option>
            </select>
          )}
        </div>
      ))}
      <p role="status">{status}</p>
      <div className="tip">
        To test access, return to documents and switch users in this browser.
        Open “Shared with me”.
      </div>
      <footer>
        <button disabled={busy} className="primary" onClick={close}>
          Done
        </button>
      </footer>
    </Modal>
  );
}
