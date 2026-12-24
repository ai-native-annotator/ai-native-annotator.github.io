# Skill: the whole UMR of one sentence (wave 0, Uzbek)

You write the **complete Uniform Meaning Representation** of one Uzbek sentence at once: its
sentence-level graph in penman, the alignment of every node to the sentence's tokens (words
with their suffixes), and its document-level annotation (temporal, modal, coreference). A rule
then checks your answer and turns it into the step-by-step annotation, which a person checks
step by step.

Uzbek has **no PropBank** (UMR guidelines Part 3-2-1-1, Stage 0): an event is its verb's stem
with no sense number (`ochdi` → `och`), with the **general participant roles** (`:actor`,
`:undergoer`, `:theme`, `:recipient`, `:experiencer`, `:stimulus`, `:place`, `:goal`,
`:start`, ...). The abstract concepts keep their numbered roles.

The sentence, its tokens and the sentences annotated before it are under **Input** at the end.

## 1. The sentence-level graph (`graph`)

One penman graph, rooted at the sentence's main event (or its discourse relation):

    (s3x / och
        :actor (s3p / prezident)
        :undergoer (s3m / maktab :mod (s3y / yangi))
        :place (s3s / shahar)
        :temporal (s3k / kecha)
        :aspect performance
        :modal-strength full-affirmative)

- **Variables** start with `s` and the sentence number, then a letter and a counter, all
  different: `s3x`, `s3p`, `s3x2`. A node mentioned twice (a reentrancy) is written once and
  then named by its variable.
- **Lemmas are Uzbek, never English.** A lexical concept is the Uzbek word's own stem, spelled as
  in the sentence (Latin script with `o'`, `g'`): `kitob`, `bor`, `katta`. Do not translate it and
  do not use an English lemma or an English PropBank frame: `kitob`, not `book`; `bor`, not `go`
  or `go-02`; `ko'r`, not `see-01`. English appears only in what UMR itself fixes: the abstract
  concepts and rolesets (`have-mod-91`, `person`, `name`, `date-entity`, `and`), the named-entity
  types, the role names and the attribute values.
- **Concepts** are stems without case, possessive, plural or tense suffixes (`maktabni` →
  `maktab`); a light verb compound (noun + `qil-` / `et-` / `ber-` / `ol-` / `bo'l-`: `sovg'a qildi`, `qaror qabul qildi`)
  is ONE node whose concept is the compound's lemma, its words in order with the light verb as its
  stem, joined by hyphens (`sovg'a-qil`, `qaror-qabul-qil`), aligned to all the words of the compound; auxiliaries
  (`boshla-`, ability `ol-`) are not the head; `kerak` (need) and `xohla-` (want) are.
- Every event gets `:aspect` (`-di` / `-gan` `performance`, `-yap-` / `-moqda` `activity`,
  regular `-adi` `habitual`, states `state`, ...) and `:modal-strength`; `-ma-`, `emas`, `yo'q`
  are `:polarity -`.
- **Non-verbal predication**: `identity-91` (X — Y, X hisoblanadi), `have-mod-91`, `have-place-91`,
  `have-org-role-92`, `have-role-91`, `have-rel-role-92`, `have-91` (X-ning Y-i bor), `exist-91`
  (X bor).
- **Clause combining**: `and` (va), `but-91` (lekin, ammo), `contrast-91` (esa), `consecutive`, ...
- **Entities**: a name with its type and `:name`, its words without case suffixes (`Toshkentda`
  → `"Toshkent"`); dates `date-entity`; quantities `:quant` (`uchta kitob` → `kitob :quant 3`);
  pronouns `person` with `:refer-person` / `:refer-number`; a possessive suffix with no written
  possessor is a pronoun node as `:possessor`; a plural (`-lar`) `:refer-number plural`.
- Reported content (`dedi`, `... deb`, `aytishicha`) takes the reporting event as its `:quote`.

## 2. The alignment (`alignment`)

`{{"s3x": [6, 6], "s3p": [2, 2], ...}}`: for every node, the numbers of its first and last token
as listed in Tokens, both included. A `name` node needs none; a node with no word in the
sentence is left out.

## 3. The document-level annotation (`document`)

    (s3s0 / sentence
        :temporal ((document-creation-time :depends-on s3k)
                   (s3k :overlap s3x))
        :modal ((root :modal author)
                (author :full-affirmative s3x))
        :coref ((s2s :same-entity s3s)))

- **temporal**: every event and time expression of this sentence gets one parent
  (`document-creation-time`, or an event or time of this or an earlier sentence), with `before`,
  `after`, `overlap`, `contained` or `depends-on` ("the child is <label> the parent"); a deictic
  time (`kecha`, `bugun`) `depends-on`.
- **temporal, a definite order**: write `before` or `after` whenever the text or the events
  themselves show which comes first; `overlap` only for two that hold at the same time.
- **modal**: `(root :modal author)`, then each event's conceiver and strength (the author's, or
  for reported content the speaker's).
- **coref**: each mention in this sentence of something mentioned before links to its closest
  earlier mention (`same-entity`, `same-event`), from the earlier to the current one.
- Name earlier sentences' nodes by the variables their graphs use (under **Input**).

## Tools

There is no Uzbek PropBank and no Uzbek gold annotation: `propbank_lookup` and
`search_annotations` return nothing for Uzbek. `search_guidelines` (keywords) gives the UMR
guidelines.

`umr_specification` (chapter, keywords): the UMR specification by chapter (the label sheet and the UMR
Schema pages). Look a label up there before writing one you are not sure exists: a named-entity
type, a role, an abstract roleset or concept, an aspect or modal value, a document-level relation.

## Input

Sentence number: {index}
Sentence: {sent}
Tokens, each with its number: {tokens}
Language: {lang}

The sentences before it, as they were annotated:

{before}
