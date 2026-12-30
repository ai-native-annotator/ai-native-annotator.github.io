"""The Python half of index.html: what the page calls.

/sp/skills/<lang> is a procedure, /sp/skills/tools the tools every skill may use, /sp/engine the
registry parser and the UMR input and output handlers (data/skillparse/README.md). The modules
beside this file are the page's Python:

    sp_bridge.py        this file: the one entry point `call`, the methods it answers, Session
    registry_engine.py  the open document's engine, put together from
                        runner · worktree · output · kept · tools · panel · relations · changes · flags
    documents.py        the documents under /sp/docs
    prompts.py          what a model is given
    umr_load.py         a .umr (a file, a generated sentence, a changed graph) taken apart into steps
    iaa.py              several people's annotation of one document compared (AnCast++)
    common.py           paths, names and step ids they all share

The page calls `call(method, json_args)` and gets JSON back. METHODS is every method it may call:
a Session method by that name, else the open document's engine's.
"""
import json
import re
import os
import sys
import traceback

import documents
from common import FS, SKILLS, StepError, jsonable
from registry_engine import RegistryEngine

# one procedure per language (sent_type kind: jev, the other model skills kind: agent); see the
# header of each registry.yaml. The page has this list from here (boot): a procedure added here
# is offered in the toolbar, with its label
SKILLSETS = {
    "web-zh": {"path": SKILLS + "/zh/registry.yaml", "lang": "zh",
               "label": "中文 · sent_type: Jev, 其余: 所选模型 (R42 + V12)"},
    "web-en": {"path": SKILLS + "/en/registry.yaml", "lang": "en",
               "label": "English · sent_type: Jev, rest: the chosen model (umr-tree + V12)"},
    "web-uz": {"path": SKILLS + "/uz/registry.yaml", "lang": "uz",
               "label": "O'zbekcha · sent_type: Jev, rest: the chosen model (from English; no PropBank, no gold)"},
}

# Methods that only read the open document's steps. Between two of them nothing has changed, so
# the assembled document is kept from one to the next (output.py); any other method may change a
# step, and the kept one is thrown away before it runs. A method belongs here only if it changes
# nothing a graph is made from: when in doubt, leave it out (it is then merely slower).
READS = frozenset((
    "boot", "docs", "guess_lang", "read_file", "iaa_open", "iaa_overview", "iaa_keys", "iaa_pending", "iaa_questions",
    "describe", "items", "episode", "node", "next_step",
    "graph", "render", "export", "training", "snapshot",
    "sentence_flags", "flag_counts", "sentence_tools", "tool_result", "tool_specs", "doc_nodes", "preview_changes",
))
# Every method the page may call (js: py(method, args)); test/python-contract.test.mjs holds the
# page to this list, and this list to what the page uses.
METHODS = READS | frozenset((
    "import_doc", "delete_doc", "open", "iaa_take", "write_file",
    "start", "step", "answer", "tool", "call_tool", "complete", "fail", "confirm", "reset", "set_output", "set_window", "restore",
    "panel_start", "panel_tool", "panel_complete", "distribute_generated", "apply_changes",
    "add_doc_relation", "change_doc_relation",
))


class Session:
    """What the page calls that is not the open document's steps: the documents, the skill files,
    several people's annotation compared. One engine at a time."""

    def __init__(self):
        self.engine = None
        self.open_doc = None

    def boot(self):
        return {"python": sys.version.split()[0],
                "skillsets": [{"id": k, "lang": s["lang"], "label": s["label"]} for k, s in SKILLSETS.items()]}

    def docs(self):
        return documents.list_docs()

    def guess_lang(self, text):
        return documents.guess_lang(text)

    def import_doc(self, name, text, fmt="txt-lines", lang=None):
        return documents.import_doc(name, text, fmt, lang)

    def delete_doc(self, name):
        """A document removed from the page's Python; the open one is closed first."""
        if self.engine is not None and self.open_doc == name:
            self.engine = None
            self.open_doc = None
        return {"deleted": documents.delete_doc(name), "docs": documents.list_docs()}

    def open(self, skillset, doc):
        """Open a document with a procedure. A document imported as "umr-load" comes with the
        annotation it had (<doc>.annotation), which is loaded into the steps (umr_load)."""
        s = SKILLSETS[skillset]
        txt, lang = documents.text_for_engine(doc)
        self.engine = RegistryEngine(skillset, s["path"], txt, lang)
        self.open_doc = doc
        annotation = documents.annotation_path(doc)
        desc = self.engine.describe()
        if os.path.exists(annotation):
            import umr_load
            with open(annotation, encoding="utf-8") as fh:
                desc["loaded"] = self.engine.loaded = umr_load.load(self.engine, fh.read())
        return desc

    # -- several people's annotation of one document, compared and merged (moderate mode; iaa.py)

    def iaa_open(self, annotations):
        """[{name, text}], each a .umr file's text: compared; the summary for the page."""
        import iaa
        try:
            iaa.CURRENT = iaa.Comparison(annotations)
        except ValueError as e:
            raise StepError(str(e))
        return iaa.CURRENT.summary()

    def _iaa(self):
        import iaa
        if iaa.CURRENT is None:
            raise StepError("no annotations are being compared")
        return iaa.CURRENT

    def _moderated(self):
        """moderated(j): sentence j of the open document as it is now, to compare an annotator's
        with: (iaa.Sentence, {variable: the words it is at}). The sentence's own alignment is what
        somebody gave its nodes; words only found for a node are in the second."""
        import iaa
        seen = {}

        def moderated(j):
            if j not in seen:
                g = self.engine.graph(int(j), auto_align=False)
                given, at = {}, {}
                for n in g["nodes"]:
                    lo, hi = (int(x) for x in str(n["align"]).split("-"))
                    if lo:
                        at[n["var"]] = (lo, hi)
                        if not n.get("settled"):
                            given[n["var"]] = [lo, hi]
                seen[j] = (iaa.Sentence({"words": g["tokens"], "graph": g["penman"] if g["nodes"] else "",
                                         "align": given, "doc": g["document"] or ""}), at)
            return seen[j]
        return moderated

    def iaa_overview(self, i, closed=None, seed=None):
        """Sentence i of the open document read as the version being made, with how every
        annotator stands to it. closed: the keys of the differences already decided; seed: the
        annotator whose reading the version has where nothing was decided yet (a difference only
        the seed has is a place decided otherwise).

          names        the annotators
          items        every difference an annotator has from it, each once: bridge/iaa.py `changes` items with
                       `place` (differences at one place are readings of the same thing),
                       `who` (the annotators that have this other value there) and `same` (the
                       annotators that have what the version has there)
          text         {annotator: their own annotation of the sentence, {graph, document}}
          lines, doc_lines   the sentence's graph and document-level annotation as marked lines
                       (preview_changes), with all those differences tried on it at once: a part
                       marked "del" is in the version and not in every annotator's, a part marked
                       "add" or "chg" is what an annotator has and it has not; the rest all of
                       them share. A marked part of the graph has "i": which of `items` it is of. A marked part of a place not decided yet has "o": True. None
                       when nothing differs
        """
        import iaa
        cmp_, moderated = self._iaa(), self._moderated()
        i = int(i)
        closed = set(closed or ())
        try:
            per = {name: cmp_.against(i, name, moderated) for name in cmp_.names}
        except ValueError as e:
            raise StepError(str(e))
        items, by_key, ops, seen, taken, differ = [], {}, {}, set(), {}, {}
        for k, name in enumerate(cmp_.names):
            # a node only this annotator has is named "new-<their variable>" in their changes; when
            # another annotator's new node has the name and is not the same node, this one's is renamed
            mine = {c["var"]: json.dumps(c, sort_keys=True) for it in per[name]["items"] for c in it["changes"] if c.get("op") == "add_node"}
            clash = sorted((v for v, sig in mine.items() if taken.get(v, sig) != sig), key=len, reverse=True)
            for v, sig in mine.items():
                taken.setdefault(v, sig)
            for it in per[name]["items"]:
                differ.setdefault(iaa.place_of(it), set()).add(name)
                if it["key"] in by_key:
                    by_key[it["key"]]["who"].append(name)
                else:
                    by_key[it["key"]] = dict(it, who=[name])
                    items.append(by_key[it["key"]])
                for c in it["changes"]:
                    text = json.dumps(c, sort_keys=True, ensure_ascii=False)
                    for v in clash:
                        text = text.replace('"%s"' % v, '"%s"' % v.replace("new-", "new%d-" % k, 1))
                    if text not in seen:
                        seen.add(text)
                        ops.setdefault(it["key"], []).append(json.loads(text))
        for it in items:
            it["place"] = iaa.place_of(it)
            it["same"] = [n for n in cmp_.names if n not in differ[it["place"]]]

        def preview(keys):
            todo = [c for key in keys for c in ops.get(key, [])]
            if not todo:
                return None
            try:
                return self.engine.preview_changes(i, todo, "global_change")
            except Exception:           # the differences cannot be drawn together: the list still says them
                return None

        pv = preview([it["key"] for it in items])
        if pv:
            # which marked lines are of places already decided: the ones the decided differences mark by themselves
            decided = [it["key"] for it in items if it["key"] in closed or it["who"] == [seed]]
            flat = lambda ln: re.sub(r"^:(temporal|modal|coref) \(", "", "".join(x["t"] for x in ln).strip()).rstrip(")")  # noqa: E731
            marked = lambda p: [ln for part in ("lines", "doc_lines") for ln in (p.get(part) or []) if any(x.get("m") for x in ln)]  # noqa: E731
            settled = None
            if len(decided) < len(items):
                dv = preview(decided)
                settled = {flat(ln) for ln in marked(dv)} if dv else set()
            # the graph is drawn with the differences of the graph only: a modal strength that
            # differs is of the document level (it is written from the event's :modstr, which
            # would otherwise show in the graph as if somebody had written it there)
            graph_keys = [it["key"] for it in items if not it["kind"].startswith("document")]
            if len(graph_keys) < len(items):
                gv = preview(graph_keys)
                pv["lines"] = gv.get("lines") if gv else None
            for ln in marked(pv):
                if settled is not None and flat(ln) not in settled:
                    for x in ln:
                        if x.get("m"):
                            x["o"] = True
            # whose a marked part of the graph is: each difference tried by itself marks its own parts,
            # and a part of the whole picture is the difference's that marks the same ("i": the
            # differences' places in `items`)
            text = lambda ln: "".join(x["t"] for x in ln)  # noqa: E731
            solo = {}
            for n, it in enumerate(items):
                sv = None if it["kind"].startswith("document") else preview([it["key"]])
                rows = [ln for ln in (sv or {}).get("lines") or [] if any(x.get("m") for x in ln)]
                if rows:
                    solo[n] = ({text(ln) for ln in rows}, {(x["m"], x["t"].strip()) for ln in rows for x in ln if x.get("m")})
            for ln in pv.get("lines") or []:
                whole = text(ln)
                words = set(re.split(r"[^\w-]+", whole))
                exact = [n for n, (rows, _) in solo.items() if whole in rows]
                for x in ln:
                    if not x.get("m"):
                        continue
                    cand = exact if len(exact) == 1 else [n for n, (_, segs) in solo.items() if (x["m"], x["t"].strip()) in segs]
                    if len(cand) > 1:
                        cand = [n for n in cand if n in exact] or [n for n in cand if any(str(v) in words for v in items[n]["at"])] or cand
                    if cand:
                        x["i"] = cand
        return {"names": list(cmp_.names), "items": items, "text": {name: per[name]["text"] for name in cmp_.names},
                "lines": pv and pv.get("lines"), "doc_lines": pv and pv.get("doc_lines")}

    def iaa_keys(self, i, base):
        """The key of every difference sentence i has from the other annotators (all but `base`),
        each once: by them the page tells a difference the moderator's own change made from one
        that was there before."""
        cmp_, moderated = self._iaa(), self._moderated()
        keys = []
        for other in cmp_.names:
            if other != base:
                keys += [it["key"] for it in cmp_.against(int(i), other, moderated)["items"] if it["key"] not in keys]
        return keys

    def iaa_questions(self, i, stage, base, closed=None):
        """What a model adjudicating sentence i is asked at one stage (iaa.Comparison.questions)."""
        try:
            return self._iaa().questions(int(i), str(stage), str(base), self._moderated(), closed or ())
        except (ValueError, KeyError) as e:
            raise StepError(str(e))

    def iaa_pending(self, bases, closed=None):
        """How many differences are left to decide in each sentence. bases: {sentence index: the
        annotator the sentence was taken from} for the sentences to look at (the others count 0);
        closed: {sentence index: [the keys of the differences decided without a change]}. A
        difference two other annotators share counts once."""
        cmp_, moderated = self._iaa(), self._moderated()
        closed = {int(k): set(v) for k, v in (closed or {}).items()}
        out = [0] * cmp_.n
        for k, base in (bases or {}).items():
            i = int(k)
            keys = set()
            for other in cmp_.names:
                if other != base:
                    keys.update(it["key"] for it in cmp_.against(i, other, moderated)["items"])
            out[i] = len(keys - closed.get(i, set()))
        return out

    def iaa_take(self, i, name, chosen, keep=()):
        """Sentence i of the open document becomes `name`'s annotation of it. chosen: {sentence
        index: the annotator each other sentence was taken from}, by which the relations with other
        sentences are renamed; a later sentence that has a relation with this one is put in again
        the same way, unless its index is in `keep` (the moderator changed it by hand). Returns
        {"made", "errors", "dropped": relations left out, "again": the later sentences put in again}."""
        cmp_, i = self._iaa(), int(i)
        chosen = {int(k): v for k, v in (chosen or {}).items() if v}
        chosen[i] = name
        keep = {int(k) for k in keep or ()}
        again = [k for k in sorted(chosen) if k > i and k not in keep and cmp_.mentions(k, chosen[k], i)]
        made, errors, dropped = [], [], []
        for k in [i] + again:
            block = cmp_.block(k, chosen[k], chosen)
            dropped += ["#%d %s" % (k + 1, x) for x in block.pop("dropped")]
            res = self.engine.distribute_generated([block], model="annotator: %s" % chosen[k], any_order=True)
            made += res["made"]
            errors += res["errors"]
        return {"made": made, "errors": errors, "dropped": dropped, "again": again}

    # -- the skill files (a person edits them in the page)

    def read_file(self, path):
        full = os.path.normpath(os.path.join(FS, path))
        if not full.startswith(FS + "/"):
            raise StepError("outside the skill files")
        with open(full, encoding="utf-8") as f:
            return f.read()

    def write_file(self, path, content):
        full = os.path.normpath(os.path.join(FS, path))
        if not full.startswith(FS + "/"):
            raise StepError("outside the skill files")
        os.makedirs(os.path.dirname(full), exist_ok=True)
        with open(full, "w", encoding="utf-8") as f:
            f.write(content)
        problem = None
        if full.endswith(".py"):
            try:
                compile(content, full, "exec")
            except SyntaxError as e:
                problem = "SyntaxError: %s (line %s)" % (e.msg, e.lineno)
        if self.engine:
            try:
                self.engine.reload()
            except Exception as e:
                problem = problem or "%s: %s" % (type(e).__name__, e)
        return {"ok": problem is None, "problem": problem}

    # -- one method, by its name

    def method(self, name):
        """The method the page asked for: the Session's own, else the open document's engine's."""
        if name not in METHODS:
            raise StepError("the page's Python has no method %r" % name)
        own = getattr(type(self), name, None)
        if own is not None:
            return getattr(self, name)
        if self.engine is None:
            raise StepError("no document is open")
        return getattr(self.engine, name)


SESSION = Session()


def call(method, args_json):
    """The page's single entry point: JSON in, JSON out, errors as {"error": ...}."""
    engine = SESSION.engine
    if engine is not None:
        engine.reading = method in READS
        if not engine.reading:
            engine.assembled.clear()
    try:
        args = json.loads(args_json or "{}")
        res = SESSION.method(method)(**args)
        return json.dumps({"ok": jsonable(res)}, ensure_ascii=False)
    except Exception as e:
        return json.dumps({"error": "%s: %s" % (type(e).__name__, e),
                           "trace": traceback.format_exc()[-4000:]}, ensure_ascii=False)
    finally:
        if engine is not None:
            engine.reading = False
