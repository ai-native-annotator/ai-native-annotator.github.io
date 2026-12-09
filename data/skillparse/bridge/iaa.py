"""Several people's annotation of the same document, compared and adjudicated (Adjudicate mode).

Each annotation is a .umr file's text. Two annotations are compared with AnCast++ (Sun and Xue
2024; umr4nlp/ancast, vendored as it is released, run with its own defaults): for each sentence
it pairs the concepts of the two graphs by anchoring the ones that are alike and broadcasting
along their neighbours, and scores the labeled relations; over the document it scores the modal
dependencies, and the temporal and coreference relations by their closures, and gives a
comprehensive score. From its pairing of the nodes come the scores (per sentence AnCast's labeled
relation F; per document its sentence, modal, temporal, coreference and comprehensive F) and
whether a sentence is the same in every annotation.

Adjudicating goes from a draft: the document being adjudicated starts as one annotator's (the
base), and every annotator is compared with the draft as it is now (Comparison.against):

  changes   what one annotator has differently from the draft, each difference with the changes
            of the draft that take it (apply_change's operations, and the document-level ones)
  points    the same over all the annotators at once: every place where they do not all have
            what the draft has, with what each of them has there (its reading), the changes
            that give the draft an annotator's reading, and where the place is written in each
            text (so that the page can mark it). A point is named by where it is in the
            annotators' own files, so it stays the same point when the draft changes
  briefing  what a model is told to adjudicate a sentence: the draft, every annotation, the points

and, for the sentence put into the draft from one annotator, its document-level relations with the
variables of other sentences renamed to those of the annotator each of them was taken from.
"""
import re

import penman

from umr_load import blocks, DOC_GROUP, DOC_TRIPLE

CURRENT = None          # the comparison open in the page (Session.iaa_open), for the prompt of adjudicate (panel.py)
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


def _match(A, B, k, dm, align=None):
    """AnCast's match of two annotations of sentence k (0-based), with the settings of `dm` (a
    DocumentMatch); None when one of them has no graph AnCast can read. `align`: A's alignment
    to pair by, when it is more than A.align (words found for a node count here)."""
    _, MatchResolution, AncastSentence, _, _, _ = _ancast()
    if not (A.concept and B.concept):
        return None
    span = lambda al: {v: "%d-%d" % tuple(x) for v, x in al.items()}  # noqa: E731
    ta = AncastSentence(sent=" ".join(A.words), semantic_text=A.graph, alignment=span(A.align if align is None else align),
                        sent_num=k + 1, format="umr")
    tb = AncastSentence(sent=" ".join(B.words), semantic_text=B.graph, alignment=span(B.align), sent_num=k + 1, format="umr")
    if ta.invalid or tb.invalid:
        return None
    return MatchResolution(ta, tb, Cneighbor=dm.Cneighbor, sense_coefficient=dm.sense_coefficient,
                           separate_1_and_2=dm.separate_1_and_2, use_alignment=dm.use_alignment,
                           use_smatch_top=dm.use_smatch_top)


def _paired(res, A, B):
    """{A's variable: B's} of a match: each node of B once."""
    m, taken = {}, set()
    for a, b in (res.match_list01.items() if res else ()):
        if a in A.concept and b in B.concept and b not in taken:
            m[a] = b
            taken.add(b)
    return m


def pairing(A, B, k, align=None):
    """AnCast's pairing of two annotations of sentence k (0-based): {A's variable: B's}."""
    return _paired(_match(A, B, k, _ancast()[0](), align), A, B)


def same_graph(A, B):
    """Whether two annotations of a sentence are the same graph written with the same variables."""
    return (not A.error and not B.error and A.top == B.top and A.concept == B.concept
            and sorted(A.rels) == sorted(B.rels) and sorted(A.attrs) == sorted(B.attrs))


class Pair:
    """Annotator a's and annotator b's annotation of the document, compared by AnCast++ (a is its
    "test" side, b its "gold" side)."""

    def __init__(self, sa, sb):
        DocumentMatch, _, _, edges_temporal, edges_coref, divide = _ancast()
        self.sa, self.sb = sa, sb
        self.maps, self.sent = [], []
        dm = DocumentMatch()                # AnCast's own defaults, as its command line runs
        for k, (A, B) in enumerate(zip(sa, sb)):
            res = _match(A, B, k, dm)
            if res:
                dm.add_doct_info(res, test_doc=A.doc, gold_doc=B.doc)
                dm.macro_avg(res)
            self.maps.append(_paired(res, A, B))
            self.sent.append(round(float(res.lbd_fscore), 4) if res else None)
        p, r = dm.semantic_metric_precision.compute("lr"), dm.semantic_metric_recall.compute("lr")
        total = {"sent": divide(2 * p * r, p + r), "modal": dm.calculate_modal()[2],
                 "temporal": dm.calculate_TCTC("temporal", edges_temporal)[2],
                 "coref": dm.calculate_TCTC("coref", edges_coref)[2]}
        p, r = dm.semantic_metric_precision.compute("document"), dm.semantic_metric_recall.compute("document")
        total["comp"] = divide(2 * p * r, p + r)
        self.total = {k: round(float(v), 4) for k, v in total.items()}
        self.forward = {a: b for m in self.maps for a, b in m.items()}      # a's variable -> b's, all sentences
        self.back = {b: a for a, b in self.forward.items()}
        self.sames = [self._same(i) for i in range(len(self.maps))]

    def _same(self, i):
        """Whether the two annotations of sentence i are the same: graph, and document-level relations."""
        ra = self.sa[i].relations
        rb = [(g, self.back.get(x, x), r, self.back.get(y, y)) for g, x, r, y in self.sb[i].relations]
        return identical(self.sa[i], self.sb[i], self.maps[i]) and sorted(ra) == sorted(rb)

    def same(self, i):
        return self.sames[i]


def _joined(nodes, rels):
    """`nodes`, in their order, in groups of those joined to one another by the edges `rels`."""
    left, groups = set(nodes), []
    for first in nodes:
        if first not in left:
            continue
        group, todo = [], [first]
        while todo:
            x = todo.pop(0)
            if x not in left:
                continue
            left.discard(x)
            group.append(x)
            todo += [q for s, _, q in rels if s == x and q in left] + [s for s, _, q in rels if q == x and s in left]
        groups.append(group)
    return groups


def changes(M, B, m, back, effective, label, other_label):
    """What annotation B of a sentence has differently from the draft M, as changes of M:
    [{kind, place, where, base, other, keys, changes, why}].

      kind, where   what differs and at which node or relation
      base, other   what each has there, as a person reads it (None: nothing)
      keys          the same two as they are compared: what two annotators have at a place is the
                    same reading when their keys are equal
      place         where it is in the draft: ("concept", var), ("alignment", var), ("attribute",
                    var, name), ("node", "-", vars…: nodes only the draft has), ("node", "+", B's
                    vars…: nodes only B has), ("edge", source, target), ("top",), ("doc", group,
                    source, target), ("doc?", group, B's source, B's target: a relation with a
                    node the draft has no counterpart of), ("unreadable",)
      changes       the changes of M that make it as B has it there: apply_change's operations and
                    the document-level ones, with M's variables; a new node is named "new-<B's
                    name>" until it is made
      why           why no change does it (then `changes` is empty): a person changes it by hand

    m: {M's variable: B's}. back(v): M's name of B's node v (of any sentence), None when M has no
    counterpart. effective: {M's variable: (first, last)}, the words M's nodes are at, found ones
    included (M.align has only the ones somebody gave). label, other_label: a node of M, of B, of
    any sentence as a person reads it."""
    inv = {b: a for a, b in m.items()}
    out = []

    def add(kind, place, where, base, other, ops, why=None, keys=None):
        out.append({"kind": kind, "place": tuple(place), "where": where, "base": base, "other": other,
                    "keys": tuple(keys) if keys else (base, other), "changes": [] if why else ops, "why": why})

    for S, mine in ((M, True), (B, False)):
        if S.error:
            add("unreadable", ("unreadable",), "", S.error if mine else None, None if mine else S.error, [],
                "the graph cannot be read: %s" % S.error)
    if M.error or B.error:
        return out

    # nodes only the draft has: those joined to one another go together (the last ones first)
    for group in _joined([a for a in M.concept if a not in m], M.rels):
        rest = [a for a in group if a != M.top]
        add("node", ("node", "-") + tuple(group), M.text(group[0]), ", ".join(M.text(a) for a in group), None,
            [{"op": "delete_node", "var": a} for a in reversed(rest)],
            None if rest else "it is the top of the graph: change the sentence by hand", keys=("has", "none"))

    # the nodes both have
    span = lambda S, x: "%d-%d %s" % (x[0], x[1], " ".join(S.words[x[0] - 1:x[1]])) if x else "0-0"  # noqa: E731
    at = lambda x: "%d-%d" % tuple(x) if x else "0-0"  # noqa: E731
    for a, b in m.items():
        if M.concept[a] != B.concept[b]:
            add("concept", ("concept", a), M.text(a), M.concept[a], B.concept[b], [{"op": "rename_node", "var": a, "concept": B.concept[b]}])
        theirs = B.align.get(b)
        # words only found for the draft's node are not a difference from a node given none
        if (theirs != effective.get(a)) if theirs else (a in M.align):
            add("alignment", ("alignment", a), M.text(a), span(M, effective.get(a)), span(B, theirs),
                [{"op": "set_span", "var": a, "span": list(theirs) if theirs else None}], keys=(at(effective.get(a)), at(theirs)))
        xa = [(r, x) for s, r, x in M.attrs if s == a]
        xb = [(r, x) for s, r, x in B.attrs if s == b]
        for r in sorted({r for r, _ in xa + xb}):
            va, vb = sorted(x for q, x in xa if q == r), sorted(x for q, x in xb if q == r)
            if va != vb:
                add("attribute", ("attribute", a, r), M.text(a), ":%s %s" % (r, " ".join(va)) if va else None, ":%s %s" % (r, " ".join(vb)) if vb else None,
                    [{"op": "set_attribute", "var": a, "attribute": r, "value": vb[0] if vb else None}], keys=(" ".join(va), " ".join(vb)))

    # nodes only the other has: those joined to one another come together, hung from a node both have
    for group in _joined([b for b in B.concept if b not in inv], B.rels):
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
        add("node", ("node", "+") + tuple(group), B.text(group[0]), None, ", ".join(B.text(b) for b in group), ops,
            None if hang is not None else "it is joined to no node the draft has: change the sentence by hand", keys=("none", "has"))

    if M.top and B.top and m.get(M.top) != B.top:
        add("top", ("top",), "", M.text(M.top), B.text(B.top), [], "the top of a graph is not changed by a change: change the sentence by hand",
            keys=(M.top, inv.get(B.top) or "?" + B.top))

    # the relations between two nodes both have (one with a node only one has goes with that node)
    roles = lambda rs: " ".join(":" + r for r in rs) or None  # noqa: E731
    ends = []
    for s, x in [(s, x) for s, _, x in M.rels if s in m and x in m] + [(inv[s], inv[x]) for s, _, x in B.rels if s in inv and x in inv]:
        if (s, x) not in ends:
            ends.append((s, x))
    for s, x in ends:
        mine = sorted(r for p, r, q in M.rels if p == s and q == x)
        theirs = sorted(r for p, r, q in B.rels if p == m[s] and q == m[x])
        drop, more = [r for r in mine if r not in theirs], [r for r in theirs if r not in mine]
        if drop or more:
            add("role" if drop and more else "relation", ("edge", s, x), "%s → %s" % (M.text(s), M.text(x)), roles(mine), roles(theirs),
                [{"op": "delete_relation", "source": s, "role": r, "target": x} for r in drop]
                + [{"op": "add_relation", "source": s, "role": r, "target": x} for r in more], keys=(" ".join(mine), " ".join(theirs)))

    # the document-level relations
    def doc_op(what, g, x, r, y):
        # (author :<strength> <event>) is written from the event's modal strength, and changed there
        if g == "modal" and x == "author":
            return {"op": "set_attribute", "var": y, "attribute": "modstr", "value": None if what == "delete" else r}
        return {"op": "%s_doc_relation" % what, "group": g, "source": x, "relation": r, "target": y}

    theirs = [(g, back(x), r, back(y), x, y) for g, x, r, y in B.relations]
    between = []
    for g, x, y in [(g, x, y) for g, x, _, y in M.relations] + [(g, x, y) for g, x, _, y, _, _ in theirs if x is not None and y is not None]:
        if (g, x, y) not in between:
            between.append((g, x, y))
    for g, x, y in between:
        mine = [r for G, X, r, Y in M.relations if (G, X, Y) == (g, x, y)]
        other = [r for G, X, r, Y, _, _ in theirs if (G, X, Y) == (g, x, y)]
        drop, more = [r for r in mine if r not in other], [r for r in other if r not in mine]
        if drop or more:
            relabel = min(len(drop), len(more))
            add("document-label" if relabel else "document", ("doc", g, x, y), "%s: %s → %s" % (g, label(x), label(y)), roles(mine), roles(other),
                [doc_op("set", g, x, more[k], y) for k in range(relabel)] + [doc_op("delete", g, x, r, y) for r in drop[relabel:]]
                + [doc_op("add", g, x, r, y) for r in more[relabel:]], keys=(" ".join(sorted(mine)), " ".join(sorted(other))))
    for g, x, r, y, ox, oy in theirs:
        if x is None or y is None:
            add("document", ("doc?", g, ox, oy), "%s: %s → %s" % (g, other_label(ox), other_label(oy)), None, ":" + r, [],
                "one of its nodes has no counterpart in the draft: add the node first, or change the sentence by hand", keys=("", r))
    return out


def moderated_of(engine):
    """moderated(j): sentence j of the open document (the draft) as it is now, to compare an
    annotator's with: (Sentence, {variable: the words it is at}). The sentence's own alignment is
    what somebody gave its nodes; words only found for a node are in the second."""
    seen = {}

    def moderated(j):
        if j not in seen:
            g = engine.graph(int(j), auto_align=False)
            given, at = {}, {}
            for n in g["nodes"]:
                lo, hi = (int(x) for x in str(n["align"]).split("-"))
                if lo:
                    at[n["var"]] = (lo, hi)
                    if not n.get("settled"):
                        given[n["var"]] = [lo, hi]
            seen[j] = (Sentence({"words": g["tokens"], "graph": g["penman"] if g["nodes"] else "",
                                 "align": given, "doc": g["document"] or ""}), at)
        return seen[j]
    return moderated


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
        # the draft against an annotator's: {(annotator, sentence): (what the draft's sentence
        # was, AnCast's pairing of it with the annotator's, the pairing the other way)}
        self.kept = {}

    def between(self, a, b, j):
        """{a's variable: b's} for sentence j, as the two annotators were paired when they were compared."""
        if (a, b) in self.pairs:
            return self.pairs[(a, b)].maps[j]
        return {y: x for x, y in self.pairs[(b, a)].maps[j].items()}

    def _against(self, j, other, moderated, inverse=False):
        """{the draft's variable: `other`'s} for sentence j as it is now (inverse: the other way).
        A draft sentence that is still an annotator's own is not paired again: it is paired as
        that annotator was."""
        M, effective = moderated(j)
        was = (M.graph, tuple(sorted(effective.items())))
        hit = self.kept.get((other, j))
        if not hit or hit[0] != was:
            B = self.sents[other][j]
            source = next((name for name in [other] + self.names if same_graph(M, self.sents[name][j])), None)
            if source == other:
                m = {v: v for v in M.concept}
            elif source:
                m = dict(self.between(source, other, j))
            else:
                m = pairing(M, B, j, effective)
            hit = self.kept[(other, j)] = (was, m, {b: a for a, b in m.items()})
        return hit[2 if inverse else 1]

    def _sentence_of(self, v):
        k = VAR.match(str(v))
        j = int(k.group(1)) - 1 if k else -1
        return j if 0 <= j < self.n else None

    def against(self, i, other, moderated):
        """What `other` has differently in sentence i from the draft, as changes of it (`changes`),
        and `other`'s own annotation of the sentence with the draft's names for the nodes both
        have: {"items", "text": {graph, document}, "names": {other's variable: as it is shown},
        "m": {the draft's variable: other's}}. moderated(j): the draft's sentence j as it is now."""
        i = int(i)
        if other not in self.sents:
            raise ValueError("no annotation by %s is being compared" % other)
        M, effective = moderated(i)
        B = self.sents[other][i]
        m = self._against(i, other, moderated)

        def back(v):
            j = self._sentence_of(v)
            if j is None:
                return None if VAR.match(str(v)) else v         # a constant is what it is
            return self._against(j, other, moderated, inverse=True).get(v)

        def label(v):
            j = self._sentence_of(v)
            return moderated(j)[0].text(v) if j is not None else str(v)

        def other_label(v):
            j = self._sentence_of(v)
            return self.sents[other][j].text(v) if j is not None else str(v)

        # the other's text, read beside the draft: its paired variables under the draft's names
        names = {}
        for j in sorted({j for j in [i] + [self._sentence_of(v) for _, x, _, y in B.relations for v in (x, y)] if j is not None}):
            mine = set(moderated(j)[0].concept)
            paired = self._against(j, other, moderated, inverse=True)
            for b in self.sents[other][j].concept:
                names[b] = paired.get(b) or (b + "_" if b in mine else b)
        token = re.compile(r"(?<![\w-])(%s)(?![\w-])" % "|".join(re.escape(v) for v in sorted(names, key=len, reverse=True))) if names else None
        fix = lambda text: token.sub(lambda mt: names[mt.group(1)], text) if token else text  # noqa: E731
        return {"items": changes(M, B, m, back, effective, label, other_label),
                "text": {"graph": fix(B.graph), "document": fix(B.doc)}, "names": names, "m": m}

    def points(self, i, moderated):
        """Every place of sentence i where the annotators do not all have what the draft has:
        {"points": [point], "texts": {annotator: {graph, document}}}. A point is

          id        its name, from where it is in the annotators' own files (the first annotator
                    who has the place, and that annotator's variables): the same point however
                    the draft changes
          kind, where   what differs, and at which node or relation, as a person reads it
          current   {key, text}: what the draft has there now
          readings  {annotator: {key, text}}: what each has there; equal keys are the same
                    reading; null for an annotator who has no such place (a relation between
                    nodes one of which that annotator does not have)
          take      {annotator: [changes]}: the changes of the draft that give it that annotator's
                    reading (none for a reading the draft has)
          why       {annotator: why no change does it}
          marks     {"": [where it is in the draft's text], annotator: [where in that annotator's
                    text, as the page shows it]}: {t: "node", var} · {t: "attr", var, attr} ·
                    {t: "edge", a, b} · {t: "doc", group, a, b}
        """
        i = int(i)
        M, _ = moderated(i)
        views = {name: self.against(i, name, moderated) for name in self.names}

        def own(v):
            """A variable of the draft (of any sentence) as the first annotator who has the node names it."""
            j = self._sentence_of(v)
            if j is None:
                return str(v)
            for name in self.names:
                b = self._against(j, name, moderated).get(v)
                if b:
                    return "%s:%s" % (name, b)
            return "draft:%s" % v

        def has(name, v):
            """Whether the annotator has a counterpart of the draft's node v (a constant: always)."""
            j = self._sentence_of(v)
            return j is None or v in self._against(j, name, moderated)

        points, by = [], {}

        def point(pid, kind, where, current, scope=None, others=None):
            """The point named pid, made when it is first met. What an annotator with no difference
            there has: others(annotator), or the draft's own reading when scope(annotator) says
            the annotator has the place at all."""
            if pid not in by:
                by[pid] = {"id": pid, "kind": kind, "where": where, "current": current, "readings": {}, "take": {}, "why": {},
                           "marks": {"": []}, "_rest": others or (lambda name: dict(current) if scope(name) else None)}
                points.append(by[pid])
            return by[pid]

        def mark(p, name, marks):
            had = p["marks"].setdefault(name, [])
            had += [x for x in marks if x not in had]

        def told(p, name, it, marks=()):
            """Annotator `name`'s difference `it` is part of point p."""
            had = p["readings"].get(name)
            p["readings"][name] = {"key": it["keys"][1] if not had else "%s %s" % (had["key"], it["keys"][1]),
                                   "text": it["other"] if not had else ", ".join(x for x in (had["text"], it["other"]) if x) or None}
            p["take"][name] = p["take"].get(name, []) + it["changes"]
            if it["why"]:
                p["why"][name] = it["why"]
            mark(p, name, marks)

        def spread(p, spot, *nodes):
            """`spot` is where point p is in the draft's text, and in the text of every annotator who has `nodes`."""
            mark(p, "", spot)
            for name in self.names:
                if all(has(name, v) for v in nodes):
                    mark(p, name, spot)

        order = {name: k for k, name in enumerate(self.names)}
        nothing = lambda name: {"key": "none", "text": None}  # noqa: E731

        # nodes some annotators have and the draft does not: the same nodes of two annotators are one point
        extra = []          # [{"members": {(annotator, variable)}, "items": [(annotator, item)]}]
        for name in self.names:
            for it in views[name]["items"]:
                if it["place"][:2] != ("node", "+"):
                    continue
                group = it["place"][2:]
                hit = next((c for c in extra if any(self.between(y, name, i).get(v) in group for y, v in c["members"] if y != name)), None)
                if hit is None:
                    hit = {"members": set(), "items": []}
                    extra.append(hit)
                hit["members"].update((name, v) for v in group)
                hit["items"].append((name, it))
        for c in extra:
            first = min((name for name, _ in c["items"]), key=order.get)
            mine = next(v for v in self.sents[first][i].concept if (first, v) in c["members"])
            p = point("node|%s:%s" % (first, mine), "node", self.sents[first][i].text(mine), {"key": "none", "text": None}, others=nothing)
            for name, it in c["items"]:
                told(p, name, it, [{"t": "node", "var": views[name]["names"].get(v, v)} for v in it["place"][2:]])

        for name in self.names:
            view = views[name]
            for it in view["items"]:
                place = it["place"]
                cls = place[0]
                now = {"key": it["keys"][0], "text": it["base"]}
                if cls == "unreadable":
                    mine = it["base"] is not None
                    p = point("unreadable|%s" % ("draft" if mine else name), "unreadable", "", {"key": "error" if mine else "", "text": it["base"]},
                              others=lambda other: None)
                    if not mine:
                        told(p, name, it)
                elif cls == "node" and place[1] == "-":
                    group = place[2:]
                    # named by the first annotator who has any of them, and the first of them in that annotator's own text
                    first = next((y for y in self.names if any(has(y, a) for a in group)), None)
                    if first:
                        theirs = [self._against(i, first, moderated)[a] for a in group if has(first, a)]
                        pid = "node|%s:%s" % (first, next(v for v in self.sents[first][i].concept if v in theirs))
                    else:
                        pid = "node|draft:%s" % group[0]

                    def holder(other, group=group):
                        got = [a for a in group if has(other, a)]
                        if not got:
                            return nothing(other)
                        S, m = self.sents[other][i], self._against(i, other, moderated)
                        return {"key": "has" if len(got) == len(group) else "part", "text": ", ".join(S.text(m[a]) for a in got)}
                    p = point(pid, "node", it["where"], now, others=holder)
                    told(p, name, it)
                    mark(p, "", [{"t": "node", "var": a} for a in group])
                    for other in self.names:
                        mark(p, other, [{"t": "node", "var": a} for a in group if has(other, a)])
                elif cls in ("concept", "alignment", "attribute"):
                    a = place[1]
                    p = point("|".join((cls, own(a)) + place[2:]), it["kind"], it["where"], now, scope=lambda other, a=a: has(other, a))
                    told(p, name, it)
                    spread(p, [{"t": "attr", "var": a, "attr": place[2]}] if cls == "attribute" else [{"t": "node", "var": a}], a)
                elif cls == "top":
                    p = point("top", "top", "", now, scope=lambda other: bool(self.sents[other][i].top))
                    told(p, name, it, [{"t": "node", "var": view["names"].get(self.sents[name][i].top)}])
                    mark(p, "", [{"t": "node", "var": M.top}])
                elif cls == "edge":
                    s, x = place[1:]
                    p = point("edge|%s|%s" % (own(s), own(x)), it["kind"], it["where"], now, scope=lambda other, s=s, x=x: has(other, s) and has(other, x))
                    if it["kind"] == "role":
                        p["kind"] = "role"
                    told(p, name, it)
                    spread(p, [{"t": "edge", "a": s, "b": x}], s, x)
                elif cls == "doc":
                    g, x, y = place[1:]
                    p = point("doc|%s|%s|%s" % (g, own(x), own(y)), it["kind"], it["where"], now, scope=lambda other, x=x, y=y: has(other, x) and has(other, y))
                    if it["kind"] == "document-label":
                        p["kind"] = "document-label"
                    told(p, name, it)
                    spread(p, [{"t": "doc", "group": g, "a": x, "b": y}], x, y)
                elif cls == "doc?":
                    g, ox, oy = place[1:]
                    ends = []
                    for v in (ox, oy):
                        j = self._sentence_of(v)
                        mine = None if j is None else self._against(j, name, moderated, inverse=True).get(v)
                        ends.append(own(mine) if mine else str(v) if j is None else "%s:%s" % (name, v))
                    p = point("doc?|%s|%s|%s" % (g, ends[0], ends[1]), "document", it["where"], {"key": "", "text": None}, others=lambda other: None)
                    told(p, name, it, [{"t": "doc", "group": g, "a": view["names"].get(ox, ox), "b": view["names"].get(oy, oy)}])

        for p in points:
            rest = p.pop("_rest")
            for name in self.names:
                if name not in p["readings"]:
                    p["readings"][name] = rest(name)
            p["readings"] = {name: p["readings"][name] for name in self.names}
        return {"points": points, "texts": {name: views[name]["text"] for name in self.names}}

    def briefing(self, i, moderated):
        """What a model is given to adjudicate sentence i: {"annotations": the draft and every
        annotator's annotation, "points": the points, numbered as `points` lists them}."""
        res = self.points(i, moderated)
        M, _ = moderated(int(i))
        one = lambda title, graph, doc: "### %s\n\n```\n%s\n```\n\nDocument level:\n\n```\n%s\n```" % (title, graph or "(none)", doc or "(none)")  # noqa: E731
        parts = [one("The draft (the merged version as it is now)", M.graph, M.doc)]
        parts += [one("Annotator %s" % name, res["texts"][name]["graph"], res["texts"][name]["document"]) for name in self.names]
        parts.append("(Each annotator's variables are renamed to the draft's wherever the two nodes correspond.)")
        lines = []
        for k, p in enumerate(res["points"]):
            said = lambda r: "(has no such place)" if r is None else r["text"] or "nothing"  # noqa: E731
            lines.append("%d. %s — %s: the draft has %s; %s" % (k + 1, p["kind"], p["where"] or "the sentence", said(p["current"]),
                                                               "; ".join("%s has %s" % (name, said(p["readings"][name])) for name in self.names)))
        return {"annotations": "\n\n".join(parts), "points": "\n".join(lines) or "(no point: the annotators all have what the draft has)"}

    def summary(self):
        """The whole comparison, for the page: the annotators, for each pair its scores over the
        document, and for each sentence whether everybody has the same and each pair's F."""
        pairs = [{"a": a, "b": b, **p.total, "same": sum(p.sames), "sentences": [{"f": f, "same": s} for f, s in zip(p.sent, p.sames)]}
                 for (a, b), p in self.pairs.items()]
        first = self.sents[self.names[0]]
        return {"names": self.names, "count": self.n, "pairs": pairs,
                "sentences": [{"text": " ".join(first[i].words), "same": all(p.sames[i] for p in self.pairs.values()),
                               "has": {name: bool(self.sents[name][i].graph.startswith("(")) for name in self.names}}
                              for i in range(self.n)]}

    def block(self, i, name, chosen):
        """Sentence i as `name` annotated it, to be put into the draft, where sentence k is
        `chosen[k]`'s: a document-level relation with a node of another sentence names that node
        as its annotator did, and is left out when that annotator has no such node."""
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

    def mentions(self, k, name, i):
        """Whether `name`'s annotation of sentence k has a document-level relation with a node of sentence i."""
        return any(VAR.match(v) and int(VAR.match(v).group(1)) - 1 == int(i)
                   for _, x, _, y in self.sents[name][int(k)].relations for v in (x, y))
