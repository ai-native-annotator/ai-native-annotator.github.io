"""What the steps add up to: each sentence's graph, alignment and document-level relations
(engine/umroutputhandler.py assembles them), as the .umr file, as one sentence's graph for the
drawing, and as text a model or a person reads.

Assembling reads every sentence of the document, and the page asks for one sentence at a time
(a graph, its flags, the nodes a relation may name). While the page only reads, the assembled
document is therefore kept (Runner.assembled, filled by Output._assembled); sp_bridge.call
throws it away around every call that may change a step.
"""
import json
import re

from common import SENTENCE_WAVE, TYPER, node_key


class Output:

    def _steps(self, w, i):
        """Episode i of wave w: its steps in order, or [] when it has none."""
        ep = self.eps.get(w, {}).get(i)
        return sorted(ep["nodes"].values(), key=lambda n: node_key(n["id"])) if ep else []

    def _assembled(self, auto_align=False):
        """Every sentence's graph, alignment, document-level relations and provenance
        (umroutputhandler.assemble), from the steps as they are: the sentence wave's steps, and the
        relations of the document wave's steps (modal, temporal, coref) that are done. auto_align:
        a variable left at 0-0 whose concept is written in the sentence gets those words."""
        from umroutputhandler import assemble
        if self.reading and auto_align in self.assembled:
            return self.assembled[auto_align]
        n = range(len(self.doc.sents))
        # each relation says where it is kept (its step, its place there), so that it can be changed
        relations = [[dict(r, origin=[d["id"], k]) if isinstance(r, dict) else r
                      for d in self._steps("document", i) if d["status"] == "ok"
                      for k, r in enumerate((d.get("output") or {}).get("relations") or [])] for i in n]
        parts = assemble(self.doc, [self._steps(SENTENCE_WAVE, i) for i in n], relations, auto_align)
        if self.reading:
            self.assembled[auto_align] = parts
        return parts

    def render(self, auto_align=True):
        """The .umr file: its text, each sentence's block, the alignments filled in, and which step
        wrote each variable."""
        from umroutputhandler import umr_blocks
        parts = self._assembled(auto_align)
        blocks = umr_blocks(self.doc, parts)
        return {"text": "\n".join(blocks), "added": [a for p in parts for a in p["added"]],
                "provenance": {str(p["index"]): p["provenance"] for p in parts},
                "sentences": [{"index": p["index"], "text": b.rstrip() + "\n"} for p, b in zip(parts, blocks)]}

    def graph(self, i, auto_align=True):
        """Sentence i's assembled graph as nodes and edges, for drawing: every variable with its
        concept, alignment (and the words there) and the step that made it; the edges between
        variables; the attributes (constants); and the sentence's document-level relations."""
        import penman
        from umroutputhandler import EMPTY, umr_blocks
        parts = self._assembled(auto_align)
        sent, part = self.doc.sents[int(i)], parts[int(i)]
        align, prov = dict(part["align"]), part["provenance"]
        added = {var for _, var, _ in part["added"]}
        tokens = sent.tokenized_text
        res = {"index": sent.index, "tokens": tokens, "text": umr_blocks(self.doc, parts)[int(i)].rstrip() + "\n",
               "penman": part["graph"], "document": part["document"], "top": None, "nodes": [], "edges": [], "attrs": [],
               # the document-level relations, each end also as a person reads it (its words)
               "doc": [dict(r, a_text=self._phrase(parts, r["a"]), b_text=self._phrase(parts, r["b"]))
                       for r in part["relations"]], "error": None}
        if part["graph"] == EMPTY % sent.index:
            return res
        try:
            g = penman.decode(part["graph"])
        except Exception as e:
            res["error"] = "%s: %s" % (type(e).__name__, e)
            return res
        res["top"] = g.top
        for v, _, concept in g.instances():
            a = align.get(v, "0-0")
            lo, hi = (int(x) for x in a.split("-"))
            p = prov.get(v) or {}
            res["nodes"].append({"var": v, "concept": concept, "align": a, "auto": v in added,
                                 "words": " ".join(tokens[lo - 1:hi]) if lo > 0 else "",
                                 "node": p.get("node"), "skill": p.get("skill"), "local": p.get("var"),
                                 "unfilled": bool(p.get("unfilled"))})
        res["edges"] = [{"src": a, "role": r.lstrip(":"), "tgt": b} for a, r, b in g.edges()]
        res["attrs"] = [{"var": a, "role": r.lstrip(":"), "value": str(b)} for a, r, b in g.attributes()]
        return res

    def _phrase(self, parts, var):
        """A variable as a person reads it: the words it is aligned to, else its concept; a constant
        (author, document-creation-time) as it is."""
        m = re.match(r"s(\d+)[A-Za-z]", str(var))
        k = int(m.group(1)) - 1 if m else -1
        if not 0 <= k < len(parts):
            return str(var)
        lo, hi = (int(x) for x in dict(parts[k]["align"]).get(var, "0-0").split("-"))
        if lo:
            return ("" if self.doc.lang == "zh" else " ").join(self.doc.sents[k].tokenized_text[lo - 1:hi])
        return parts[k]["concepts"].get(var, str(var))

    def _words(self, n):
        """A graph node's words as they are written (Chinese without spaces between its characters)."""
        return str(n.get("words") or "").replace(" ", "") if self.doc.lang == "zh" else str(n.get("words") or "")

    def _umr_names(self, g):
        """(step id, its variable) -> the graph's UMR variable."""
        return {(n.get("node"), n.get("local")): n["var"] for n in g["nodes"] if n.get("node")}

    def tree_markdown(self, i, g=None):
        """The sentence wave's tree of steps (built so far, or whole), one line per step: id, skill,
        status, its piece of the sentence, and what it wrote, with the graph's UMR variables."""
        i = int(i)
        ep = self.eps.get(SENTENCE_WAVE, {}).get(i)
        if not ep or not ep["nodes"]:
            return "(not started: the sentence has no steps yet)"
        g = g or self.graph(i, auto_align=False)
        umr = self._umr_names(g)
        steps = sorted(ep["nodes"].values(), key=lambda n: node_key(n["id"]))
        status = {"ok": "done", "pending": "not run", "running": "running", "error": "error"}
        lines = []
        for n in steps:
            nid, o = n["id"], (n.get("output") if n["status"] == "ok" else None) or {}
            u = lambda v: umr.get((nid, v), v)  # noqa: E731
            inp = n.get("input") or {}
            head = "%s- %s `%s` (%s)" % ("  " * n["depth"], nid, n["skill"], status.get(n["status"], n["status"]))
            if inp.get("text") is not None:
                head += ' "%s" %s' % (str(inp.get("text")).replace("\n", " "), json.dumps(inp.get("span")))
            parts = []
            if n["status"] == "error":
                parts.append("error: %s" % str(n.get("error") or "")[:200])
            if n["skill"] == TYPER and o:
                parts.append("type: %s" % o.get("type"))
            if o.get("relation") not in (None, "none") and n["skill"] == "discourse":
                parts.append("relation: %s (node %s)" % (o["relation"], u(o.get("var") or "")) if o.get("var")
                             else "relation: %s" % o["relation"])
            frag = o.get("graph") if isinstance(o.get("graph"), dict) else {}
            if frag.get("nodes"):
                parts.append("nodes: " + ", ".join("%s / %s%s" % (u(x.get("var")), x.get("concept"),
                                                                 " %s" % json.dumps(x["span"]) if x.get("span") and x["span"] != [0, 0] else "")
                                                   for x in frag["nodes"] if isinstance(x, dict)))
            edges = [e for e in frag.get("edges") or [] if isinstance(e, (list, tuple)) and len(e) == 3]
            if edges:
                parts.append("edges: " + ", ".join("%s :%s %s" % (u(a), str(r).lstrip(":"), u(b)) for a, r, b in edges))
            attrs = [a for a in frag.get("attrs") or [] if isinstance(a, (list, tuple)) and len(a) == 3]
            if attrs:
                parts.append("attributes: " + ", ".join("%s :%s %s" % (u(a), str(r).lstrip(":"), v) for a, r, v in attrs))
            if o.get("polarity") == "negative":
                parts.append("polarity negative")
            kids = {c["edge"]: c["id"] for c in steps if c.get("parent") == nid}
            holes = [x for x in o.get("open") or [] if isinstance(x, dict)]
            if holes:
                parts.append("placeholders: " + ", ".join('%s "%s" %s → %s' % (x.get("var"), x.get("text"), json.dumps(x.get("span")),
                                                                             kids.get(x.get("var"), "no step"))
                                                         for x in holes))
            outs = [x for x in o.get("outside") or [] if isinstance(x, dict)]
            if outs:
                parts.append("outside: " + ", ".join("%s → %s (%s)" % (x.get("role") or x.get("var") or "", x.get("node") or json.dumps(x.get("span")),
                                                                       x.get("text", "")) for x in outs))
            lines.append(head + ("".join("\n%s  %s" % ("  " * n["depth"], p) for p in parts)))
        return "\n".join(lines)

    @staticmethod
    def variables_markdown(g):
        """The current graph's variables against the steps (nodes of the tree) that wrote them."""
        if not g["nodes"]:
            return "(the graph is empty)"
        rows = ["| UMR variable | concept | step | skill | its variable in the step | words |", "|---|---|---|---|---|---|"]
        for n in g["nodes"]:
            step = n.get("node") or ""
            if n.get("unfilled"):
                step = "%s (a placeholder of it; its step is not done)" % step
            rows.append("| %s | %s | %s | %s | %s | %s |" % (n["var"], n["concept"], step, n.get("skill") or "",
                                                             n.get("local") or "", n.get("words") or ""))
        return "\n".join(rows)
