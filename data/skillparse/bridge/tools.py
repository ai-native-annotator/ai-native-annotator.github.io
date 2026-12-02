"""A skill's tools: found in its folders, described for the model, and run.

  skill_tools(path)   the functions of the skill's own tools/, its procedure's, and the shared ones
  tool_spec(fn)       one of them as the model sees it (name, docstring, JSON schema)
  ToolCalls           the engine's part: a tool run for a step, and the calls a step made

Skill and tool files are loaded as modules here because a person edits them in the page: a file
that changed is read again, one that did not keeps what its module holds (_TOOL_MODULES).
"""
import importlib.util
import inspect
import json
import os
import re
import sys
import types

from common import FS, SENSE, SENTENCE_WAVE, StepError, jsonable

# modules every version of the procedure has under the same name: a zh and an en version must
# not share them, and an edited file must be read again
SHARED_MODULES = ("jevlib", "prompt_loader")
TOOL_PREFIXES = ("skill_rules.", "skill_tools.", "skillset_tools.", "shared_tools")


def load_module(path, name):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def purge_modules():
    for m in [m for m in sys.modules if m in SHARED_MODULES or m.startswith(TOOL_PREFIXES)]:
        del sys.modules[m]


def _wants_ctx(fn):
    """A tool whose first parameter is `ctx` is handed the run's context (ctx.deps: the engine and
    the open document's sentences); the model does not see that parameter."""
    params = list(inspect.signature(fn).parameters)
    return bool(params) and params[0] == "ctx"


# a tool file, loaded once while it is unchanged: (real path, mtime, size) -> module. Tools are
# looked up for every agent step and every tool call; loading the file again each time would
# throw away what the module keeps (PropBank parsed by propbank.py's lru_cache, the gold data
# and guidelines search.py has read), and read it all again on every call
_TOOL_MODULES = {}


def _tools_in(directory, prefix):
    """skill_callable._tools_in: every public function of every <directory>/*.py not starting with _."""
    tools = []
    if not os.path.isdir(directory):
        return tools
    for filename in sorted(os.listdir(directory)):
        if not filename.endswith(".py") or filename.startswith("_"):
            continue
        path = os.path.join(directory, filename)
        st = os.stat(path)
        key = (os.path.realpath(path), st.st_mtime_ns, st.st_size)
        module = _TOOL_MODULES.get(key)
        if module is None:
            name = "%s.%s" % (prefix, filename[:-3])
            module = load_module(path, name)
            sys.modules[name] = module
            _TOOL_MODULES[key] = module
        for fname, obj in inspect.getmembers(module, inspect.isfunction):
            if not fname.startswith("_") and obj.__module__ == module.__name__:
                tools.append(obj)
    return tools


def skill_tools(path):
    """skill_callable._load: the skill's own tools/, then its skillset's tools/, then the tools/
    next to the skillset; a name already taken is skipped."""
    slug = "".join(ch if ch.isalnum() else "_" for ch in path)
    tools = _tools_in(os.path.join(path, "tools"), "skill_tools.%s" % slug)
    skillset = os.path.dirname(os.path.abspath(path))
    tools += _tools_in(os.path.join(skillset, "tools"), "skillset_tools.%s" % slug)
    tools += _tools_in(os.path.join(os.path.dirname(skillset), "tools"), "shared_tools.%s" % slug)
    seen, unique = set(), []
    for t in tools:
        if t.__name__ not in seen:
            seen.add(t.__name__)
            unique.append(t)
    return unique


def skill_files(path):
    """A skill's editable files under /sp: its own files, then its tools/."""
    out = []
    for sub in ("", "tools"):
        d = os.path.join(path, sub)
        if os.path.isdir(d):
            out += [os.path.relpath(os.path.join(d, f), FS) for f in sorted(os.listdir(d))
                    if f.endswith((".py", ".md", ".yaml")) and not f.startswith("test_")]
    return out


JSON_TYPES = {str: {"type": "string"}, int: {"type": "integer"}, float: {"type": "number"},
              bool: {"type": "boolean"}, dict: {"type": "object"}}


def _json_type(ann):
    origin = getattr(ann, "__origin__", None)
    if origin is list:
        args = getattr(ann, "__args__", ()) or (str,)
        return {"type": "array", "items": _json_type(args[0])}
    if ann is list:
        return {"type": "array", "items": {"type": "string"}}
    return dict(JSON_TYPES.get(ann, {"type": "string"}))


def tool_spec(fn):
    """A tool as the model sees it: name, docstring, JSON schema of its parameters (without ctx)."""
    params = list(inspect.signature(fn).parameters.values())
    if _wants_ctx(fn):
        params = params[1:]
    props, required = {}, []
    for p in params:
        props[p.name] = _json_type(p.annotation)
        if p.default is inspect.Parameter.empty:
            required.append(p.name)
    return {"name": fn.__name__, "description": inspect.getdoc(fn) or "",
            "parameters": {"type": "object", "properties": props, "required": required}}


class ToolCalls:
    """The engine's tool calls: one run for a step (the model asked for it, or a person did, from
    the tool-calls tab), and the calls of a sentence's steps listed for a person checking them."""

    def _call_tool(self, skill, name, args):
        """One tool of a skill, run: its answer as text (an error is an answer too: the model reads it)."""
        fns = {t.__name__: t for t in skill_tools(skill.path)}
        if name not in fns:
            return "Unknown tool name: %r. Tools: %s" % (name, ", ".join(sorted(fns)))
        fn = fns[name]
        try:
            if _wants_ctx(fn):
                ctx = types.SimpleNamespace(deps={"engine": self, "doc_sentences": [s.text for s in self.doc.sents]})
                res = fn(ctx, **(args or {}))
            else:
                res = fn(**(args or {}))
        except Exception as e:
            res = "%s: %s" % (type(e).__name__, e)
        return res if isinstance(res, str) else json.dumps(jsonable(res), ensure_ascii=False)

    def tool(self, w, i, nid, name, args, manual=False):
        """Run one tool for an agent node, and keep the call on the node."""
        ep, node = self._node(w, i, nid)
        text = self._call_tool(self.reg.skills[node["skill"]], name, args)
        # kept for the page as the model got it (a PropBank answer with every example is long)
        call = {"tool": name, "args": args, "result": text[:200000]}
        if manual:
            call["manual"] = True              # a person's own query, from the tool-calls tab
        node.setdefault("tool_calls", []).append(call)
        return text

    def _all_tools(self):
        """{tool name: a skill of the procedure that has it}, every tool of every skill once."""
        out = {}
        for skill in self.reg.skills.values():
            for t in skill_tools(skill.path):
                out.setdefault(t.__name__, skill)
        return out

    def tool_specs(self):
        """The procedure's tools as a person may call them (expert mode): [{name, description,
        parameters}], each once, whichever skills use it."""
        specs = []
        for name, skill in sorted(self._all_tools().items()):
            fn = next(t for t in skill_tools(skill.path) if t.__name__ == name)
            specs.append(tool_spec(fn))
        return specs

    def call_tool(self, name, args):
        """A person's own query of one of the procedure's tools, outside any step: its answer as
        the model would get it. Nothing is kept: it is a look-up."""
        skill = self._all_tools().get(str(name))
        if skill is None:
            raise StepError("no such tool: %s" % name)
        return self._call_tool(skill, str(name), dict(args or {}))[:200000]

    def sentence_tools(self, i):
        """Every tool call of sentence i's steps, without the results (tool_result has one)."""
        out = []
        for n in self._steps(SENTENCE_WAVE, int(i)):
            lemmas = self._simulated_lemmas(n)
            calls = ([{"tool": "propbank_lookup", "args": {"lemmas": lemmas, "language": self.doc.lang}, "simulated": True}]
                     if lemmas else []) + (n.get("tool_calls") or [])
            out += [{"step": n["id"], "skill": n["skill"], "k": k, "tool": c["tool"], "args": c.get("args"),
                     "simulated": bool(c.get("simulated")), "manual": bool(c.get("manual"))} for k, c in enumerate(calls)]
        return out

    def tool_result(self, i, nid, k):
        """What call k of step nid (as sentence_tools lists them) answered."""
        ep, n = self._node(SENTENCE_WAVE, int(i), nid)
        calls = self._simulated_tools(n) + (n.get("tool_calls") or [])
        return calls[int(k)]["result"] if 0 <= int(k) < len(calls) else ""

    def _simulated_lemmas(self, n):
        """The lemmas the skill of a step no model ran would have looked up in PropBank: every
        concept with a sense in the step's output, when its skill has the tool."""
        o = n.get("output") if n.get("loaded") and n["status"] == "ok" else None
        g = (o or {}).get("graph") if isinstance(o, dict) else None
        skill = self.reg.skills.get(n["skill"])
        if not isinstance(g, dict) or not skill or "propbank_lookup" not in {t.__name__ for t in skill_tools(skill.path)}:
            return []
        lemmas = []
        for x in g.get("nodes") or []:
            c = str((x or {}).get("concept", ""))
            if SENSE.search(c) and not re.search(r"-9\d$", c):
                lemma = SENSE.sub("", c)
                if lemma not in lemmas:
                    lemmas.append(lemma)
        return lemmas

    def _simulated_tools(self, n):
        """The tool calls the skill of a step no model ran would have made (a step loaded from a
        .umr file, generated in wave 0, or made again after a local change: umr_load marks them all
        "loaded"), made for it so that a person checking the step sees them: propbank_lookup for
        every concept with a sense. They are worked out from the step's output as it is now each
        time the step is looked at (node), and not kept."""
        lemmas = self._simulated_lemmas(n)
        if not lemmas:
            return []
        fns = {t.__name__: t for t in skill_tools(self.reg.skills[n["skill"]].path)}
        args = {"lemmas": lemmas, "language": self.doc.lang}
        try:
            res = fns["propbank_lookup"](**args)
        except Exception as e:
            res = "%s: %s" % (type(e).__name__, e)
        text = res if isinstance(res, str) else json.dumps(jsonable(res), ensure_ascii=False)
        return [{"tool": "propbank_lookup", "args": args, "result": text[:200000], "simulated": True}]
