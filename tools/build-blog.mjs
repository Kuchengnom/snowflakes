#!/usr/bin/env node
// Builds the site from Markdown: the Lab Notes blog is the entry page, the
// project documents become menu pages in the same research-paper layout.
//
//   node tools/build-blog.mjs [outDir] [--drafts]
//
// Input:  blog/posts/*.md (front matter + Markdown), blog/img/*, blog/assets/*,
//         docs/*.md and log/*.md listed in DOCS below
// Output: <outDir>/index.html               Lab Notes (list of entries)
//         <outDir>/blog/<slug>/index.html   one page per entry
//         <outDir>/blog/index.html          redirect to the entry page
//         <outDir>/<doc>/index.html         one page per menu document
//         <outDir>/blog/img/*, <outDir>/blog/assets/*
// The prototype is copied by the Pages workflow. Default outDir is _site.
// No npm install needed: marked is vendored.

import { readFileSync, writeFileSync, mkdirSync, readdirSync, cpSync, existsSync, statSync } from 'node:fs';
import { join, resolve, basename, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Marked } from './vendor/marked/marked.esm.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const OUT = resolve(ROOT, args.find((a) => !a.startsWith('--')) ?? '_site');
const WITH_DRAFTS = args.includes('--drafts');

const SITE = {
  title: 'Snowflakes Lab Notes',
  subtitle: 'An open experiment in growing snow crystals from a physical model',
  baseUrl: 'https://kuchengnom.github.io/snowflakes',
  repo: 'https://github.com/Kuchengnom/snowflakes',
  basis: {
    text: 'Demange, G., Zapolsky, H., Patte, R., & Brunel, M. (2017). A phase field model for snow crystal growth in three dimensions. npj Computational Materials, 3, 15.',
    url: 'https://doi.org/10.1038/s41524-017-0015-1',
  },
};

// Menu documents. A source that does not exist is skipped, menu item included.
// source: file or directory (directory = all *.md except README.md, newest first).
const DOCS = [
  { slug: 'model', label: 'Model', source: 'docs/model.md', lang: 'de' },
  { slug: 'concept', label: 'Concept', source: 'docs/concept.md', lang: 'de' },
  { slug: 'log', label: 'Log', source: 'log', lang: 'de', title: 'Experiment-Log' },
  { slug: 'ai-use', label: 'AI use', source: 'docs/ai-use.md', lang: 'en' },
];

// ---------- front matter (small YAML subset) ----------
// Supports: key: value, key: "quoted", key: | (block), key: followed by "- item" lines.
function parseFrontMatter(src) {
  const m = src.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { meta: {}, body: src };
  const meta = {};
  const lines = m[1].split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const kv = lines[i].match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
    if (!kv) continue;
    const [, key, raw] = kv;
    if (raw === '|' || raw === '>') {
      const block = [];
      while (i + 1 < lines.length && (/^\s+/.test(lines[i + 1]) || lines[i + 1] === '')) block.push(lines[++i].replace(/^ {2}/, ''));
      meta[key] = raw === '|' ? block.join('\n').trim() : block.join(' ').replace(/\s+/g, ' ').trim();
    } else if (raw === '') {
      const items = [];
      while (i + 1 < lines.length && /^\s*-\s+/.test(lines[i + 1])) items.push(unquote(lines[++i].replace(/^\s*-\s+/, '')));
      meta[key] = items;
    } else {
      meta[key] = unquote(raw);
    }
  }
  return { meta, body: src.slice(m[0].length) };
}
const unquote = (s) => s.trim().replace(/^(['"])(.*)\1$/, '$2');

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const slugify = (s) => s.toLowerCase().replace(/<[^>]+>/g, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');

// ---------- Markdown rendering ----------
function renderBody(md) {
  let figure = 0;
  let table = 0;
  const marked = new Marked({ gfm: true });
  marked.use({
    renderer: {
      // "## Heading {-}" renders without a section number (pandoc convention).
      heading({ tokens, depth, text }) {
        let inner = this.parser.parseInline(tokens);
        const unnumbered = /\s*\{-\}\s*$/.test(text);
        inner = inner.replace(/\s*\{-\}\s*$/, '');
        const id = slugify(inner);
        return `<h${depth} id="${id}"${unnumbered ? ' class="unnumbered"' : ''}>${inner}</h${depth}>\n`;
      },
      // A paragraph that holds only an image becomes an APA-style figure:
      // bold number, italic title (image title attribute) above, image below.
      paragraph({ tokens }) {
        const only = tokens.filter((t) => !(t.type === 'text' && !t.text.trim()));
        if (only.length === 1 && only[0].type === 'image') {
          const img = only[0];
          figure += 1;
          const title = img.title ? `<span class="fig-title">${marked.parseInline(img.title)}</span>` : '';
          return `<figure id="figure-${figure}">\n<figcaption><span class="fig-label">Figure ${figure}</span>${title}</figcaption>\n` +
            `<img src="${esc(img.href)}" alt="${esc(img.text)}" loading="lazy">\n</figure>\n`;
        }
        const html = this.parser.parseInline(tokens);
        // Paragraphs starting with *Note.* are figure/table notes.
        if (/^<em>Note\.<\/em>/.test(html)) return `<p class="note">${html}</p>\n`;
        return `<p>${html}</p>\n`;
      },
      table(token) {
        table += 1;
        const head = token.header.map((c) => `<th${c.align ? ` style="text-align:${c.align}"` : ''}>${this.parser.parseInline(c.tokens)}</th>`).join('');
        const rows = token.rows.map((r) => '<tr>' + r.map((c) => `<td${c.align ? ` style="text-align:${c.align}"` : ''}>${this.parser.parseInline(c.tokens)}</td>`).join('') + '</tr>').join('\n');
        return `<div class="table-wrap"><table>\n<thead><tr>${head}</tr></thead>\n<tbody>\n${rows}\n</tbody></table></div>\n`;
      },
    },
  });
  // Table captions: a line "Table: Title" directly before a table.
  md = md.replace(/^Table:\s*(.+)\n\n?(?=\|)/gm, (_, t) => `<p class="table-caption"><span class="fig-label">Table ${++table}</span><span class="fig-title">${marked.parseInline(t)}</span></p>\n\n`);
  table = 0;
  const html = marked.parse(md);
  return wrapSections(html);
}

// Wrap every h2 and what follows it in a <section>, classed by the heading id,
// so "References" gets hanging indents and "AI-use disclosure" its own box.
function wrapSections(html) {
  const parts = html.split(/(?=<h2[ >])/);
  return parts.map((p) => {
    const m = p.match(/^<h2 id="([^"]*)"/);
    return m ? `<section class="sec-${m[1]}">\n${p}</section>\n` : p;
  }).join('');
}

// ---------- templates ----------
// depth: directory levels below the site root (0 = root, 2 = blog/<slug>/).
// current: menu key of the page, marked with aria-current.
function page({ title, description, body, depth, current, lang = 'en' }) {
  const root = depth === 0 ? './' : '../'.repeat(depth);
  const menu = [
    { key: 'notes', label: 'Lab Notes', href: root },
    { key: 'prototype', label: 'Prototype', href: `${root}prototype/` },
    ...docs.map((d) => ({ key: d.slug, label: d.label, href: `${root}${d.slug}/` })),
    { key: 'source', label: 'Source', href: SITE.repo },
  ];
  const nav = menu.map((m) => `<a href="${m.href}"${m.key === current ? ' aria-current="page"' : ''}>${esc(m.label)}</a>`).join(' · ');
  return `<!doctype html>
<html lang="${esc(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="stylesheet" href="${root}blog/assets/paper.css">
</head>
<body>
<header class="masthead">
  <a href="${root}">${esc(SITE.title)}</a>
  <nav>${nav}</nav>
</header>
${body}
<footer class="colophon">
  <p>${esc(SITE.title)}. Model basis: ${esc(SITE.basis.text)} <a href="${SITE.basis.url}">${SITE.basis.url}</a></p>
  <p>Source and Markdown originals in the <a href="${SITE.repo}">project repository</a>.</p>
</footer>
</body>
</html>
`;
}

function formatDate(iso) {
  const d = new Date(iso + 'T00:00:00Z');
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

// APA 7 reference for a blog post: Author, A. (Year, Month Day). Title. Site. URL
function apaSelfCitation(meta, url) {
  const d = new Date(meta.date + 'T00:00:00Z');
  const month = d.toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
  const authors = (meta.authors ?? []).map((a) => {
    const parts = a.trim().split(/\s+/);
    const last = parts.pop();
    return `${last}, ${parts.map((p) => p[0] + '.').join(' ')}`;
  });
  const list = authors.length <= 1 ? authors.join('') : authors.slice(0, -1).join(', ') + ', &amp; ' + authors.at(-1);
  return `${esc(list)} (${d.getUTCFullYear()}, ${month} ${d.getUTCDate()}). <em>${esc(meta.title)}</em>. ${esc(SITE.title)}. <a href="${url}">${url}</a>`;
}

function articlePage(meta, html, slug) {
  const url = `${SITE.baseUrl}/blog/${slug}/`;
  const authors = (meta.authors ?? []).map(esc).join(', ');
  const reviewers = (meta.reviewers ?? []).map(esc).join(', ');
  const keywords = Array.isArray(meta.keywords) ? meta.keywords : [];
  const body = `<main class="paper">
<article>
<header class="title-block">
  ${meta.type ? `<p class="kicker">${esc(meta.type)}</p>` : ''}
  <h1>${esc(meta.title)}</h1>
  ${meta.subtitle ? `<p class="subtitle">${esc(meta.subtitle)}</p>` : ''}
  <p class="byline">${authors}</p>
  ${reviewers ? `<p class="reviewers">Reviewed by ${reviewers}</p>` : ''}
  <p class="dateline"><time datetime="${esc(meta.date)}">${formatDate(meta.date)}</time>${meta.status ? ` · ${esc(meta.status)}` : ''}</p>
</header>
${meta.abstract ? `<section class="abstract"><h2 class="unnumbered">Abstract</h2>${new Marked().parse(meta.abstract)}${keywords.length ? `<p class="keywords"><em>Keywords:</em> ${keywords.map(esc).join(', ')}</p>` : ''}</section>` : ''}
<div class="body">
${html}
</div>
<aside class="cite"><h2 class="unnumbered">Cite this entry</h2><p>${apaSelfCitation(meta, url)}</p></aside>
</article>
</main>`;
  return page({ title: `${meta.title} · ${SITE.title}`, description: meta.description ?? meta.title, body, depth: 2, current: 'notes', lang: meta.lang });
}

function indexPage(posts) {
  const items = posts.map(({ meta, slug }) => `<li>
  <p class="toc-date"><time datetime="${esc(meta.date)}">${formatDate(meta.date)}</time>${meta.type ? ` · ${esc(meta.type)}` : ''}</p>
  <h2><a href="./blog/${slug}/">${esc(meta.title)}</a></h2>
  <p class="toc-authors">${(meta.authors ?? []).map(esc).join(', ')}</p>
  ${meta.description ? `<p class="toc-abstract">${esc(meta.description)}</p>` : ''}
</li>`).join('\n');
  const body = `<main class="paper">
<header class="title-block">
  <h1>${esc(SITE.title)}</h1>
  <p class="subtitle">${esc(SITE.subtitle)}</p>
</header>
<ol class="toc" reversed>
${items}
</ol>
</main>`;
  return page({ title: SITE.title, description: SITE.subtitle, body, depth: 0, current: 'notes' });
}

// A menu document: first "# Heading" becomes the title, the rest the body.
// Relative .md links point to the rendered page if there is one, else to GitHub.
function docPage(doc, md) {
  let title = doc.title;
  if (!title) {
    const h1 = md.match(/^#\s+(.+)$/m);
    title = h1 ? h1[1].trim() : doc.label;
    if (h1) md = md.replace(h1[0], '');
  }
  const srcDir = statSync(join(ROOT, doc.source)).isDirectory() ? doc.source : dirname(doc.source);
  md = md.replace(/\]\((?!https?:|#|\/)([^)\s]+\.md)(#[^)\s]*)?\)/g, (_, href, hash = '') => {
    const target = join(srcDir, href).replace(/\\/g, '/');
    const hit = docs.find((d) => d.source === target);
    return `](${hit ? `../${hit.slug}/` : `${SITE.repo}/blob/main/${target}`}${hash})`;
  });
  const body = `<main class="paper">
<article>
<header class="title-block">
  <h1>${esc(title)}</h1>
  <p class="dateline">Source: <a href="${SITE.repo}/blob/main/${doc.source}">${esc(doc.source)}</a></p>
</header>
<div class="body doc">
${renderBody(md)}
</div>
</article>
</main>`;
  return page({ title: `${title} · ${SITE.title}`, description: title, body, depth: 1, current: doc.slug, lang: doc.lang });
}

// Directory source: entries newest first, each heading one level lower.
function readDocSource(doc) {
  const p = join(ROOT, doc.source);
  if (!statSync(p).isDirectory()) return readFileSync(p, 'utf8');
  return readdirSync(p)
    .filter((f) => f.endsWith('.md') && f !== 'README.md')
    .sort().reverse()
    .map((f) => readFileSync(join(p, f), 'utf8').replace(/^(#+)\s/gm, '#$1 ') + '\n')
    .join('\n');
}

// ---------- build ----------
const docs = DOCS.filter((d) => existsSync(join(ROOT, d.source)));
const postsDir = join(ROOT, 'blog/posts');
const outBlog = join(OUT, 'blog');
mkdirSync(outBlog, { recursive: true });

const posts = readdirSync(postsDir)
  .filter((f) => f.endsWith('.md') && !f.startsWith('_'))
  .map((f) => {
    const { meta, body } = parseFrontMatter(readFileSync(join(postsDir, f), 'utf8'));
    const slug = meta.slug ?? basename(f, '.md');
    for (const k of ['title', 'date']) if (!meta[k]) throw new Error(`${f}: front matter needs "${k}"`);
    return { meta, body, slug };
  })
  .filter((p) => WITH_DRAFTS || String(p.meta.draft) !== 'true')
  .sort((a, b) => b.meta.date.localeCompare(a.meta.date));

for (const p of posts) {
  const dir = join(outBlog, p.slug);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), articlePage(p.meta, renderBody(p.body), p.slug));
}
writeFileSync(join(OUT, 'index.html'), indexPage(posts));
// Old address of the entry list.
writeFileSync(join(outBlog, 'index.html'), `<!doctype html>
<meta charset="utf-8">
<title>${esc(SITE.title)}</title>
<link rel="canonical" href="${SITE.baseUrl}/">
<meta http-equiv="refresh" content="0; url=../">
<p><a href="../">${esc(SITE.title)}</a></p>
`);
for (const d of docs) {
  const dir = join(OUT, d.slug);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), docPage(d, readDocSource(d)));
}
for (const d of ['img', 'assets']) {
  const src = join(ROOT, 'blog', d);
  if (existsSync(src)) cpSync(src, join(outBlog, d), { recursive: true });
}
console.log(`site: ${posts.length} entr${posts.length === 1 ? 'y' : 'ies'}, pages: ${docs.map((d) => d.slug).join(', ')} -> ${OUT}`);
