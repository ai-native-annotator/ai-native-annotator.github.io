"""What a wave reads: the document, and the trees the waves before it built (the registry's
`annotation` and `worktree`), with each wave's `for_each`, `context` and `input` worked out for
one item.

  Worktree.worktree()         every wave's trees, None where an item is not finished
  Worktree._tree / _table     one item's tree, and its nodes as the document step reads them
  Worktree._context(w, i)     the context and first input of item i of wave w
  Worktree.needs(w, i)        the items of earlier waves it still waits for
"""
import contextlib

from common import CONVERT, MODAL_ROLES, SENSE, event_attr, node_key, ref_id, step_of, unconfirmed


class Worktree:

    def worktree(self):
        wt = {}
        for w in self.order:
            n = len(self._items(w, quiet=True))
            wt[w] = [self._tree(w, i) for i in range(n)]
        return wt

    @contextlib.contextmanager
    def _as_they_are(self):
        """While something is put in place that does not wait for a person (a file or a generated
        sentence loaded, a document-level relation written by hand, kept work restored), an
        earlier sentence is read as far as it is: one of its steps not being finished must not
        stop the sentences after it from having their document-level annotation."""
        was, self.partial = self.partial, True
        try:
            yield
        finally:
            self.partial = was

    def _tree(self, w, i):
        """Episode i of wave w as the waves after it read it: None until every step of it is done
        and confirmed (a step waits for its person), unless trees are read as they are."""
        ep = self.eps[w].get(i)
        if self.partial:
            if not ep:
                sent = self.doc.sents[i] if i < len(self.doc.sents) else None
                return {"nodes": [], "generated": None, "table": {"sentence": sent.index, "text": sent.text, "nodes": []}} if sent else None
        elif not ep or ep["error"] or any(n["status"] in ("pending", "running") or unconfirmed(n) for n in ep["nodes"].values()):
            return None
        nodes = sorted(ep["nodes"].values(), key=lambda n: node_key(n["id"]))
        tree = {"nodes": [self._node_dict(n) for n in nodes], "table": self._table(i, nodes)}
        made = next((n.get("output") for n in nodes if n["skill"] == CONVERT and n["status"] == "ok"), None)
        if self.partial:
            tree["generated"] = None            # read as it is: wave 0 may not have written this sentence
        if isinstance(made, dict):
            sent = self.doc.sents[i]
            tree["generated"] = {"sentence": sent.index, "text": sent.text, "graph": made.get("graph", ""),
                                 "document": made.get("document", "")}
        return tree

    def _table(self, i, steps):
        """Sentence i's nodes as the document step reads them (registry: `pick: table`): its
        number and text, and a row per graph node with how a relation names it ("3:0.0", or
        "3:0.0/x" for another node of that step's fragment), the full span it covers (the step's
        own text for the step's first node), its concept, event or entity, and the step that
        built it ("stop" for a sent_type leaf). A name node is not a row: its words are in its entity's text."""
        sent = self.doc.sents[i]
        tokens = sent.tokenized_text
        joiner = " " if self.doc.lang != "zh" else ""
        rows = []
        by_id = {n["id"]: n for n in steps}
        for n in steps:
            out = n.get("output") if n["status"] == "ok" else None
            g = (out or {}).get("graph") if isinstance(out, dict) else None
            if not isinstance(g, dict) or not g.get("nodes"):
                continue
            names = {t for _, r, t in g.get("edges") or [] if str(r).lstrip(":") == "name"}
            negated = {v for v, r, x in g.get("attrs") or [] if str(r).lstrip(":") == "polarity" and str(x).strip('"') == "-"}
            for k, gn in enumerate(g["nodes"]):
                v = gn.get("var")
                if not v or v in names:
                    continue
                span = gn.get("span") or [0, 0]
                own = joiner.join(tokens[span[0] - 1:span[1]]) if span and span[0] >= 1 else ""
                text = str((n["input"] or {}).get("text") or "") if k == 0 else own
                concept = str(gn.get("concept", ""))
                if n["skill"] == "predicate" and k == 0:
                    kind = "event"
                    if event_attr(out, "aspect") not in (None, "none"):
                        kind += " (%s)" % event_attr(out, "aspect")
                    if out.get("polarity") == "negative" or v in negated:
                        kind += ", negative"
                elif SENSE.search(concept):
                    kind = "event" if n["skill"] == "predicate" else "event (nominal)"
                    if v in negated:
                        kind += ", negative"
                else:
                    kind = "entity"
                row = {"node": "%d:%s%s" % (sent.index, ref_id(n), "" if k == 0 else "/" + v),
                       "text": text or own, "concept": concept, "kind": kind,
                       # sent_type's graph is a leaf it built as it is (type stop): an entity
                       "step": "stop" if n["skill"] == "sent_type" else n["skill"]}
                if n["skill"] == "predicate" and k == 0:
                    # for the modal rule (modal/modal.py): the event's modal strength, and its
                    # quote, purpose, condition, modal predicate and participants
                    if event_attr(out, "modstr"):
                        row["modstr"] = event_attr(out, "modstr")
                    roles = self._roles(by_id, n, sent.index)
                    if roles:
                        row["roles"] = roles
                rows.append(row)
        return {"sentence": sent.index, "text": sent.text, "nodes": rows}

    @staticmethod
    def _roles(by_id, n, index):
        """The nodes a predicate step's event has in the roles the modal rule reads (MODAL_ROLES),
        as "<sentence>:<node>": a placeholder's node, a node inside its fragment, or an outside
        item's node."""
        out = {}
        o = n.get("output") or {}
        g = o.get("graph") or {}
        local = [x.get("var") for x in g.get("nodes") or [] if isinstance(x, dict)]
        top = local[0] if local else None
        for src, r, tgt in g.get("edges") or []:
            r = str(r).lstrip(":")
            if src != top or r not in MODAL_ROLES or r in out:
                continue
            kid = next((c for c in by_id.values() if c.get("parent") == n["id"] and c.get("edge") == tgt), None)
            if kid is not None:
                out[r] = "%d:%s" % (index, ref_id(kid))
            elif tgt in local:
                out[r] = "%d:%s/%s" % (index, ref_id(n), tgt)
        for x in o.get("outside") or []:
            r = str(x.get("role", "")).lstrip(":") if isinstance(x, dict) else ""
            if r not in MODAL_ROLES or r in out:
                continue
            ref = x.get("node")
            if isinstance(ref, str) and step_of(by_id, ref):
                out[r] = "%d:%s" % (index, ref.strip())
        return out

    @staticmethod
    def _node_dict(n):
        return {"id": n["id"], "skill": n["skill"], "input": n["input"], "parent": n["parent"], "edge": n["edge"],
                "depth": n["depth"], "status": n["status"], **(n["stored"] or {})}

    def _names(self):
        return {"annotation": self.doc, "worktree": self.worktree()}

    def _items(self, w, quiet=False):
        wave = self.waves[w]
        R = self.R
        names = {"annotation": self.doc, "worktree": None}
        if any(p.root == "worktree" for p in wave.for_each.values()):
            names["worktree"] = self.worktree() if not quiet else {x: [None] * len(self.doc.sents)
                                                                    for x in self.order}
        lists = {k: list(R.evaluate(p, names)) for k, p in wave.for_each.items()}
        n = len(next(iter(lists.values()))) if lists else 1
        return [{k: v[i] for k, v in lists.items()} for i in range(n)]

    def _expr(self, w, var, e):
        o = self.windows.get((w, var))
        if o is not None and isinstance(e, self.R.Window):
            return self.R.Window(e.source, int(o[0]), int(o[1]), e.pick)
        return e

    def _eval(self, w, var, e, names, position):
        e = self._expr(w, var, e)
        if isinstance(e, self.R.Window) and e.start >= e.stop:
            return []
        value = self.R.evaluate(e, names, position)
        return value

    def needs(self, w, i):
        """[(wave, item)] of earlier waves this episode reads that are not finished yet."""
        wave = self.waves[w]
        out = []
        n = len(self._items(w, quiet=True))
        for var, e in [*wave.context.items(), *wave.input.items(), *wave.for_each.items()]:
            e = self._expr(w, var, e)
            src = e.source if isinstance(e, self.R.Window) else e
            if src.root != "worktree" or not src.attrs:
                continue
            other = src.attrs[0]
            if isinstance(e, self.R.Window):
                idx = range(max(0, i + e.start), min(n, i + e.stop))
            else:
                idx = [i]
            out += [(other, k) for k in idx if (other != w or k != i) and self._tree(other, k) is None]
        return sorted(set(out), key=lambda x: (self.order.index(x[0]), x[1]))

    def _context(self, w, i):
        wave = self.waves[w]
        items = self._items(w)
        names = {**self._names(), **items[i]}
        pos = (i, len(items))
        ctx = {k: self._eval(w, k, e, names, pos) for k, e in wave.context.items()}
        inp = {k: self._eval(w, k, e, names, pos) for k, e in wave.input.items()}
        return ctx, inp
