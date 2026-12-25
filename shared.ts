import type { JSONContent } from "@tiptap/react";

export const people = {
  alex: "Alex Morgan",
  sara: "Sara Ahmed",
  james: "James Wilson",
};
export type User = keyof typeof people;
export const ids = Object.keys(people) as User[];
export type Access = "editor" | "viewer";
export type Item = {
  id: string;
  title: string;
  owner: User;
  updated: string;
  role: Access | "owner";
  version: number;
  shared: boolean;
};
export type DocumentData = Item & {
  content: JSONContent;
  grants: Partial<Record<User, Access>>;
};
export const empty = { type: "doc", content: [{ type: "paragraph" }] };
export const maxBytes = 102400;
