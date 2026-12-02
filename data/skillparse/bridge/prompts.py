"""What a model is given: the system prompt, a skill's input values as its skill.md gets them,
a person's hint, and the note that sends a wrong answer back.

runner.py builds a step's prompt from these (Runner._agent_prompt); panel.py does the same for
the skills of the right pane.
"""
import json

from common import jsonable

# scripts/run_experiment.py: the system prompt every agent skill call gets
SYSTEM = ("You are an expert annotator of Uniform Meaning Representation (UMR), following the "
          "UMR guidelines. Do exactly the one task you are given.")
KNOWN_HEAD = ("Nodes of this sentence so far (an `outside` item names one of them by its `node`; "
              "a placeholder whose node is not built yet is listed too):")
# a person's hint for re-running a step: written after the skill's input (agent skills), or put in
# the state Jev sees (sent_type)
HINT_LABEL = {"zh": "human提示：", "en": "Human hint: "}
# with a hint, the system prompt says it must be followed; in Jev's state the hint's key says so
HINT_RULE = ('If the input ends with a human hint ("human提示：…" or "Human hint: …"), it is a person\'s '
             "correction of this step: you must follow it. Where it disagrees with the instructions, the hint wins.")
HINT_KEY = {"zh": "human提示（务必遵循）", "en": "Human hint (must be followed)"}


def prompt_value(v):
    """An input value as skill.md gets it: a string as it is; numbered tokens (token_sent,
    [[1, "Edmund"], ...]) as `[1]Edmund [2]Pope …` (a token can be "·" or a number, so each number
    is bracketed); a span [1, 3] as it is; the document step's
    node tables (RegistryEngine._table) as Markdown, a section per sentence, the last one the
    current; anything else as JSON."""
    if isinstance(v, str):
        return v
    if isinstance(v, list) and v and all(isinstance(t, (list, tuple)) and len(t) == 2 and isinstance(t[0], int)
                                         and not isinstance(t[0], bool) for t in v):
        return " ".join("[%d]%s" % (n, tok) for n, tok in v)
    if isinstance(v, list) and all(isinstance(t, dict) and {"sentence", "graph", "document"} <= set(t) for t in v):
        if not v:
            return "(none: this is the first sentence)"
        return "\n\n".join("### Sentence %s\n\n%s\n\n```\n%s\n```\n\n```\n%s\n```" % (t["sentence"], t["text"], t["graph"],
                                                                              t["document"]) for t in v)
    if isinstance(v, list) and v and all(isinstance(t, dict) and {"sentence", "text", "nodes"} <= set(t) for t in v):
        cell = lambda x: str(x).replace("|", "\\|").replace("\n", " ")  # noqa: E731
        parts = []
        for k, t in enumerate(v):
            head = "### Sentence %s%s" % (t["sentence"], " (current sentence)" if k == len(v) - 1 else "")
            lines = [head, "", t["text"], "", "| node | text | concept | kind | step |", "|---|---|---|---|---|"]
            lines += ["| %s |" % " | ".join(cell(r[c]) for c in ("node", "text", "concept", "kind", "step"))
                      for r in t["nodes"]]
            parts.append("\n".join(lines))
        return "\n\n".join(parts)
    return json.dumps(jsonable(v), ensure_ascii=False)


def retry_note(error, output):
    """What is added to the input when an answer did not fit: the answer and what is wrong with it."""
    return ("\n\n## Your previous answer was not valid\n%s\n%s\n\nFix the errors and answer again."
            % (error, json.dumps(jsonable(output), ensure_ascii=False)[:3000]))
