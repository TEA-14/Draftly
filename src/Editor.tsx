import { useState } from "react";
import {
  EditorContent,
  useEditor,
  useEditorState,
  type Editor as TipEditor,
} from "@tiptap/react";
import Placeholder from "@tiptap/extension-placeholder";
import {
  ArrowLeft,
  FileDown,
  CloudCheck,
  Undo2,
  Redo2,
  Bold,
  Italic,
  Underline,
  List,
  ListOrdered,
  Users,
  Eye,
  Save,
  LoaderCircle,
} from "lucide-react";
import { kit } from "../kit";
import { people, type User, type DocumentData } from "../shared";
import { Avatar } from "./ui";
import { Share } from "./Share";
import { useSave } from "./useSave";

function WordCount({ editor }: { editor: TipEditor }) {
  const count = useEditorState({
    editor,
    selector: ({ editor }) =>
      editor.state.doc
        .textBetween(0, editor.state.doc.content.size, " ", " ")
        .match(/\S+/g)?.length || 0,
  });
  return (
    <span>
      {count} {count === 1 ? "word" : "words"}
    </span>
  );
}
function Toolbar({ editor: e }: { editor: TipEditor }) {
  const s = useEditorState({
    editor: e,
    selector: ({ editor }) => ({
      bold: editor.isActive("bold"),
      italic: editor.isActive("italic"),
      underline: editor.isActive("underline"),
      heading: editor.getAttributes("heading").level || 0,
      bullets: editor.isActive("bulletList"),
      ordered: editor.isActive("orderedList"),
      undo: editor.can().undo(),
      redo: editor.can().redo(),
    }),
  });
  function tool(
    Icon: typeof Bold,
    name: string,
    run: () => void,
    active?: boolean,
    disabled = false,
  ) {
    return (
      <button
        aria-label={name}
        title={name}
        aria-pressed={active}
        disabled={disabled}
        onMouseDown={(event) => event.preventDefault()}
        onClick={run}
      >
        <Icon />
      </button>
    );
  }
  const chain = () => e.chain().focus();
  return (
    <div className="toolbar" role="toolbar" aria-label="Text formatting">
      {tool(Undo2, "Undo", () => chain().undo().run(), undefined, !s.undo)}
      {tool(Redo2, "Redo", () => chain().redo().run(), undefined, !s.redo)}
      <i />
      <select
        aria-label="Text style"
        value={s.heading}
        onChange={(event) => {
          const level = Number(event.target.value) as 1 | 2 | 3;
          if (level) chain().setHeading({ level }).run();
          else chain().setParagraph().run();
        }}
      >
        <option value={0}>Normal text</option>
        {[1, 2, 3].map((n) => (
          <option key={n} value={n}>
            Heading {n}
          </option>
        ))}
      </select>
      <i />
      {tool(Bold, "Bold", () => chain().toggleBold().run(), s.bold)}
      {tool(Italic, "Italic", () => chain().toggleItalic().run(), s.italic)}
      {tool(
        Underline,
        "Underline",
        () => chain().toggleUnderline().run(),
        s.underline,
      )}
      <i />
      {tool(
        List,
        "Bulleted list",
        () => chain().toggleBulletList().run(),
        s.bullets,
      )}
      {tool(
        ListOrdered,
        "Numbered list",
        () => chain().toggleOrderedList().run(),
        s.ordered,
      )}
    </div>
  );
}
type Props = {
  doc: DocumentData;
  user: User;
  back: () => void;
  reload: () => void;
};
export default function Editor({ doc, user, back, reload }: Props) {
  const owner = doc.owner === user,
    readOnly = doc.role === "viewer";
  const [grants, setGrants] = useState(doc.grants);
  const { change, flush, state, error, recovered, forget } = useSave(doc, user);
  const [title, setTitle] = useState(recovered.title || doc.title),
    [share, setShare] = useState(false),
    [leaving, setLeaving] = useState(false);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [kit, Placeholder.configure({ placeholder: "Start writing…" })],
    content: recovered.content || doc.content,
    editable: !readOnly,
    shouldRerenderOnTransaction: false,
    editorProps: {
      attributes: {
        "aria-label": "Document body",
        role: "textbox",
        "aria-multiline": "true",
        spellcheck: "true",
      },
    },
    onUpdate: ({ editor }) => change({ content: editor.getJSON() }),
  });

  async function leave() {
    setLeaving(true);
    if (await flush()) back();
    else setLeaving(false);
  }
  function discard() {
    if (confirm("Discard unsaved changes and return to documents?")) {
      forget();
      back();
    }
  }
  return (
    <div className="editing">
      <header className="bar">
        <button
          className="back"
          title="Back to documents"
          aria-label="Back to documents"
          disabled={leaving}
          onClick={leave}
        >
          <ArrowLeft />
        </button>
        <img className="mini" src="/mark.svg" alt="Draftly" />
        <input
          className="title"
          value={title}
          aria-label="Document title"
          readOnly={!owner}
          maxLength={120}
          onChange={(e) => {
            setTitle(e.target.value);
            change({ title: e.target.value.trim() || "Untitled document" });
          }}
          onBlur={() => setTitle(title.trim() || "Untitled document")}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.currentTarget.blur();
              editor?.commands.focus();
            }
          }}
        />
        {!readOnly && (
          <button
            className="save"
            aria-label="Save document"
            title="Save now (Ctrl+S)"
            onClick={() => flush()}
          >
            {state === "Saved" ? (
              <CloudCheck />
            ) : state === "Saving…" ? (
              <LoaderCircle />
            ) : (
              <Save />
            )}
            <span aria-live="polite">{state}</span>
          </button>
        )}
        <button
          className="export"
          disabled={!editor}
          aria-label="Export PDF"
          title="Export PDF · Choose Save as PDF in the print dialog"
          onClick={() => {
            const original = document.title;
            document.title = title.trim() || "Untitled document";
            try {
              window.print();
            } finally {
              document.title = original;
            }
          }}
        >
          <FileDown />
          <span>Export PDF</span>
        </button>
        <Avatar user={user} />
        {owner ? (
          <button
            className="primary"
            onClick={async () => {
              if (await flush()) setShare(true);
            }}
          >
            <Users />
            Share
          </button>
        ) : (
          <span className="role">
            {readOnly ? <Eye /> : null}
            {doc.role}
          </span>
        )}
      </header>
      {error && (
        <div role="alert" className="notice">
          {error.message}
          {error.status === 409 ? (
            <button
              onClick={() => {
                if (
                  confirm("Discard local edits and load the latest version?")
                ) {
                  forget();
                  reload();
                }
              }}
            >
              Reload latest
            </button>
          ) : (
            <button onClick={() => flush()}>Retry</button>
          )}
          <button onClick={discard}>Discard & exit</button>
        </div>
      )}
      {editor && !readOnly && <Toolbar editor={editor} />}
      <main className="desk">
        <article
          className="sheet"
          onClick={(e) => {
            if (e.target === e.currentTarget && !readOnly)
              editor?.commands.focus("end");
          }}
        >
          <h1
            className="printTitle"
            ref={(node) => {
              if (node)
                node.hidden =
                  editor?.state.doc.firstChild?.textContent.trim() ===
                  title.trim();
            }}
          >
            {title.trim() || "Untitled document"}
          </h1>
          <EditorContent editor={editor} />
        </article>
      </main>
      <footer className="status">
        <span>
          {readOnly
            ? "View only"
            : owner
              ? "Owned by you"
              : "Shared by " + people[doc.owner]}
        </span>
        {editor && <WordCount editor={editor} />}
      </footer>
      {share && (
        <Share
          updated={setGrants}
          doc={{ ...doc, title, grants }}
          close={() => setShare(false)}
        />
      )}
    </div>
  );
}
