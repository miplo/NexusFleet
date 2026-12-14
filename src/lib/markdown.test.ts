import { describe, expect, it } from "vitest";
import { markdownToHtml } from "./markdown";

describe("markdownToHtml", () => {
  it("titres, gras, code inline et listes", () => {
    const html = markdownToHtml("# Titre\n\nParagraphe **gras** et `code`.\n\n- un\n- deux\n\n1. premier\n2. deuxième\n");
    expect(html).toContain("<h3>Titre</h3>");
    expect(html).toContain("<strong>gras</strong>");
    expect(html).toContain("<code>code</code>");
    expect(html).toContain("<ul>");
    expect(html).toContain("<li>un</li>");
    expect(html).toContain("<ol>");
    expect(html).toContain("<li>premier</li>");
  });

  it("tableau markdown", () => {
    const html = markdownToHtml("| A | B |\n| --- | --- |\n| 1 | 2 |\n");
    expect(html).toContain("<table>");
    expect(html).toContain("<th>A</th>");
    expect(html).toContain("<td>1</td>");
    expect(html).toContain("<td>2</td>");
  });

  it("bloc de code échappe le HTML", () => {
    const html = markdownToHtml("```\n<script>alert(1)</script>\n```\n");
    expect(html).toContain("<pre>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>");
  });

  it("niveaux de titres décalés (h1 → h3)", () => {
    const html = markdownToHtml("## Section\n\n### Sous-section\n");
    expect(html).toContain("<h4>Section</h4>");
    expect(html).toContain("<h5>Sous-section</h5>");
  });
});
