"""The document-level relations (modal, temporal, coref), as a person reads and changes them,
and as they follow a node whose step changed.

A relation is kept in a document step's output, its ends named the way the document wave names
nodes: "<sentence>:<step>" for a step's first node, "<sentence>:<step>/<var>" for another node
of its fragment. A person names a node by its UMR variable (s3p2); node_refs maps one to the other.
"""
import re

from common import SENTENCE_WAVE, StepError, jsonable, node_key, ref_id


class Relations:

    def _doc_step(self, i, group):
        """Sentence i's document step that holds the relations of a group (the step named after it,
        else the first), made if the document wave has not started for the sentence."""
        i = int(i)
        with self._as_they_are():           # whatever the sentences before it still wait for
            ep = (self.eps.get("document") or {}).get(i)
            if not ep or not ep["nodes"]:
                self.start("document", i)
            elif ep["error"]:               # its steps are there: only what they were given is missing
                ep["context"], inp = self._context("document", i)
                ep["error"] = None
                for n in ep["nodes"].values():
                    if n["parent"] is None and n["input"] is None:
                        n["input"] = jsonable(inp)
        ep = self._ep("document", i)
        if ep["error"] or not ep["nodes"]:
            raise StepError("sentence %d has no document-level steps yet: %s" % (i + 1, ep["error"] or "none"))
        roots = sorted((n for n in ep["nodes"].values() if n["parent"] is None), key=lambda n: node_key(n["id"]))
        return next((n for n in roots if n["skill"] == group), roots[0])

    def _write_relations(self, i, node, relations):
        out = dict(node.get("output") or {}, relations=relations)
        res = self.set_output("document", int(i), node["id"], out)
        if res.get("status") == "error":
            raise StepError(res.get("error") or "the relations could not be written")
        return self.graph(i)

    def change_doc_relation(self, i, origin, relation=None):
        """A document-level relation of sentence i, as graph(i)["doc"] names it (origin: [step, its
        place in the step's relations]): its label changed, or (relation None) the relation removed."""
        nid, k = str(origin[0]), int(origin[1])
        ep, node = self._node("document", i, nid)
        rels = [dict(r) if isinstance(r, dict) else r for r in (node.get("output") or {}).get("relations") or []]
        if not 0 <= k < len(rels):
            raise StepError("step %s has no relation %d" % (nid, k))
        if relation is None:
            del rels[k]
        else:
            rels[k]["relation"] = str(relation).strip().lstrip(":")
        return self._write_relations(i, node, rels)

    def add_doc_relation(self, i, group, source, relation, target):
        """A new document-level relation of sentence i: source and target are variables of this or
        an earlier sentence's graph, or constants (author, document-creation-time, ...)."""
        refs = self.node_refs(int(i))

        def ref(x):
            x = str(x).strip()
            if re.fullmatch(r"s\d+[A-Za-z]\w*", x):
                if x not in refs:
                    raise StepError("%s is not a node of this or an earlier sentence" % x)
                return refs[x]
            return x
        relation = str(relation or "").strip().lstrip(":")
        if not relation or not str(source).strip() or not str(target).strip():
            raise StepError("a relation needs a source, a label and a target")
        node = self._doc_step(i, group)
        rels = list((node.get("output") or {}).get("relations") or [])
        rels.append({"group": str(group), "source": ref(source), "relation": relation, "target": ref(target)})
        return self._write_relations(i, node, rels)

    def doc_nodes(self, i, back=5):
        """The nodes a document-level relation of sentence i may name: those of the sentence and of
        the `back` sentences before it, each with its words."""
        i = int(i)
        parts = self._assembled(True)
        out = []
        for k in range(max(0, i - int(back)), i + 1):
            out += [{"var": var, "sentence": k + 1, "text": self._phrase(parts, var)} for var, _ in parts[k]["align"]
                    if parts[k]["concepts"].get(var) != "name"]
        return out

    @staticmethod
    def _ref_of(index, step, local):
        """How the document wave names a node of a step (as its table does): the step's first node
        (or a node of a step with no fragment) "<sentence>:<step>", another node of its fragment
        "<sentence>:<step>/<var>"."""
        o = step.get("output") if isinstance(step.get("output"), dict) else {}
        g = o.get("graph") if isinstance(o.get("graph"), dict) else {}
        nodes = [x for x in g.get("nodes") or [] if isinstance(x, dict)]
        if not nodes or nodes[0].get("var") == local:
            return "%d:%s" % (index, ref_id(step))
        return "%d:%s/%s" % (index, ref_id(step), local)

    def node_refs(self, upto):
        """{UMR variable: how the document wave names its node} for sentences 0..upto, from their
        graphs as they are now: loaded, generated or annotated step by step."""
        parts = self._assembled()
        out = {}
        for i in range(int(upto) + 1):
            sent = self.doc.sents[i]
            ep = self.eps.get(SENTENCE_WAVE, {}).get(i)
            if not ep:
                continue
            for var, x in parts[i]["provenance"].items():
                step = ep["nodes"].get(x.get("node") or "")
                if step and not x.get("unfilled"):
                    out[var] = self._ref_of(sent.index, step, x.get("var"))
        return out

    def _rename_doc_nodes(self, fix, names=None):
        """Every document-level relation's source and target through fix(name) -> (new name, whether
        it changed); a relation whose node is gone (None) goes. Returns {"changed", "dropped",
        "lost"}, counted in the steps' outputs (their machine outputs and stored values follow
        too); `lost` lists the relations that went, their ends by variable (`names`: {how the
        document wave names a node: its variable}, as it was before)."""
        changed = dropped = 0
        lost, names = [], names or {}
        for dep in (self.eps.get("document") or {}).values():
            for d in dep["nodes"].values():
                for field in ("output", "machine_output", "stored"):
                    o = d.get(field)
                    if not (isinstance(o, dict) and isinstance(o.get("relations"), list)):
                        continue
                    kept = []
                    for r in o["relations"]:
                        if not isinstance(r, dict):
                            kept.append(r)
                            continue
                        src, a = fix(r.get("source"))
                        tgt, b = fix(r.get("target"))
                        if src is None or tgt is None:
                            if field == "output":
                                dropped += 1
                                lost.append({"group": r.get("group") or d.get("skill"), "relation": r.get("relation"),
                                             "source": names.get(str(r.get("source")), r.get("source")),
                                             "target": names.get(str(r.get("target")), r.get("target")),
                                             "gone": [names.get(str(r.get(k)), r.get(k)) for k, v in (("source", src), ("target", tgt)) if v is None]})
                            continue
                        if a or b:
                            changed += field == "output"
                            r = dict(r, source=src, target=tgt)
                        kept.append(r)
                    o["relations"] = kept
        return {"changed": changed, "dropped": dropped, "lost": lost}

    def _follow_vars(self, index, old_ref, refs, names=None):
        """Document-level relations that named a node of sentence `index` ("<index>:<step>/<var>")
        name it by its new step; a relation with a node that is gone goes."""
        def fix(x):
            m = re.fullmatch(r"(\d+):([\d.]+[AB]?)(?:/(\S+))?", str(x))
            if not m or int(m.group(1)) != index or str(x) not in old_ref:
                return x, False
            var = old_ref[str(x)]
            return refs.get(var), refs.get(var) != str(x)
        return self._rename_doc_nodes(fix, names)

    def follow_doc_refs(self, i, step, old, new):
        """After a step of sentence i changed its output (a local change, a person's edit), the
        document-level relations that name a node inside it ("<sentence>:<step>/<var>") follow it:
        a variable the step still has stays; one it no longer has goes to the new node with the same
        concept and span, else the same concept, else (its first node) the new first node; a node
        that is gone takes its relations with it. Returns {"changed", "dropped"}."""
        def nodes(o):
            g = (o or {}).get("graph") if isinstance(o, dict) else None
            return [x for x in (g or {}).get("nodes") or [] if isinstance(x, dict) and x.get("var")]
        before, after = nodes(old), nodes(new)
        have = {x["var"] for x in after}
        moved, used = {}, set()
        for k, x in enumerate(before):
            v = x["var"]
            if v in have:
                continue
            pick = [y["var"] for y in after if y["var"] not in used and y.get("concept") == x.get("concept")
                    and y.get("span") == x.get("span")]
            pick = pick or [y["var"] for y in after if y["var"] not in used and y.get("concept") == x.get("concept")]
            if len(pick) >= 1:
                moved[v] = pick[0]
            elif k == 0 and after:
                moved[v] = after[0]["var"]
            else:
                moved[v] = None
            if moved[v]:
                used.add(moved[v])
        if not moved:
            return {"changed": 0, "dropped": 0}
        name = "%d:%s" % (self.doc.sents[int(i)].index, ref_id(step))

        def fix(x):
            m = re.fullmatch(r"(\d+:[\d.]+)/(\S+)", str(x))
            if not m or m.group(1) != name or m.group(2) not in moved:
                return x, False
            return (None if moved[m.group(2)] is None else "%s/%s" % (name, moved[m.group(2)])), True
        return self._rename_doc_nodes(fix)
