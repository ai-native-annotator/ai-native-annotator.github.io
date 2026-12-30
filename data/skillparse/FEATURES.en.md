# SkillParse workbench: what it does

Step-by-step UMR annotation in the browser: SkillParseUMR's annotation procedure runs in the page itself, with no server. Your model API keys stay in this computer's browser.

## 0. Three ways to work (toolbar: Raw | Expert | Apprentice)

They are three views of the same annotation; switch at any time, and everything is still there.

- **Expert** (for speed): one button, "▶ Generate the document", writes the whole document (several sentences in one answer: graph, alignment, document-level annotation); then you correct it sentence by sentence. While it is written there is a progress bar, the time so far and about how long is left; the whole document is given to the model and written in one answer; when an answer stops short (a sentence left out, one that cannot be loaded), the rest is asked for from the first sentence missing, and the model is then given every earlier sentence as it is now (your corrections included).
  - The middle shows one sentence: its tool calls (folded), its UMR text (the graph, then the modal annotation as the file writes it), its drawing (folded; open it to see), its modal relations. **Of the document-level annotation a single sentence shows only the modal relations**: temporal and coreference relations are seen and changed with the whole document (a link under the heading goes there); when the assistant proposes a change of a temporal or coreference relation, the preview still shows that relation, in color, in the UMR text. An event of a modal relation is written as variable / concept, each end of a temporal or coreference relation as its **variable and its words** (s1x「Republicans」 snt 1 same-entity s3x2「the party」); the sentence and the look-ups stay at the top while the drawing scrolls; a click on a variable of the UMR text (one that names a node again is underlined) marks every place the node is written, and its words; a modal relation's label can be changed, the relation deleted, one added (nodes are picked by their words).
  - **Where to look first**: above a sentence, the places of it that are likely to need a look; the list of sentences counts them (⚠). They come from two sources: what the model said it was least sure of when it generated the document, and rule checks (a sense PropBank lacks, a role its frame lacks, an event without aspect or temporal relation, a node aligned to no word, a placeholder not expanded). Clicking one names its node in the chat.
    What the model said it was unsure of does not stay for ever: once you have changed the node it names (its concept, a relation, an attribute, a document-level relation of it) that line goes, and when the sentence is generated again all of its old ones go.
  - The right is a chat: say what is wrong, the model proposes changes, they are drawn in color on the graph, and Enter applies the ones ticked. The model is always given the whole document (each sentence's graph, alignment and document-level annotation) and the sentence you are looking at, and it can change the document-level relations too, across sentences as well ("s5d depends-on s10f": added, relabelled or removed; the relation is kept with the later sentence): a comment about this sentence changes only it, "everywhere …" changes every sentence it applies to; each change says its sentence, and a click goes there.
  - That chat is an **assistant**: besides changing the graphs it answers questions and discusses (“is a crater a named-entity type?”: it looks up the specification, the guidelines and PropBank and changes nothing), and it **notes questions** when asked. It is given what was said before in the conversation. To type less, **select a part** of the text, of the UMR or of the relations in the middle: a box opens beside it, and what you write goes to the same assistant with the selection, its sentence and its tokens; “Note only” writes the question down without asking a model. “Questions noted”, above the chat, lists them all (a sentence's number goes to it) and exports them as .md.
  - The drawing can be changed directly: open "Drawing", click a concept, the words it is aligned to (as 3-4: one concept can stand for several tokens), an attribute's value (aspect …) or a relation's label to change it, Enter keeps it, an attribute left empty goes; the steps underneath and the document-level relations follow.
  - The UMR text can be changed directly too: click a concept to change it; the small box says which tokens the node is aligned to and which words they are, and those words are marked in the sentence above (pointing at a concept or a variable marks them as well). Only the concept is changed there, never the alignment (one that was filled in from the concept is kept too). A relation's label or an attribute's value can be clicked the same way. Enter keeps the change, Esc leaves it; the steps underneath and the document-level relations follow.
  - **The whole document**: the "Whole document" button above the sentences puts the whole text in the middle (a line a sentence; a sentence's number goes back to it), and below it every **temporal and coreference relation** of the document, each saying which sentence it is kept with (modal relations stay inside a sentence and are shown there). A label is changed, a relation removed or added there: a new relation's two ends are picked in the menus or by clicking their words in the text (a clicked word goes to the end being picked), and it is kept with the later of its two sentences. Under them, every sentence's UMR text, closed, and changed where it is written once opened. Pointing at a relation, or at a concept or variable of the UMR, marks its words in the text; pointing at a word marks the relations it is in.
    In that view the sentences are together, a line each (the small letters after a word are its node's variable; they can be turned off). Below them the **temporal** and the **coreference** relations are in two panes side by side, each scrolling by itself. Folded at the bottom is “Each sentence's UMR and modal relations”: opened, every sentence's graph (changed in place) with its modal relations, an event written as variable / concept; modal relations are only there, temporal and coreference only in the two panes. The panes move together: scroll the text and the panes below go to the relations and the graph of the sentence now at its top; point at an end of a relation and the text goes to that end's sentence. A click on a word, or on a variable, marks every place its node is written.
  - **Tools called by hand**: opened, a sentence's tool calls end with a form to call any tool of the procedure yourself (PropBank, the gold annotations, the guidelines): pick the tool, fill in its parameters, and the answer is shown as the model would get it, marked "by hand". These are look-ups: nothing of the annotation changes, and they are kept only while the document is open.
  - **The alignment is settled at the start**: when a sentence arrives whole (generated, alone or with the document, or loaded from a .umr), a node with no alignment whose concept is written in the sentence is given those words then, and they are kept (marked as found by the page; such a concept is underlined with dashes in the UMR text). Of a word the sentence has more than once, the place nearest to the words of the node's neighbours in the graph is taken: its own children first (what modifies a word stands next to it), then its parents; with no neighbour placed yet, the first place no other node has. Such a node is listed among the places to look at first: clicking it there offers every place the word is written (with the words around it, marked in the sentence while pointed at), and one click settles it; the present place confirms it. The box of a concept in the UMR text offers the same ("✓ Confirm this alignment"). Nothing is guessed afterwards: a change of its concept, or anywhere else, leaves it on the same words; a node you say stands for no word has none; a node added later is looked for once, when it is added. A sentence annotated step by step is still looked at only when it is shown.
  - Two nodes that are one concept (Uzbek `sovg'a qildi`): say in the chat "make X and Y one node, sovg'a-qil", and the model merges them (`merge_nodes`); the node is aligned to both words. The Uzbek procedure writes noun + qil-/et-/ber-/ol-/bo'l- as one node (`sovg'a-qil`) when it generates.
  - "Generate this sentence again" takes an optional hint; Enter = right, next sentence; Shift+Enter = previous. No step ids; tool calls stay closed.
- **Apprentice** (for understanding): nothing is generated ahead. On the left, the sentence's graph so far (or its UMR text); on the right, **how the sentence is cut piece by piece** (each piece under the piece it was cut from, with its kind and the concepts written for it), and under that the step picked: its piece of the sentence, what it decides, the skill's full instructions, what it looked up, its answer, what it cuts the piece into. A click on a line, on a node of the drawing, or on a variable of the UMR text shows that step (its nodes are marked in both). For the step waiting for you, Enter if it is right. **Any step** (of a finished sentence or a loaded file too) can be corrected by hand, or run again with a hint (Tab). The sentence graphs first, then the document level.
- **Raw**: the four panes described below, everything by hand.

## 0.5 Several annotators and adjudication (GitHub ▾, and Adjudicate in the toolbar)

Annotations live in a GitHub repository, and adjudication is done entirely with git. First put a GitHub token in ⚙ Settings (kept in this browser only, sent only to api.github.com; a fine-grained token for the one repository is best: Contents read and write, Pull requests read and write).

- **An annotator**: "GitHub ▾ → Open a file from GitHub", give the repository (`owner/name`, or paste the file's address), pick a `.txt` (the text) or `.umr` file, and annotate as usual (in any mode). Then "GitHub ▾ → Submit my annotation": the annotation is written to a branch of your own, `annotate/<your login>/<file>`, and a pull request to the base branch is opened. Without write access the repository is forked to your account first and the pull request comes from the fork. Submitting again updates the same pull request. The annotation of `a.txt` is kept as `a.umr` next to it.
- **The adjudicator**: switch to Adjudicate, give the repository (in full) and, if you like, a keyword of the file name, and click "Find annotations". Annotators annotate the same file each on a branch of their own, so the result is listed by **file**: one line with a tick for each annotation of that file on the different branches, with no branch to type. An annotation is an open pull request (named after the branch it goes to; after its author when that is the default branch) or a `.umr` kept on a branch itself (when it differs from the default branch's). Under a file, tick two or more and click "Adjudicate this file"; the result is merged into the default branch.
  - **Agreement**: by AnCast++ (Sun & Xue 2024; `umr4nlp/ancast` vendored as released and run in the browser with its defaults). For every two annotators: the F of the sentence graphs, of modality, of temporal relations, of coreference, and the comprehensive F, and how many sentences are identical; each sentence also has its own AnCast F. The numbers are those of `ancast -s doc`. numpy is downloaded the first time.
  - **No base: a new version**: the merged version is a new one, and none of the annotations is its base. What all annotators have is in it; every place they differ in is decided one by one. A graph cannot have holes, so a place not decided yet reads as the first annotation has it for now, and the page shows it in amber as undecided, not as taken. Sentences identical in all annotations need nothing; in the list ✓ is identical, ○ has places to decide (with the sentence's F and how many), ● is decided.
  - A sentence that differs: the wide column on the left is the sentence in **the new version** as it now is; beside it, one column for each annotator's own annotation (its nodes under the new version's names). The new version has four colours: black is what every annotator has; amber is a place not decided yet (the reading it has for now, and the other reading with a dotted line); blue is decided and in this version, though not every annotator has it; grey, struck out, is decided and not taken. “Differences only” dims the lines all share. Below, the **places that differ** one by one (concept, attribute, role, alignment, a node or relation only one has, document-level relations), each reading side by side with whose it is (alice: it-01 ｜ bob: they-01); pointing at one marks its lines in the new version. Places decided otherwise than the first annotation reads them are listed apart ("Decided, not as … has it") and can be put back.
  - "Have a model explain these differences": the model picked in the toolbar reads both annotations and the list and says, for each difference, what it is, which side it prefers and on what grounds; it can also go through every sentence that differs at once. It advises; it decides nothing.
  - **A sentence is shown in two parts that scroll by themselves**: above, the sentence and the graphs (the new version, and a column for each annotator); below, the places to decide. The graphs stay in sight while you go through the places. Only the sentence graph is shown here; the document-level annotation is read and decided in **Whole document**.
  - **Every annotator has a number and a colour** (with three or four annotations too): a place not decided yet has an amber ground and every reading written, each in its annotator's colour and followed by the numbers of those who have it, such as `political-organization¹³ political-party²`.
  - **Every reading is a large button**: it says the reading itself (with whose it is), changes colour under the pointer, and a click decides the place so; or decide it in your own words.
  - **Adjustable heights**: drag the bar between the two parts to give the graphs or the choices more room; double-click to put it back. Point at an undecided place in the new version and its card below comes into view, marked.
  - **The model's reason at the place**: a place the model decided says on its own card why it decided so; point at the card and the place is marked in the graphs above. The table of decisions is still there.
  - **The model that adjudicates** is the one picked in the toolbar's model menu (in this mode).
  - **When a node goes**: the document-level relations that named it go with it, and the page lists which. The same in the expert mode.
  - **The same node everywhere**: point at a node in any graph and the same node is marked and brought into view in the others, and its words are marked in the sentence.
  - **Whole document** (the button above the sentences): the whole text on top; below, a pane each for temporal, coreference and modal with every sentence's document-level relations, each end as its variable and words. A place that differs shows both readings there and is decided there; pointing at a relation marks its words in the text, and a sentence's number goes back to that sentence.
  - Each place is decided by the button of the reading wanted (the new version is written that way, and the steps underneath follow; when that is the reading it has for now, nothing changes and the place is listed as decided, which can be undone), or **💬 In my own words** (say how it should be annotated: a model proposes the change, and once you apply it the place counts as decided). "All as alice has" and "All as bob has" do it at once. The few that no change can make (a different top of the graph, say) say why: keep the reading as it is, word them, or "✎ Change it myself" in the expert mode. What your own change (worded, or made by hand) leaves different from the annotations is your decision, and is not asked about. "↺ Start this sentence over" puts the sentence back as it was at the start and forgets everything decided in it (it asks first). With more than two annotations, pick which two the model's remarks and the scores are of.
  - **A model adjudicates**: "🤖 Have a model adjudicate this sentence" on a sentence, or "🤖 Have a model adjudicate N sentences" on the left. The model (the strong one picked in the toolbar), with the guidelines at hand, decides in stages: ① nodes under different concepts → ② nodes not all annotations have (asked together, once) → ③ attributes and alignments → ④ relations between nodes → ⑤ document-level relations. Each stage is one question; what it takes is applied at once, so the next stage is asked about the sentence as it then is; what all annotations have the same is not asked. Then ⑥ a review: the sentence as decided is read once more, and at most three places that may still be wrong are pointed out (annotators can be wrong together); "Review once more" runs another round. The page lists every decision with its reason; a place the model says nobody got right stays open, with what it said; a place a review pointed out is looked at and left, or changed. The flow is drawn in `docs/ADJUDICATION.md`.
    A sentence a model adjudicated can be adjudicated **again** (“🤖 Adjudicate again”): what the model decided is opened and asked once more, stage by stage, on the sentence as it now is; what a person decided stays, and the record says which round. “Export the adjudication record (.json)” writes each decision with the model's grounds, and the review points to a file, for comparing a model's adjudication with a person's.
  - "Merge into main" is offered **only when every change is decided** (until then the button is grey and says which sentences are left). The version is written to a new branch `adjudicate/…`, a pull request is opened (its description says which annotations were compared, the agreement table, which sentences differed and were decided place by place, how many places were decided for the reading the version had for now, and how many were your own decision), and merged into the base branch; then the annotators' pull requests are closed with a note (optional). When the base branch is protected and the merge fails, the pull request stays open: merge it on GitHub.
  - A branch the repository does not have yet (to collect the annotations on a branch `annotations`, say) is made from the default branch when an annotation is submitted to it, and when merging.
  - What was fetched and decided is kept in this browser; after a reload the work goes on.

## 1. Procedures and stages

- **Three languages**: Chinese (web-zh), English (web-en), Uzbek (web-uz), picked from the document's language.
- **Stage 1 · generate** (optional): a model writes a sentence's whole graph, alignment and document-level annotation at once, which are then taken apart into the steps of the next two stages.
- **Stage 2 · sentence**: the sentence graph built step by step, one skill per step.
- **Stage 3 · document**: the document level, in three steps side by side (1, 2, 3) that do not touch each other: modal, temporal, coref.
- A document opens on stage 1; it is optional: switch to stage 2 to annotate step by step from the start.

## 2. Documents

- The page ships **no documents**: the first visit is empty and says how to import one or open one from GitHub. A document is kept in this browser only.
- **Delete**: the 🗑 beside the document menu deletes the document on screen (it asks once), with its annotation, progress and adjudication record in this browser; this cannot be undone. Another document opens, or the page is empty again.
- **Import…**:
  - plain text, one sentence per line or split into sentences automatically;
  - a .umr file, its sentences only (to annotate again) or with its annotation (every loaded step is confirmed, and can still be changed);
  - **the language is found from the text and you confirm it**: once a file is picked or text pasted, the dialog says in large type which language it found (中文 / English / O'zbekcha; it says so when it is not sure) and which procedure the document will open with; click another if it is wrong. Opening from GitHub does the same. Uzbek is recognised by its common words and its oʻ, gʻ spellings (Cyrillic too).
- Imported documents and your progress are kept in this browser; after a reload the page offers to restore them.

## 3. Stage 1: whole sentences

- **umr_generate** writes the sentence's graph (penman), alignment and document-level annotation, looking at every sentence before it as it is now (corrections included). GPT-6.1 Sol by default, Opus 5.5 as an option.
- **convert** checks the result (does the graph parse, are the alignments inside the sentence, are the variables in the document-level annotation there) and, once confirmed, takes it apart into steps of stages 2 and 3, tagged "generated".
- **▶▶ Generate all** generates and converts every sentence in turn, and stops at a sentence that fails.
- **Uzbek is tokenized first**: the rule step tokenizer does more than split at spaces. Punctuation and quotes are split off, forms like 2023-yil, kecha-yu and kelasizmi? are split, and compounds and suffixes are not.
- For a step no model ran (generated in stage 1, or loaded from a .umr file), the page runs a PropBank lookup for each concept with a sense number; you can see them in the "Tool calls" tab.

## 4. Stage 2: step by step

- **The tree of steps**: sent_type decides what a piece is (asking Jev), and hands it to discourse, predicate, np_phrase or special_entity, down to the stop leaves.
- **Each finished step is confirmed** before the sentence's next step starts:
  - **Enter**: confirm and run the next step;
  - **Tab**: re-run with a hint (tell the model what is wrong);
  - **Edit**: change the output yourself. The steps below whose input did not change are kept, and document-level relations that point at this step follow it.
- **Tabs**:
  - Output (Penman);
  - Input & prompt (what the model got);
  - Q&A (Jev's questions and answers);
  - Tool calls (what the model looked up; you can call a tool with your own arguments);
  - Graph (click a node to go to the step that wrote it, hover to see its aligned words);
  - UMR text (the variables are links).
- **All sentences: next step** runs each sentence's next step.
- **Models**: the toolbar switches the model: Anthropic's Haiku, Sonnet, Opus, Fable and OpenAI's GPT-6 Luna, GPT-6.1 Terra, GPT-6.1 Sol, GPT-6.2 Sol, GPT-6 Astra, each from cheap to strong. On stage 1 it picks the model that writes whole sentences; on the other stages, the agent steps' model.
- **Timer**: per sentence and per stage.
- **The four panes fold**: context, skills, the work in the middle and AI; the ⟨ in a pane's title folds it to a strip, and the strip opens it again; the other panes widen.

## 5. Stage 3: the document level

- **modal** is written by a rule (following umr-tool's conversion), with no model call.
- **temporal and coref** are annotated by a model, for the sentence and its relations to the sentences before it.
- Nodes show as `<node: words / concept>`, next to a table of the nodes of this sentence and the ones before it.
- Editing one step leaves the others as they are; when a sentence's graph changes, the relations pointing into it follow.

## 6. The right pane

- **Change this sentence's graph**:
  1. Write a comment on what to change (by variable, by words of the sentence, or by step).
  2. A model reads the sentence's tree of steps and its table of variables, and proposes changes: add or delete a node, change a concept, add or delete a relation, set an attribute (aspect, modstr, …). It looks up skills, PropBank, gold annotations and the guidelines when it needs to.
  3. Look at them in color on the UMR text and the graph: **green** is added, **red struck through** is deleted, **orange** is changed.
  4. Pick the ones to keep and apply them. The steps are made again down to the leaves, so nothing has to be added by hand; untouched steps are kept as they were, and document-level relations follow.
- **Reflect on this step** (the selected step):
  - ① edit the skill yourself;
  - ② correct the output, and the AI finds what in the skill went wrong;
  - ③ say what is wrong, and the AI edits the skill.
  - Proposed edits are shown as diffs and applied only when picked; then you can re-run the step to check.
- Which skill each card uses, what the model is given and which model it uses are set in registry.yaml's `user_panel`.

## 7. Skills and tools

- **The skills column** lists every skill (the right pane's too) and its files: read, edit, save a new version, compare versions, restore the original. A saved version is used from the next run on.
- **The models' tools** (all answer in formatted Markdown):
  - propbank_lookup: every roleset and example of the Chinese and English PropBank;
  - search_annotations: gold annotations;
  - search_guidelines: the UMR guidelines (the revised version);
  - umr_specification: the UMR specification by chapter or entry: the specification sheet, and the nine chapters of the UMR Schema site (relations, attributes, abstract concepts, the hierarchy of named-entity types, document-level annotation). The generating model, the assistant of the chat and the adjudicating model can all look it up, and so can a person in the expert mode.

## 8. Export

- **.umr**, with the alignment filled in or as produced.
- **Training data (JSONL)**: each step's input and output, for confirmed steps only or for all of them.
- **The work record (JSON)**, and **the skill files you edited**.

## 9. Settings (⚙)

Under the API keys, two choices say which way Anthropic's models and OpenAI's models go: automatic (direct with the maker's own key, else, or when the direct call is refused, through OpenRouter), direct only, or OpenRouter only. Direct OpenAI calls use `/v1/responses`.

The GitHub token (see 0.5) is here too, kept in this browser only.

Four parts, each of which folds:
- **API keys**: OpenRouter, Anthropic, OpenAI, TypeSafe (Jev), kept in this browser only.
- **Models**: nothing to choose here; models are picked in the toolbar. The service follows the keys: the maker's own key (Anthropic, OpenAI) directly when it is there, else OpenRouter. You see what each kind of call runs now, through which service, and which models can run.
- **Jev**: through TypeSafe directly or through OpenRouter.
- **Other**: how many model calls run at once.
- The interface language: the EN / 中文 button in the toolbar.
