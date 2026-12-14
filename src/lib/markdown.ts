const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function inline(text: string): string {
  let out = esc(text);
  out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, "<em>$1</em>");
  out = out.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>');
  return out;
}

const isTableSep = (line: string) => /^\|?[\s:|-]+\|?\s*$/.test(line) && line.includes("-");

function splitRow(line: string): string[] {
  const t = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return t.split("|").map((c) => c.trim());
}

/** Petit rendu Markdown (titres, listes, tableaux, blocs de code, paragraphes) pour la modale README. */
export function markdownToHtml(md: string): string {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const html: string[] = [];
  let i = 0;
  let list: "ul" | "ol" | null = null;

  const closeList = () => {
    if (list) { html.push(`</${list}>`); list = null; }
  };

  while (i < lines.length) {
    const line = lines[i] ?? "";

    // Bloc de code ``` … ```
    if (/^\s*```/.test(line)) {
      closeList();
      const buf: string[] = [];
      i += 1;
      while (i < lines.length && !/^\s*```/.test(lines[i] ?? "")) { buf.push(lines[i] ?? ""); i += 1; }
      i += 1;
      html.push(`<pre>${esc(buf.join("\n"))}</pre>`);
      continue;
    }

    // Tableau Markdown | a | b |
    if (line.includes("|") && i + 1 < lines.length && isTableSep(lines[i + 1] ?? "")) {
      closeList();
      const head = splitRow(line);
      i += 2;
      const body: string[] = [];
      while (i < lines.length && (lines[i] ?? "").includes("|") && (lines[i] ?? "").trim() !== "") {
        body.push(lines[i] ?? "");
        i += 1;
      }
      const thead = `<thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join("")}</tr></thead>`;
      const tbody = `<tbody>${body.map((r) => `<tr>${splitRow(r).map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody>`;
      html.push(`<table>${thead}${tbody}</table>`);
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      closeList();
      const level = Math.min(heading[1].length + 2, 6);
      html.push(`<h${level}>${inline(heading[2].trim())}</h${level}>`);
      i += 1;
      continue;
    }

    if (/^\s*---+\s*$/.test(line)) { closeList(); html.push("<hr />"); i += 1; continue; }

    const ulItem = line.match(/^\s*[-*]\s+(.*)$/);
    const olItem = line.match(/^\s*\d+\.\s+(.*)$/);
    if (ulItem || olItem) {
      const kind = ulItem ? "ul" : "ol";
      if (list !== kind) { closeList(); html.push(`<${kind}>`); list = kind; }
      html.push(`<li>${inline((ulItem ?? olItem)![1])}</li>`);
      i += 1;
      continue;
    }

    if (line.trim() === "") { closeList(); i += 1; continue; }

    closeList();
    const para: string[] = [line.trim()];
    i += 1;
    while (i < lines.length) {
      const next = lines[i] ?? "";
      if (next.trim() === "" || /^\s*```/.test(next) || /^#{1,6}\s/.test(next) || /^\s*[-*]\s+/.test(next) || /^\s*\d+\.\s+/.test(next) || /^\s*---+\s*$/.test(next)) break;
      if (next.includes("|") && i + 1 < lines.length && isTableSep(lines[i + 1] ?? "")) break;
      para.push(next.trim());
      i += 1;
    }
    html.push(`<p>${inline(para.join(" "))}</p>`);
  }
  closeList();
  return html.join("\n");
}
