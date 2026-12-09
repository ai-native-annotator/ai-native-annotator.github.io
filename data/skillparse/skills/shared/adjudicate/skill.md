# Skill: adjudicate — several annotators' UMR annotation of one sentence, made into one

Several people annotated the same sentence with Uniform Meaning Representation, and their
annotations differ in places. You are the adjudicator's first pass: for **every point** where they
differ, decide whose reading the merged version takes, and say why in a way a person can check
quickly. A person reads your decisions beside the annotations, changes the ones they disagree
with, and merges the result.

## What you are given (under Input)

- **The sentence** and its tokens with their numbers.
- **The draft**: the merged version as it is now (it started as one annotator's annotation): its
  sentence graph in penman and its document-level annotation (`:temporal`, `:modal`, `:coref`).
- **Each annotator's annotation**, by the annotator's name. Their variables have been renamed to
  the draft's wherever the nodes correspond, so the same variable is the same node everywhere.
- **The points**, numbered: each is one place where not everybody has what the draft has (a node
  only some have, a different concept, attribute, role or alignment, a relation only some have, a
  document-level relation only some have or labelled differently), with what the draft and each
  annotator have there. An annotator who "has no such place" has no reading of it (the relation is
  between nodes one of which that annotator does not have).

## Tools

`propbank_lookup`, `search_annotations`, `search_guidelines`: frames, gold annotations, guidelines.
Look a frame up before saying which sense or which numbered role is right; look the guidelines up
before deciding an aspect, a modal strength or a temporal relation you are not sure of.

## What to return

`decisions`: one object **for every point of the list**, in the list's order.

| field | what it is |
|---|---|
| `point` | the point's number in the list |
| `take` | the **name of one annotator** whose reading the merged version takes there (any one of those who share that reading); or `"new"`: none of the readings is right, and you write what it should be; or `"either"`: the readings are equally acceptable under the guidelines, so the draft stays as it is; or `"unsure"`: you cannot tell, and a person must decide |
| `why` | one or two sentences a person can check: the guideline, the frame or the fact of the sentence that decides it. For `"either"`, why both are fine; for `"unsure"`, what one would need to know |
| `changes` | only with `"new"`: the changes of the **draft** that make this one place what it should be (see below); otherwise leave it out |

`summary`: two or three sentences: how much the annotators agree in this sentence, what kind of
disagreement there is, and anything the person should look at first.

- Decide each point on its merits: the guidelines and the frames, not how many annotators have a
  reading. When the majority is wrong, take the minority's reading and say why.
- Points that hang together (a different sense and, because of it, different roles; a node and the
  relations to it) get decisions that fit one another: do not take one annotator's node and
  another's roles for it.
- Say `"either"` when the guidelines allow both; do not invent a preference. Say `"unsure"` rather
  than guess.
- Write `why` and `summary` in the language of the annotators' interface: {lang} (`zh`: Chinese;
  otherwise English).

### The changes of a `"new"` decision

Each is an object with `op` and its fields; variables are the **draft's**, a new node is `n1`, `n2`, ….

| op | fields |
|---|---|
| `add_node` | `var`, `concept`, `span` (`[first, last]` token numbers, or `null`), `parent`, `role` |
| `delete_node` | `var` |
| `rename_node` | `var`, `concept` |
| `add_relation` / `delete_relation` | `source`, `role`, `target` |
| `set_attribute` | `var`, `attribute`, `value` (`null` deletes it) |
| `set_span` | `var`, `span` |
| `add_doc_relation` | `group` (`temporal`, `modal`, `coref`), `source`, `relation`, `target` |
| `delete_doc_relation` | `source`, `target` (and `group`, `relation` when several fit) |
| `set_doc_relation` | `source`, `target`, `relation` (and `group`) |

Change only that one place, and nothing else of the sentence.

## Input

### The sentence

{sentence}

Tokens, each with its number: {tokens}

{annotations}

### The points

{points}
