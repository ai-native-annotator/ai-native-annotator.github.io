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
import types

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
        # a sentence whose alignment was settled (settle_alignment) has what it has: no guessing
        fill = [bool(auto_align) and not ((self.eps.get(SENTENCE_WAVE) or {}).get(i) or {}).get("aligned") for i in n]
        parts = assemble(self.doc, [self._steps(SENTENCE_WAVE, i) for i in n], relations, fill)
        if self.reading:
            self.assembled[auto_align] = parts
        return parts

    @staticmethod
    def _graph_node(step, local):
        """The node a step's fragment has under a variable of its own (the dict itself), or None."""
        o = step.get("output") if isinstance(step, dict) else None
        g = o.get("graph") if isinstance(o, dict) else None
        return next((x for x in (g or {}).get("nodes") or [] if isinstance(x, dict) and x.get("var") == local), None) \
            if isinstance(g, dict) else None

    def settle_alignment(self, i, only=None, keep=None):
        """Sentence i's alignment is settled, once: a node with no words of its own whose concept is
        written in the sentence takes those words (umroutputhandler._fill_alignments: of a repeated
        word, the place nearest to the words of the node's neighbours in the graph), and keeps them. They are written on the node, in the step that
        made it, as `found` beside its `span` (which goes on saying that nobody gave it words: two
        such nodes are still two nodes). So they no longer depend on the concept staying what it
        is; and from then on nothing of this sentence is guessed again: a node that has no words
        has none until a person or a model gives it some.

        Called when a sentence's graph arrives whole: loaded from a file, generated, or made again
        after changes (then `keep`: {variable: [first, last]}, the words found before, put back;
        and `only`: the variables the changes added, the only ones still looked for). Returns how
        many nodes took words."""
        from umroutputhandler import assemble, _align
        i = int(i)
        ep = (self.eps.get(SENTENCE_WAVE) or {}).get(i)
        if not ep:
            return 0
        steps = self._steps(SENTENCE_WAVE, i)
        # this sentence alone (its words are looked for in it, whatever the other sentences have)
        alone = types.SimpleNamespace(sents=[self.doc.sents[i]], lang=self.doc.lang, doc_id=self.doc.doc_id)

        def node_of(part, var):
            p = part["provenance"].get(var) or {}
            return None if p.get("unfilled") else self._graph_node(ep["nodes"].get(p.get("node") or ""), p.get("var"))

        if keep is not None:
            # every node of the sentence has the words found for it before, or none: a step kept as
            # it was through the changes still has its own, and a node that was told its words (or
            # that it has none) is not in `keep`
            part = assemble(alone, [steps], [[]], False)[0]
            for var in part["provenance"]:
                node = node_of(part, var)
                if node is None:
                    continue
                node.pop("found", None)
                if var in keep and _align(node.get("span")) == "0-0":
                    node["found"] = [int(keep[var][0]), int(keep[var][1])]
        part = assemble(alone, [steps], [[]], True)[0]
        settled = 0
        for _, var, a in part["added"]:
            node = node_of(part, var)
            if node is None or (only is not None and var not in only):
                continue
            node["found"] = [int(x) for x in a.split("-")]
            settled += 1
        ep["aligned"] = True
        return settled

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
        from umroutputhandler import EMPTY, _align, places_of, umr_blocks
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
        made = ((self.eps.get(SENTENCE_WAVE) or {}).get(int(i)) or {}).get("nodes") or {}
        for v, _, concept in g.instances():
            a = align.get(v, "0-0")
            lo, hi = (int(x) for x in a.split("-"))
            p = prov.get(v) or {}
            # auto: nobody chose these words: they were found from the concept, just now (added) or
            # when the sentence's alignment was settled (then they are kept on the step's node: settled)
            kept = self._graph_node(made.get(p.get("node") or ""), p.get("var")) if not p.get("unfilled") else None
            settled = bool(kept and kept.get("found")) and a != "0-0" and _align(kept.get("span")) == "0-0"
            auto = v in added or settled
            node = {"var": v, "concept": concept, "align": a, "auto": auto, "settled": settled,
                    "words": " ".join(tokens[lo - 1:hi]) if lo > 0 else "",
                    "node": p.get("node"), "skill": p.get("skill"), "local": p.get("var"),
                    "unfilled": bool(p.get("unfilled"))}
            if auto:
                # words nobody chose, of a word the sentence has more than once: the places it could
                # be, for a person to say which (the place it has now among them)
                places = sorted({tuple(s) for s in places_of(concept, tokens, self.doc.lang)} | self._written(tokens, lo, hi))
                if len(places) > 1:
                    node["places"] = [list(s) for s in places]
            res["nodes"].append(node)
        res["edges"] = [{"src": a, "role": r.lstrip(":"), "tgt": b} for a, r, b in g.edges()]
        res["attrs"] = [{"var": a, "role": r.lstrip(":"), "value": str(b)} for a, r, b in g.attributes()]
        return res

    @staticmethod
    def _written(tokens, lo, hi):
        """Every place the words tokens[lo..hi] (1-based) are written in the sentence, their own included."""
        if lo <= 0:
            return set()
        low = [t.lower() for t in tokens]
        words = low[lo - 1:hi]
        return {(a + 1, a + len(words)) for a in range(len(low) - len(words) + 1) if low[a:a + len(words)] == words}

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
