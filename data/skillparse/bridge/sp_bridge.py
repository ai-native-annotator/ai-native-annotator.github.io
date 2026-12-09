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
    "boot", "docs", "read_file", "iaa_open", "iaa_points", "iaa_overview",
    "describe", "items", "episode", "node", "next_step",
    "graph", "render", "export", "training", "snapshot",
    "sentence_flags", "flag_counts", "sentence_tools", "tool_result", "tool_specs", "doc_nodes", "preview_changes",
))
# Every method the page may call (js: py(method, args)); test/python-contract.test.mjs holds the
# page to this list, and this list to what the page uses.
METHODS = READS | frozenset((
    "import_doc", "open", "iaa_take", "write_file",
    "start", "step", "answer", "tool", "call_tool", "complete", "fail", "confirm", "reset", "set_output", "set_window", "restore",
    "panel_start", "panel_tool", "panel_complete", "distribute_generated", "apply_changes",
    "add_doc_relation", "change_doc_relation",
))


class Session:
    """What the page calls that is not the open document's steps: the documents, the skill files,
    several people's annotation compared. One engine at a time."""

    def __init__(self):
        self.engine = None

    def boot(self):
        return {"python": sys.version.split()[0],
                "skillsets": [{"id": k, "lang": s["lang"], "label": s["label"]} for k, s in SKILLSETS.items()]}

    def docs(self):
        return documents.list_docs()

    def import_doc(self, name, text, fmt="txt-lines", lang=None):
        return documents.import_doc(name, text, fmt, lang)

    def open(self, skillset, doc):
        """Open a document with a procedure. A document imported as "umr-load" comes with the
        annotation it had (<doc>.annotation), which is loaded into the steps (umr_load)."""
        s = SKILLSETS[skillset]
        txt, lang = documents.text_for_engine(doc)
        self.engine = RegistryEngine(skillset, s["path"], txt, lang)
        annotation = documents.annotation_path(doc)
        desc = self.engine.describe()
        if os.path.exists(annotation):
            import umr_load
            with open(annotation, encoding="utf-8") as fh:
                desc["loaded"] = self.engine.loaded = umr_load.load(self.engine, fh.read())
        return desc

    # -- several people's annotation of one document, compared and adjudicated (Adjudicate mode; iaa.py)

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
        import iaa
        return iaa.moderated_of(self.engine)

    def iaa_points(self, i):
        """Every place of sentence i where the annotators do not all have what the open document
        (the draft being adjudicated) has now, with what each has there and the changes that take
        an annotator's reading, and every annotator's own text of the sentence: {"points", "texts"}
        (iaa.Comparison.points)."""
        try:
            return self._iaa().points(int(i), self._moderated())
        except ValueError as e:
            raise StepError(str(e))

    def iaa_overview(self):
        """The points of every sentence, for the list of sentences and the final document: [[point]],
        each point as iaa_points gives it, without the changes."""
        cmp_, moderated = self._iaa(), self._moderated()
        keep = ("id", "kind", "where", "current", "readings", "marks")
        out = []
        for i in range(cmp_.n):
            try:
                out.append([dict({k: p[k] for k in keep}, marks={"": p["marks"][""]},
                                 blocked=not any(p["take"].values())) for p in cmp_.points(i, moderated)["points"]])
            except Exception as e:        # one sentence that cannot be compared does not hide the others
                out.append([{"id": "unreadable|draft", "kind": "unreadable", "where": "", "current": {"key": "error", "text": str(e)},
                             "readings": {name: None for name in cmp_.names}, "marks": {"": []}, "blocked": True}])
        return out

    def iaa_take(self, i, name, chosen, keep=()):
        """Sentence i of the open document becomes `name`'s annotation of it. chosen: {sentence
        index: the annotator each other sentence was taken from}, by which the relations with other
        sentences are renamed; a later sentence that has a relation with this one is put in again
        the same way, unless its index is in `keep` (something was decided in it). Returns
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
