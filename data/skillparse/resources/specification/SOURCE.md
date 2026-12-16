# specification

What the `umr_specification` tool reads (data/skillparse/skills/tools/search.py).

- `umr_specification.md`: the specification sheet (every label and formal rule on one page), from
  sxndqc/HarnessOntologyAnnotation, branch `claude/adoring-hamilton-1ndwa9`,
  `exp/current/resources/umr_specification.md` (commit 7289b333d7fb1b15f7488db26e0ab8021799211f),
  sha256 48a230e3e4cad9e4fbe547ac44cd598c117a2fb1b57e881543a22a8099287c08, copied as it is.
- `umr_schema.md`: the UMR Schema pages (https://umr4nlp.github.io/web/UMRSchemaPages/index.html,
  "current as of June 2025"), one chapter per page, made by `scripts/build_specification.py` from the
  pages' HTML (fetched 16 December 2026). Each table row of a page is one entry (`###`). The Named
  Entities page is three pictures without text: its chapter is the hierarchy read off them, kept in
  that script.
