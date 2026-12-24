"""The documents under /sp/docs: a text or a .umr file made into one, and what language it is in.

A document is a header-only .umr (each sentence's `# :: sntN` and Words: line, nothing
annotated). One imported with its annotation keeps the file beside it (<name>.annotation), which
is loaded into the steps when it opens (umr_load).
"""
import os
import re

from common import DOCS, RULE80, StepError

# languages a document can say it is in (a `# :: lang <code>` line at the top of its .umr); one
# without the line is zh when it has Chinese characters, else en
LANGS = ("zh", "en", "uz")
# Uzbek words keep their apostrophes (o', g', ʻ) and hyphens (2023-yil); punctuation is a token
UZ_TOKEN = re.compile(r"[\w'ʻʼ‘’`-]+|[^\w\s]")


# words Uzbek and English texts are full of, by which a text in Latin letters is told to be one or the other
UZ_WORDS = frozenset("va bilan uchun bu ham emas edi ekan lekin yoki bir juda kerak shu u ular men sen biz siz uning ularning "
                     "esa deb har hamda yil yili kabi boshqa bor yoq qilish qildi qilgan boldi bolgan bolib ozbekiston "
                     "kun katta yangi hech nima kim qanday chunki agar keyin oldin hozir bugun".split())
EN_WORDS = frozenset("the of and to in is was a an that it for on with as by at from this are were be has have had not "
                     "but or which his her their they he she we you i its will would can said".split())
UZ_MARK = re.compile(r"[og]['ʻʼ‘’`]", re.I)


def guess_lang(text):
    """The language a plain text is in, as well as can be told: {"lang": zh | uz | en, "sure"}.
    Chinese characters are zh; Uzbek is told by its Cyrillic letters (ў қ ғ ҳ), by oʻ and gʻ, and
    by its commonest words; anything else is en, and it is sure only when English words are there."""
    text = str(text or "")
    if "# :: snt" in text:                      # a .umr file: its Words: lines, and what it says it is
        said = re.search(r"^#\s*::\s*lang\s+(\w+)\s*$", text, re.M)
        if said and said.group(1) in LANGS:
            return {"lang": said.group(1), "sure": True}
        text = "\n".join(re.findall(r"^Words:(.*)$", text, re.M)) or text
    if re.search(r"[一-鿿]", text):
        return {"lang": "zh", "sure": True}
    if re.search(r"[ўқғҳЎҚҒҲ]", text):
        return {"lang": "uz", "sure": True}
    words = [w.lower() for w in re.findall(r"[^\W\d_]+(?:['ʻʼ‘’`][^\W\d_]+)*", text)]
    plain = [re.sub(r"['ʻʼ‘’`]", "", w) for w in words]
    uz = sum(1 for w in plain if w in UZ_WORDS) + sum(1 for w in words if UZ_MARK.search(w))
    en = sum(1 for w in plain if w in EN_WORDS)
    if uz > en and uz >= 2:
        return {"lang": "uz", "sure": uz >= 3 and uz > 2 * en}
    return {"lang": "en", "sure": en >= 3}


def _empty_block(n, words):
    """Sentence n of a header-only .umr: its words, and nothing annotated."""
    return "\n".join([RULE80, "# :: snt%d" % n, "Index: " + " ".join(str(k + 1) for k in range(len(words))),
                      "Words: " + " ".join(words), "", "# sentence level graph:", "",
                      "# alignment:", "", "# document level annotation:", ""])


def umr_from_text(text, lang=None):
    """A plain text (one sentence per line) as a header-only .umr. The Words: lines hold the
    input handler's own tokens (Chinese one character each, a run of Latin letters or digits
    one token; English on whitespace): it reads them back to the same sentence and tokens."""
    import umrinputhandler as U
    lines = [U.clean(l) for l in text.splitlines()]
    lines = [l for l in lines if l]
    lang = lang or guess_lang(text)["lang"]
    blocks = []
    for n, line in enumerate(lines, 1):
        words = UZ_TOKEN.findall(line) if lang == "uz" else U.tokenize(line, lang)
        blocks.append(_empty_block(n, words))
    head = "# :: lang %s\n" % lang if lang not in ("zh", "en") else ""
    return head + "\n\n".join(blocks) + "\n", lang


def doc_lang(umr_text):
    """The language a document says it is in (`# :: lang uz`), else zh when the sentences (Words:
    lines, else the whole text) have Chinese characters, else en."""
    said = re.search(r"^#\s*::\s*lang\s+(\w+)\s*$", umr_text, re.M)
    if said and said.group(1) in LANGS:
        return said.group(1)
    words = "".join(re.findall(r"^Words:(.*)$", umr_text, re.M)) or umr_text
    return "zh" if re.search(r"[一-鿿]", words) else "en"


def strip_umr(text):
    """A .umr file's sentences, with every annotation dropped: one header-only block per
    `# :: sntN` (its Words: line kept as it is, so the words stay cut as in the file; a block
    without one takes the text after `# :: sntN`, split on whitespace)."""
    blocks = []
    for chunk in re.split(r"^#{20,}\s*$", text.replace("\r", ""), flags=re.M):
        m = re.search(r"^#\s*::\s*snt(\d+)[ \t]*(.*)$", chunk, re.M)
        if not m:
            continue
        w = re.search(r"^Words:[ \t]*(.*)$", chunk, re.M)
        words = (w.group(1) if w else m.group(2)).split()
        if not words:
            continue
        n = len(blocks) + 1
        blocks.append(_empty_block(n, words))
    return "\n\n".join(blocks) + "\n" if blocks else ""


def list_docs():
    """Every document there is: [{id, sentences, lang}]. The site ships none: a document is one
    somebody imported."""
    os.makedirs(DOCS, exist_ok=True)
    out = []
    for f in sorted(os.listdir(DOCS)):
        if f.endswith(".umr"):
            with open(os.path.join(DOCS, f), encoding="utf-8") as fh:
                text = fh.read()
            out.append({"id": f[:-4], "sentences": len(re.findall(r"#\s*::\s*snt\d+", text)),
                        "lang": doc_lang(text)})
    return out


def import_doc(name, text, fmt="txt-lines", lang=None):
    """A document from a file, as a header-only .umr under /sp/docs.

    fmt "txt-lines": one sentence per line (as every file under olddata/ is written);
        "txt-split": running text, cut into sentences by the input handler's split_sentences;
        "umr":       a .umr file to annotate again: only its sentences are kept (each block's
                     Words: line, else the text after `# :: sntN`); its annotation is dropped.
        "umr-load":  a .umr file with its annotation: the sentences as for "umr", and the
                     file kept as <name>.annotation, which opening it loads into the steps.
    """
    import umrinputhandler as U
    os.makedirs(DOCS, exist_ok=True)
    name = re.sub(r"[^\w.-]+", "_", name or "imported")[:60] or "imported"
    annotation = annotation_path(name)
    for old in (annotation, os.path.join(DOCS, name + ".txt")):
        if os.path.exists(old):
            os.remove(old)
    if fmt in ("umr", "umr-load"):
        out = strip_umr(text)
        if not out:
            raise StepError("no sentences found: a .umr file has `# :: snt1` lines (and Words: lines)")
        said = lang if lang in LANGS else doc_lang(text)
        if said not in ("zh", "en"):
            out = "# :: lang %s\n" % said + out
    else:
        if fmt == "txt-split":
            lang = lang or guess_lang(text)["lang"]
            sents = []
            for line in text.splitlines():
                line = U.clean(line)
                if line:
                    sents += U.split_sentences(line, lang)
            text = "\n".join(sents)
        out, lang = umr_from_text(text, lang)
    if not re.search(r"#\s*::\s*snt\d+", out):
        raise StepError("the document has no sentences")
    with open(os.path.join(DOCS, name + ".umr"), "w", encoding="utf-8") as f:
        f.write(out)
    if fmt == "umr-load":
        with open(annotation, "w", encoding="utf-8") as f:
            f.write(text)
    return {"id": name, "sentences": len(re.findall(r"#\s*::\s*snt\d+", out)), "lang": doc_lang(out)}


def delete_doc(name):
    """A document removed: its sentences, the text made for the engine, and the annotation it was
    imported with. Returns whether there was one."""
    name = str(name)
    if not name or name != os.path.basename(name):
        raise StepError("not a document: %r" % name)
    found = False
    for ext in (".umr", ".txt", ".annotation"):
        path = os.path.join(DOCS, name + ext)
        if os.path.exists(path):
            os.remove(path)
            found = found or ext == ".umr"
    return found


def annotation_path(doc):
    """Where the annotation a document was imported with is kept (import_doc "umr-load")."""
    return os.path.join(DOCS, doc + ".annotation")


def text_for_engine(doc):
    """The file the input handler reads a document from, and the document's language.

    The input handler reads the .umr's Words: lines when there is no .txt, joined without spaces
    (between letters or digits only), which is the Chinese text; any other document gets a .txt
    of its words joined by spaces, so its tokens are the words."""
    with open(os.path.join(DOCS, doc + ".umr"), encoding="utf-8") as fh:
        umr = fh.read()
    lang = doc_lang(umr)
    txt = os.path.join(DOCS, doc + ".txt")
    if lang != "zh" and not os.path.exists(txt):
        with open(txt, "w", encoding="utf-8") as fh:
            fh.write("".join(" ".join(re.search(r"^Words:[ \t]*(.*)$", b, re.M).group(1).split()) + "\n"
                             for b in umr.split(RULE80) if re.search(r"^Words:", b, re.M)))
    return txt, lang
