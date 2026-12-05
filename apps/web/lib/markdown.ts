// Markdown to HTML. Input is untrusted repo content: raw HTML and unsafe URL schemes are dropped.
// rehype already escapes < and & in text; quotes still need it inside an attribute.
const quote = (s: string) => s.replace(/"/g, "&quot;");

// Raw HTML is dropped by remark-rehype; the toolbar's <u> is carried through as private-use characters.
const U_OPEN = "";
const U_CLOSE = "";

export async function renderMarkdownToHtml(md: string): Promise<string> {
  const [
    { remark },
    { default: remarkGfm },
    { default: remarkMath },
    { default: remarkRehype },
    { default: rehypeKatex },
    { default: rehypeStringify },
  ] = await Promise.all([
    import("remark"),
    import("remark-gfm"),
    import("remark-math"),
    import("remark-rehype"),
    import("rehype-katex"),
    import("rehype-stringify"),
  ]);
  const file = await remark()
    .use(remarkGfm)
    .use(remarkMath)
    .use(remarkRehype)
    .use(rehypeKatex)
    .use(rehypeStringify)
    .process(md.replace(/<u>/g, U_OPEN).replace(/<\/u>/g, U_CLOSE));

  // Split into [text, tag, text, …] so extensions only apply to text, never inside attributes.
  let verbatim = 0; // depth inside <code> or KaTeX's <annotation>
  return String(file)
    .split(/(<(?:[^>"']|"[^"]*"|'[^']*')*>)/)
    .map((part, i) => {
      if (i % 2) {
        const tag = /^<(\/?)(code|annotation)\b/.exec(part);
        if (tag) verbatim += tag[1] ? -1 : 1;
        // remark keeps javascript:/data: URLs; drop any scheme other than http(s) and mailto.
        return part.replace(/ (?:href|src)="(?!https?:|mailto:)[^"/?#]*:[^"]*"/gi, "");
      }
      if (verbatim > 0) return part.replaceAll(U_OPEN, "&#x3C;u>").replaceAll(U_CLOSE, "&#x3C;/u>");
      return part
        .replace(
          /\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|([^\]]+))?\]\]/g,
          (_m, t: string, l: string) =>
            `<a class="wikilink" data-wikilink="${quote(t.trim())}" href="#">${(l ?? t).trim()}</a>`,
        )
        .replace(/==([^=\n]+)==/g, "<mark>$1</mark>")
        .replaceAll(U_OPEN, "<u>")
        .replaceAll(U_CLOSE, "</u>");
    })
    .join("");
}
