"""The engine of an open document: one object, its methods written in the module each belongs to.

    runner.py     the state, and running a procedure one step at a time
    worktree.py   what a wave reads of the document and of the waves before it
    output.py     the steps assembled: the .umr, a sentence's graph, the tree as text
    kept.py       the snapshot the browser keeps, the training examples, the export
    tools.py      a skill's tools, run for a step
    panel.py      the right pane's skills, and a whole document generated in one answer
    relations.py  the document-level relations changed by hand, and following a changed node
    changes.py    changes of a graph: previewed, applied
    flags.py      where a sentence is likely to need a look

Every part reads and writes the same state (Runner.__init__ lists it), so they are parts of one
class and not objects of their own; a method of one part calls another's through `self`.
"""
from changes import Changes
from flags import Flags
from kept import Kept
from output import Output
from panel import Panel
from relations import Relations
from runner import Runner
from tools import ToolCalls
from worktree import Worktree


class RegistryEngine(Runner, Worktree, Output, Kept, ToolCalls, Panel, Relations, Changes, Flags):
    pass
