# Blog: Snowflakes Lab Notes

Entries are Markdown files in `blog/posts/`. On every push to `main` the Pages workflow renders them with `tools/build-blog.mjs` into the site, in a research-paper layout (`blog/assets/paper.css`). The entry list is the start page of the site; entries live at `/blog/<slug>/`. The same script renders the menu pages (model, concept, log, AI use) from `docs/` and `log/`; the list is `DOCS` in the script.

## New entry

1. Copy `posts/_template.md` to `posts/YYYY-MM-DD-short-title.md`. The file name becomes the URL.
2. Fill in the front matter. `title` and `date` are required. `draft: true` hides the entry from the site.
3. Put images in `img/` and link them as `../img/name.png`.
4. Preview locally:

   ```sh
   node tools/build-blog.mjs _site --drafts
   python3 -m http.server -d _site 8000
   # http://localhost:8000/
   ```

Files starting with `_` are ignored.

## Conventions

| Markdown | Result |
|---|---|
| `## Heading` | Numbered section (1., 2., ...) |
| `### Heading` | Numbered subsection (1.1, 1.2, ...) |
| `## References {-}` | Unnumbered section; paragraphs get hanging indents |
| `## AI-use disclosure {-}` | Unnumbered, boxed section at the end |
| Image alone in a paragraph, `![alt](src "Title")` | APA figure: bold "Figure n", italic title, image |
| `Table: Title` line directly before a table | APA table: bold "Table n", italic title |
| Paragraph starting with `*Note.*` | Small figure or table note |
| `ε<sub>xy</sub>` | Inline HTML is allowed for subscripts and symbols |

Citations follow APA 7th edition. Write in-text citations by hand, list references alphabetically, and give DOIs as `https://doi.org/...`. Every entry ends with an AI-use disclosure; the running record is `docs/ai-use.md`.

## Writing style

Entries follow the `academic-writing-en` rules (Gopen & Swan, Sword, CHI guidance, AI-pattern pass). Short version:

1. Old information at the start of a sentence, new information at the end. Subject and verb close together.
2. Sentences mostly 15 to 25 words; split anything over 40. Verbs over nominalizations ("we analysed", not "the analysis of").
3. One term per concept, defined once. In this blog: *habit* (plate, column, dendrite), not "form", "shape" or "morphology".
4. Scope every claim to the runs it rests on: grid, parameters, number of runs, renderer. Say "likely" only where the evidence is open, and say why.
5. No invented citations or numbers. Mark gaps as `[CITE?]` or `[DATA?]` and resolve them before `draft: false`.
6. Introduction ends with what the entry contributes. Discussion interprets, does not repeat Results, and lists limitations that could change the conclusion.
7. Avoid AI-style vocabulary (delve, crucial, pivotal, underscores, highlights, robust, seamless), -ing tails, "not only ... but also", and em-dashes as rhythm.

Before publishing, run the linter from the skill (`python3 -I scripts/lint.py blog/posts/<entry>.md`) and fix what it finds. Tables and figures show up as long sentences; ignore those.

## Other files here

1. `notes.md`: raw experiment notes (German), source material for entries.
2. `post.md`: early outline of a long-form article; not rendered.
