"""The work as it is kept and handed on: the snapshot the browser stores and puts back, the
steps as training examples, and the plain export.

The snapshot's form has a number (common.SNAPSHOT, the page's WORK_VERSION): work kept in
another form is not read.
"""
from common import SNAPSHOT, StepError, jsonable, node_key, under


class Kept:

    def export(self):
        return {"skillset": self.sid, "doc": self._doc(), "windows": [[w, v, r] for (w, v), r in self.windows.items()],
                "episodes": {w: {str(i): {k: v for k, v in ep.items() if k != "missing"}
                                 for i, ep in eps.items()} for w, eps in self.eps.items()}}

    def training(self, unconfirmed=False):
        """One training example per finished step, for every wave: what the step was given (the
        episode's context and the step's input) and what it gave back (its output; a person's
        when they edited it). No skill.md, prompt or tool calls: only the step's name says which
        task it is. Steps not confirmed yet are left out unless `unconfirmed`; a step from a
        loaded file counts as confirmed."""
        records, left = [], 0
        for w in self.order:
            for i in sorted(self.eps[w]):
                ep = self.eps[w][i]
                for nid in sorted(ep["nodes"], key=node_key):
                    n = ep["nodes"][nid]
                    if n["status"] != "ok" or n["output"] is None:
                        continue
                    if not n.get("confirmed") and not unconfirmed:
                        left += 1
                        continue
                    rec = {"doc": self.doc.doc_id, "lang": self.doc.lang, "wave": w, "item": int(i) + 1,
                           "step": nid, "skill": n["skill"], "context": ep["context"], "input": n["input"],
                           "output": n["output"],
                           "source": "loaded" if n.get("loaded") else "human" if n["human"] else "model",
                           "confirmed": bool(n.get("confirmed"))}
                    if n.get("model"):
                        rec["model"] = n["model"]
                    if n.get("hint"):
                        rec["hint"] = n["hint"]
                    if n.get("known") is not None:
                        rec["sentence_nodes"] = n["known"]   # the table of the sentence's nodes it was given
                    machine = n.get("machine_output")
                    if n["human"] and machine is not None and machine != n["output"]:
                        rec["model_output"] = machine      # what the model wrote before the person's edit
                    records.append(jsonable(rec))
        return {"records": records, "left_out": left}

    def snapshot(self):
        """The work so far, to keep and restore: every wave's episodes (their steps with outputs,
        confirmations, hints, Jev rounds, prompts, tool calls) and the window settings. Kept small:
        an episode's first step has the wave's init input, made again on restore (a document
        step's is whole trees), and a long text that recurs (a skill.md prompt, a question) is
        written once, in `texts`."""
        texts, seen = [], {}

        def pack(x):
            if isinstance(x, str) and len(x) >= 300:
                if x not in seen:
                    seen[x] = len(texts)
                    texts.append(x)
                return {"$t": seen[x]}
            if isinstance(x, dict):
                return {k: pack(v) for k, v in x.items()}
            if isinstance(x, list):
                return [pack(v) for v in x]
            return x

        eps = {}
        for w, by_i in self.eps.items():
            eps[w] = {}
            for i, ep in by_i.items():
                ep = jsonable(ep)
                for n in ep["nodes"].values():
                    if n["parent"] is None:
                        n["input"] = None
                eps[w][str(i)] = pack(ep)
        return {"version": SNAPSHOT, "skillset": self.sid, "doc": self.doc.doc_id,
                "windows": [[w, v, r] for (w, v), r in self.windows.items()], "texts": texts, "eps": eps,
                "refs": {str(k): v for k, v in self.refs.items()}}

    def restore(self, state):
        """Put a snapshot back. A step that was running when it was taken is pending again (the
        model's answer never came); each episode's context and first input are made again from
        the restored work, earlier waves first."""
        if state.get("version") != SNAPSHOT:
            raise StepError("this work was kept by an earlier version of the page and cannot be restored")
        texts = state.get("texts") or []

        def unpack(x):
            if isinstance(x, dict):
                if set(x) == {"$t"}:
                    return texts[x["$t"]]
                return {k: unpack(v) for k, v in x.items()}
            if isinstance(x, list):
                return [unpack(v) for v in x]
            return x

        self.windows = {(w, v): [int(r[0]), int(r[1])] for w, v, r in state.get("windows") or []}
        self.refs = {int(k): v for k, v in (state.get("refs") or {}).items()}
        self.gens.clear()
        self.eps = {w: {} for w in self.order}
        for w, eps in (state.get("eps") or {}).items():
            if w not in self.eps:
                continue
            for i, ep in eps.items():
                ep = unpack(ep)
                # a step of a skill the registry no longer has (it can be edited) goes, with what is under it
                gone = [k for k, n in ep.get("nodes", {}).items() if n.get("skill") not in self.reg.skills]
                for k in gone:
                    for j in [j for j in ep["nodes"] if j == k or under(j, k)]:
                        ep["nodes"].pop(j, None)
                for n in ep.get("nodes", {}).values():
                    n["children"] = [c for c in n.get("children") or [] if c in ep["nodes"]]
                    if n.get("status") == "running":
                        n["status"] = "pending"
                ep["missing"] = [tuple(x) for x in ep.get("missing") or []]
                self.eps[w][int(i)] = ep
        self._tokens_from_steps()          # before the contexts: they read the tokens
        for w in self.order:
            for i, ep in self.eps[w].items():
                if ep.get("error"):
                    continue
                try:
                    with self._as_they_are():
                        ctx, inp = self._context(w, i)
                except Exception as e:
                    ep["error"] = "could not be restored (%s: %s); restart it" % (type(e).__name__, e)
                    continue
                ep["context"] = ctx
                for n in ep["nodes"].values():
                    if n["parent"] is None and n["input"] is None:
                        n["input"] = jsonable(inp)
        return self.describe()
