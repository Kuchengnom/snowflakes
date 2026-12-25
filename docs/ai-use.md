# AI use log

Record of generative AI contributions to this repository, kept for the AI-use disclosures in blog entries. Reference format follows APA Style guidance on generative AI (McAdoo, Denneny & Lee, 2025, https://apastyle.apa.org/blog/cite-generative-ai-references).

| Date | Tool | Contribution | Evidence |
|---|---|---|---|
| 2026-12-12 | Claude Opus 5.5 (Anthropic), Claude Code | Repository scaffold, GitHub Pages workflow, experiment log and blog outline | Commits `56f993b`, `1448673` (author "Claude", trailer `Co-Authored-By: Claude Opus 5.5`), PR #1 |
| 2026-12-12 | Claude Opus 5.5 (Anthropic), Claude Code | Prototype v0: WebGPU solver, surface nets, three.js scene, controls; `docs/model.md`; experiment notes and screenshots in `blog/` | Commit `f235535`, PR #1 |
| 2026-12-12 to 13 | GPT-6.2 Astra (OpenAI) | Audit of the prototype against the paper (u₀ unused in shader, missing anisotropy regularisation, factor ½ in Eq. 1); growth timeline studio with 15 form presets; solver changes (vapour reservoir boundary, fixed Δt); reference index into Libbrecht (2019/2021) | Uncommitted files in the local clone, see `review-gpt-6-2-astra.md` |
| 2026-12-13 | Claude Opus 5.5 (Anthropic), Claude Code | Review of the GPT-6.2 Astra work |  `review-gpt-6-2-astra.md` |
| 2026-12-13 | Claude Opus 5.5 (Anthropic), Claude Code | Blog generator (`tools/build-blog.mjs`), paper stylesheet, lab note 1, this log | This branch |
| 2026-12-14 | Claude Opus 5.5 (Anthropic), Claude Code | Style pass on lab note 1 with the `academic-writing-en` skill; writing rules in `blog/README.md` | This branch |
| 2026-12-16 | Claude Opus 5.5 (Anthropic), Claude Code | Site structure: Lab Notes as start page, shared menu, menu pages rendered from `docs/` and `log/` | Branch `claude/project-thread-pipsax` |
| 2026-12-18 | Claude Opus 5.5 (Anthropic), Claude Code | Solver fixes: boundary modes (periodic, closed, reservoir with u₀), anisotropy regularisation after Demange et al. (2017) Supplementary Material 2, time step from anisotropic stiffness, Table 1 presets, larger grids; analysis of the ½ factor in Eq. 1; `docs/model.md` update | Branch `claude/project-thread-mm92co` |

## OpenAI GPT-6.2 Astra

Found on 2026-12-13 as uncommitted work in the author's local clone, not on GitHub. Full review: [`review-gpt-6-2-astra.md`](review-gpt-6-2-astra.md). Reference:

> OpenAI. (2026). *GPT-6.2 Astra* [Large language model]. https://openai.com/index/introducing-gpt-6-2-astra-sol

## How to disclose in a blog entry

1. End the entry with a section `## AI-use disclosure {-}`.
2. Name each tool with model and version, the company, and what it did in this entry.
3. State what the human author did and that the author takes responsibility.
4. Add each tool to `## References {-}` in the form `Company. (Year). *Model* [Large language model]. URL`.
