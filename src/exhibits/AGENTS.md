# src/exhibits — exhibit fragments

Each file is the body of one exhibit page: HTML plus one `<style>` block, no `<html>`,
`<head>` or `<body>`. `src/pages/exhibits/[slug].astro` renders it inside `BaseLayout`,
so it gets the site header, fonts and palette. Its catalogue entry (title, date, tags,
description) is in `src/content/exhibits.json`, keyed by this file name without `.html`.

| File | What it does |
| --- | --- |
| `three-agent-factories.html` | Three agent workflows compared by where trust sits and when a human acts: method cards, measured numbers, three Mermaid flows, an oversight matrix, the shifts, and a ladder of next steps. |

## Rules

- **Colours only from site tokens**: `var(--color-*)`, or a colour derived from
  `--hue-brand` in `oklch()`. No hex, no rgb. Scope every selector under `.exhibit`, and
  never use the class name `prose` (the site's Markdown style).
- **Fonts only from site tokens**: `--font-display`, `--font-sans`, `--font-mono`. No
  Google Fonts or other font links.
- **Diagrams** go in `<pre class="diagram">`, never `class="mermaid"`: Mermaid auto-renders
  that class on load, before the colour placeholders are filled, and shows "Syntax error
  in text". Write line breaks as `&lt;br/&gt;` (a raw
  `<br/>` is parsed as HTML and lost). Colour nodes with `classDef` lines that use the
  placeholders `{{human}}`, `{{human-wash}}`, `{{check}}`, `{{check-wash}}`, `{{gate}}`,
  `{{gate-wash}}`, `{{ink}}`, `{{page}}`, `{{surface}}`, `{{muted}}`, `{{tint}}`;
  `MermaidDiagrams.astro` fills them in. Do not add `%%{init}%%` lines: the config is set
  there, with SVG text labels because Safari clips HTML labels.
- No `<script>`. Prettier skips this folder, because reformatting would change diagram
  source.

## Turning a Claude artifact into an exhibit

Keep the body markup. Delete the artifact's `<head>`, fonts, `:root` palette, dark-mode
block and runtime scripts. Map its colour variables to the tokens above. Add the
catalogue entry, then check the page in `npm run preview`.
