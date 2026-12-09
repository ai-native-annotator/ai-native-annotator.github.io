# SkillParse workbench: what it does

Step-by-step UMR annotation in the browser: SkillParseUMR's annotation procedure runs in the page itself, with no server. Your model API keys stay in this computer's browser.

## 0. Three ways to work (toolbar: Raw | Expert | Apprentice)

They are three views of the same annotation; switch at any time, and everything is still there.

- **Expert** (for speed): one button, "▶ Generate the document", writes the whole document (several sentences in one answer: graph, alignment, document-level annotation); then you correct it sentence by sentence. While it is written there is a progress bar, the time so far and about how long is left; the whole document is given to the model and written in one answer; when an answer stops short (a sentence left out, one that cannot be loaded), the rest is asked for from the first sentence missing, and the model is then given every earlier sentence as it is now (your corrections included).
  - The middle shows one sentence: its tool calls (folded), its UMR text (the graph, then the document-level annotation as the file writes it), its drawing (folded; open it to see), its document-level relations. Those are written with **words** (「Republicans」 snt 1 same-entity 「the party」), not variables; a relation's label can be changed, a relation deleted, one added (nodes are picked by their words).
  - **Where to look first**: above a sentence, the places of it that are likely to need a look; the list of sentences counts them (⚠). They come from two sources: what the model said it was least sure of when it generated the document, and rule checks (a sense PropBank lacks, a role its frame lacks, an event without aspect or temporal relation, a node aligned to no word, a placeholder not expanded). Clicking one names its node in the chat.
    What the model said it was unsure of does not stay for ever: once you have changed the node it names (its concept, a relation, an attribute, a document-level relation of it) that line goes, and when the sentence is generated again all of its old ones go.
  - The right is a chat: say what is wrong, the model proposes changes, they are drawn in color on the graph, and Enter applies the ones ticked. The model is always given the whole document (each sentence's graph, alignment and document-level annotation) and the sentence you are looking at, and it can change the document-level relations too, across sentences as well ("s5d depends-on s10f": added, relabelled or removed; the relation is kept with the later sentence): a comment about this sentence changes only it, "everywhere …" changes every sentence it applies to; each change says its sentence, and a click goes there.
  - The drawing can be changed directly: open "Drawing", click a concept, the words it is aligned to (as 3-4: one concept can stand for several tokens), an attribute's value (aspect …) or a relation's label to change it, Enter keeps it, an attribute left empty goes; the steps underneath and the document-level relations follow.
  - The UMR text can be changed directly too: click a concept to change it; the small box says which tokens the node is aligned to and which words they are, and those words are marked in the sentence above (pointing at a concept or a variable marks them as well). Only the concept is changed there, never the alignment (one that was filled in from the concept is kept too). A relation's label or an attribute's value can be clicked the same way. Enter keeps the change, Esc leaves it; the steps underneath and the document-level relations follow.
  - **The whole document**: the "Whole document" button above the sentences puts the whole text in the middle (a line a sentence; a sentence's number goes back to it), and below it every **temporal and coreference relation** of the document, each saying which sentence it is kept with (modal relations stay inside a sentence and are shown there). A label is changed, a relation removed or added there: a new relation's two ends are picked in the menus or by clicking their words in the text (a clicked word goes to the end being picked), and it is kept with the later of its two sentences. Under them, every sentence's UMR text, closed, and changed where it is written once opened. Pointing at a relation, or at a concept or variable of the UMR, marks its words in the text; pointing at a word marks the relations it is in.
  - **Tools called by hand**: opened, a sentence's tool calls end with a form to call any tool of the procedure yourself (PropBank, the gold annotations, the guidelines): pick the tool, fill in its parameters, and the answer is shown as the model would get it, marked "by hand". These are look-ups: nothing of the annotation changes, and they are kept only while the document is open.
  - **The alignment is settled at the start**: when a sentence arrives whole (generated, alone or with the document, or loaded from a .umr), a node with no alignment whose concept is written in the sentence is given those words then, and they are kept (marked as found by the page; such a concept is underlined with dashes in the UMR text). Of a word the sentence has more than once, the place nearest to the words of the node's neighbours in the graph is taken: its own children first (what modifies a word stands next to it), then its parents; with no neighbour placed yet, the first place no other node has. Such a node is listed among the places to look at first: clicking it there offers every place the word is written (with the words around it, marked in the sentence while pointed at), and one click settles it; the present place confirms it. The box of a concept in the UMR text offers the same ("✓ Confirm this alignment"). Nothing is guessed afterwards: a change of its concept, or anywhere else, leaves it on the same words; a node you say stands for no word has none; a node added later is looked for once, when it is added. A sentence annotated step by step is still looked at only when it is shown.
  - Two nodes that are one concept (Uzbek `sovg'a qildi`): say in the chat "make X and Y one node, sovg'a-qil", and the model merges them (`merge_nodes`); the node is aligned to both words. The Uzbek procedure writes noun + qil-/et-/ber-/ol-/bo'l- as one node (`sovg'a-qil`) when it generates.
  - "Generate this sentence again" takes an optional hint; Enter = right, next sentence; Shift+Enter = previous. No step ids; tool calls stay closed.
- **Apprentice** (for understanding): nothing is generated ahead. On the left, the sentence's graph so far (or its UMR text); on the right, **how the sentence is cut piece by piece** (each piece under the piece it was cut from, with its kind and the concepts written for it), and under that the step picked: its piece of the sentence, what it decides, the skill's full instructions, what it looked up, its answer, what it cuts the piece into. A click on a line, on a node of the drawing, or on a variable of the UMR text shows that step (its nodes are marked in both). For the step waiting for you, Enter if it is right. **Any step** (of a finished sentence or a loaded file too) can be corrected by hand, or run again with a hint (Tab). The sentence graphs first, then the document level.
- **Raw**: the four panes described below, everything by hand.

## 0.5 Several annotators and adjudication (GitHub ▾, and Adjudicate in the toolbar)

Annotations live in a GitHub repository, and adjudication is done entirely with git. First put a GitHub token in ⚙ Settings (kept in this browser only, sent only to api.github.com; a fine-grained token for the one repository is best: Contents read and write, Pull requests read and write).

- **An annotator**: "GitHub ▾ → Open a file from GitHub", give the repository (`owner/name`, or paste the file's address), pick a `.txt` (the text) or `.umr` file, and annotate as usual (in any mode). Then "GitHub ▾ → Submit my annotation": the annotation is written to a branch of your own, `annotate/<your login>/<file>`, and a pull request to the base branch is opened. Without write access the repository is forked to your account first and the pull request comes from the fork. Submitting again updates the same pull request. The annotation of `a.txt` is kept as `a.umr` next to it.
- **The adjudicator**: switch to Adjudicate. The annotations come from one of two places, **two or more** of them:
  - **A GitHub repository**: give the repository (in full) and, if you like, a keyword of the file name, and click "Find annotations". Annotators annotate the same file each on a branch of their own, so the result is listed by **file**: one line with a tick for each annotation of that file on the different branches, with no branch to type. An annotation is an open pull request (named after the branch it goes to; after its author when that is the default branch) or a `.umr` kept on a branch itself (when it differs from the default branch's). Under a file, tick two or more and click "Adjudicate"; the result is merged into the default branch.
  - **Files of this computer**: pick two or more `.umr` files (the same text, one per annotator; several at once, or a few at a time). Each is named after its file (change the name if you like); the first is the base.
  - **Agreement**: by AnCast++ (Sun & Xue 2024; `umr4nlp/ancast` vendored as released and run in the browser with its defaults). For every two annotators: the F of the sentence graphs, of modality, of temporal relations, of coreference, and the comprehensive F, how many sentences are identical, and the F of the sentence on screen. The numbers are those of `ancast -s doc`. numpy is downloaded the first time.
  - **Points**: the merged version starts, whole, as one of the annotations: the base (the first, unless you pick another at the top left: every sentence that differs and was not worked on yet starts again from it; a sentence already worked on keeps its own). The merged version is paired with every annotator's annotation sentence by sentence (AnCast's pairing of the nodes), and **every place where the annotators do not all have what the merged version has** is a point: a concept, an attribute, a role, an alignment, a node or a relation only some have, a document-level relation that is there or not, or labelled differently. A point says what each annotator has there (alike readings together), with a ✓ on the one the merged version has now.
  - **The model adjudicates**: in this mode the toolbar's "Model" picks **the model that adjudicates** (the strongest by default). "🤖 Have the model adjudicate this sentence", or "🤖 Model: adjudicate all" on the left: the model is given the merged version, every annotator's annotation and the numbered list of points (it can look up PropBank, gold annotations and the guidelines), and decides for each point **whose reading prevails**, and says why: one annotator's reading; none is right, so it writes its own (as changes); all are acceptable (nothing changes); or it cannot tell (left to you). Its decisions go **straight into the "suggested annotation"**, and the steps underneath follow; you can change every one of them. When the majority is wrong it should take the minority's reading and say why.
  - **The ways a point is settled, each in a colour of its own**: majority (the merged version has what most annotators have), minority (against the majority), picked (no majority: two annotations, or a tie), either (all acceptable; left as it was), rewritten (none right: the model wrote another), by hand (you changed it), open (not decided, or the model could not tell). The left has the legend with how many points each has; in the list a sentence has a small dot for each way its points went, and the number of points still open.
  - **Columns side by side** (the middle): a column per annotator (the ◂ in its head folds it to a strip) with that annotator's own text (its nodes under the merged version's names, to read beside it), then the **suggested annotation**: the sentence as the merged version has it now. Every point is coloured where it is written in every column, by the way it was settled: the reading taken on a solid ground, the others struck through. Point at one anywhere and the same point lights up in every column and in its explanation; click, and the explanation scrolls into view. "Use all of X's" under a column takes the whole sentence from that annotator (what was decided in the sentence is dropped; you are asked first).
  - **The points explained** (the right): a card per point, in the colour of how it was settled: what differs and where, what each annotator has, who decided (which model, or you), and why. Each reading has "Take this", which changes the merged version at once; "Keep it as it is" settles a point as it stands; "Keep the other N as they are" settles all that is left.
  - **Changing it yourself, as in the expert mode**: in the suggested annotation click a concept, a relation's label or an attribute's value to change it, open "Graph" to change it in the drawing, and change the document-level relations below; at the bottom right is the expert mode's **chat**: say in your own words what to change, the model proposes changes, they are drawn in colour on the suggested annotation, and Enter applies them. A place you change to what no annotator has is recorded as "by hand".
  - **The final document** (a button on the left): the whole merged version, each sentence's graph and document-level annotation, every point coloured by how it was settled, with the count of each way above; it exports as `.umr` from there.
  - "Merge into main" is offered **only when every point is decided** (until then the button is grey and says which sentences are left). The version is written to a new branch `adjudicate/…`, a pull request is opened (its description says which annotations were compared, the agreement table, how many points were settled in each way, at how many points the merged version agrees with each annotator, and how many a model and how many you decided), and merged into the base branch; then the annotators' pull requests are closed with a note (or left open). When the base branch is protected the pull request stays open, to be merged on GitHub. Annotations read from files have no repository: name the repository, branch and path when merging, or just export the `.umr`.
  - A branch the repository does not have yet (to collect the annotations on a branch `annotations`, say) is made from the default branch when an annotation is submitted to it, and when merging.
  - What was fetched and decided is kept in this browser; after a reload the work goes on.

## 1. Procedures and stages

- **Three languages**: Chinese (web-zh), English (web-en), Uzbek (web-uz), picked from the document's language.
- **Stage 1 · generate** (optional): a model writes a sentence's whole graph, alignment and document-level annotation at once, which are then taken apart into the steps of the next two stages.
- **Stage 2 · sentence**: the sentence graph built step by step, one skill per step.
- **Stage 3 · document**: the document level, in three steps side by side (1, 2, 3) that do not touch each other: modal, temporal, coref.
- A document opens on stage 1; it is optional: switch to stage 2 to annotate step by step from the start.

## 2. Documents

- Sample documents come with the page (Chinese, English, Uzbek).
- **Import…**:
  - plain text, one sentence per line or split into sentences automatically;
  - a .umr file, its sentences only (to annotate again) or with its annotation (every loaded step is confirmed, and can still be changed);
  - the language is detected, or you choose it (choose it for Uzbek).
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
- **Models**: the toolbar switches the model: Anthropic's Haiku, Sonnet, Opus, Fable and OpenAI's GPT-6 Luna, GPT-6.1 Terra, GPT-6.1 Sol, GPT-6 Astra, each from cheap to strong. On stage 1 it picks the model that writes whole sentences; on the other stages, the agent steps' model.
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
  - search_guidelines: the UMR guidelines.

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
