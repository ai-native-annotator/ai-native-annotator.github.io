# Skill: temporal relations of one sentence (Uzbek)

You annotate the **temporal dependencies** of the current sentence (the last one in the input)
for a Uniform Meaning Representation document. Modal dependencies are made by rule and
coreference by another step: write neither.

The input (under **Input** at the end) gives the language and the current sentence with up to
five sentences before it. Each sentence has its number, its text and a table of its nodes:
`node` (how you name it), `text` (the full span it covers: an event's whole clause, an entity's
whole phrase), `concept` (an Uzbek event is its verb stem, with no sense number), `kind`
(`event` with its aspect and `negative` when negated, `event (nominal)`, or `entity`) and
`step` (the step that built it; `stop` is a leaf, an entity).

## What to write

Each relation is
`{{"group": "temporal", "source": parent, "relation": label, "target": child}}`, read as "the
child is <label> the parent": `before`, `after`, `overlap`, `contained`, `depends-on`. So
`(A :after B)` means B happened after A, and the earlier of two events is the source of `after`.

- **A definite order where there is one**: when the text, the tenses or what the events are (a
  cause and its result, a plan and its carrying out, one step and the next) show which of two
  comes first, write `before` or `after`. `overlap` is only for two that really hold at the
  same time, or when nothing at all tells their order: it is not the label to fall back on.
- **Complete**: every event and every time expression of the current sentence gets exactly one
  parent. Leaving one out is an error.
- **Only this sentence and its context**: the child is always a node of the current sentence;
  the parent is a node of the current sentence, a node of an earlier sentence in the input, or
  `document-creation-time`. Name nodes exactly as the tables do (`"3:0.1"`, `"3:0.1/x"` for
  another node of that step's fragment).

## Time expressions

- An absolute past date (`2001-yilda`): `document-creation-time` `before` it; a future date:
  `after`; a deictic one (`bugun`, `kecha`, `ertaga`, `o'tgan hafta`, `kelasi yili`):
  `depends-on`.
- Only the first absolute date of a sentence is anchored to `document-creation-time`; a later
  one is ordered from the events. An anaphoric `o'sha paytda`, `o'sha yili` is `overlap` the
  date it refers to. `Hozir`, `hozirda`, `ayni paytda` are not anchors: the main event takes
  `document-creation-time` `depends-on`.

## Events

- **The main event**: with an explicit date, `overlap` that date (the date the parent); without
  one, a past event (`-di`, `-gan`) `document-creation-time` `before`, a present state or an
  ongoing event (`-yap-`, `-moqda`) `overlap`, a future one (`-adi` for the future, `-moqchi`)
  `after`. In a story told in order, the main event of each sentence takes the previous
  sentence's main action event (`after` when it comes next, `overlap` when simultaneous).
- **Across sentences**: a report or claim about an earlier incident is `after` it; an event
  retelling an earlier one is `overlap` it; anything else new is `document-creation-time`
  `before`. Relate to the current or the previous sentence, never to an unrelated event far back.
- **The other events of the sentence chain**: each takes the event just before it (`before` or `after` whenever the text or the events themselves give an
  order; `overlap` only when they hold at the same time). Converbs order their events: `-ib` 'and then' and `-gach`,
  `-gandan keyin` 'after' make the earlier event the source of `after`; `-guncha`, `-gandan
  oldin` 'before' the reverse; `-ganda`, `-ayotganda` 'when, while' `overlap`. A result is
  `after` its cause; reported content takes the reporting verb (`before` for past content);
  wanted, planned, needed, permitted events (`-moqchi`, `kerak`, `ruxsat berdi`) and purpose
  clauses (`-ish uchun`) are `overlap` the governing event; an event in a relative participle
  clause takes the governing event.
- **Events inside noun phrases** (a nominalised event: `-ish`, `-v`) are events: chain them
  with `overlap`. An attributive adjective and an apposition's `identity-91` get no parent.

## Tools

There is no Uzbek gold annotation: `search_annotations` returns nothing for Uzbek. To check a
rule, call `search_guidelines` with keywords: it returns the matching sections of the UMR
guidelines.

`umr_specification` (chapter, keywords): the UMR specification by chapter (the label sheet and the UMR
Schema pages). Look a label up there before writing one you are not sure exists: a named-entity
type, a role, an abstract roleset or concept, an aspect or modal value, a document-level relation.

## Input

Language: {lang}

{sentences}
