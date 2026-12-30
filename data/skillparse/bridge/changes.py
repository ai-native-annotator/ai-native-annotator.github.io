"""Changes of a sentence's graph, proposed by a model or picked by a person: tried without
doing them (the preview, drawn in colour), then applied.

  Changes.preview_changes   what the changes would do: the review skill (apply_change, a rule) on
                            the current graph, the new graph with every difference marked
  Changes.apply_changes     the changes done: the sentence's steps are made again from the new
                            graph as a .umr is loaded (umr_load), a step they did not touch kept
  marked_penman / marked_graph   the new graph as penman lines and as a drawing, each added,
                            deleted or changed piece marked

A change of a document-level relation (DOC_OPS) is not the review skill's: relations.py does it.
"""
import json
import re

from common import SENTENCE_WAVE, StepError, event_attr, jsonable, node_key, var_sentence


class Changes:

    def _review_skill(self, name):
        review = self._panel(name).get("review")
        if not review:
            raise StepError("user_panel.%s has no review skill" % name)
        skill = self._panel(review)["skill"]
        if skill.kind != "rule":
            raise StepError("user_panel.%s: review %s must be a rule" % (name, review))
        return skill

    def _working_graph(self, i):
        """Sentence i's graph as apply_change takes it: penman with each event's modal strength as
        :modstr (from its predicate step), and the alignment {var: [first, last]}."""
        import penman
        g = self.graph(i, auto_align=False)
        text = g["penman"]
        if not g["nodes"] or not text:
            raise StepError("sentence %d has no graph yet" % (int(i) + 1))
        ep = self.eps.get(SENTENCE_WAVE, {}).get(int(i)) or {"nodes": {}}
        align = {}
        for n in g["nodes"]:
            lo, hi = (int(x) for x in str(n.get("align") or "0-0").split("-"))
            if lo > 0 and not n.get("settled"):         # words only found for it are not an alignment it was given
                align[n["var"]] = [lo, hi]
        extra = []
        for n in g["nodes"]:
            step = ep["nodes"].get(n.get("node") or "")
            if not step or step["skill"] != "predicate" or step["status"] != "ok":
                continue
            o = step.get("output") or {}
            first = ((o.get("graph") or {}).get("nodes") or [{}])[0]
            if isinstance(first, dict) and first.get("var") == n.get("local") and event_attr(o, "modstr"):
                extra.append((n["var"], ":modstr", event_attr(o, "modstr")))
        if extra:
            pg = penman.decode(text)
            have = {(a, r) for a, r, _ in pg.attributes()}
            pg = penman.Graph(pg.triples + [t for t in extra if (t[0], t[1]) not in have], top=pg.top,
                              epidata=pg.epidata)
            text = penman.encode(pg, indent=4)
        return text, align, g

    def _apply_rule(self, i, changes, name):
        skill = self._review_skill(name)
        work, align, g = self._working_graph(i)
        sent = self.doc.sents[int(i)]
        inputs = {"graph": work, "alignment": align, "changes": jsonable(changes or []), "index": sent.index,
                  "length": len(sent.tokenized_text)}
        out = self._skill_module(skill).run(**{k: v for k, v in inputs.items() if k in skill.input})
        self._check_emit(skill, out)
        return work, align, g, out

    # a change of the document-level annotation (a relation between nodes, of this sentence or across
    # sentences) is not the review skill's, which changes one sentence's graph: the page does it
    DOC_OPS = ("add_doc_relation", "delete_doc_relation", "set_doc_relation")

    def _doc_change(self, i, c, dry=False):
        """One change of the document-level relations, asked for with sentence i: {op, group, source,
        relation, target}, source and target variables (of any sentences) or constants (author,
        document-creation-time, root). A relation between two sentences is kept with the later
        one, whichever sentence the change names. Returns {"ok", "why", "sentence"}."""
        op = c.get("op")
        group = str(c.get("group") or "").strip().lstrip(":")
        src, tgt = str(c.get("source") or "").strip(), str(c.get("target") or "").strip()
        rel = str(c.get("relation") or "").strip().lstrip(":")
        named = [n for n in map(var_sentence, (src, tgt)) if n]
        j = max([int(i) + 1] + named) - 1
        try:
            if not src or not tgt:
                raise StepError("a document-level relation needs a source and a target")
            if j >= len(self.doc.sents):
                raise StepError("there is no sentence %d" % (j + 1))
            if op == "add_doc_relation":
                if group not in ("temporal", "modal", "coref"):
                    raise StepError("group is temporal, modal or coref")
                if not rel:
                    raise StepError("a relation needs its label (relation)")
                refs = self.node_refs(j)
                for x in (src, tgt):
                    if re.fullmatch(r"s\d+[A-Za-z]\w*", x) and x not in refs:
                        raise StepError("%s is not a node of the graphs" % x)
                if not dry:
                    self.add_doc_relation(j, group, src, rel, tgt)
            else:
                rows = [r for r in self.graph(j)["doc"] if r["a"] == src and r["b"] == tgt and (not group or r["group"] == group)]
                if op == "delete_doc_relation" and rel and any(r["rel"] == rel for r in rows):
                    rows = [r for r in rows if r["rel"] == rel]
                if not rows:
                    raise StepError("sentence %d has no document-level relation from %s to %s" % (j + 1, src, tgt))
                if not rows[0].get("origin"):
                    raise StepError("this relation is written from the event's modal strength: change it with "
                                    "set_attribute (var: the event, attribute: modstr, value: the strength, or null to remove it)")
                if op == "set_doc_relation" and not rel:
                    raise StepError("set_doc_relation needs the new label (relation)")
                if not dry:
                    self.change_doc_relation(j, rows[0]["origin"], None if op == "delete_doc_relation" else rel)
            if not dry:
                self.forget_doubts({src, tgt})
        except StepError as e:
            return {"ok": False, "why": str(e), "sentence": j + 1}
        return {"ok": True, "sentence": j + 1}

    def _modstr_change(self, i, c):
        """A document-level change that is really of an event's modal strength, as the change of
        the attribute it is: (author :<strength> <event>) is written from the event's `modstr`
        (an attribute of its node in the step's JSON), not kept as a relation. So a change that
        adds, relabels or removes such a relation sets, changes or removes the attribute. Any
        other change comes back as it is."""
        if c.get("op") not in self.DOC_OPS or str(c.get("source") or "").strip() != "author":
            return c
        group = str(c.get("group") or "").strip().lstrip(":")
        tgt = str(c.get("target") or "").strip()
        if group not in ("", "modal") or var_sentence(tgt) != int(i) + 1:
            return c
        rows = [r for r in self.graph(int(i))["doc"] if r["group"] == "modal" and r["a"] == "author" and r["b"] == tgt]
        if any(r.get("origin") for r in rows):          # a relation somebody wrote as one: changed as one
            return c
        if c["op"] != "add_doc_relation" and not rows:
            return c
        rel = str(c.get("relation") or "").strip().lstrip(":")
        if c["op"] == "delete_doc_relation":
            rel = None
        elif not rel:
            return c
        return {"op": "set_attribute", "var": tgt, "attribute": "modstr", "value": rel,
                **({"sentence": c["sentence"]} if "sentence" in c else {})}

    def _with_doc_changes(self, i, changes, graph_changes, dry):
        """`changes` with the document-level ones taken out and done (or tried, dry) by the page:
        graph_changes(the rest) gives the review skill's result, into whose `applied` theirs go, in
        the order the changes were given."""
        changes = [self._modstr_change(i, c) for c in changes or [] if isinstance(c, dict)]
        rest = [c for c in changes if c.get("op") not in self.DOC_OPS]
        if len(rest) == len(changes):
            return graph_changes(rest)
        res = graph_changes(rest) if rest or dry else {"applied": [], "problems": [], "kept": 0, "changed": [],
                                                       "doc_followed": {"changed": 0, "dropped": 0, "lost": []}, "graph": None}
        of_graph = iter(res.get("applied") or [])
        applied = []
        for c in changes:
            if c.get("op") in self.DOC_OPS:
                applied.append(self._doc_change(i, c, dry))
                if not applied[-1]["ok"]:
                    res.setdefault("problems", []).append("%s: %s" % (c.get("op"), applied[-1]["why"]))
            else:
                applied.append(next(of_graph, {"ok": False, "why": "not tried"}))
        res["applied"] = applied
        if not dry and not any(a.get("ok") for a in applied):
            raise StepError("no change could be applied: " + "; ".join(res.get("problems") or []))
        return res

    def preview_changes(self, i, changes, name="local_change"):
        """What the changes would do, without doing it: the review skill on the current graph, and
        the graph with the changes marked (added, deleted, changed) for the penman text and the
        drawing. A change of a document-level relation is only checked."""
        def graph_changes(rest):
            work, align, g, out = self._apply_rule(int(i), rest, name)
            marks = out.get("marks") or {}
            return {"applied": out.get("applied") or [], "problems": out.get("problems") or [], "marks": marks,
                    "lines": marked_penman(work, out["graph"], marks), "graph": marked_graph(g, out, marks),
                    "after": out["graph"]}
        res = self._with_doc_changes(i, changes, graph_changes, dry=True)
        res["doc_lines"] = self._marked_document(int(i), [c for c, a in zip([c for c in changes or [] if isinstance(c, dict)], res["applied"])
                                                           if c.get("op") in self.DOC_OPS and a.get("ok") and a.get("sentence") == int(i) + 1])
        return res

    def _marked_document(self, i, changes):
        """Sentence i's document-level annotation as it would be after these changes of it, each
        line a list of {t, m}: a relation added (m "add"), removed ("del"), relabelled (its old
        label "del", then the new one "chg").
        None when there is no such change."""
        if not changes:
            return None
        rows = [[r["group"], r["a"], r["rel"], r["b"], ""] for r in self.graph(i)["doc"]]
        for c in changes:
            group = str(c.get("group") or "").strip().lstrip(":")
            src, tgt = str(c.get("source") or "").strip(), str(c.get("target") or "").strip()
            rel = str(c.get("relation") or "").strip().lstrip(":")
            if c["op"] == "add_doc_relation":
                rows.append([group, src, rel, tgt, "add"])
                continue
            fit = [r for r in rows if r[1] == src and r[3] == tgt and (not group or r[0] == group) and r[4] != "add"]
            if c["op"] == "delete_doc_relation" and rel and any(r[2] == rel for r in fit):
                fit = [r for r in fit if r[2] == rel]
            if fit:
                fit[0][4] = "del" if c["op"] == "delete_doc_relation" else "chg"
                if c["op"] == "set_doc_relation":
                    fit[0][5:] = [fit[0][5] if len(fit[0]) > 5 else fit[0][2]]
                    fit[0][2] = rel
        lines = [[{"t": "(s%ds0 / sentence" % (i + 1)}]]
        for group in ("temporal", "modal", "coref"):
            mine = [r for r in rows if r[0] == group]
            for k, r in enumerate(mine):
                head = "    :%s (" % group
                line = [{"t": head if k == 0 else " " * len(head)}]
                if r[4] == "chg" and len(r) > 5 and r[5] != r[2]:     # relabelled: the old label struck out, then the new one
                    line += [{"t": "(%s " % r[1]}, {"t": ":%s" % r[5], "m": "del"}, {"t": " "}, {"t": ":%s" % r[2], "m": "chg"}, {"t": " %s)" % r[3]}]
                else:
                    line.append({"t": "(%s :%s %s)" % (r[1], r[2], r[3]), **({"m": r[4]} if r[4] else {})})
                lines.append(line)
            if mine:
                lines[-1].append({"t": ")"})
        lines[-1].append({"t": ")"})
        return lines

    def apply_changes(self, i, changes, name="local_change"):
        """The changes a person picked: the ones of the sentence's graph (_apply_graph_changes), and
        the ones of the document-level relations (_doc_change), which may be across sentences."""
        return self._with_doc_changes(i, changes, lambda rest: self._apply_graph_changes(i, rest, name), dry=False)

    def _apply_graph_changes(self, i, changes, name="local_change"):
        """The changes a person picked: the review skill (apply_change) makes the new graph, and the
        sentence's steps are made again from it as a .umr is loaded (down to the stop leaves). A
        step the changes did not touch is kept as it was (its prompt, answers, confirmation, and a
        step not run yet stays not run); the document-level relations that named a node follow it
        to its new step, and go with a node that is gone."""
        import copy
        import umr_load
        i = int(i)
        if self.running(SENTENCE_WAVE, i):
            raise StepError("a step of this sentence is running")
        work, align, g, out = self._apply_rule(i, changes, name)
        if not any(a.get("ok") for a in out.get("applied") or []):
            raise StepError("no change could be applied: " + "; ".join(out.get("problems") or []))
        sent = self.doc.sents[i]
        # (every node's variable by how the document wave names it, as it is before the change: to say which relations went)
        names = {ref: v for v, ref in self.node_refs(len(self.doc.sents) - 1).items()}
        old_ep = copy.deepcopy(self.eps[SENTENCE_WAVE][i])
        old_ref = {}
        for n in g["nodes"]:
            step = old_ep["nodes"].get(n.get("node") or "")
            if step and n.get("local") and not n.get("unfilled"):
                old_ref[self._ref_of(sent.index, step, n["local"])] = n["var"]      # as the document wave names it

        def load(graph, alignment):
            ld = umr_load.Loader(self, origin="changed")
            ld.prepare()
            block = {"words": list(sent.tokenized_text), "graph": graph, "doc": "",
                     "align": {str(v): (int(a[0]), int(a[1])) for v, a in (alignment or {}).items()}}
            with ld.loading():
                refs = ld.sentence(i, block) or {}
            return ld, refs

        def signature(ep):
            return {nid: json.dumps(jsonable([n["skill"], n.get("input"), n.get("output")]), sort_keys=True, ensure_ascii=False)
                    for nid, n in ep["nodes"].items()}
        load(work, align)                  # the graph as it is, the way the loader takes it apart
        before = signature(self.eps[SENTENCE_WAVE][i])
        ld, refs = load(out["graph"], out.get("alignment") or {})
        ep = self.eps[SENTENCE_WAVE][i]
        after = signature(ep)
        kept, changed = [], []
        for nid, node in ep["nodes"].items():
            orig = old_ep["nodes"].get(nid)
            same = (before.get(nid) == after[nid] and orig and orig["skill"] == node["skill"]
                    and orig.get("input") == node.get("input")
                    and [(c, old_ep["nodes"][c].get("edge")) for c in orig.get("children") or [] if c in old_ep["nodes"]]
                    == [(c, ep["nodes"][c].get("edge")) for c in node.get("children") or []])
            if same:
                for k, v in orig.items():
                    if k not in ("id", "parent", "children", "edge", "depth"):
                        node[k] = v
                kept.append(nid)
            else:
                node["changed"] = True
                changed.append(nid)
        self.refs[i] = refs
        followed = self._follow_vars(sent.index, old_ref, refs, names)
        if old_ep.get("aligned"):
            # the sentence's alignment was settled and stays as it is: the words found for a node go
            # back on it (unless these changes gave it words, or said it has none), and only a node
            # the changes added, and gave no words, is looked for in the sentence (once, as the others were)
            import penman
            new = set(penman.decode(out["graph"]).variables()) - set(penman.decode(work).variables())
            told = {c.get(k) for c, a in zip([c for c in changes or [] if isinstance(c, dict)], out.get("applied") or [])
                    if a.get("ok") and c.get("op") in ("set_span", "merge_nodes") for k in ("var", "into")}
            found = {n["var"]: [int(x) for x in n["align"].split("-")] for n in g["nodes"]
                     if n.get("settled") and n["var"] not in told}
            self.settle_alignment(i, only=new, keep=found)
        # what the model was unsure of about a node a person has now changed has been dealt with
        done = [c for c, a in zip([c for c in changes or [] if isinstance(c, dict)], out.get("applied") or []) if a.get("ok")]
        self.forget_doubts({c.get(k) for c in done for k in ("var", "source", "target", "into", "parent")})
        self._mark_stale(SENTENCE_WAVE, i)
        return {"applied": out.get("applied") or [], "problems": (out.get("problems") or []) + ld.problems,
                "kept": len(kept), "changed": sorted(changed, key=node_key), "doc_followed": followed,
                "graph": out["graph"]}


# ------------------------------------------------------------------ the changes, marked

def _norm_edge(source, role, target):
    role = str(role).lstrip(":")
    return (target, role[:-3], source) if role.endswith("-of") else (source, role, target)


def marked_penman(old_text, new_text, marks):
    """The new graph as penman lines, each a list of {"t": text, "m": mark}: "add" (new), "del"
    (gone: shown where it was, struck through), "chg" (changed: a concept or a value, after the
    old one struck through). A predicate's :modstr shows only where it changed."""
    import penman
    old_t, new_t = penman.parse(old_text).node, penman.parse(new_text).node
    old_br, old_vars, new_vars = {}, set(), set()

    def index(node, into, names):
        var, br = node
        names.add(var)
        if into is not None:
            into.setdefault(var, br)
        for _, t in br:
            if isinstance(t, tuple):
                index(t, into, names)
    index(old_t, old_br, old_vars)
    index(new_t, None, new_vars)
    added, deleted = set(marks.get("added_nodes") or []), set(marks.get("deleted_nodes") or [])
    renamed = marks.get("renamed") or {}
    add_e = {tuple(e) for e in marks.get("added_edges") or []}
    del_e = {tuple(e) for e in marks.get("deleted_edges") or []}
    attr = {(a["var"], a["role"]): a for a in marks.get("attrs") or []}
    lines = []

    def seg(t, m=""):
        return {"t": t, "m": m}

    def node(n, depth, role=None, rmark="", whole=""):
        var, br = n
        concept = next((str(t) for r, t in br if r == "/"), "")
        head = [seg("    " * depth)]
        if role:
            head.append(seg(":%s " % role, rmark or whole))
        if var in renamed and not whole:
            head += [seg("(%s / " % var), seg(renamed[var][0], "del"), seg(" "), seg(concept, "chg")]
        else:
            head.append(seg("(%s / %s" % (var, concept), whole))
        lines.append(head)
        ind = "    " * (depth + 1)
        for r, t in br:
            if r == "/":
                continue
            r = r.lstrip(":")
            if isinstance(t, tuple):
                if whole == "del" and t[0] not in deleted:      # it is still there, elsewhere
                    lines.append([seg(ind), seg(":%s %s" % (r, t[0]), "del")])
                    continue
                e = _norm_edge(var, r, t[0])
                node(t, depth + 1, r, "" if whole else ("add" if e in add_e else ""),
                     whole or ("add" if t[0] in added else ""))
                continue
            t = str(t)
            if t in (old_vars if whole == "del" else new_vars):  # a second mention of a node
                m = whole or ("add" if _norm_edge(var, r, t) in add_e else "")
                lines.append([seg(ind), seg(":%s %s" % (r, t), m)])
                continue
            a = attr.get((var, r))
            if r == "modstr" and not a and not whole:
                continue
            if whole:
                lines.append([seg(ind), seg(":%s %s" % (r, t), whole)])
            elif a and a["old"] is not None:
                lines.append([seg(ind), seg(":%s " % r), seg(str(a["old"]), "del"), seg(" "), seg(t, "chg")])
            else:
                lines.append([seg(ind), seg(":%s %s" % (r, t), "add" if a else "")])
        # what the old graph had under this node and the new one has not
        if not whole and var in old_br:
            for r, t in old_br[var]:
                if r == "/":
                    continue
                r = r.lstrip(":")
                if isinstance(t, tuple):
                    if _norm_edge(var, r, t[0]) in del_e:
                        if t[0] in deleted:
                            node(t, depth + 1, r, "del", "del")
                        else:
                            lines.append([seg(ind), seg(":%s %s" % (r, t[0]), "del")])
                    continue
                t = str(t)
                if t in old_vars:
                    if _norm_edge(var, r, t) in del_e:
                        lines.append([seg(ind), seg(":%s %s" % (r, t), "del")])
                    continue
                a = attr.get((var, r))
                if a and a["new"] is None:
                    lines.append([seg(ind), seg(":%s %s" % (r, t), "del")])
        lines[-1].append(seg(")", whole))
    node(new_t, 0)
    return lines


def marked_graph(g, out, marks):
    """The new graph in graph()'s shape for the drawing, with the nodes, edges and attributes that
    are gone put back, and each one's "mark" ("add", "del", "chg", or "")."""
    import penman
    ng = penman.decode(out["graph"])
    tokens = g.get("tokens") or []
    old = {n["var"]: n for n in g["nodes"]}
    align = out.get("alignment") or {}
    added, deleted = set(marks.get("added_nodes") or []), set(marks.get("deleted_nodes") or [])
    renamed = marks.get("renamed") or {}
    add_e = {tuple(e) for e in marks.get("added_edges") or []}
    attr = {(a["var"], a["role"]): a for a in marks.get("attrs") or []}
    nodes = []
    for v, _, c in ng.instances():
        a = align.get(v)
        n = dict(old.get(v) or {}, var=v, concept=str(c), mark="add" if v in added else "chg" if v in renamed else "",
                 align="%d-%d" % (a[0], a[1]) if a else "0-0",
                 words=" ".join(tokens[a[0] - 1:a[1]]) if a and a[0] > 0 else "")
        if v in renamed:
            n["concept"] = "%s → %s" % (renamed[v][0], c)
        nodes.append(n)
    nodes += [dict(old[v], mark="del") for v in deleted if v in old]
    edges = [{"src": s, "role": r.lstrip(":"), "tgt": t, "mark": "add" if (s, r.lstrip(":"), t) in add_e else ""}
             for s, r, t in ng.edges()]
    edges += [{"src": s, "role": r, "tgt": t, "mark": "del"} for s, r, t in marks.get("deleted_edges") or []]
    attrs = []
    for v, r, x in ng.attributes():
        r = r.lstrip(":")
        a = attr.get((v, r))
        if r == "modstr" and not a:
            continue
        if a and a["old"] is not None:
            attrs.append({"var": v, "role": r, "value": "%s → %s" % (a["old"], a["new"]), "mark": "chg"})
        else:
            attrs.append({"var": v, "role": r, "value": str(x), "mark": "add" if a else ""})
    attrs += [{"var": a["var"], "role": a["role"], "value": str(a["old"]), "mark": "del"}
              for a in marks.get("attrs") or [] if a["new"] is None and a["var"] not in deleted]
    attrs += [dict(a, mark="del") for a in g.get("attrs") or [] if a["var"] in deleted]
    return {"index": g.get("index"), "tokens": tokens, "text": "", "top": ng.top, "nodes": nodes, "edges": edges,
            "attrs": attrs, "doc": g.get("doc"), "error": None}
