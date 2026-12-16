"""search_annotations, search_guidelines and umr_specification: three tools every agent skill has
(web). They answer in Markdown, as the model and the page's tool-calls tab read them.

    search_annotations(language, keywords)  gold UMR annotations of whole sentences that contain the
                                            keywords
    search_guidelines(keywords)             the sections of the UMR guidelines that contain them
    umr_specification(chapter, keywords)    the UMR specification by chapter: the list of chapters, one
                                            chapter, or the entries (labels) that match

The data is under data/skillparse/resources/ (each folder's SOURCE.md says where it is from):
gold/zh/gold.json, gold/en/gold.json, guidelines/umr_guidelines.md and specification/. It is not loaded when the
page starts (the English gold is 27 MB): the first search reads it, from $SP_RESOURCES when that
folder has it, else from the site ($SP_BASE + "resources/...") in the browser.

The sentences of the document being annotated (ctx.deps["doc_sentences"]; a tool whose first
parameter is `ctx` is handed the run's context, and the model does not see that parameter) are never
returned: the sample documents are gold documents too, and their answers must not leak.
"""
import json
import os
import re

MAX_RESULTS = 10
MAX_TEXT = 6000                 # characters of one returned annotation or section
CHUNK = 3000                    # a guideline section longer than this is returned in passages
LANGS = {"zh": "zh", "chinese": "zh", "中文": "zh", "汉语": "zh", "en": "en", "english": "en", "英文": "en", "英语": "en",
         "uz": "uz", "uzbek": "uz", "o'zbek": "uz", "oʻzbek": "uz", "o'zbekcha": "uz"}
GOLD = ("zh", "en")             # the languages there is gold data for
_cache = {}


def search_annotations(ctx, language: str, keywords: list[str], max_results: int = 3) -> str:
    """Find how a case is annotated: gold UMR annotations of whole sentences.

    language: "zh" (Chinese) or "en" (English); there is no gold data for "uz" (Uzbek).
    keywords: words or pieces to look for, matched anywhere in a sentence or its annotation:
    words of the text (e.g. "发生", "wanted to"), concepts ("have-org-role-91", "identity-91"),
    roles (":ARG1-of", ":manner"), attribute values (":aspect state"). Sentences with more of the
    keywords come first.
    max_results: how many gold sentences to return (at most 10).

    Returns Markdown: how many gold sentences matched, then for each one shown its document and
    number, the sentence, and its whole annotation (words, sentence-level graph, alignment,
    document-level annotation) in a code block.
    """
    lang = _lang(language)
    if lang is None:
        return f"Language must be zh, en or uz, not {language!r}."
    if lang not in GOLD:
        return f"There is no gold data for {language!r}: no annotation found."
    words = _keywords(keywords)
    if not words:
        return "Give at least one keyword."
    n = _count(max_results, 3)
    skip = {_plain(s) for s in ((getattr(ctx, "deps", None) or {}).get("doc_sentences") or [])}
    gold, left_out = [], 0
    for rec, low in _gold(lang):
        hits = _hits(low, words, lowered=True)
        if not hits[0]:
            continue
        if _plain(rec["text"]) in skip:
            left_out += 1
            continue
        gold.append((hits, len(rec["annotation"]), rec))
    gold.sort(key=lambda x: (-x[0][0], -x[0][1], x[1]))
    shown = gold[:n]
    out = ["# Gold annotations with %s" % ", ".join("`%s`" % w for w in words), "",
           "%d of %d matching sentences (those with more of the keywords first)." % (len(shown), len(gold))
           if gold else "No gold sentence has these keywords."]
    if left_out:
        out.append("%d matching sentences of the document being annotated are not shown." % left_out)
    for k, (_, _, r) in enumerate(shown, 1):
        out += ["", "## %d. %s, sentence %s" % (k, r["doc"], r["snt"]), "", r["text"], "", "```", _clip(r["annotation"]).strip("\n"), "```"]
    return "\n".join(out) + "\n"


def search_guidelines(keywords: list[str], max_results: int = 3) -> str:
    """Look a rule up in the UMR guidelines (umr4nlp/umr-guidelines, guidelines.md).

    keywords: terms to look for, e.g. "aspect", "modal strength", "have-rel-role-92", ":quant",
    "reentrancy". Passages with more of the keywords come first, then those whose heading has
    them, then those that mention them most.
    max_results: how many passages to return (at most 10).

    Returns Markdown: how many passages matched, then each passage shown under its place in the
    guidelines ("Part 3. ... > Part 3-3-1. Aspect"), as the guidelines write it.
    """
    words = _keywords(keywords)
    if not words:
        return "Give at least one keyword."
    n = _count(max_results, 3)
    found = []
    for path, text in _guideline_sections():
        hits = _hits(path + "\n" + text, words)
        if hits[0]:
            in_head = _hits(path, words)[0]
            found.append(((hits[0], in_head, hits[1] * 1000 // max(1, len(text))), len(text), path, text))
    found.sort(key=lambda x: (-x[0][0], -x[0][1], -x[0][2], x[1]))
    shown = found[:n]
    out = ["# UMR guidelines on %s" % ", ".join("`%s`" % w for w in words), "",
           "%d of %d matching passages." % (len(shown), len(found)) if found else "No passage of the guidelines has these keywords."]
    for k, (_, _, path, text) in enumerate(shown, 1):
        out += ["", "## %d. %s" % (k, re.sub(r"^Uniform Meaning Representation \(UMR\)[^>]*> ", "", path)), "", _passage(_clip(text))]
    return "\n".join(out) + "\n"


SPEC_FILES = ("specification/umr_specification.md", "specification/umr_schema.md")
SPEC_WHOLE = 30000              # a chapter up to this long is returned whole; a longer one as its list of entries


def umr_specification(chapter: str = "", keywords: list[str] = None, max_results: int = 5) -> str:
    """Look a label up in the UMR specification: which labels exist, what each means, with examples.
    Use it before writing a label you are not sure exists (a named-entity type, a role, an abstract
    roleset such as have-mod-91, an aspect or modal value, a document-level relation).

    The chapters: "Specification sheet" (every label and formal rule on one page), then the UMR
    Schema pages (umr4nlp.github.io/web/UMRSchemaPages): "UMR Relations & Rolesets" (participant and
    non-participant roles, attributes, their inverses and reifications), "Abstract -91 Rolesets",
    "Abstract Concepts" (entity and quantity types), "Named Entities" (the hierarchy of named-entity
    types), "Aspect Annotation", "Modal Annotation", "Nonprototypical Predication", "Discourse
    Relations", "Document-Level Annotation" (coreference, temporal and modal dependencies).

    chapter: a chapter's number or part of its name ("named entities", "aspect", "4"); empty for all.
    keywords: labels or terms to look for (":affectee", "have-org-role", "volcano", "habitual").
    max_results: how many entries to return when keywords are given (at most 10).

    No chapter and no keywords: the list of chapters with their sections. A chapter without
    keywords: the whole chapter (a long one: its list of entries, to ask for with keywords).
    With keywords: the entries that have them, those named by a keyword first, in full with their
    definitions and examples.
    """
    chapters = _spec_chapters()
    words = _keywords(keywords)
    want = str(chapter or "").strip().lower()
    chosen = chapters
    if want:
        chosen = ([c for c in chapters if str(c["n"]) == want] or
                  [c for c in chapters if want in c["title"].lower()] or
                  [c for c in chapters if all(w in c["title"].lower() for w in re.split(r"[\s-]+", want))])
        if not chosen:
            return "No chapter %r. Chapters:\n%s" % (chapter, "\n".join("%d. %s" % (c["n"], c["title"]) for c in chapters))
    if not words:
        if not want:
            out = ["# UMR specification: chapters", ""]
            for c in chapters:
                out.append("%d. **%s** (%d entries)%s" % (c["n"], c["title"], len(c["entries"]),
                                                         ": " + "; ".join(c["sections"]) if c["sections"] else ""))
            out += ["", "Ask for a chapter by number or name, or give keywords (labels) to get the entries that have them."]
            return "\n".join(out) + "\n"
        out = []
        for c in chosen:
            if len(c["text"]) <= SPEC_WHOLE:
                out.append(c["text"].strip("\n"))
                continue
            out += ["# %s" % c["title"], "", c["intro"], "",
                    "This chapter is long (%d characters): these are its entries. Give keywords to get entries in full." % len(c["text"]), ""]
            section = None
            for e in c["entries"]:
                if e["section"] != section:
                    section = e["section"]
                    out += ["", "**%s**" % section] if section else []
                out.append("- %s" % e["label"])
        return "\n".join(out) + "\n"
    n = _count(max_results, 5)
    found = []
    for c in chosen:
        for e in c["entries"]:
            hits = _hits(e["text"], words)
            if hits[0]:
                found.append(((hits[0], _hits(e["label"], words)[0], hits[1] * 1000 // max(1, len(e["text"]))), len(e["text"]), c, e))
    found.sort(key=lambda x: (-x[0][0], -x[0][1], -x[0][2], x[1]))
    shown = found[:n]
    out = ["# UMR specification on %s" % ", ".join("`%s`" % w for w in words), "",
           "%d of %d matching entries." % (len(shown), len(found)) if found else
           "No entry of %s has these keywords." % ("the specification" if not want else "; ".join(c["title"] for c in chosen))]
    for k, (_, _, c, e) in enumerate(shown, 1):
        place = " > ".join(x for x in (c["title"], e["section"]) if x)
        body = e["text"].split("\n", 1)[1] if "\n" in e["text"] else ""
        out += ["", "## %d. %s (%s)" % (k, e["label"], place), "", _clip(body.strip("\n"))]
    if len(found) > len(shown):
        out += ["", "Also: " + ", ".join(e["label"] for _, _, _, e in found[n:n + 20])]
    return "\n".join(out) + "\n"


def _spec_chapters():
    """[{n, title, text, intro, sections, entries: [{label, section, text}]}]: a chapter is a `#`
    heading of the specification files; an entry is a `###` block (a `##` block where a section has
    none of its own: the specification sheet's sections, the named-entity lists)."""
    key = "specification"
    if key in _cache:
        return _cache[key]
    chapters = []
    for rel in SPEC_FILES:
        fenced = False
        for line in _read(rel).split("\n"):
            if line.lstrip().startswith("```"):
                fenced = not fenced
            if not fenced and re.match(r"^# \S", line):
                chapters.append({"n": len(chapters) + 1, "title": line[2:].strip(), "lines": []})
            if chapters:
                chapters[-1]["lines"].append(line)
    for c in chapters:
        if c["n"] == 1:
            c["title"] = "Specification sheet"
        c["text"] = "\n".join(c.pop("lines")).strip("\n") + "\n"
        blocks, fenced = [["", "", []]], False            # [level, heading, lines]
        for line in c["text"].split("\n")[1:]:
            if line.lstrip().startswith("```"):
                fenced = not fenced
            m = None if fenced else re.match(r"^(##|###)\s+(.*?)\s*$", line)
            if m:
                blocks.append([m.group(1), m.group(2), [line]])
            else:
                blocks[-1][2].append(line)
        c["intro"] = "\n".join(blocks[0][2]).strip("\n")
        c["sections"], c["entries"], section = [], [], ""
        for k, (level, head, lines) in enumerate(blocks[1:], 1):
            text = "\n".join(lines).strip("\n")
            if level == "##":
                section = head
                c["sections"].append(head)
                # a section with entries under it is only their heading (and what it says first)
                if k + 1 < len(blocks) and blocks[k + 1][0] == "###" and len(text) < 600:
                    continue
                c["entries"].append({"label": head, "section": "", "text": text})
            else:
                c["entries"].append({"label": head, "section": section, "text": text})
    _cache[key] = chapters
    return chapters


def _passage(text):
    """A passage under its own heading: its first line (the section's heading) is dropped, and its
    other headings become bold lines, so they do not compete with the answer's. The guidelines'
    HTML anchors become plain example numbers, and ```x``` inside a line is `x`."""
    text = re.sub(r'<span[^>]*>([^<]*)</span>', lambda m: "**%s**" % m.group(1).strip() if m.group(1).strip() else "", text)
    text = re.sub(r'<a [^>]*>([^<]*)</a>', r"\1", text)
    text = re.sub(r"```([^`\n]+?)```", r"`\1`", text)
    lines = text.split("\n")
    if lines and re.match(r"^#{1,6}\s", lines[0]):
        lines = lines[1:]
    lines = ["**%s**" % m.group(1) if (m := re.match(r"^#{1,6}\s+(.*?)\s*#*\s*$", ln)) else ln for ln in lines]
    return "\n".join(lines).strip("\n")


# ------------------------------------------------------------------ helpers

def _lang(language):
    return LANGS.get(str(language or "").strip().lower())


def _keywords(keywords):
    if isinstance(keywords, str):
        keywords = re.split(r"[,，;；\s]+", keywords)
    return [k.strip().lower() for k in (keywords or []) if isinstance(k, str) and k.strip()]


def _count(n, default):
    try:
        return max(1, min(MAX_RESULTS, int(n)))
    except (TypeError, ValueError):
        return default


def _hits(text, words, lowered=False):
    """(how many of the keywords occur, how many times in all)."""
    low = text if lowered else text.lower()
    counts = [low.count(w) for w in words]
    return sum(1 for c in counts if c), sum(counts)


def _plain(text):
    return re.sub(r"\s+", "", str(text))


def _clip(text):
    return text if len(text) <= MAX_TEXT else text[:MAX_TEXT] + "\n… (%d more characters)" % (len(text) - MAX_TEXT)


def _read(rel):
    """A resource file's text: from $SP_RESOURCES, else fetched from the site (and kept)."""
    if rel in _cache:
        return _cache[rel]
    local = os.path.join(os.environ.get("SP_RESOURCES", ""), rel)
    if os.environ.get("SP_RESOURCES") and os.path.isfile(local):
        with open(local, encoding="utf-8") as f:
            text = f.read()
    else:
        from pyodide.http import open_url    # in the browser: the page's Python runs in Pyodide
        text = open_url(os.environ.get("SP_BASE", "") + "resources/" + rel).read()
    _cache[rel] = text
    return text


def _gold(lang):
    """[(record, its sentence and annotation in lower case)], made once: a search runs through
    every sentence (31,147 in English)."""
    key = "gold:" + lang
    if key not in _cache:
        recs = json.loads(_read("gold/%s/gold.json" % lang))
        _cache[key] = [(r, (r["text"] + "\n" + r["annotation"]).lower()) for r in recs]
    return _cache[key]



def _guideline_sections():
    key = "guidelines"
    if key not in _cache:
        text = _read("guidelines/umr_guidelines.md")
        sections, path, body = [], [], []
        title = ""

        def close():
            # a long section is cut at paragraphs into passages of about CHUNK characters
            text = "\n".join(body).strip()
            if not text:
                return
            head = " > ".join(path) or title
            parts, cur = [], ""
            for para in re.split(r"\n\s*\n", text):
                if cur and len(cur) + len(para) > CHUNK:
                    parts.append(cur)
                    cur = ""
                cur = cur + "\n\n" + para if cur else para
            if cur:
                parts.append(cur)
            for k, part in enumerate(parts):
                sections.append((head + (" (%d/%d)" % (k + 1, len(parts)) if len(parts) > 1 else ""), part))
        for line in text.split("\n"):
            m = re.match(r"^(#{1,6})\s+(.*?)\s*#*\s*$", line)
            if m:
                close()
                level = len(m.group(1))
                path = path[:level - 1] + [m.group(2)]
                body = [line]
            else:
                body.append(line)
        close()
        _cache[key] = sections
    return _cache[key]
