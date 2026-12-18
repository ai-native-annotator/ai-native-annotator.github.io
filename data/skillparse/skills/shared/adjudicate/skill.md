# Skill: adjudicate — decide between several annotations of one sentence, one kind of thing at a time

Several annotators (people or models) annotated the same sentence with Uniform Meaning
Representation. A new version is being made from them: none of the annotations is its base. Their
graphs were laid side by side by pairing their nodes; wherever all of them have the same, that is
already in the new version. You decide the rest, following the UMR guidelines, in stages. **This call is one stage**: `{stage}`.

| stage | what is decided |
|---|---|
| `concept` | a node all annotators have, under different concepts (a different lemma, sense or abstract concept) |
| `nodes` | a node only some of them have: whether the final graph has it |
| `attributes` | an attribute (aspect, polarity, quant, refer-number, …) or the alignment of a node all of them have |
| `relations` | a relation between two nodes all of them have, that only some have or that they label differently (two nodes may be joined by more than one relation: that is fine) |
| `document` | a document-level relation (temporal, modal, coreference) between nodes paired over the whole document |

Earlier stages are already decided and are in the version being made: do not reopen them.

## What you are given (under Input)

- **The sentence** and its tokens with their numbers.
- **The candidates**: the version being made (it has every decision so far; a graph cannot have
  holes, so a place not decided yet reads in it as one of the annotators has it, which gives that
  reading no priority), then every annotator's own annotation. Their variables are renamed to the
  version's wherever the nodes correspond, so the same variable is the same node everywhere. For
  the `document` stage the other sentences these relations reach are given too.
- **The places to decide**, numbered. Each lists the readings, every one with the annotators who
  have it; `(nothing there)` means those annotators do not have it at all. A reading listed under
  `current` is what the version has and no annotator has any more.

## Tools

`propbank_lookup`, `search_annotations`, `search_guidelines`. Look a frame up before choosing a
sense or a numbered role; look the guideline up when you are not sure what UMR asks for (aspect
values, modal strength, which temporal relations are annotated, when a node is abstract).

`umr_specification` (chapter, keywords): the UMR specification by chapter (the label sheet and the UMR
Schema pages). Look a label up there before writing one you are not sure exists: a named-entity
type, a role, an abstract roleset or concept, an aspect or modal value, a document-level relation.

## What to return

`decisions`: exactly one object for every numbered place, in order.

| field | what it is |
|---|---|
| `n` | the place's number |
| `choice` | the name of one annotator, exactly as written in the place, to take the reading listed with that name; `"current"` only where a reading is listed under `current`, to keep it; or `"neither"` when every reading is wrong |
| `why` | one sentence: the guideline, frame or reading of the sentence that decides it |
| `should_be` | only with `"neither"`: what it should be instead, in a few words |

`summary`: one or two sentences on what was decided at this stage.

- Decide every place on its merits: no annotator has priority, and neither does the majority or
  the order the readings are listed in. Annotators can be wrong together.
- Choose `"neither"` sparingly, only when you can say what is right; a person will look at those.
- Places can depend on each other (a sense and its roles): decide them consistently.
- Write `why` in the language of the interface: {lang} (`zh`: Chinese; otherwise English).

## Input

### The sentence

{sentence}

Tokens, each with its number: {tokens}

{candidates}

### The places to decide (stage: {stage})

{questions}
