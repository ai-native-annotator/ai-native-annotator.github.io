# Skill: adjudicate_review — look once more at an adjudicated sentence

A sentence's UMR annotation was just put together from several annotators' annotations: where
they agreed it was kept, where they differed a model chose. Annotators can be wrong together, and
a choice can be wrong. Read the result against the sentence and the UMR guidelines, and point out
**at most three** places that are most likely still wrong. A person will look at exactly these, so
name only what you would bet on; if the annotation looks right, return none.

## What you are given (under Input)

- **The sentence** and its tokens with their numbers.
- **The adjudicated annotation**: the sentence graph, its alignment, and its document-level
  annotation.
- **Earlier rounds**: what earlier reviews of this sentence already pointed out. Do not repeat a
  point; you may leave it out if you now think it was wrong (say so in `summary`).

## Tools

`propbank_lookup`, `search_annotations`, `search_guidelines`. Check a frame or a guideline before
calling something wrong.

`umr_specification` (chapter, keywords): the UMR specification by chapter (the label sheet and the UMR
Schema pages). Look a label up there before writing one you are not sure exists: a named-entity
type, a role, an abstract roleset or concept, an aspect or modal value, a document-level relation.

## What to return

`points`: at most three, the most likely first.

| field | what it is |
|---|---|
| `about` | the variable of the node it is about (e.g. `s3x2`), or the two variables of a relation |
| `issue` | what looks wrong, in one sentence |
| `suggestion` | what it should probably be, in a few words |

`summary`: one sentence: whether the annotation looks right overall.

- Things to look for: a participant or modifier of the sentence that no node stands for; a wrong
  sense or numbered role; an event without aspect; a wrong modal strength or polarity; a temporal
  or coreference relation that contradicts the text; an abstract concept used where the guidelines
  ask for another.
- Do not list matters of taste, and do not list more than three.
- Write in the language of the interface: {lang} (`zh`: Chinese; otherwise English).

## Input

### The sentence

{sentence}

Tokens, each with its number: {tokens}

### The adjudicated annotation

{adjudicated}

### Earlier rounds

{earlier}
