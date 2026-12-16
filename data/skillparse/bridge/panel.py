"""The skills of the right pane (registry `user_panel`): run outside the waves, on a sentence
or on the whole document, with a person's comment.

  local_change / global_change   propose changes of a graph (changes.py tries and applies them);
                                 global_change is expert mode's assistant: it also answers and
                                 discusses (given the conversation so far), and notes questions
  umr_generate_doc               writes several sentences in one answer; distribute_generated
                                 puts each where wave 0 would have put it
  compare_annotations            explains how two annotators differ (moderate mode; iaa.py)

Each entry is written in the registry like a skill; its `input` picks from Panel.panel_values.
"""
import json
import os
import re

from common import CONVERT, GENERATE, GENERATE_WAVE, PANEL_KEYS, TOKENIZER, StepError, jsonable
from prompts import emit_schema, prompt_value, retry_note
from tools import skill_tools, tool_spec


class Panel:

    def _load_panel(self):
        """registry.yaml's user_panel: {name: {"skill": Skill, "title", "role", "review", "modes"}},
        in the file's order. Each entry is written like a skill (path, kind, input, emit)."""
        import yaml
        with open(self.path, encoding="utf-8") as f:
            data = yaml.safe_load(f) or {}
        raw = data.get("user_panel") or {}
        if not isinstance(raw, dict):
            raise StepError("user_panel: must be a mapping")
        specs = {n: {k: v for k, v in s.items() if k not in PANEL_KEYS} for n, s in raw.items() if isinstance(s, dict)}
        errors = []
        skills = self.R._build_skills(specs, os.path.dirname(self.path), errors) if specs else {}
        if errors:
            raise StepError("user_panel: " + "; ".join(errors))
        return {n: dict({k: raw[n].get(k) for k in PANEL_KEYS}, skill=skills[n]) for n in skills}

    def _panel(self, name):
        entry = self.panel.get(name)
        if not entry:
            raise StepError("the registry's user_panel has no %s" % name)
        return entry

    def skill_guide(self, name):
        """call_skill: one skill of the procedure (or of the right pane) as the model may read it."""
        name = str(name or "").strip()
        skill = self.reg.skills.get(name) or (self.panel.get(name) or {}).get("skill")
        if not skill:
            return "No skill %r. The skills: %s" % (name, ", ".join(list(self.reg.skills)))
        head = ("# %s (kind: %s)\nIt is given: %s\nIt decides (its output): %s\n\n"
                % (name, skill.kind, json.dumps(jsonable(skill.input), ensure_ascii=False),
                   json.dumps(jsonable(skill.emit), ensure_ascii=False)))
        if skill.kind == "agent":
            with open(os.path.join(skill.path, "skill.md"), encoding="utf-8") as f:
                md = f.read()
            cut = md.rfind("\n## Input\n")
            body = (md[:cut] if cut >= 0 else md).replace("{{", "{").replace("}}", "}")
        else:
            body = ""
            path = os.path.join(skill.path, name + ".py")
            if os.path.exists(path):
                with open(path, encoding="utf-8") as f:
                    src = f.read()
                m = re.match(r'\s*(?:#[^\n]*\n\s*)*[rubRUB]*("""|\'\'\')(.*?)\1', src, re.S)
                body = m.group(2).strip() if m else ""
            body = body or "(its code says nothing about what it does)"
        return (head + body)[:30000]

    def panel_values(self, i, comment="", upto=None, keys=None, pair=None, given=None):
        """The values a user_panel skill may take as input (its registry `input` picks them, `keys`):
        about sentence i (sentence, tokens, tree, variables, graph, index), about the whole
        document (document: every sentence with its tokens, graph and alignment), for generating
        sentences i..upto at once (sentences, before, sentence_skill: how this procedure writes one
        sentence), and comment, lang."""
        i = int(i)
        upto = i if upto is None else int(upto)
        sent = self.doc.sents[i]
        numbered = lambda x: prompt_value([[k + 1, t] for k, t in enumerate(x.tokenized_text)])  # noqa: E731
        drawn = []

        def g():                    # the sentence's graph, made once and only when a value needs it
            if not drawn:
                drawn.append(self.graph(i, auto_align=False))
            return drawn[0]

        def document():
            out = []
            for x, part in zip(self.doc.sents, self._assembled()):
                align = ", ".join("%s %s" % va for va in part["align"] if va[1] != "0-0")
                out.append("### Sentence %d\n\n%s\n\nTokens: %s\n\n```\n%s\n```\n\nAlignment: %s\n\nDocument level:\n\n```\n%s\n```"
                           % (x.index, x.text, numbered(x), part["graph"], align or "(none)", part["document"] or "(none)"))
            return "\n\n".join(out)


        values = {
            "sentence": lambda: sent.text, "tokens": lambda: numbered(sent), "index": lambda: sent.index,
            "tree": lambda: self.tree_markdown(i, g()), "variables": lambda: self.variables_markdown(g()),
            "graph": lambda: g()["penman"] or "(empty)", "comment": lambda: str(comment or "").strip(),
            "lang": lambda: self.doc.lang, "document": document, "before": lambda: prompt_value(self._before(i)),
            "sentence_skill": lambda: self.skill_guide(GENERATE),
            "sentences": lambda: "\n\n".join("### Sentence %d\n\nSentence: %s\nTokens, each with its number: %s"
                                               % (x.index, x.text, numbered(x)) for x in self.doc.sents[i:upto + 1]),
        }
        if pair:                    # two annotators' annotation of the sentence (moderate mode; iaa.py)
            import iaa
            if iaa.CURRENT is None:
                raise StepError("no annotations are being compared")
            compared = iaa.CURRENT.prompt(i, *pair)
            values.update(annotations=lambda: compared["annotations"], differences=lambda: compared["differences"])
        # what the page worked out for this run and hands over as it is (moderate mode's
        # adjudication: the stage, the candidates and the questions come from iaa_questions)
        for k in self.GIVEN_VALUES:
            if given and k in given:
                values[k] = lambda k=k: str(given[k])
            else:
                values.setdefault(k, lambda: "(none)")
        return {k: v() for k, v in values.items() if keys is None or k in keys}

    GIVEN_VALUES = ("stage", "candidates", "questions", "adjudicated", "earlier", "history")
    PANEL_VALUES = ("sentence", "tokens", "index", "tree", "variables", "graph", "comment", "lang", "document",
                    "before", "sentences", "sentence_skill", "annotations", "differences") + GIVEN_VALUES

    def panel_start(self, name, i, comment="", upto=None, pair=None, given=None):
        """Run an agent skill of the right pane on sentence i (or, a skill that generates, on
        sentences i..upto): what the page must ask the model."""
        entry = self._panel(name)
        skill = entry["skill"]
        if skill.kind != "agent":
            raise StepError("%s is not a model skill" % name)
        if "comment" in skill.input and not str(comment or "").strip():
            raise StepError("write a comment first")
        missing = [k for k in skill.input if k not in self.PANEL_VALUES]
        if missing:
            raise StepError("user_panel.%s.input: no value %s (there are: %s)"
                            % (name, ", ".join(missing), ", ".join(self.PANEL_VALUES)))
        if "sentences" in skill.input:
            self._tokenize(int(i), int(i) if upto is None else int(upto))
        p = self._agent_prompt(skill, self.panel_values(i, comment, upto, keys=set(skill.input), pair=pair, given=given))
        self.panel_runs[(name, int(i))] = {"name": name, "i": int(i), "prompt": p, "tool_calls": [], "retried": False,
                                          "comment": str(comment or "").strip()}
        return self._panel_request(name, int(i))

    def _panel_request(self, name, i, retry=""):
        entry = self._panel(name)
        skill, run = entry["skill"], self.panel_runs[(name, i)]
        p = run["prompt"]
        return {"need": "llm", "skill": name, "system": p["system"], "instructions": p["instructions"],
                "input": p["input"] + retry, "emit": jsonable(skill.emit), "schema": emit_schema(skill.emit),
                "tools": [tool_spec(t) for t in skill_tools(skill.path)], "role": entry.get("role") or "haiku",
                "retry": bool(retry)}

    def panel_tool(self, name, i, tool, args):
        """A tool call of a right-pane skill (call_skill among them)."""
        text = self._call_tool(self._panel(name)["skill"], tool, args)
        run = self.panel_runs.get((name, int(i)))
        if run is not None:
            run["tool_calls"].append({"tool": tool, "args": args, "result": text[:200000]})
        return text

    def panel_complete(self, name, i, output, model=None):
        """The model's answer for a right-pane skill. local_change: its changes, checked by the
        review skill (apply_change) on the current graph, for the person to look at."""
        i = int(i)
        entry = self._panel(name)
        skill, run = entry["skill"], self.panel_runs.get((name, i))
        if run is None:
            raise StepError("%s has not been started for sentence %d" % (name, i + 1))
        try:
            self._check_emit(skill, output)
            changes = output.get("changes") if isinstance(output, dict) else None
            if "changes" in skill.emit and not all(isinstance(c, dict) and c.get("op") for c in changes or []):
                raise StepError("each change is an object with an op")
        except Exception as e:
            if not run["retried"]:
                run["retried"] = True
                retry = retry_note(e, output)
                return self._panel_request(name, i, retry)
            raise
        for c in (changes or []):
            if c.get("op") in self.DOC_OPS:
                named = [int(m.group(1)) for m in (re.match(r"s(\d+)[A-Za-z]", str(c.get(k) or "")) for k in ("source", "target")) if m]
                given = c.get("sentence") if isinstance(c.get("sentence"), int) else i + 1
                c["sentence"] = min(max([given] + named), len(self.doc.sents))
        run["output"], run["model"] = output, model
        res = {"done": True, "skill": name, "output": output, "prompt": run["prompt"], "tool_calls": run["tool_calls"],
               "model": model}
        # a change of one sentence is tried on its graph at once; changes all over the document are
        # tried sentence by sentence as the person looks at them
        if entry.get("review") and entry.get("scope") != "document" and isinstance(output, dict) and "changes" in output:
            res["preview"] = self.preview_changes(i, output["changes"], name)
        return res

    # -- the whole document at once (expert mode)

    def _tokenize(self, first, last):
        """A procedure that cuts its sentences into tokens in wave 0 (web-uz: tokenizer) does it now for
        sentences first..last, so that what is generated for them counts the tokens they will have."""
        skill = self.reg.skills.get(TOKENIZER)
        if skill is None:
            return
        for i in range(first, last + 1):
            sent = self.doc.sents[i]
            self._set_tokens(i, self._skill_module(skill).run(sent=sent.text, lang=self.doc.lang).get("tokens"))

    @staticmethod
    def _to_later_sentence(items):
        """Each sentence's document-level annotation again, a relation between two of these sentences
        with the later one (a relation is read where its second mention is)."""
        group_at = re.compile(r":(temporal|modal|coref)\s*\(")
        triple = re.compile(r"\(\s*([^\s()]+)\s+:(\S+)\s+([^\s()]+)\s*\)")
        numbers = {int(it["index"]) for it in items}
        by = {n: {} for n in numbers}
        for it in items:
            text = str(it.get("document") or "")
            marks = [(m.start(), m.group(1)) for m in group_at.finditer(text)]
            for k, (start, group) in enumerate(marks):
                end = marks[k + 1][0] if k + 1 < len(marks) else len(text)
                for a, rel, b in triple.findall(text[start:end]):
                    named = [int(m.group(1)) for m in (re.match(r"s(\d+)[A-Za-z]", x) for x in (a, b)) if m]
                    n = max([x for x in named if x in numbers] + [int(it["index"])])
                    if (a, rel, b) not in by[n].setdefault(group, []):
                        by[n][group].append((a, rel, b))
        out = []
        for it in items:
            groups = by[int(it["index"])]
            lines = ["(s%ds0 / sentence" % int(it["index"])]
            for group in ("temporal", "modal", "coref"):
                if groups.get(group):
                    pad = " " * len("    :%s (" % group)
                    lines.append("    :%s (" % group + ("\n" + pad).join("(%s :%s %s)" % x for x in groups[group]) + ")")
            out.append(dict(it, document="\n".join(lines) + ")"))
        return out

    def distribute_generated(self, sentences, model=None, any_order=False):
        """Several sentences generated in one answer ([{index, graph, alignment, document}], index
        the sentence's number), each put where wave 0 would have put it: its sentence's umr_generate
        step takes it as its output, convert checks it and loads it into the sentence and
        document waves, and both are confirmed. Stops at a sentence that cannot be loaded (the ones
        after it read it). Returns {"made": [numbers], "errors": [{index, error}]}.

        any_order: the sentences are not being written from the first on (a moderator takes one
        annotator's sentence, moderate mode): none waits for the sentences before it."""
        if any_order:
            with self._as_they_are():
                return self.distribute_generated(sentences, model)
        valid = [x for x in sentences or [] if isinstance(x, dict) and str(x.get("index", "")).strip().isdigit()
                 and 1 <= int(x["index"]) <= len(self.doc.sents)]
        items = self._to_later_sentence(sorted(valid, key=lambda x: int(x["index"])))
        made, errors = [], []
        for it in items:
            i = int(it["index"]) - 1
            self.start(GENERATE_WAVE, i)
            ep = self.eps[GENERATE_WAVE][i]
            error = ep["error"]
            for _ in range(8):
                nid = None if error else self.next_pending(GENERATE_WAVE, i)
                if not nid:
                    break
                node = ep["nodes"][nid]
                if node["skill"] == GENERATE:
                    node["retried"] = True          # nobody to ask again: an answer that does not fit is an error
                    # what the model said it is least sure of in this sentence (sentence_flags shows it)
                    node["doubts"] = [d for d in it.get("doubts") or [] if isinstance(d, dict) and str(d.get("note") or "").strip()][:5]
                    blank = {"alignment": {}, "document": "", "graph": ""}
                    self.complete(GENERATE_WAVE, i, nid, {k: it.get(k) if it.get(k) is not None else blank.get(k)
                                                          for k in self.reg.skills[GENERATE].emit}, model)
                else:
                    self.step(GENERATE_WAVE, i, nid)
                if node["status"] != "ok":
                    error = "%s: %s" % (node["skill"], node.get("error") or "not done")
                    break
                problems = (node.get("applied") or {}).get("problems") if node["skill"] == CONVERT else None
                if node["skill"] == CONVERT and not (node.get("applied") or {}).get("steps"):
                    error = "convert: %s" % "; ".join(problems or ["nothing was loaded"])
                    break
                node["confirmed"] = True
            if error:
                errors.append({"index": int(it["index"]), "error": error})
                break
            made.append(int(it["index"]))
        return {"made": made, "errors": errors}
