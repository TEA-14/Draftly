import { useEffect, useRef, type ReactNode } from "react";
import { X, Feather } from "lucide-react";
import { people, type User } from "../shared";
export function Brand() {
  return (
    <span className="brand">
      <img src="/mark.svg" alt="" />
      Draftly
    </span>
  );
}
export function Avatar({ user }: { user: User }) {
  return (
    <span className={"avatar " + user} aria-hidden="true">
      {people[user]
        .split(" ")
        .map((n) => n[0])
        .join("")}
    </span>
  );
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.currentTarget === e.target) close();
      }}
    >
      <section>
        <header>
          <h2>{title}</h2>
          <button aria-label="Close" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </section>
    </dialog>
  );
}
export function Loading() {
  return (
    <div className="center" role="status">
      <Feather />
      Opening your workspace…
    </div>
  );
}
