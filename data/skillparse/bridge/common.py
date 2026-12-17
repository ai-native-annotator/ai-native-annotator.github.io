"""What every part of the page's Python shares: where the files are, the names the waves and
skills go by here, a step's id, and plain JSON values.

Nothing here knows about a document or an engine, so every other module of bridge/ may import it.
"""
import dataclasses
import os
import re
import sys

FS = os.environ.get("SP_FS", "/sp")
SKILLS = FS + "/skills"
DOCS = FS + "/docs"
UMR_LISTS = FS + "/umr"                 # UMR's own lists (SP_and_Discourse.csv)
for p in (FS + "/engine", FS + "/vendor"):
    if p not in sys.path:
        sys.path.insert(0, p)
# the output handler's own: the sort key of a step id ("0B" < "0" < "0.0B" < "0.0" < "0.1B";
# "0.10" after "0.9"), and the step a node name stands for
from umroutputhandler import TYPER, _key as node_key, step_of  # noqa: E402,F401
# what search_annotations / search_guidelines read: a local copy here, else (in the browser) the
# site's data/skillparse/resources/, from $SP_BASE, which the worker sets
os.environ.setdefault("SP_RESOURCES", FS + "/resources")
sys.dont_write_bytecode = True

RULE80 = "#" * 80
SNAPSHOT = 4          # the form of the work kept in the browser (kept.py; the page's WORK_VERSION)
SENSE = re.compile(r"-\d+$")          # a concept with a sense number (报导-01) names an event
# the roles of an event the modal rule reads: what it is the content of, its purpose and
# condition, its modal predicate, and who could be its conceiver
MODAL_ROLES = ("quote", "purpose", "condition", "modal-predicate", "modpred", "ARG0", "actor", "experiencer", "causer")
# wave 0 (web): umr_generate writes a sentence's whole graph and document-level annotation, and
# the rule `convert` checks it and loads it into the sentence and document waves (umr_load)
GENERATE, CONVERT = "umr_generate", "convert"
SENTENCE_WAVE = "sentence"
# which model role a skill's calls go to (the page's settings): wave 0's own, else the agent skills'
ROLE_OF = {GENERATE: "generate"}
# web-uz: wave 0's first step cuts the sentence into tokens; the sentence takes them
TOKENIZER = "tokenizer"
GENERATE_WAVE = "generate"
# a user_panel entry's keys that are not a skill's (registry.py builds the rest as skills)
PANEL_KEYS = ("title", "role", "review", "modes", "scope")
NOT_BUILT = "(not built yet)"


class StepError(Exception):
    pass


_VAR = re.compile(r"s(\d+)[A-Za-z]")


def var_sentence(v):
    """The number of the sentence a variable is of ("s3x2": 3); 0 for what is not a variable (a
    constant such as author, nothing)."""
    m = _VAR.match(str(v or ""))
    return int(m.group(1)) if m else 0


def jsonable(x):
    """Annotations, sentences, tuples, sets -> plain JSON values."""
    if dataclasses.is_dataclass(x) and not isinstance(x, type):
        return {k: jsonable(v) for k, v in dataclasses.asdict(x).items()}
    if isinstance(x, dict):
        return {str(k): jsonable(v) for k, v in x.items()}
    if isinstance(x, (list, tuple, set)):
        return [jsonable(v) for v in x]
    if isinstance(x, (str, int, float, bool)) or x is None:
        return x
    if hasattr(x, "to_dict"):
        return jsonable(x.to_dict())
    return str(x)


def unconfirmed(n):
    """Whether a step is finished (or in error) and nobody has confirmed it yet."""
    return n["status"] in ("ok", "error") and not n.get("confirmed")


# Step ids (web): a sent_type step is "<n>B" and the step it decides on takes "<n>": the root
# sent_type is "0B", the predicate it starts "0", that predicate's placeholders "0.0B", "0.1B",
# the steps they start "0.0", "0.1". A sent_type leaf (type stop) is the node itself and is
# called "<n>" too (ref_id).


def under(k, nid):
    """Whether step k is below step nid (a sent_type "0.1B" has "0.1" and "0.1.*" below it)."""
    base = nid[:-1] if nid.endswith("B") else nid
    return (nid.endswith("B") and k == base) or k.startswith(base + ".")


def new_id(parent_id, skill, position):
    """The id of the step a dispatcher rule makes at `position` under step parent_id."""
    if parent_id is None:
        base = str(position)
    elif parent_id.endswith("B"):
        # the step a sent_type decides on takes its number
        base = parent_id[:-1] if position == 0 else "%s.%d" % (parent_id[:-1], 100 + position)
    else:
        base = "%s.%d" % (parent_id, position)
    return base + ("B" if skill == TYPER else "")


def event_attr(out, role):
    """A predicate step's aspect or modstr: an attribute of its event node (the fragment's first
    node)."""
    if not isinstance(out, dict):
        return None
    g = out.get("graph") if isinstance(out.get("graph"), dict) else {}
    first = (g.get("nodes") or [{}])[0]
    var = first.get("var") if isinstance(first, dict) else None
    roles = (role, "modal-strength") if role == "modstr" else (role,)
    for a in g.get("attrs") or []:
        if isinstance(a, (list, tuple)) and len(a) == 3 and a[0] == var and str(a[1]).lstrip(":") in roles:
            return str(a[2]).strip('"')
    return None


def ref_id(n):
    """How the node a step stands for is named: a sent_type step "0.1B" stands for "0.1" (its
    leaf when it is a stop, else the step it starts); any other step by its id."""
    return n["id"][:-1] if n["skill"] == TYPER and n["id"].endswith("B") else n["id"]
