import { getSchema } from "@tiptap/core";
import { kit } from "../kit";
const schema = getSchema([kit]);
// Accept only structures supported by our toolbar. Never persist imported HTML.
export function validated(input: unknown) {
  const pending: [any, number][] = [[input, 0]];
  let count = 0;
  while (pending.length) {
    const [n, depth] = pending.pop()!;
    if (
      !n ||
      depth > 32 ||
      ++count > 15000 ||
      typeof n.type !== "string" ||
      !Object.hasOwn(schema.nodes, n.type)
    )
      throw Error();
    if (
      n.type === "text" &&
      (typeof n.text !== "string" || n.text.includes("\0"))
    )
      throw Error();
    if (n.type === "heading" && ![1, 2, 3].includes(n.attrs?.level))
      throw Error();
    if (
      n.type === "orderedList" &&
      n.attrs?.start !== undefined &&
      (!Number.isSafeInteger(n.attrs.start) || n.attrs.start < 1)
    )
      throw Error();
    if (n.type === "orderedList" && n.attrs?.type != null) throw Error();
    if (
      n.marks &&
      (!Array.isArray(n.marks) ||
        n.marks.some(
          (m: any) => !["bold", "italic", "underline"].includes(m.type),
        ))
    )
      throw Error();
    if (n.content !== undefined) {
      if (!Array.isArray(n.content)) throw Error();
      for (const child of n.content) pending.push([child, depth + 1]);
    }
  }
  const node = schema.nodeFromJSON(input);
  if (node.type !== schema.topNodeType) throw Error();
  node.check();
  return node.toJSON();
}
export function sample(title: string, body: string) {
  return {
    type: "doc",
    content: [
      {
        type: "heading",
        attrs: { level: 1 },
        content: [{ type: "text", text: title }],
      },
      ...body.split("\n").map((text) => ({
        type: "paragraph",
        content: text ? [{ type: "text", text }] : [],
      })),
    ],
  };
}
