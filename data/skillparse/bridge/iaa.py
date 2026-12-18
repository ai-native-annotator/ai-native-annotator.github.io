"""Several people's annotation of the same document, compared (the moderate mode).

Each annotation is a .umr file's text. Two annotations are compared with AnCast++ (Sun and Xue
2024; umr4nlp/ancast, vendored as it is released, run with its own defaults): for each sentence
it pairs the concepts of the two graphs by anchoring the ones that are alike and broadcasting
along their neighbours, and scores the labeled relations; over the document it scores the modal
dependencies, and the temporal and coreference relations by their closures, and gives a
comprehensive score. From its pairing of the nodes come

  the scores      per sentence AnCast's labeled relation F; per document its sentence, modal,
                  temporal, coreference and comprehensive F
  the differences a node only one has, a different concept, attribute, role or alignment, a
                  relation only one has, a document-level relation only one has or labelled differently
  B as A names it B's text with every paired variable renamed to A's, so the two texts can be read
                  side by side line by line

and, for the sentence a moderator takes from one annotator, its document-level relations with the
variables of other sentences renamed to those of the annotator each of them was taken from.

Moderating goes from a base: the document being moderated starts as one annotator's, and what
another annotator has differently is offered as changes of it (`changes`), each in the words a
change of a graph is asked for anywhere in the page (apply_change's operations, and the
document-level ones), so that a moderator takes one, leaves it, or says what it should be. They
are worked out against the document as it is now (Comparison.against): a change taken is no
longer a difference, and what the moderator changed by hand is compared like the rest.
"""
import re

import penman

from umr_load import blocks, DOC_GROUP, DOC_TRIPLE

CURRENT = None          # the comparison open in the page (Session.iaa_open), for the prompt of compare_annotations
VAR = re.compile(r"^s(\d+)[A-Za-z]")
GROUPS = ("temporal", "modal", "coref")


class Sentence:
    """One annotator's annotation of one sentence."""

    def __init__(self, block):
        self.words = block["words"]
        self.graph = block["graph"]
        self.align = {v: tuple(a) for v, a in block["align"].items() if tuple(a) != (0, 0)}
        self.doc = block["doc"].strip()
        self.error = None
        self.top, self.concept, self.attrs, self.rels = None, {}, [], []
        if self.graph.startswith("("):
            try:
                g = penman.decode(self.graph)
                self.top = g.top
                self.concept = {v: str(c) for v, _, c in g.instances()}
                self.attrs = [(s, r.lstrip(":"), str(t)) for s, r, t in g.attributes()]
                self.rels = [(s, r.lstrip(":"), t) for s, r, t in g.edges()]
            except Exception as e:
                self.error = "%s: %s" % (type(e).__name__, e)
        self.relations = doc_relations(self.doc)

    @property
    def size(self):
        return len(self.concept) + len(self.attrs) + len(self.rels) + (1 if self.top else 0)

    def text(self, var):
        """A node as a person reads it: its concept and the words it is aligned to."""
        if var not in self.concept:
            return str(var)
        a = self.align.get(var)
        words = " ".join(self.words[a[0] - 1:a[1]]) if a else ""
        return "%s「%s」" % (self.concept[var], words) if words else self.concept[var]


def doc_relations(text):
    """[(group, a, relation, b)] of a document-level annotation."""
    marks = [(m.start(), m.group(1)) for m in DOC_GROUP.finditer(text)]
    out = []
    for k, (start, group) in enumerate(marks):
        end = marks[k + 1][0] if k + 1 < len(marks) else len(text)
        for a, rel, b in DOC_TRIPLE.findall(text[start:end]):
            if (group, a, rel, b) not in out:
                out.append((group, a, rel, b))
    return out


def doc_text(number, relations):
    """A document-level annotation written again from its relations."""
    lines = ["(s%ds0 / sentence" % number]
    for group in GROUPS:
        mine = [(a, r, b) for g, a, r, b in relations if g == group]
        if mine:
            pad = " " * len("    :%s (" % group)
            lines.append("    :%s (" % group + ("\n" + pad).join("(%s :%s %s)" % x for x in mine) + ")")
    return "\n".join(lines) + ")"


def identical(A, B, m):
    """Whether two annotations of a sentence are the same graph under the pairing m: every node
    paired, same concepts, attributes, relations, top and alignment."""
    if A.error or B.error or len(m) != len(A.concept) or len(A.concept) != len(B.concept) or len(set(m.values())) != len(m):
        return False
    if any(A.concept[a] != B.concept[b] or A.align.get(a) != B.align.get(b) for a, b in m.items()):
        return False
    if sorted((m[s], r, t) for s, r, t in A.attrs) != sorted(B.attrs):
        return False
    if sorted((m[s], r, m[t]) for s, r, t in A.rels) != sorted(B.rels):
        return False
    return (m.get(A.top) if A.top else None) == B.top


def _ancast():
    """AnCast (umr4nlp/ancast, vendored), which needs numpy."""
    try:
        from ancast.document import DocumentMatch, get_edge_list_temp, get_edge_list_coref
        from ancast.matches import MatchResolution
        from ancast.sentence import Sentence as AncastSentence
        from ancast.ops import protected_divide
    except ImportError as e:
        raise ValueError("AnCast could not be loaded (%s): it needs numpy" % e)
    return DocumentMatch, MatchResolution, AncastSentence, get_edge_list_temp, get_edge_list_coref, protected_divide


class Pair:
    """Annotator a's and annotator b's annotation of the document, compared by AnCast++ (a is its
    "test" side, b its "gold" side)."""

    def __init__(self, sa, sb):
        DocumentMatch, MatchResolution, AncastSentence, edges_temporal, edges_coref, divide = _ancast()
        self.sa, self.sb = sa, sb
        self.maps, self.sent = [], []
        dm = DocumentMatch()                # AnCast's own defaults, as its command line runs
        for k, (A, B) in enumerate(zip(sa, sb)):
            res = None
            if A.concept and B.concept:
                span = lambda S: {v: "%d-%d" % x for v, x in S.align.items()}  # noqa: E731
                ta = AncastSentence(sent=" ".join(A.words), semantic_text=A.graph, alignment=span(A), sent_num=k + 1, format="umr")
                tb = AncastSentence(sent=" ".join(B.words), semantic_text=B.graph, alignment=span(B), sent_num=k + 1, format="umr")
                if not ta.invalid and not tb.invalid:
                    res = MatchResolution(ta, tb, Cneighbor=dm.Cneighbor, sense_coefficient=dm.sense_coefficient,
                                          separate_1_and_2=dm.separate_1_and_2, use_alignment=dm.use_alignment,
                                          use_smatch_top=dm.use_smatch_top)
                    dm.add_doct_info(res, test_doc=A.doc, gold_doc=B.doc)
                    dm.macro_avg(res)
            m, taken = {}, set()
            for a, b in (res.match_list01.items() if res else ()):
                if a in A.concept and b in B.concept and b not in taken:
                    m[a] = b
                    taken.add(b)
            self.maps.append(m)
            self.sent.append({"f": round(float(res.lbd_fscore), 4), "concept": round(float(res.concept_match_fscore), 4)} if res else None)
        p, r = dm.semantic_metric_precision.compute("lr"), dm.semantic_metric_recall.compute("lr")
        total = {"sent": divide(2 * p * r, p + r), "modal": dm.calculate_modal()[2],
                 "temporal": dm.calculate_TCTC("temporal", edges_temporal)[2],
                 "coref": dm.calculate_TCTC("coref", edges_coref)[2]}
        p, r = dm.semantic_metric_precision.compute("document"), dm.semantic_metric_recall.compute("document")
        total["comp"] = divide(2 * p * r, p + r)
        self.total = {k: round(float(v), 4) for k, v in total.items()}
        self.forward = {a: b for m in self.maps for a, b in m.items()}      # a's variable -> b's, all sentences
        self.back = {b: a for a, b in self.forward.items()}

    def doc_same(self, i):
        """The document-level relations of sentence i both have (as a names them), only a has, only b has."""
        ra = self.sa[i].relations
        rb = [(g, self.back.get(x, x), r, self.back.get(y, y)) for g, x, r, y in self.sb[i].relations]
        both = [x for x in ra if x in rb]
        return both, [x for x in ra if x not in rb], [x for x in rb if x not in ra]

    def same(self, i):
        both, only_a, only_b = self.doc_same(i)
        return identical(self.sa[i], self.sb[i], self.maps[i]) and not only_a and not only_b

    def scores(self, i):
        """Sentence i: AnCast's labeled relation F of the two graphs and its concept F (None when
        one side has no graph), and whether the two annotations are the same."""
        s = self.sent[i] or {"f": None, "concept": None}
        return {"f": s["f"], "concept": s["concept"], "same": self.same(i)}

    def renamed(self, i):
        """B's graph and document-level annotation of sentence i with a's names for the paired variables."""
        used = set(self.forward)

        def name(v):
            if v in self.back:
                return self.back[v]
            return v + "_b" if v in used else v
        mine = sorted({v for S in self.sb for v in S.concept}, key=len, reverse=True)
        if not mine:
            return self.sb[i].graph, self.sb[i].doc
        token = re.compile(r"(?<![\w-])(%s)(?![\w-])" % "|".join(re.escape(v) for v in mine))
        fix = lambda text: token.sub(lambda mt: name(mt.group(1)), text)  # noqa: E731
        return fix(self.sb[i].graph), fix(self.sb[i].doc)

    def differences(self, i):
        """What the two annotations of sentence i do differently: [{kind, where, a, b}], a and b
        what each has there (None: nothing)."""
        A, B, m = self.sa[i], self.sb[i], self.maps[i]
        inv = {b: a for a, b in m.items()}
        out = []

        def add(kind, where, a, b):
            out.append({"kind": kind, "where": where, "a": a, "b": b})

        for S, side in ((A, "a"), (B, "b")):
            if S.error:
                add("unreadable", "", S.error if side == "a" else None, S.error if side == "b" else None)
        for a in A.concept:
            b = m.get(a)
            if not b:
                add("node", A.text(a), A.text(a), None)
                continue
            if A.concept[a] != B.concept[b]:
                add("concept", A.text(a), A.concept[a], B.concept[b])
            if A.align.get(a) != B.align.get(b):
                span = lambda S, v: "%d-%d %s" % (S.align[v] + (" ".join(S.words[S.align[v][0] - 1:S.align[v][1]]),)) if v in S.align else "0-0"  # noqa: E731
                add("alignment", A.text(a), span(A, a), span(B, b))
            xa = [(r, t) for s, r, t in A.attrs if s == a]
            xb = [(r, t) for s, r, t in B.attrs if s == b]
            for r in sorted({r for r, _ in xa + xb}):
                va, vb = sorted(t for x, t in xa if x == r), sorted(t for x, t in xb if x == r)
                if va != vb:
                    add("attribute", A.text(a), ":%s %s" % (r, " ".join(va)) if va else None, ":%s %s" % (r, " ".join(vb)) if vb else None)
        for b in B.concept:
            if b not in inv:
                add("node", B.text(b), None, B.text(b))
        if A.top and B.top and m.get(A.top) != B.top:
            add("top", "", A.text(A.top), B.text(B.top))
        rels_b, told = set(B.rels), set()
        for s, r, t in A.rels:
            bs, bt = m.get(s), m.get(t)
            if bs and bt and (bs, r, bt) in rels_b:
                continue
            where = "%s → %s" % (A.text(s), A.text(t))
            other = sorted(x for (p, x, q) in B.rels if p == bs and q == bt) if bs and bt else []
            if other:
                add("role", where, ":" + r, " ".join(":" + x for x in other))
                told.update((bs, x, bt) for x in other)
            else:
                add("relation", where, ":" + r, None)
        rels_a = {(m.get(s), r, m.get(t)) for s, r, t in A.rels}
        for s, r, t in B.rels:
            if (s, r, t) not in rels_a and (s, r, t) not in told:
                add("relation", "%s → %s" % (B.text(s), B.text(t)), None, ":" + r)

        def end(x, S_all):
            k = VAR.match(x)
            S = S_all[int(k.group(1)) - 1] if k and 0 < int(k.group(1)) <= len(S_all) else None
            return S.text(x) if S else x
        both, only_a, only_b = self.doc_same(i)
        pairs_b = {(g, x, y): r for g, x, r, y in only_b}
        for g, x, r, y in only_a:
            where = "%s: %s → %s" % (g, end(x, self.sa), end(y, self.sa))
            if (g, x, y) in pairs_b:
                add("document-label", where, ":" + r, ":" + pairs_b.pop((g, x, y)))
            else:
                add("document", where, ":" + r, None)
        for (g, x, y), r in pairs_b.items():
            add("document", "%s: %s → %s" % (g, end(self.forward.get(x, x), self.sb), end(self.forward.get(y, y), self.sb)), None, ":" + r)
        return out


def pairing(A, B, k, align=None):
    """AnCast's pairing of two annotations of sentence k (0-based): {A's variable: B's}. `align`:
    A's alignment to pair by, when it is more than A.align (words found for a node count here)."""
    DocumentMatch, MatchResolution, AncastSentence, _, _, _ = _ancast()
    if not (A.concept and B.concept):
        return {}
    dm = DocumentMatch()
    span = lambda al: {v: "%d-%d" % tuple(x) for v, x in al.items()}  # noqa: E731
    ta = AncastSentence(sent=" ".join(A.words), semantic_text=A.graph, alignment=span(A.align if align is None else align),
                        sent_num=k + 1, format="umr")
    tb = AncastSentence(sent=" ".join(B.words), semantic_text=B.graph, alignment=span(B.align), sent_num=k + 1, format="umr")
    if ta.invalid or tb.invalid:
        return {}
    res = MatchResolution(ta, tb, Cneighbor=dm.Cneighbor, sense_coefficient=dm.sense_coefficient,
                          separate_1_and_2=dm.separate_1_and_2, use_alignment=dm.use_alignment,
                          use_smatch_top=dm.use_smatch_top)
    m, taken = {}, set()
    for a, b in res.match_list01.items():
        if a in A.concept and b in B.concept and b not in taken:
            m[a] = b
            taken.add(b)
    return m


def changes(M, B, m, back, effective, label, other_label):
    """What annotation B of a sentence has differently from the version M, as changes of M:
    [{key, kind, where, base, other, changes, why}].

      kind, where   what differs and at which node or relation (as `differences` names them)
      base, other   what each has there (None: nothing)
      changes       the changes of M that make it as B has it: apply_change's operations and the
                    document-level ones, with M's variables; a new node is named "new-<B's name>"
                    until it is made
      why           why no change does it (then `changes` is empty): a person changes it by hand
      key           by which a decision about the difference is remembered: its kind, the version's
                    variables it is at, and what each of the two has there. A change elsewhere in
                    the sentence leaves it as it is; a change of what the version has there makes it
                    another difference

    m: {M's variable: B's}. back(v): M's name of B's node v (of any sentence), None when M has no
    counterpart. effective: {M's variable: (first, last)}, the words M's nodes are at, found ones
    included (M.align has only the ones somebody gave). label, other_label: a node of M, of B, of
    any sentence as a person reads it."""
    inv = {b: a for a, b in m.items()}
    out = []

    def add(kind, at, where, base, other, ops, why=None):
        out.append({"key": " | ".join(str(x) for x in (kind,) + tuple(at) + (base, other)), "kind": kind, "at": list(at), "where": where,
                    "base": base, "other": other, "changes": [] if why else ops, "why": why})

    for S, mine in ((M, True), (B, False)):
        if S.error:
            add("unreadable", (), "", S.error if mine else None, None if mine else S.error, [], "the graph cannot be read: %s" % S.error)
    if M.error or B.error:
        return out

    # a node only the version has
    for a in M.concept:
        if a not in m:
            add("node", (a,), M.text(a), M.text(a), None, [{"op": "delete_node", "var": a}],
                "it is the top of the graph: change the sentence by hand" if a == M.top else None)

    # the nodes both have
    span = lambda S, x: "%d-%d %s" % (x[0], x[1], " ".join(S.words[x[0] - 1:x[1]])) if x else "0-0"  # noqa: E731
    for a, b in m.items():
        if M.concept[a] != B.concept[b]:
            add("concept", (a,), M.text(a), M.concept[a], B.concept[b], [{"op": "rename_node", "var": a, "concept": B.concept[b]}])
        theirs = B.align.get(b)
        # words only found for the version's node are not a difference from a node given none
        if (theirs != effective.get(a)) if theirs else (a in M.align):
            add("alignment", (a,), M.text(a), span(M, effective.get(a)), span(B, theirs),
                [{"op": "set_span", "var": a, "span": list(theirs) if theirs else None}])
        xa = [(r, x) for s, r, x in M.attrs if s == a]
        xb = [(r, x) for s, r, x in B.attrs if s == b]
        for r in sorted({r for r, _ in xa + xb}):
            va, vb = sorted(x for q, x in xa if q == r), sorted(x for q, x in xb if q == r)
            if va != vb:
                add("attribute", (a,), M.text(a), ":%s %s" % (r, " ".join(va)) if va else None, ":%s %s" % (r, " ".join(vb)) if vb else None,
                    [{"op": "set_attribute", "var": a, "attribute": r, "value": vb[0] if vb else None}])

    # nodes only the other has: those joined to one another come together, hung from a node both have
    seen = set()
    for first in B.concept:
        if first in inv or first in seen:
            continue
        group, todo = [], [first]
        while todo:
            x = todo.pop(0)
            if x in seen:
                continue
            seen.add(x)
            group.append(x)
            todo += [q for s, _, q in B.rels if s == x and q not in inv] + [s for s, _, q in B.rels if q == x and s not in inv]
        inside = set(group)
        name = lambda b: "new-%s" % b  # noqa: E731
        ops, placed, used = [], set(), set()

        def put(b, parent, role):
            ops.append({"op": "add_node", "var": name(b), "concept": B.concept[b],
                        "span": list(B.align[b]) if b in B.align else None, "parent": parent, "role": role})
            placed.add(b)

        hang = next((e for e in B.rels if (e[0] in inv and e[2] in inside) or (e[2] in inv and e[0] in inside)), None)
        if hang is not None:
            s, r, x = hang
            used.add(hang)
            if x in inside:
                put(x, inv[s], r)
            else:
                put(s, inv[x], r + "-of")
            grew = True
            while grew:
                grew = False
                for e in B.rels:
                    s, r, x = e
                    if e in used:
                        continue
                    if s in placed and x in inside and x not in placed:
                        put(x, name(s), r)
                    elif x in placed and s in inside and s not in placed:
                        put(s, name(x), r + "-of")
                    else:
                        continue
                    used.add(e)
                    grew = True
            for b in group:
                if b in placed:
                    ops += [{"op": "set_attribute", "var": name(b), "attribute": r, "value": x} for s, r, x in B.attrs if s == b]
            ref = lambda x: name(x) if x in placed else inv.get(x)  # noqa: E731
            for e in B.rels:
                s, r, x = e
                if e not in used and (s in inside or x in inside) and ref(s) and ref(x):
                    ops.append({"op": "add_relation", "source": ref(s), "role": r, "target": ref(x)})
        under = (inv[hang[0]] if hang[0] in inv else inv[hang[2]],) if hang is not None else ()
        add("node", under, B.text(group[0]), None, ", ".join(B.text(b) for b in group), ops,
            None if hang is not None else "it is joined to no node the version has: change the sentence by hand")

    if M.top and B.top and m.get(M.top) != B.top:
        add("top", (), "", M.text(M.top), B.text(B.top), [], "the top of a graph is not changed by a change: change the sentence by hand")

    # the relations between nodes both have (one with a node only one has goes with that node)
    rels_m, rels_b, told = set(M.rels), set(B.rels), set()
    for s, r, x in M.rels:
        if s not in m or x not in m or (m[s], r, m[x]) in rels_b:
            continue
        where = "%s → %s" % (M.text(s), M.text(x))
        other = sorted(q for p, q, o in B.rels if p == m[s] and o == m[x] and (s, q, x) not in rels_m)
        if other:
            add("role", (s, x), where, ":" + r, ":" + other[0], [{"op": "delete_relation", "source": s, "role": r, "target": x},
                                                       {"op": "add_relation", "source": s, "role": other[0], "target": x}])
            told.add((m[s], other[0], m[x]))
        else:
            add("relation", (s, x), where, ":" + r, None, [{"op": "delete_relation", "source": s, "role": r, "target": x}])
    for s, r, x in B.rels:
        if s in inv and x in inv and (inv[s], r, inv[x]) not in rels_m and (s, r, x) not in told:
            add("relation", (inv[s], inv[x]), "%s → %s" % (M.text(inv[s]), M.text(inv[x])), None, ":" + r,
                [{"op": "add_relation", "source": inv[s], "role": r, "target": inv[x]}])

    # the document-level relations
    def doc_op(what, g, x, r, y):
        # (author :<strength> <event>) is written from the event's modal strength, and changed there
        if g == "modal" and x == "author":
            return [{"op": "set_attribute", "var": y, "attribute": "modstr", "value": None if what == "delete" else r}]
        return [{"op": "%s_doc_relation" % what, "group": g, "source": x, "relation": r, "target": y}]

    theirs = [(g, back(x), r, back(y), x, y) for g, x, r, y in B.relations]
    have = set(M.relations)
    there = {(g, x, r, y) for g, x, r, y, _, _ in theirs}
    only_b = [q for q in theirs if None in (q[1], q[3]) or q[:4] not in have]
    relabel = {(g, x, y): r for g, x, r, y, _, _ in only_b if x is not None and y is not None}
    for g, x, r, y in M.relations:
        if (g, x, r, y) in there:
            continue
        where = "%s: %s → %s" % (g, label(x), label(y))
        if (g, x, y) in relabel:
            r2 = relabel.pop((g, x, y))
            add("document-label", (g, x, y), where, ":" + r, ":" + r2, doc_op("set", g, x, r2, y))
        else:
            add("document", (g, x, y), where, ":" + r, None, doc_op("delete", g, x, r, y))
    for g, x, r, y, ox, oy in only_b:
        if x is None or y is None:
            add("document", (g, ox, oy), "%s: %s → %s" % (g, other_label(ox), other_label(oy)), None, ":" + r, [],
                "one of its nodes has no counterpart in the version: add the node first, or change the sentence by hand")
        elif relabel.get((g, x, y)) == r:
            add("document", (g, x, y), "%s: %s → %s" % (g, label(x), label(y)), None, ":" + r, doc_op("add", g, x, r, y))
    return out


def place_of(it):
    """The place a difference (an item of `changes`) is at: a node, a pair of nodes, the ends of a
    document-level relation; a node only some have is a place of its own. Two annotators'
    differences at one place are two readings of the same thing."""
    if it["kind"] == "node":
        return it["key"]
    return " | ".join([it["kind"].replace("-label", "")] + [str(x) for x in it["at"]]
                      + ([str(it["base"] or it["other"]).split(" ")[0]] if it["kind"] == "attribute" else []))


class Comparison:
    def __init__(self, annotations):
        self.names, self.sents = [], {}
        for it in annotations:
            name = str(it["name"])
            if name in self.sents:
                raise ValueError("two annotations are named %s" % name)
            self.names.append(name)
            self.sents[name] = [Sentence(b) for b in blocks(it["text"])]
        if len(self.names) < 2:
            raise ValueError("comparing takes at least two annotations")
        n = len(self.sents[self.names[0]])
        if not n:
            raise ValueError("%s: no sentences found" % self.names[0])
        for name in self.names[1:]:
            mine = self.sents[name]
            if len(mine) != n:
                raise ValueError("%s has %d sentences, %s has %d: they are not annotations of the same document"
                                 % (self.names[0], n, name, len(mine)))
            for k, (x, y) in enumerate(zip(self.sents[self.names[0]], mine)):
                if x.words != y.words:
                    raise ValueError("sentence %d: %s and %s do not have the same words" % (k + 1, self.names[0], name))
        self.n = n
        self.pairs = {(a, b): Pair(self.sents[a], self.sents[b])
                      for k, a in enumerate(self.names) for b in self.names[k + 1:]}
        # the document being moderated against an annotator's: {(annotator, sentence): (what the
        # moderated sentence was, AnCast's pairing of it with the annotator's)}
        self.kept = {}

    def _against(self, j, other, moderated):
        """{the moderated document's variable: `other`'s}, for sentence j as it is now."""
        M, effective = moderated(j)
        was = (M.graph, tuple(sorted(effective.items())))
        hit = self.kept.get((other, j))
        if not hit or hit[0] != was:
            hit = self.kept[(other, j)] = (was, pairing(M, self.sents[other][j], j, effective))
        return hit[1]

    def against(self, i, other, moderated):
        """What `other` has differently in sentence i from the document being moderated, as changes
        of it (`changes`), and `other`'s own annotation of the sentence with the moderated
        document's names for the nodes both have. moderated(j): the document's sentence j as it is
        now, (Sentence, {variable: the words it is at})."""
        i = int(i)
        if other not in self.sents:
            raise ValueError("no annotation by %s is being compared" % other)
        M, effective = moderated(i)
        B = self.sents[other][i]
        m = self._against(i, other, moderated)

        def sentence_of(v):
            k = VAR.match(str(v))
            j = int(k.group(1)) - 1 if k else -1
            return j if 0 <= j < self.n else None

        def back(v):
            j = sentence_of(v)
            if j is None:
                return None if VAR.match(str(v)) else v         # a constant is what it is
            return {b: a for a, b in self._against(j, other, moderated).items()}.get(v)

        def label(v):
            j = sentence_of(v)
            return moderated(j)[0].text(v) if j is not None else str(v)

        def other_label(v):
            j = sentence_of(v)
            return self.sents[other][j].text(v) if j is not None else str(v)

        # the other's text, read beside the version: its paired variables under the version's names
        names = {}
        for j in sorted({j for j in [i] + [sentence_of(v) for _, x, _, y in B.relations for v in (x, y)] if j is not None}):
            mine = set(moderated(j)[0].concept)
            paired = {b: a for a, b in self._against(j, other, moderated).items()}
            for b in self.sents[other][j].concept:
                names[b] = paired.get(b) or (b + "_" if b in mine else b)
        token = re.compile(r"(?<![\w-])(%s)(?![\w-])" % "|".join(re.escape(v) for v in sorted(names, key=len, reverse=True))) if names else None
        fix = lambda text: token.sub(lambda mt: names[mt.group(1)], text) if token else text  # noqa: E731
        return {"items": changes(M, B, m, back, effective, label, other_label),
                "text": {"graph": fix(B.graph), "document": fix(B.doc)}}

    def pair(self, a, b):
        if (a, b) not in self.pairs:
            raise ValueError("no comparison of %s with %s (the first is the one listed first)" % (a, b))
        return self.pairs[(a, b)]

    def summary(self):
        """The whole comparison, for the page: the annotators, for each pair its scores over the
        document, and for each sentence whether everybody has the same and each pair's F."""
        pairs = []
        for (a, b), p in self.pairs.items():
            per = [p.scores(i) for i in range(self.n)]
            pairs.append({"a": a, "b": b, **p.total, "same": sum(1 for s in per if s["same"]),
                          "sentences": [{"f": s["f"], "same": s["same"]} for s in per]})
        first = self.sents[self.names[0]]
        return {"names": self.names, "count": self.n, "pairs": pairs,
                "sentences": [{"text": " ".join(first[i].words), "same": all(p.same(i) for p in self.pairs.values()),
                               "has": {name: bool(self.sents[name][i].graph.startswith("(")) for name in self.names}}
                              for i in range(self.n)]}

    def sentence(self, i, a, b):
        """Sentence i as a and b annotated it, side by side."""
        i = int(i)
        p = self.pair(a, b)
        graph_b, doc_b = p.renamed(i)
        A = self.sents[a][i]
        return {"index": i, "a": {"name": a, "graph": A.graph, "document": A.doc},
                "b": {"name": b, "graph": graph_b, "document": doc_b},
                "scores": p.scores(i), "differences": p.differences(i)}

    def block(self, i, name, chosen):
        """Sentence i as `name` annotated it, to be put into the document being moderated, where
        sentence k is `chosen[k]`'s: a document-level relation with a node of another sentence
        names that node as its annotator did, and is left out when that annotator has no such node."""
        i = int(i)
        S = self.sents[name][i]
        relations, dropped = [], []
        for g, x, r, y in S.relations:
            ends = []
            for v in (x, y):
                k = VAR.match(v)
                j = int(k.group(1)) - 1 if k else i
                other = chosen.get(j) if j != i else None
                if other and other != name and other in self.sents:
                    p, forward = (self.pairs[(name, other)], True) if (name, other) in self.pairs else (self.pairs[(other, name)], False)
                    v = (p.forward if forward else p.back).get(v)
                ends.append(v)
            if None in ends:
                dropped.append("(%s :%s %s)" % (x, r, y))
            else:
                relations.append((g, ends[0], r, ends[1]))
        return {"index": i + 1, "graph": S.graph, "alignment": {v: list(a) for v, a in S.align.items()},
                "document": doc_text(i + 1, relations), "dropped": dropped}

    # -- adjudication by a model, in stages (moderate mode): what it is asked at each stage

    STAGES = (("concept", ("concept",)), ("nodes", ("node",)), ("attributes", ("attribute", "alignment")),
              ("relations", ("role", "relation")), ("document", ("document", "document-label")))

    def questions(self, i, stage, base, moderated, closed=()):
        """What a model adjudicating sentence i is asked at one stage: the places of that stage's
        kinds where an annotator other than `base` differs from the document being moderated,
        that a change can decide and that nobody has decided yet (`closed`: their keys).

          concept     nodes the annotators all have (AnCast pairs them) under different concepts
          nodes       nodes not all of them have: only the current version's, or only another's
          attributes  attributes and alignments of nodes they all have
          relations   relations between nodes they all have that not all of them have, or label differently
          document    document-level relations (temporal, modal, coref), by the same pairing of the
                      nodes over the whole document

        One question is one place: {"id", "kind", "where", "current", "same": the annotators who
        have what the version has there, "options": [{"who": the annotators who have it, "value",
        "keys", "changes"}]}; annotators who have the same there are one option. Returns {"questions", "candidates": the version being made and every
        annotator's own annotation of the sentence (and, for the document stage, the other
        sentences its relations reach), "text": the questions as the model reads them}."""
        i = int(i)
        kinds = dict(self.STAGES)[stage]
        closed = set(closed or ())
        others = [n for n in self.names if n != base]
        seen = {n: self.against(i, n, moderated) for n in self.names}
        # the annotators who read a place otherwise than the version being made does
        differ = {}
        for n in self.names:
            for it in seen[n]["items"]:
                differ.setdefault(place_of(it), set()).add(n)
        groups, order = {}, []
        for name in others:
            for it in seen[name]["items"]:
                if it["kind"] not in kinds or not it["changes"] or it["key"] in closed:
                    continue
                gid = place_of(it)
                if gid not in groups:
                    groups[gid] = {"id": gid, "kind": it["kind"], "where": it["where"], "current": it["base"],
                                   "same": [n for n in self.names if n not in differ.get(gid, ())], "options": []}
                    order.append(gid)
                same = next((o for o in groups[gid]["options"] if o["value"] == it["other"] and o["changes"] == it["changes"]), None)
                if same:
                    same["who"].append(name)
                    same["keys"].append(it["key"])
                else:
                    groups[gid]["options"].append({"who": [name], "value": it["other"], "keys": [it["key"]], "changes": it["changes"]})
        questions = [groups[g] for g in order]
        lines = []
        for k, q in enumerate(questions, 1):
            lines.append("%d. [%s] %s" % (k, q["kind"], q["where"] or "the sentence"))
            lines.append("   - %s: %s" % (", ".join(q["same"]) or "current", q["current"] if q["current"] is not None else "(nothing there)"))
            for o in q["options"]:
                lines.append("   - %s: %s" % (", ".join(o["who"]), o["value"] if o["value"] is not None else "(nothing there)"))
        M = moderated(i)[0]
        block = lambda title, graph, doc: "### %s\n\n```\n%s\n```\n\nDocument level:\n\n```\n%s\n```" % (title, graph or "(none)", doc or "(none)")  # noqa: E731
        parts = [block("The version being made (every decision so far is in it; a place not decided yet reads as one annotator has it, for now)", M.graph, M.doc)]
        parts += [block("%s's annotation" % n, seen[n]["text"]["graph"], seen[n]["text"]["document"]) for n in self.names]
        if stage == "document":
            # the other sentences these relations reach, as the current version has them
            reach = sorted({int(m.group(1)) - 1 for q in questions for o in q["options"] for c in o["changes"]
                            for v in (c.get("source"), c.get("target"), c.get("var")) for m in [VAR.match(str(v or ""))] if m} - {i})
            for j in reach:
                if 0 <= j < self.n:
                    Mj = moderated(j)[0]
                    parts.append("### Sentence %d (the version being made): %s\n\n```\n%s\n```" % (j + 1, " ".join(Mj.words), Mj.graph or "(none)"))
        return {"questions": questions, "candidates": "\n\n".join(parts), "text": "\n".join(lines) or "(nothing to decide)"}

    def mentions(self, k, name, i):
        """Whether `name`'s annotation of sentence k has a document-level relation with a node of sentence i."""
        return any(VAR.match(v) and int(VAR.match(v).group(1)) - 1 == int(i)
                   for _, x, _, y in self.sents[name][int(k)].relations for v in (x, y))

    def prompt(self, i, a, b):
        """What compare_annotations is given about sentence i: the two annotations, and the list of
        places where they differ."""
        s = self.sentence(i, a, b)
        one = lambda x, label: "### Annotation %s\n\n```\n%s\n```\n\nDocument level:\n\n```\n%s\n```" % (label, x["graph"] or "(none)", x["document"] or "(none)")  # noqa: E731
        diffs = ["%d. %s — %s: A has %s; B has %s" % (k + 1, d["kind"], d["where"] or "the sentence", d["a"] or "nothing", d["b"] or "nothing")
                 for k, d in enumerate(s["differences"])]
        return {"annotations": one(s["a"], "A") + "\n\n" + one(s["b"], "B") + "\n\n(B's variables are renamed to A's where the two nodes correspond.)",
                "differences": "\n".join(diffs) or "(none found by comparing the triples)"}
