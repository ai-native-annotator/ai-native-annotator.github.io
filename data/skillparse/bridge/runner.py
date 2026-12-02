"""A procedure (a registry.yaml and its skills) run one step at a time, as the page drives it.

It does what SkillParseUMR's src/runner.py does, split so that a person is in the loop:

  - a step is made but not run until someone clicks it, and a finished step must be confirmed
    (or corrected) before the next step of its episode can start: an episode never runs on by
    itself, though different items can each run their next step at the same time;
  - a kind: jev step hands the page its closed questions (Jev or Haiku answers them, by skill)
    and is finished when the page sends the answers back; a kind: agent step hands it the
    skill.md prompt and tools, and is finished by the model's answer (Runner.complete);
  - any step's output can be replaced by a person, and everything below it is redone;
  - a wave's context windows (`range`) can be changed per wave before running.

Runner holds the state every other part of the engine works on (registry_engine.py puts the
parts together): `eps` (wave -> item -> episode, an episode's `nodes` being its steps), `doc`,
`reg`, `windows`. What a wave reads is worktree.py; what is written from the steps, output.py.
"""
import json
import os
import re
import traceback

from common import (CONVERT, FS, GENERATE, GENERATE_WAVE, NOT_BUILT, ROLE_OF, SENTENCE_WAVE, SKILLS, TOKENIZER, TYPER,
                    StepError, jsonable, new_id, node_key, ref_id, unconfirmed, under)
from prompts import HINT_KEY, HINT_LABEL, HINT_RULE, KNOWN_HEAD, SYSTEM, emit_schema, prompt_value, retry_note
from tools import load_module, purge_modules, skill_files, skill_tools, tool_spec


class Runner:
    kind = "registry"

    def __init__(self, sid, path, doc_path, lang):
        import registry as R
        from umrinputhandler import UMRInputHandler
        self.R = R
        purge_modules()
        self.sid = sid
        self.path = path
        self.reg = R.Registry.load(path)
        self.panel = self._load_panel()                # registry user_panel: the right pane's skills
        self.panel_runs = {}                           # (panel skill, sentence) -> its last run
        self.doc = UMRInputHandler(lang=lang).read(doc_path)
        self.waves = {w.name: w for w in self.reg.waves}
        self.order = [w.name for w in self.reg.waves]
        self.eps = {w: {} for w in self.order}       # wave -> item index -> episode
        self.windows = {}                           # (wave, var) -> [start, stop]
        self.gens = {}                              # (wave, i, node id) -> a jev skill's generator
        self.modules = {}
        self.loading = False                        # umr_load: a person's tree, made without limits
        self.partial = False                        # trees are read as far as they are (_as_they_are)
        self.loaded = None                          # what umr_load reported
        self.refs = {}                              # sentence index -> {variable: node name} (umr_load)
        self.assembled = {}                         # output.py: the assembled document, kept while the page only reads
        self.reading = False                        # sp_bridge.call: the page is only reading

    # -- description

    def describe(self):
        R = self.R

        def expr(e):
            if isinstance(e, R.Window):
                return {"window": str(e.source), "range": [e.start, e.stop], "pick": ".".join(e.pick) or None}
            return str(e)

        waves = []
        for w in self.reg.waves:
            waves.append({
                "name": w.name, "start": w.start, "parallel": w.parallel, "max_depth": w.max_depth,
                "max_nodes": w.max_nodes,
                "for_each": {k: str(v) for k, v in w.for_each.items()},
                "context": {k: expr(v) for k, v in w.context.items()},
                "input": {k: expr(v) for k, v in w.input.items()},
                "windows": [{"var": k, "where": where, "source": str(v.source), "range": [v.start, v.stop],
                             "override": self.windows.get((w.name, k))}
                            for where, d in (("context", w.context), ("input", w.input))
                            for k, v in d.items() if isinstance(v, R.Window)],
            })
        skills = []
        for s in self.reg.skills.values():
            files = skill_files(s.path)
            skills.append({"name": s.name, "kind": s.kind, "input": jsonable(s.input), "emit": jsonable(s.emit),
                           "store": s.store, "files": files,
                           "rules": [self._rule_text(r) for r in self.reg.rules(s.name)]})
        shared = [os.path.relpath(os.path.join(os.path.dirname(self.path), f), FS)
                  for f in sorted(os.listdir(os.path.dirname(self.path)))
                  if f.endswith((".py", ".yaml")) and f != "registry.yaml"]
        shared.append(os.path.relpath(self.path, FS))
        shared.append(os.path.relpath(os.path.join(SKILLS, "tools", "propbank.py"), FS))
        panel = [{"name": n, "title": e.get("title") or n, "kind": e["skill"].kind, "role": e.get("role"),
                  "review": e.get("review"), "modes": e.get("modes"), "scope": e.get("scope") or "sentence", "input": jsonable(e["skill"].input),
                  "emit": jsonable(e["skill"].emit), "files": skill_files(e["skill"].path)} for n, e in self.panel.items()]
        return {"engine": self.kind, "skillset": self.sid, "waves": waves, "skills": skills, "user_panel": panel,
                "shared_files": shared, "doc": self._doc()}

    def _doc(self):
        return {"id": self.doc.doc_id, "lang": self.doc.lang,
                "sents": [{"index": s.index, "text": s.text, "tokens": s.tokenized_text} for s in self.doc.sents]}

    def _rule_text(self, r):
        when = " and ".join("%s %s %s" % (".".join(c.left.attrs) or str(c.left), "!=" if c.negate else "==", c.value)
                            for c in r.when)
        short = ("each %s: " % r.each[0] if r.each else "") + r.run + (" if " + when if when else "")
        parts = []
        if r.when:
            parts.append("when " + " and ".join("%s %s %r" % (c.left, "!=" if c.negate else "==", c.value)
                                                for c in r.when))
        if r.each:
            parts.append("each %s in %s" % (r.each[0], r.each[1]))
        parts.append("run " + r.run)
        parts.append("(" + ", ".join("%s=%s" % (k, v) for k, v in r.input.items()) + ")")
        if r.edge:
            parts.append("edge " + str(r.edge))
        return {"run": r.run, "text": " ".join(parts), "short": short}

    # -- episodes and nodes

    def items(self, w):
        out = []
        for i, it in enumerate(self._items(w, quiet=True)):
            ep = self.eps[w].get(i)
            label = self.doc.sents[i].text if i < len(self.doc.sents) else str(i)
            st = "new"
            if ep:
                sts = [n["status"] for n in ep["nodes"].values()]
                st = ("error" if ep["error"] or "error" in sts else
                      "review" if any(unconfirmed(n) for n in ep["nodes"].values()) else
                      "pending" if "pending" in sts or "running" in sts else "done")
                if ep.get("stale"):
                    st += "+stale"
            out.append({"index": i, "label": label, "status": st,
                        "nodes": len(ep["nodes"]) if ep else 0})
        return out

    def start(self, w, i):
        """(Re)make episode i of wave w from init_input; its root is pending."""
        wave = self.waves[w]
        missing = self.needs(w, i)
        ep = {"index": i, "context": {}, "nodes": {}, "error": None, "stale": False}
        self.eps[w][i] = ep
        self._drop_gens(w, i)
        if missing:
            ep["error"] = "needs " + ", ".join("%s #%d" % (a, b + 1) for a, b in missing[:8]) + \
                          (" ..." if len(missing) > 8 else "") + " first"
            ep["missing"] = missing
            return self.episode(w, i)
        try:
            ctx, inp = self._context(w, i)
        except Exception as e:
            ep["error"] = "%s: %s" % (type(e).__name__, e)
            return self.episode(w, i)
        ep["context"] = ctx
        # a wave may start with several skills side by side (document: modal, temporal, coref), each
        # the first step of its own tree: steps 1, 2, 3; one start is step 0
        starts = wave.start if isinstance(wave.start, list) else [wave.start]
        for k, s in enumerate(starts):
            self._make(w, ep, s, inp, None, None, k + 1 if len(starts) > 1 else 0)
        self._mark_stale(w, i)
        return self.episode(w, i)

    def _make(self, w, ep, skill, inp, parent, edge, position):
        wave = self.waves[w]
        depth = parent["depth"] + 1 if parent else 0
        if wave.max_depth is not None and depth > wave.max_depth:
            return "depth %d is over max_depth %d" % (depth, wave.max_depth)
        if wave.max_nodes is not None and len(ep["nodes"]) >= wave.max_nodes:
            return "episode already has max_nodes %d" % wave.max_nodes
        a = None if self.loading else parent        # a loaded tree may repeat a part on purpose
        while a:
            if a["skill"] == skill and a["input"] == inp:
                return "same skill and input as node %s" % a["id"]
            a = ep["nodes"].get(a["parent"]) if a["parent"] is not None else None
        nid = new_id(parent["id"] if parent else None, skill, position)
        if nid in ep["nodes"]:
            return "step %s already exists" % nid
        ep["nodes"][nid] = {"id": nid, "skill": skill, "input": jsonable(inp), "parent": parent["id"] if parent else None,
                            "edge": jsonable(edge), "depth": depth, "status": "pending", "output": None,
                            "stored": {}, "error": None, "rounds": [], "prompt": None, "human": False,
                            "children": [], "dropped": [], "rules": [], "machine_output": None,
                            "confirmed": False, "hint": ""}
        self._made = nid
        return None

    def _ep(self, w, i):
        ep = self.eps[w].get(int(i))
        if not ep:
            raise StepError("episode %s #%d has not been started" % (w, int(i) + 1))
        return ep

    def _node(self, w, i, nid):
        ep = self._ep(w, i)
        if nid not in ep["nodes"]:
            raise StepError("no node %s" % nid)
        return ep, ep["nodes"][nid]

    def _inputs(self, ep, node):
        out = {**ep["context"], **node["input"]}
        if node["skill"] == CONVERT and isinstance(ep.get("index"), int):
            # convert checks the alignment against the sentence's tokens as they are now: web-uz cuts
            # them in its first step (tokenizer), and its wave's context has none of its own
            out["token_sent"] = [[k, t] for k, t in enumerate(self.doc.sents[ep["index"]].tokenized_text, 1)]
        if node["skill"] == GENERATE and isinstance(ep.get("index"), int):
            out["before"] = self._before(ep["index"])
        return out

    def _before(self, i):
        """What a generation of sentence i (or of sentences from i on) is given of the document so far:
        every sentence before it that has a graph, as it is now (corrections included), with its
        document-level annotation: [{sentence, text, graph, document}]. prompt_value writes each
        under its heading, the graph and the annotation each in a block."""
        from umroutputhandler import EMPTY
        return [{"sentence": x.index, "text": x.text, "graph": part["graph"], "document": part["document"]}
                for x, part in list(zip(self.doc.sents, self._assembled()))[:int(i)] if part["graph"] != EMPTY % x.index]

    def _skill_module(self, skill):
        path = os.path.join(skill.path, skill.name + ".py")
        mtime = os.stat(path).st_mtime_ns
        key = (path, mtime)
        if key not in self.modules:
            self.modules[key] = load_module(path, "skill_rules.%s" % skill.name)
        return self.modules[key]

    def _hint_label(self):
        return HINT_LABEL.get(self.doc.lang, HINT_LABEL["en"])

    def step(self, w, i, nid, hint=None):
        """Start running a pending node (or run a finished one again). Returns what the page must
        do next: {"done": node} | {"need": "jev", ...} | {"need": "llm", ...}. A hint (a person's
        note on what the step got wrong) is kept on the node and goes into every later run of it;
        an empty hint removes it."""
        ep, node = self._node(w, i, nid)
        if hint is not None:
            node["hint"] = str(hint).strip()
        if node["status"] == "pending":
            busy = self.running(w, i)
            if busy:
                raise StepError("step %s is still running" % ", ".join(busy))
            wait = self.awaiting(w, i)
            if wait:
                raise StepError("confirm step %s first" % ", ".join(wait))
        else:
            self.reset(w, i, nid)
        skill = self.reg.skills[node["skill"]]
        inputs = self._inputs(ep, node)
        node["rounds"] = []
        node["error"] = None
        node["status"] = "running"     # until _finish or _fail: no other step of the episode starts
        try:
            if skill.kind == "rule":
                out = self._skill_module(skill).run(**inputs)
                return self._finish(w, ep, node, out)
            if skill.kind == "jev":
                gen = self._skill_module(skill).run(**inputs)
                self.gens[(w, int(i), nid)] = gen
                try:
                    req = next(gen)
                except StopIteration as done:
                    return self._finish(w, ep, node, done.value)
                return self._ask(w, i, node, req)
            # agent: skill.md as SkillCallable.prompt_parts builds it, the system prompt of
            # scripts/run_experiment.py, the tools skill_callable._load finds; the answer comes back
            # through the output tool (pydantic-ai's final_result), validated against emit
            node["known"] = self._known(ep, node) if "outside" in skill.emit else None
            node["prompt"] = self._agent_prompt(skill, inputs, node.get("hint"), node["known"])
            node["tool_calls"] = []
            node["retried"] = False
            return self._llm_request(node, skill)
        except Exception as e:
            return self._fail(w, ep, node, e)

    def _known(self, ep, node):
        """The nodes of the episode's sentence a step can point at in `outside` (web): every step
        but this one, by the name of the node it stands for, with its full span and its concept;
        a placeholder whose node is not built yet is there too."""
        rows = []
        for n in sorted(ep["nodes"].values(), key=lambda n: node_key(n["id"])):
            if n is node:
                continue
            o = n.get("output") if n["status"] == "ok" else None
            o = o if isinstance(o, dict) else {}
            if n["skill"] == TYPER and n["status"] == "ok" and o.get("type") != "stop" and ref_id(n) in ep["nodes"]:
                continue                    # the step it started has the row
            g = (o.get("graph") or {}).get("nodes") or [] if isinstance(o.get("graph"), dict) else []
            if g and isinstance(g[0], dict):
                concept = str(g[0].get("concept", ""))
            elif o.get("relation") and o.get("relation") != "none":
                concept = str(o["relation"])
            else:
                concept = NOT_BUILT
            rows.append({"node": ref_id(n), "text": str((n["input"] or {}).get("text") or ""), "concept": concept})
        return rows

    def _agent_prompt(self, skill, inputs, hint=None, known=None):
        """{system, instructions, input}: skill.md filled in and cut at "## Input" behind the
        "# Output Format" line, then (web) the table of the sentence's nodes so far when the skill
        has an `outside`, then the hint."""
        with open(os.path.join(skill.path, "skill.md"), encoding="utf-8") as f:
            md = f.read()
        values = {k: prompt_value(v) for k, v in inputs.items()}
        fields = ", ".join('"%s"' % k for k in skill.emit)
        head = "# Output Format\nYou must produce a JSON object with exactly these fields: %s.\n\n" % fields
        cut = md.rfind("\n## Input\n")
        if cut < 0:
            instructions, user = head + md.format(**values), ""
        else:
            instructions, user = head + md[:cut].format(**values), md[cut:].format(**values)
        if known is not None:
            cell = lambda x: str(x).replace("|", "\\|").replace("\n", " ")  # noqa: E731
            table = ["| node | text | concept |", "|---|---|---|"] + [
                "| %s | %s | %s |" % (cell(r["node"]), cell(r["text"]), cell(r["concept"])) for r in known]
            user = user.rstrip("\n") + "\n\n" + KNOWN_HEAD + "\n\n" + ("\n".join(table) if known else "(none yet)") + "\n"
        system = SYSTEM
        if hint:
            user = user.rstrip("\n") + "\n\n" + self._hint_label() + hint + "\n"
            system = SYSTEM + " " + HINT_RULE
        return {"system": system, "instructions": instructions, "input": user}

    def input_markdown(self, w, i, nid):
        """A step's input as Markdown, for the page: an agent skill's "## Input" as the model gets
        it; for a jev or rule skill, each value written the same way."""
        ep, node = self._node(w, i, nid)
        skill = self.reg.skills[node["skill"]]
        inputs = self._inputs(ep, node)
        if skill.kind == "agent":
            known = (node.get("known") if node["status"] != "pending" and node.get("known") is not None
                     else self._known(ep, node)) if "outside" in skill.emit else None
            return self._agent_prompt(skill, inputs, node.get("hint"), known)["input"].strip("\n")
        lines = ["## Input", ""]
        for k, v in inputs.items():
            text = prompt_value(v)
            lines += ["**%s**:" % k, "", text, ""] if "\n" in text else ["**%s**: %s" % (k, text)]
        return "\n".join(lines).strip("\n")

    def _ask(self, w, i, node, req):
        state = jsonable(req.get("state"))
        if node.get("hint"):
            key = HINT_KEY.get(self.doc.lang, HINT_KEY["en"])
            state = {**state, key: node["hint"]} if isinstance(state, dict) else {"state": state, key: node["hint"]}
        node["rounds"].append({"state": state, "questions": jsonable(req.get("questions")), "answers": None})
        return {"need": "jev", "node": node["id"], "skill": node["skill"], "round": len(node["rounds"]),
                "state": node["rounds"][-1]["state"], "questions": node["rounds"][-1]["questions"]}

    def answer(self, w, i, nid, answers):
        """The answers to the node's latest Jev round."""
        ep, node = self._node(w, i, nid)
        gen = self.gens.get((w, int(i), nid))
        if gen is None:
            raise StepError("node %s is not waiting for Jev" % nid)
        node["rounds"][-1]["answers"] = answers
        try:
            req = gen.send(answers)
        except StopIteration as done:
            self.gens.pop((w, int(i), nid), None)
            return self._finish(w, ep, node, done.value)
        except Exception as e:
            self.gens.pop((w, int(i), nid), None)
            return self._fail(w, ep, node, e)
        return self._ask(w, i, node, req)

    def _llm_request(self, node, skill, retry=None):
        p = node["prompt"]
        return {"need": "llm", "node": node["id"], "skill": node["skill"], "system": p["system"],
                "instructions": p["instructions"], "input": p["input"] + (retry or ""),
                "emit": jsonable(skill.emit), "schema": emit_schema(skill.emit),
                "tools": [tool_spec(t) for t in skill_tools(skill.path)],
                "retry": bool(retry), "role": ROLE_OF.get(node["skill"], "haiku")}

    # -- an answer comes back

    def complete(self, w, i, nid, output, model=None):
        """A model's JSON answer for an agent node (and which model gave it). An answer that does
        not fit emit is sent back once with what is wrong (agent.run's retries=1), then the node
        is in error."""
        ep, node = self._node(w, i, nid)
        if model:
            node["model"] = str(model)
        skill = self.reg.skills[node["skill"]]
        try:
            self._check_emit(skill, output)
            self._check_fragment(output)
            self._check_outside(node, output)
            self._check_event_attrs(output)
        except Exception as e:
            if not node.get("retried"):
                node["retried"] = True
                node["problems"] = [str(e)]
                retry = retry_note(e, output)
                return self._llm_request(node, skill, retry)
        try:
            return self._finish(w, ep, node, output)
        except Exception as e:
            return self._fail(w, ep, node, e)

    def fail(self, w, i, nid, error):
        """The page could not get an answer (no key, network, refused): the node is in error."""
        ep, node = self._node(w, i, nid)
        self._drop_gens(w, i, nid)
        node["status"] = "error"
        node["error"] = str(error)
        return self.episode(w, i)

    def _fail(self, w, ep, node, e):
        node["status"] = "error"
        node["error"] = "%s: %s" % (type(e).__name__, e)
        node["trace"] = traceback.format_exc()[-3000:]
        return {"done": True, "node": node["id"], "status": "error", "error": node["error"]}

    @staticmethod
    def _check_event_attrs(out):
        """An aspect or modstr attribute (predicate: on the event node) has one of UMR's values."""
        from umr_load import ASPECTS, MODSTRS
        g = out.get("graph") if isinstance(out, dict) and isinstance(out.get("graph"), dict) else {}
        bad = []
        for a in g.get("attrs") or []:
            if not (isinstance(a, (list, tuple)) and len(a) == 3):
                continue
            role, value = str(a[1]).lstrip(":"), str(a[2]).strip('"')
            if role == "aspect" and value not in ASPECTS:
                bad.append("aspect %r (one of: %s)" % (value, ", ".join(ASPECTS)))
            elif role in ("modstr", "modal-strength") and value not in MODSTRS:
                bad.append("modstr %r (one of: %s)" % (value, ", ".join(MODSTRS)))
        if bad:
            raise StepError("attrs: " + "; ".join(bad))

    @staticmethod
    def _check_fragment(out):
        """A fragment's variables are its own names for its nodes, placeholders and outside items:
        each names one thing. (They are renamed when the .umr is written; a document relation
        names one as "<sentence>:<step>/<var>", so it is told apart from other steps' by the step.)"""
        if not isinstance(out, dict) or not isinstance(out.get("graph"), dict):
            return
        names = [x.get("var") for x in out["graph"].get("nodes") or [] if isinstance(x, dict)]
        names += [x.get("var") for k in ("open", "outside") for x in out.get(k) or [] if isinstance(x, dict) and x.get("var")]
        twice = sorted({v for v in names if names.count(v) > 1})
        if twice:
            raise StepError("each variable names one node, placeholder or outside item; used more than once: %s"
                            % ", ".join(map(str, twice)))

    @staticmethod
    def _check_outside(node, out):
        """Each `outside` item names a node of the table the step was given (web)."""
        known = node.get("known")
        if known is None or not isinstance(out, dict) or not isinstance(out.get("outside"), list):
            return
        names = {r["node"] for r in known}
        bad = [x for x in out["outside"] if not (isinstance(x, dict) and str(x.get("node", "")).strip() in names)]
        if bad:
            raise StepError("each outside item must name a node of the table \"Nodes of this sentence so far\" "
                            "by its `node` (one of: %s); not %s" % (", ".join(sorted(names, key=node_key)) or "none",
                                                                  json.dumps(jsonable(bad), ensure_ascii=False)[:300]))

    def _check_emit(self, skill, out):
        if not isinstance(out, dict):
            raise StepError("the output is not an object")
        missing = [k for k in skill.emit if k not in out]
        if missing:
            raise StepError("the output has no " + ", ".join(missing))
        clean = {}
        for k, t in skill.emit.items():
            v = out[k]
            if isinstance(t, list):
                if self.loading and v == "none":
                    pass            # a loaded file can leave a choice empty (umr_load: modstr)
                elif v not in t:
                    raise StepError("%s = %r is not one of %s" % (k, v, ", ".join(map(str, t))))
            elif t in ("list[str]", "list[int]", "list[float]", "list[dict]") and not isinstance(v, list):
                raise StepError("%s must be a list" % k)
            elif t == "dict" and not isinstance(v, dict):
                raise StepError("%s must be an object" % k)
            elif t == "str" and not isinstance(v, str):
                raise StepError("%s must be a string" % k)
            clean[k] = v
        return jsonable(clean)

    def _finish(self, w, ep, node, out, human=False):
        """Store the output and make the children the dispatcher asks for (runner._dispatch)."""
        R = self.R
        skill = self.reg.skills[node["skill"]]
        try:
            out = self._check_emit(skill, out)
        except Exception as e:
            return self._fail(w, ep, node, e)
        if not human:
            node["machine_output"] = out
        node["output"] = out
        node["human"] = human
        node["confirmed"] = human      # a person's output is confirmed by being written
        node["stored"] = {k: out[k] for k in skill.store}
        names = {**ep["context"], **node["input"], self.reg.emit_name(node["skill"]): out}
        children = []
        node["rules"] = []
        try:
            for n, rule in enumerate(self.reg.rules(node["skill"])):
                if not R.holds(rule, names):
                    continue
                node["rules"].append(n)
                items = [{rule.each[0]: x} for x in R.evaluate(rule.each[1], names)] if rule.each else [{}]
                for item in items:
                    scope = {**names, **item}
                    inp = {k: R.evaluate(e, scope) for k, e in rule.input.items()}
                    edge = R.evaluate(rule.edge, scope) if rule.edge else None
                    children.append((rule.run, inp, edge))
        except R.ExpressionError as e:
            return self._fail(w, ep, node, e)
        node["status"] = "ok"
        node["children"], node["dropped"] = [], []
        for position, (s, inp, edge) in enumerate(children):
            why = self._make(w, ep, s, inp, node, edge, position)
            if why:
                node["dropped"].append({"skill": s, "input": jsonable(inp), "reason": why})
            else:
                node["children"].append(self._made)
        self._mark_stale(w, ep["index"])
        if node["skill"] == TOKENIZER and not self.loading:
            try:
                self._set_tokens(ep["index"], out.get("tokens"))
            except StepError as e:
                return self._fail(w, ep, node, e)
        if node["skill"] == CONVERT and not self.loading:
            node["applied"] = self._apply_generated(ep["index"], out)
        return {"done": True, "node": node["id"], "status": "ok", "children": node["children"]}

    def _set_tokens(self, i, tokens, mark=True):
        """The tokenizer's tokens (web-uz, wave 0) become sentence i's: every span after counts them.
        They must hold every character of the sentence but its spaces, in order."""
        sent = self.doc.sents[int(i)]
        tokens = [str(t) for t in tokens or [] if str(t).strip()]
        if not tokens or any(re.search(r"\s", t) for t in tokens):
            raise StepError("the tokens are empty or have spaces in them")
        if "".join(tokens) != re.sub(r"\s+", "", sent.text):
            raise StepError("the tokens are not the sentence (%s)" % " | ".join(tokens)[:300])
        if list(sent.tokenized_text) != tokens:
            sent.tokenized_text = tokens
            for w in (self.order if mark else []):
                if w != GENERATE_WAVE:
                    self._mark_stale(w, int(i))

    def _tokens_from_steps(self):
        """After a restore: each sentence takes the tokens its tokenizer step gave (the document file
        has the first ones)."""
        for i, ep in (self.eps.get(GENERATE_WAVE) or {}).items():
            for n in ep["nodes"].values():
                if n["skill"] == TOKENIZER and n["status"] == "ok" and isinstance(n.get("output"), dict):
                    try:
                        self._set_tokens(i, n["output"].get("tokens"), mark=False)
                    except StepError:
                        pass

    def _apply_generated(self, i, out):
        """Wave 0: sentence i's checked graph into the sentence and document waves (their episodes
        for the sentence are made again), each step tagged "generated"."""
        import umr_load
        try:
            rep = umr_load.load_generated(self, i, out.get("graph", ""), out.get("alignment") or {},
                                          out.get("document", ""))
        except Exception as e:
            return {"steps": 0, "problems": ["%s: %s" % (type(e).__name__, e)]}
        return {"steps": rep["steps"], "problems": rep["problems"][:20]}

    # -- a person's corrections, and what runs next

    def _descendants(self, ep, nid):
        return [k for k in ep["nodes"] if under(k, nid)]

    def _drop_gens(self, w, i, nid=None):
        for key in list(self.gens):
            if key[0] == w and key[1] == int(i) and (nid is None or key[2] == nid or under(key[2], nid)):
                del self.gens[key]

    def reset(self, w, i, nid):
        """Forget the node's output and everything under it; it is pending again."""
        ep, node = self._node(w, i, nid)
        for k in self._descendants(ep, nid):
            del ep["nodes"][k]
        self._drop_gens(w, i, nid)
        node.update(status="pending", output=None, stored={}, error=None, rounds=[], prompt=None, human=False,
                    children=[], dropped=[], rules=[], tool_calls=[], retried=False, problems=[],
                    confirmed=False, loaded=False, model=None,
                    doubts=[])      # what the model doubted was about the answer that is gone
        self._mark_stale(w, int(i))
        return self.episode(w, i)

    def set_output(self, w, i, nid, output):
        """A person's output for the node: it replaces the model's, and the steps under it are made
        again from it. A step under it that is made again with the same skill, input and edge (the
        edit did not change what it gets: document's temporal and coref under modal, a placeholder
        whose text stayed) is kept as it was, with everything under it."""
        ep, node = self._node(w, i, nid)
        machine = node.get("machine_output")
        old = node.get("output")
        before = {k: ep["nodes"].pop(k) for k in self._descendants(ep, nid)}
        self._drop_gens(w, i, nid)
        res = self._finish(w, ep, node, output, human=True)
        node["machine_output"] = machine
        kept = []
        for c in list(node.get("children") or []):
            was, now = before.get(c), ep["nodes"].get(c)
            if was and now and was["status"] != "running" and all(
                    jsonable(was.get(k)) == jsonable(now.get(k)) for k in ("skill", "input", "edge")):
                ep["nodes"][c] = was
                for k, n in before.items():
                    if under(k, c):
                        ep["nodes"][k] = n
                kept.append(c)
        if kept:
            node["kept_children"] = kept
        if w == SENTENCE_WAVE and not self.loading and node["status"] == "ok":
            node["doc_followed"] = self.follow_doc_refs(i, node, old, node.get("output"))
        return res

    def _mark_stale(self, w, i):
        later = self.order[self.order.index(w) + 1:]
        for o in later:
            for k, ep in self.eps[o].items():
                if k >= i:
                    ep["stale"] = True

    def confirm(self, w, i, nid):
        """A person says the node's output is right: the episode's next step may run."""
        ep, node = self._node(w, i, nid)
        if node["status"] != "ok":
            raise StepError("step %s has no output to confirm" % nid)
        node["confirmed"] = True
        return self.episode(w, i)

    def awaiting(self, w, i):
        """Finished steps of the episode that nobody has confirmed (an error counts: it must be
        re-run or corrected)."""
        ep = self.eps[w].get(int(i))
        if not ep:
            return []
        return [n["id"] for n in sorted(ep["nodes"].values(), key=lambda n: node_key(n["id"])) if unconfirmed(n)]

    def running(self, w, i):
        ep = self.eps[w].get(int(i))
        return [n["id"] for n in ep["nodes"].values() if n["status"] == "running"] if ep else []

    def next_step(self, w, i):
        """What runs next in the episode: {"node": id}, {"running": [ids]}, {"awaiting": [ids]} or
        {"done": True}."""
        busy = self.running(w, i)
        if busy:
            return {"running": busy}
        wait = self.awaiting(w, i)
        if wait:
            return {"awaiting": wait}
        nid = self.next_pending(w, i)
        return {"node": nid} if nid else {"done": True}

    def pending(self, w, i):
        """Pending nodes not already waiting for an answer, breadth first."""
        ep = self.eps[w].get(int(i))
        if not ep:
            return []
        pend = [n for n in ep["nodes"].values() if n["status"] == "pending"
                and (w, int(i), n["id"]) not in self.gens]
        pend.sort(key=lambda n: (n["depth"], node_key(n["id"])))
        return [n["id"] for n in pend]

    def next_pending(self, w, i):
        p = self.pending(w, i)
        return p[0] if p else None

    # -- an episode and a step, as the page shows them

    def episode(self, w, i):
        ep = self.eps[w].get(int(i))
        items = self._items(w, quiet=True)
        label = self.doc.sents[int(i)].text if int(i) < len(self.doc.sents) else ""
        if not ep:
            return {"wave": w, "index": int(i), "label": label, "started": False, "nodes": [],
                    "needs": [list(x) for x in self.needs(w, int(i))]}
        nodes = []
        for n in sorted(ep["nodes"].values(), key=lambda n: node_key(n["id"])):
            skill = self.reg.skills[n["skill"]]
            stop = n["skill"] == TYPER and n["status"] == "ok" and (n.get("output") or {}).get("type") == "stop"
            nodes.append({"id": n["id"], "shown": ref_id(n) if stop else n["id"], "skill": n["skill"],
                          "kind": skill.kind, "edge": n["edge"],
                          "depth": n["depth"], "status": n["status"], "human": n["human"],
                          "parent": n["parent"], "text": n["input"].get("text") if isinstance(n["input"], dict) else None,
                          "summary": self._summary(n), "waiting": (w, int(i), n["id"]) in self.gens,
                          "error": n["error"], "confirmed": bool(n.get("confirmed")), "hint": n.get("hint") or "",
                          "loaded": bool(n.get("loaded")), "origin": n.get("origin") or ""})
        return {"wave": w, "index": int(i), "label": label, "started": True, "error": ep["error"],
                "stale": ep.get("stale", False), "context": jsonable(ep["context"]), "nodes": nodes,
                "needs": [list(x) for x in ep.get("missing", [])], "count": len(items),
                "awaiting": self.awaiting(w, i)}

    @staticmethod
    def _summary(n):
        o = n["output"]
        if not o:
            return ""
        if "type" in o:
            return str(o["type"])
        if "relation" in o:
            return str(o["relation"])
        g = o.get("graph")
        if isinstance(g, dict) and g.get("nodes"):
            return " ".join(str(x.get("concept")) for x in g["nodes"][:4])
        if "relations" in o:
            return "%d relations" % len(o["relations"])
        if "span" in o:
            return str(o["span"])
        return ""

    def node(self, w, i, nid):
        ep, n = self._node(w, i, nid)
        skill = self.reg.skills[n["skill"]]
        files = skill_files(skill.path)
        calls = self._simulated_tools(n) + (n.get("tool_calls") or [])
        return {**jsonable({k: v for k, v in n.items() if k != "trace"}), "tool_calls": jsonable(calls),
                "kind": skill.kind,
                "emit": jsonable(skill.emit), "files": files, "context_keys": list(ep["context"]),
                "trace": n.get("trace"), "waiting": (w, int(i), nid) in self.gens,
                "input_md": self._input_md(w, i, nid),
                "tool_specs": [tool_spec(t) for t in skill_tools(skill.path)]}

    def _input_md(self, w, i, nid):
        try:
            return self.input_markdown(w, i, nid)
        except Exception:             # a skill.md being edited may not format: show the JSON
            return None

    def set_window(self, w, var, rng):
        if rng is None:
            self.windows.pop((w, var), None)
        else:
            self.windows[(w, var)] = [int(rng[0]), int(rng[1])]
        return self.describe()

    def reload(self):
        """After a skill file changed: forget loaded modules (jevlib included); started
        episodes keep their outputs until they are re-run."""
        self.modules.clear()
        purge_modules()
        import registry as R
        self.reg = R.Registry.load(self.path)
        self.panel = self._load_panel()
        return True
