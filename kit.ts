import StarterKit from "@tiptap/starter-kit";
export const kit = StarterKit.configure({
  heading: { levels: [1, 2, 3] },
  link: false,
  codeBlock: false,
  code: false,
  blockquote: false,
  strike: false,
  horizontalRule: false,
  trailingNode: false,
});
