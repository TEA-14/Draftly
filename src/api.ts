import type { User } from "../shared";
// A sandbox is shared between tabs, while each tab can impersonate a different seeded user.
export const space =
  localStorage.getItem("draftly.space") || crypto.randomUUID();
localStorage.setItem("draftly.space", space);
export class Failure extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export async function api<T>(
  user: User,
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const response = await fetch("/api/" + path, {
    method,
    headers: {
      "X-Space": space,
      "X-User": user,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(25000),
  }).catch(() => {
    throw new Failure("Connection lost. Check your network and retry.", 0);
  });
  if (response.status === 204) return undefined as T;
  const value = await response.json().catch(() => {
    throw new Failure("Server unavailable. Please try again.", 503);
  });
  if (!response.ok)
    throw new Failure(value.error || "Request failed.", response.status);
  return value;
}
export function relative(value: string) {
  const min = Math.max(0, Math.floor((Date.now() - Date.parse(value)) / 60000));
  if (!min) return "Just now";
  if (min < 60) return min + " min ago";
  if (min < 1440) return Math.floor(min / 60) + " hr ago";
  if (min < 2880) return "Yesterday";
  return new Date(value).toLocaleDateString("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
export async function importText(file: File) {
  if (!/\.txt$/i.test(file.name) || file.size > 100 * 1024)
    throw Error("Choose a .txt file up to 100 KB.");
  let value = "";
  try {
    value = new TextDecoder("utf-8", { fatal: true }).decode(
      await file.arrayBuffer(),
    );
  } catch {
    throw Error("Save the text file as UTF-8 and try again.");
  }
  if (!value.trim() || value.includes("\0"))
    throw Error("Choose a non-empty plain text file.");
  const lines = value.split(/\r\n?|\n/);
  if (lines.length > 5000) throw Error("Please import fewer than 5,000 lines.");
  return {
    title: file.name.slice(0, -4).trim().slice(0, 120) || "Imported document",
    content: {
      type: "doc",
      content: lines.map((text) =>
        text
          ? { type: "paragraph", content: [{ type: "text", text }] }
          : { type: "paragraph" },
      ),
    },
  };
}
