"""The page's Python, tested the way the page uses it: through call(method, args), without a
browser or a model (scripts/local_bridge.py). A model's answer is written here by hand, from the
gold annotation of two sentences (fixtures/landslide.umr, english_umr-0001).

    python3 -m unittest discover -s test/python        # also part of `npm test`
"""
import os
import re
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(HERE)), "scripts"))
import local_bridge  # noqa: E402

call = None
GOLD = ""


def setUpModule():
    global call, GOLD
    call = local_bridge.load()
    with open(os.path.join(HERE, "fixtures", "landslide.umr"), encoding="utf-8") as f:
        GOLD = f.read()


def answers(text):
    """Each sentence of a .umr as umr_generate would answer it: {graph, alignment, document}."""
    out = []
    for block in re.split(r"^#{20,}\s*$", text, flags=re.M):
        if "# :: snt" not in block:
            continue
        graph = re.search(r"# sentence level graph:\n(.*?)\n\s*# alignment:", block, re.S).group(1).strip()
        align = {v: [int(x) for x in a.split("-")] for v, a in re.findall(r"^(s\d+\w+): (\d+-\d+)$", block, re.M)}
        document = re.search(r"# document level annotation:\n(.*)", block, re.S).group(1).strip()
        out.append({"graph": graph, "alignment": align, "document": document})
    return out


def loaded(name="landslide"):
    """The fixture opened with its annotation loaded into the steps."""
    call("import_doc", name=name, text=GOLD, fmt="umr-load", lang="en")
    return call("open", skillset="web-en", doc=name)


def concepts(i):
    return {n["var"]: n["concept"] for n in call("graph", i=i)["nodes"]}


class Documents(unittest.TestCase):
    def test_a_text_becomes_one_sentence_per_line_in_its_language(self):
        zh = call("import_doc", name="t_zh", text="他来了。\n\n我走了。\n", fmt="txt-lines")
        self.assertEqual((zh["sentences"], zh["lang"]), (2, "zh"))
        sents = call("open", skillset="web-zh", doc="t_zh")["doc"]["sents"]
        self.assertEqual(sents[0]["tokens"], ["他", "来", "了", "。"])     # Chinese: one character a token

        en = call("import_doc", name="t_en", text="He came .\nI left .\n", fmt="txt-lines")
        self.assertEqual((en["sentences"], en["lang"]), (2, "en"))
        sents = call("open", skillset="web-en", doc="t_en")["doc"]["sents"]
        self.assertEqual(sents[1]["tokens"], ["I", "left", "."])

    def test_running_text_is_cut_into_sentences(self):
        doc = call("import_doc", name="t_split", text="He came. I left. She stayed.", fmt="txt-split", lang="en")
        self.assertEqual(doc["sentences"], 3)

    def test_an_uzbek_document_says_its_language_and_keeps_its_apostrophes(self):
        uz = call("import_doc", name="t_uz", text="O'zbekiston 2023-yil mustaqil .\n", fmt="txt-lines", lang="uz")
        self.assertEqual(uz["lang"], "uz")
        self.assertTrue(call("read_file", path="docs/t_uz.umr").startswith("# :: lang uz\n"))
        self.assertEqual(call("open", skillset="web-uz", doc="t_uz")["doc"]["sents"][0]["tokens"][:2], ["O'zbekiston", "2023-yil"])

    def test_a_umr_file_imported_to_annotate_again_loses_its_annotation(self):
        call("import_doc", name="t_again", text=GOLD, fmt="umr", lang="en")
        desc = call("open", skillset="web-en", doc="t_again")
        self.assertNotIn("loaded", desc)
        self.assertEqual([it["status"] for it in call("items", w="sentence")], ["new", "new"])
        self.assertIn({"id": "t_again", "sentences": 2, "lang": "en"}, call("docs"))

    def test_a_document_without_sentences_is_refused(self):
        with self.assertRaisesRegex(local_bridge.BridgeError, "no sentences"):
            call("import_doc", name="t_none", text="nothing here", fmt="umr")


class LoadedAnnotation(unittest.TestCase):
    def test_a_loaded_file_is_taken_apart_into_confirmed_steps(self):
        desc = loaded()
        self.assertEqual(desc["loaded"]["sentences"], 2)
        self.assertEqual(desc["loaded"]["problems"], [])
        self.assertEqual([w["name"] for w in desc["waves"]], ["generate", "sentence", "document"])
        for wave in ("sentence", "document"):
            self.assertEqual([it["status"] for it in call("items", w=wave)], ["done", "done"])
        steps = call("episode", w="sentence", i=0)["nodes"]
        self.assertEqual((steps[0]["id"], steps[0]["skill"]), ("0B", "sent_type"))
        self.assertTrue(all(n["confirmed"] and n["loaded"] for n in steps))

    def test_what_is_written_out_loads_to_the_same_file(self):
        loaded()
        first = call("render", auto_align=False)["text"]
        self.assertIn("(s1p / publication-91", first)
        self.assertIn("(s1p :same-entity s2p)", first)      # a relation across the two sentences
        call("import_doc", name="landslide_again", text=first, fmt="umr-load", lang="en")
        call("open", skillset="web-en", doc="landslide_again")
        again = call("render", auto_align=False)["text"]
        self.assertEqual(again.replace("landslide_again-s", "landslide-s"), first)

    def test_a_graph_says_which_step_made_each_node(self):
        loaded()
        g = call("graph", i=1)
        self.assertEqual(g["top"], "s2p")
        by_var = {n["var"]: n for n in g["nodes"]}
        self.assertEqual((by_var["s2p"]["node"], by_var["s2p"]["skill"]), ("0", "predicate"))
        self.assertEqual(by_var["s2d"]["words"], "Feb 17 , 2006")
        coref = [r for r in g["doc"] if r["group"] == "coref"]
        self.assertEqual([(r["a"], r["rel"], r["b"]) for r in coref], [("s1p", "same-entity", "s2p")])


class Running(unittest.TestCase):
    """Wave 0 for one sentence: the model's answer is the gold annotation."""

    def setUp(self):
        call("import_doc", name="run", text=GOLD, fmt="umr", lang="en")
        call("open", skillset="web-en", doc="run")
        self.gold = answers(GOLD)

    def test_a_step_waits_to_be_asked_answered_and_confirmed(self):
        ep = call("start", w="generate", i=0)
        self.assertEqual([(n["skill"], n["status"]) for n in ep["nodes"]], [("umr_generate", "pending")])

        ask = call("step", w="generate", i=0, nid="0")
        self.assertEqual((ask["need"], ask["role"], ask["retry"]), ("llm", "generate", False))
        self.assertEqual(ask["emit"], {"graph": "str", "alignment": "dict", "document": "str"})
        self.assertIn("propbank_lookup", [t["name"] for t in ask["tools"]])
        self.assertIn("[1]200 [2]dead", ask["input"])        # the tokens, each with its number

        done = call("complete", w="generate", i=0, nid="0", output=self.gold[0], model="by hand")
        self.assertEqual((done["status"], done["children"]), ("ok", ["0.0"]))
        # the next step (convert) does not start until a person has confirmed this one
        self.assertEqual(call("next_step", w="generate", i=0), {"awaiting": ["0"]})
        with self.assertRaisesRegex(local_bridge.BridgeError, "confirm step 0 first"):
            call("step", w="generate", i=0, nid="0.0")
        call("confirm", w="generate", i=0, nid="0")
        self.assertEqual(call("next_step", w="generate", i=0), {"node": "0.0"})

        # convert is a rule: it runs here, and loads the sentence into the waves after it
        self.assertEqual(call("step", w="generate", i=0, nid="0.0")["status"], "ok")
        self.assertGreater(call("node", w="generate", i=0, nid="0.0")["applied"]["steps"], 0)
        self.assertEqual(call("items", w="sentence")[0]["status"], "done")
        self.assertEqual(call("graph", i=0)["top"], "s1p")
        self.assertEqual(call("items", w="sentence")[1]["status"], "new")       # the other sentence: untouched

    def test_an_answer_that_does_not_fit_is_sent_back_once_then_is_an_error(self):
        call("start", w="generate", i=0)
        call("step", w="generate", i=0, nid="0")
        again = call("complete", w="generate", i=0, nid="0", output={"graph": "(x / y)"})
        self.assertEqual((again["need"], again["retry"]), ("llm", True))
        self.assertIn("the output has no alignment, document", again["input"])
        failed = call("complete", w="generate", i=0, nid="0", output={"graph": "(x / y)"})
        self.assertEqual(failed["status"], "error")
        self.assertEqual(call("items", w="generate")[0]["status"], "error")

    def test_a_tool_runs_for_the_step_and_is_kept_on_it(self):
        call("start", w="generate", i=0)
        call("step", w="generate", i=0, nid="0")
        text = call("tool", w="generate", i=0, nid="0", name="propbank_lookup", args={"lemmas": ["die"], "language": "en"})
        self.assertIn("die-01", text)
        self.assertIn("Unknown tool name", call("tool", w="generate", i=0, nid="0", name="nothing", args={}))
        self.assertEqual([c["tool"] for c in call("node", w="generate", i=0, nid="0")["tool_calls"]], ["propbank_lookup", "nothing"])

    def test_a_whole_document_in_one_answer_is_put_sentence_by_sentence(self):
        sentences = [dict(a, index=k + 1) for k, a in enumerate(self.gold)]
        # the relation between the two sentences is written with the first one: it belongs to the later one
        moved = "(s1p :same-entity s2p)"
        self.assertIn(moved, sentences[1]["document"])
        sentences[1]["document"] = sentences[1]["document"].replace("\n    :coref (%s)" % moved, "")
        sentences[0]["document"] = sentences[0]["document"][:-1] + "\n    :coref (%s))" % moved
        res = call("distribute_generated", sentences=sentences, model="by hand")
        self.assertEqual(res, {"made": [1, 2], "errors": []})
        self.assertEqual([r for r in call("graph", i=0)["doc"] if r["group"] == "coref"], [])
        self.assertEqual([(r["a"], r["b"]) for r in call("graph", i=1)["doc"] if r["group"] == "coref"], [("s1p", "s2p")])
        self.assertTrue(all(n["confirmed"] for w in ("generate", "sentence") for n in call("episode", w=w, i=1)["nodes"]))


class Corrections(unittest.TestCase):
    def setUp(self):
        loaded("fix")

    def test_a_persons_output_replaces_the_steps_and_the_graph_follows(self):
        self.assertEqual(concepts(1)["s2t"], "thing")
        nid = next(n["node"] for n in call("graph", i=1)["nodes"] if n["var"] == "s2t")
        out = call("node", w="sentence", i=1, nid=nid)["output"]
        out["graph"]["nodes"][0]["concept"] = "event"
        call("set_output", w="sentence", i=1, nid=nid, output=out)
        self.assertEqual(concepts(1)["s2t"], "event")              # read after the change: not a kept graph
        self.assertTrue(call("node", w="sentence", i=1, nid=nid)["human"])
        self.assertIn("(s2t / event)", call("render", auto_align=False)["text"])

    def test_a_change_is_tried_without_being_done_then_applied(self):
        change = [{"op": "rename_node", "var": "s2t", "concept": "event"}]
        before = call("graph", i=1)["penman"]
        tried = call("preview_changes", i=1, changes=change)
        self.assertEqual([a["ok"] for a in tried["applied"]], [True])
        marks = [seg.get("m") for line in tried["lines"] for seg in line if seg.get("m")]
        self.assertEqual(sorted(marks), ["chg", "del"])           # the old concept struck through, the new one marked
        self.assertEqual(call("graph", i=1)["penman"], before)     # nothing was changed

        done = call("apply_changes", i=1, changes=change)
        self.assertEqual([a["ok"] for a in done["applied"]], [True])
        self.assertEqual(concepts(1)["s2t"], "event")
        self.assertGreater(done["kept"], 0)                        # the steps the change did not touch stay
        steps = call("episode", w="sentence", i=1)["nodes"]
        self.assertEqual([n["id"] for n in steps if n["origin"] == "changed"], done["changed"])

    def test_a_change_that_cannot_be_applied_says_why(self):
        with self.assertRaisesRegex(local_bridge.BridgeError, "no change could be applied"):
            call("apply_changes", i=1, changes=[{"op": "rename_node", "var": "s2zzz", "concept": "event"}])

    def test_document_level_relations_are_added_relabelled_and_removed(self):
        def temporal():
            return [(r["a"], r["rel"], r["b"]) for r in call("graph", i=1)["doc"] if r["group"] == "temporal"]
        self.assertEqual(temporal(), [("document-creation-time", "overlap", "s2d")])
        call("add_doc_relation", i=1, group="temporal", source="s1l", relation="before", target="s2d")
        self.assertIn(("s1l", "before", "s2d"), temporal())
        with self.assertRaisesRegex(local_bridge.BridgeError, "not a node of this or an earlier sentence"):
            call("add_doc_relation", i=1, group="temporal", source="s9x", relation="before", target="s2d")

        added = next(r for r in call("graph", i=1)["doc"] if r["a"] == "s1l" and r["group"] == "temporal")
        call("change_doc_relation", i=1, origin=added["origin"], relation="after")
        self.assertIn(("s1l", "after", "s2d"), temporal())
        added = next(r for r in call("graph", i=1)["doc"] if r["a"] == "s1l" and r["group"] == "temporal")
        call("change_doc_relation", i=1, origin=added["origin"])
        self.assertEqual(temporal(), [("document-creation-time", "overlap", "s2d")])

    def test_the_nodes_a_relation_may_name_have_their_words(self):
        nodes = {n["var"]: n for n in call("doc_nodes", i=1)}
        self.assertEqual((nodes["s2d"]["sentence"], nodes["s2d"]["text"]), (2, "Feb 17 , 2006"))
        self.assertEqual(nodes["s1l"]["sentence"], 1)                 # an earlier sentence's node can be named too
        self.assertNotIn("s2n", nodes)                               # a name node is not one


class Flags(unittest.TestCase):
    def test_flags_point_at_what_needs_a_look(self):
        loaded("flags")
        flags = call("sentence_flags", i=0)
        kinds = {"doubt", "problem", "unfinished", "no-frame", "role", "no-aspect", "unaligned", "no-time"}
        self.assertTrue(flags and all(f["kind"] in kinds for f in flags))
        # PropBank has no landslide-01, and the file gives the event no aspect
        self.assertEqual([(f["kind"], f["var"], f["text"]) for f in flags],
                         [("no-frame", "s1l", "landslide"), ("no-aspect", "s1l", "landslide")])
        self.assertEqual(call("flag_counts"), [2, 0])

    def test_propbank_is_still_asked_after_another_document_was_opened(self):
        # a tool file is loaded once and kept, while each open forgets the loaded modules: the
        # flags that need PropBank (no-frame, role) once went missing from the second open on
        loaded("flags_first")
        loaded("flags_second")
        self.assertIn("no-frame", [f["kind"] for f in call("sentence_flags", i=0)])


def generated(name, doubts=()):
    """One Chinese sentence generated whole: 吃 is given its word, 海绵 is given none."""
    call("import_doc", name=name, text="它们吃海绵。\n", fmt="txt-lines", lang="zh")
    call("open", skillset="web-zh", doc=name)
    sentence = {"index": 1, "graph": "(s1x / 吃-01 :aspect activity :ARG1 (s1x2 / 海绵))", "alignment": {"s1x": [3, 3]},
                "document": "(s1s0 / sentence)", "doubts": list(doubts)}
    res = call("distribute_generated", sentences=[sentence], model="by hand")
    assert res == {"made": [1], "errors": []}, res
    return sentence


def node(var, auto_align=False):
    return next(n for n in call("graph", i=0, auto_align=auto_align)["nodes"] if n["var"] == var)


class Alignment(unittest.TestCase):
    """A sentence that arrives whole (generated, or loaded from a file) has its alignment settled
    then: what can be found is found once and kept, and nothing is guessed afterwards."""

    def test_words_found_for_a_node_are_kept_from_the_start(self):
        generated("al_found")
        n = node("s1x2")                               # asked for without anything filled in
        self.assertEqual((n["align"], n["words"], n["auto"], n["settled"]), ("4-5", "海 绵", True, True))
        self.assertEqual((node("s1x")["align"], node("s1x")["auto"]), ("3-3", False))     # the model's own
        self.assertIn("s1x2: 4-5", call("render", auto_align=False)["text"])

    def test_a_concept_changed_keeps_the_words_it_had(self):
        generated("al_rename")
        call("apply_changes", i=0, changes=[{"op": "rename_node", "var": "s1x2", "concept": "海洋"}], name="global_change")
        n = node("s1x2")
        self.assertEqual((n["concept"], n["align"], n["settled"]), ("海洋", "4-5", True))
        # and so does a change elsewhere in the sentence
        call("apply_changes", i=0, changes=[{"op": "set_attribute", "var": "s1x", "attribute": "aspect", "value": "state"}],
             name="global_change")
        self.assertEqual(node("s1x2")["align"], "4-5")

    def test_nothing_is_guessed_after_the_alignment_is_settled(self):
        generated("al_none")
        # a person says the node stands for no word: it has none, though its concept is in the sentence
        call("apply_changes", i=0, changes=[{"op": "set_span", "var": "s1x2", "span": None}], name="global_change")
        self.assertEqual(node("s1x2", auto_align=True)["align"], "0-0")
        # and words a person gives it are its own, not found ones
        call("apply_changes", i=0, changes=[{"op": "set_span", "var": "s1x2", "span": [4, 5]}], name="global_change")
        n = node("s1x2")
        self.assertEqual((n["align"], n["auto"], n["settled"]), ("4-5", False, False))

    def test_a_node_added_later_is_looked_for_once(self):
        generated("al_added")
        call("apply_changes", i=0, name="global_change", changes=[
            {"op": "add_node", "var": "n1", "concept": "它们", "span": None, "parent": "s1x", "role": "ARG0"}])
        added = next(n for n in call("graph", i=0, auto_align=False)["nodes"] if n["concept"] == "它们")
        self.assertEqual((added["align"], added["settled"]), ("1-2", True))
        self.assertEqual(node("s1x2")["align"], "4-5")          # the one found before is where it was

    def test_a_loaded_file_is_settled_too_and_what_is_kept_comes_back(self):
        # the file gives 海绵 no alignment
        text = ("#" * 80 + "\n# :: snt1\nIndex: 1 2 3 4 5 6\nWords: 它 们 吃 海 绵 。\n\n# sentence level graph:\n"
                "(s1x / 吃-01\n    :ARG1 (s1x2 / 海绵))\n\n# alignment:\ns1x: 3-3\ns1x2: 0-0\n\n"
                "# document level annotation:\n(s1s0 / sentence)\n")
        call("import_doc", name="al_file", text=text, fmt="umr-load", lang="zh")
        call("open", skillset="web-zh", doc="al_file")
        self.assertEqual((node("s1x2")["align"], node("s1x2")["settled"]), ("4-5", True))
        state = call("snapshot")
        call("import_doc", name="al_file", text=text, fmt="umr", lang="zh")
        call("open", skillset="web-zh", doc="al_file")
        call("restore", state=state)
        self.assertEqual((node("s1x2")["align"], node("s1x2")["settled"]), ("4-5", True))

    def test_a_sentence_annotated_step_by_step_is_still_looked_at_each_time(self):
        # nothing arrived whole: its steps come one by one, and a node without words is shown with
        # the words its concept is found at only while it is asked for
        loaded("al_steps")
        self.assertFalse(any(n["settled"] for n in call("graph", i=0)["nodes"]))


def two_men(name):
    """An English sentence generated whole in which a word is written twice: only "saw" is given
    its word. The object is written first in the graph, and stands second in the sentence."""
    call("import_doc", name=name, text="The old man saw the young man .\n", fmt="txt-lines", lang="en")
    call("open", skillset="web-en", doc=name)
    graph = ("(s1x / see-01 :aspect state :ARG1 (s1x2 / man :mod (s1x3 / young)) "
             ":ARG0 (s1x4 / man :mod (s1x5 / old)))")
    res = call("distribute_generated", model="by hand", sentences=[
        {"index": 1, "graph": graph, "alignment": {"s1x": [4, 4]}, "document": "(s1s0 / sentence)"}])
    assert res == {"made": [1], "errors": []}, res


class RepeatedWords(unittest.TestCase):
    """A node with no words of its own whose word is written more than once: the place nearest to
    the words of its neighbours in the graph; and a person is asked which."""

    def test_a_repeated_word_goes_to_the_place_its_neighbours_are_at(self):
        two_men("rep_near")
        # "man" is tokens 3 and 7; the young man is the second, though its node is written first
        self.assertEqual({v: node(v)["align"] for v in ("s1x2", "s1x3", "s1x4", "s1x5")},
                         {"s1x2": "7-7", "s1x3": "6-6", "s1x4": "3-3", "s1x5": "2-2"})

    def test_the_places_it_could_be_are_listed_and_flagged(self):
        two_men("rep_flag")
        self.assertEqual(node("s1x2")["places"], [[3, 3], [7, 7]])
        self.assertNotIn("places", node("s1x3"))           # "young" is written once
        self.assertNotIn("places", node("s1x"))            # the model said where "saw" is
        flags = [f for f in call("sentence_flags", i=0) if f["kind"] == "guessed"]
        self.assertEqual(sorted((f["var"], f["text"], f["places"]) for f in flags),
                         [("s1x2", "man", [[3, 3], [7, 7]]), ("s1x4", "man", [[3, 3], [7, 7]])])

    def test_a_person_saying_which_place_settles_it(self):
        two_men("rep_said")
        # the place it has, said by a person: confirmed, and no longer a guess
        call("apply_changes", i=0, name="global_change", changes=[{"op": "set_span", "var": "s1x2", "span": [7, 7]}])
        n = node("s1x2")
        self.assertEqual((n["align"], n["auto"], "places" in n), ("7-7", False, False))
        self.assertEqual([f["var"] for f in call("sentence_flags", i=0) if f["kind"] == "guessed"], ["s1x4"])
        # the other one too: the words found for it stayed its own meanwhile
        self.assertEqual((node("s1x4")["align"], node("s1x4")["settled"]), ("3-3", True))
        call("apply_changes", i=0, name="global_change", changes=[{"op": "set_span", "var": "s1x4", "span": [3, 3]}])
        self.assertEqual((node("s1x4")["align"], node("s1x2")["align"]), ("3-3", "7-7"))
        self.assertEqual([f for f in call("sentence_flags", i=0) if f["kind"] == "guessed"], [])

    def test_with_nothing_near_placed_it_is_the_first_free_place(self):
        import umroutputhandler as U
        words = "the dog and the dog".split()
        align = [("a", "0-0"), ("d1", "0-0"), ("d2", "0-0")]
        near = ({"a": ["d1", "d2"]}, {"d1": ["a"], "d2": ["a"]})
        added = U._fill_alignments(align, {"a": "and", "d1": "dog", "d2": "dog"}, words, "en", near)
        self.assertEqual(added, [("d1", "2-2"), ("d2", "5-5")])


class OwnToolCalls(unittest.TestCase):
    """A person calls the procedure's tools outside any step (expert mode)."""

    def test_the_tools_are_listed_once_each_with_their_parameters(self):
        loaded("tools_listed")
        specs = {s["name"]: s for s in call("tool_specs")}
        self.assertLessEqual({"propbank_lookup", "search_annotations", "search_guidelines"}, set(specs))
        self.assertEqual(specs["propbank_lookup"]["parameters"]["required"], ["lemmas", "language"])
        self.assertNotIn("ctx", specs["search_annotations"]["parameters"]["properties"])

    def test_a_call_answers_as_the_model_would_be_answered_and_keeps_nothing(self):
        loaded("tools_called")
        before = call("sentence_tools", i=0)
        text = call("call_tool", name="propbank_lookup", args={"lemmas": ["bury"], "language": "en"})
        self.assertIn("bury-01", text)
        self.assertEqual(call("sentence_tools", i=0), before)
        with self.assertRaises(local_bridge.BridgeError):
            call("call_tool", name="no_such_tool", args={})


class Doubts(unittest.TestCase):
    DOUBTS = [{"var": "s1x", "note": "义项不确定：也可能是 02"}, {"var": "s1x2", "note": "也可能是地名"}, {"note": "整句的结构拿不准"}]

    def doubts(self):
        return [(f["var"], f["note"]) for f in call("sentence_flags", i=0) if f["kind"] == "doubt"]

    def test_what_the_model_doubted_is_shown_with_its_sentence(self):
        generated("db_shown", self.DOUBTS)
        self.assertEqual(self.doubts(), [("s1x", "义项不确定：也可能是 02"), ("s1x2", "也可能是地名"), (None, "整句的结构拿不准")])

    def test_a_doubt_goes_once_a_person_has_changed_the_node_it_is_about(self):
        generated("db_changed", self.DOUBTS)
        call("apply_changes", i=0, changes=[{"op": "rename_node", "var": "s1x2", "concept": "海洋"}], name="global_change")
        self.assertEqual([v for v, _ in self.doubts()], ["s1x", None])

    def test_no_doubt_outlives_the_sentence_being_written_again(self):
        sentence = generated("db_again", self.DOUBTS)
        call("step", w="generate", i=0, nid="0")
        done = call("complete", w="generate", i=0, nid="0", output={k: sentence[k] for k in ("graph", "alignment", "document")})
        self.assertEqual(done["status"], "ok")
        self.assertEqual(self.doubts(), [])


class Kept(unittest.TestCase):
    def test_kept_work_is_put_back_as_it_was(self):
        loaded("keep")
        call("add_doc_relation", i=1, group="temporal", source="s1l", relation="before", target="s2d")
        text = call("render", auto_align=True)["text"]
        state = call("snapshot")
        self.assertEqual(state["version"], 4)

        call("import_doc", name="keep", text=GOLD, fmt="umr", lang="en")       # the document again, with nothing done
        call("open", skillset="web-en", doc="keep")
        self.assertEqual(call("items", w="sentence")[0]["status"], "new")
        call("restore", state=state)
        self.assertEqual(call("render", auto_align=True)["text"], text)
        self.assertEqual([it["status"] for it in call("items", w="document")], ["done", "done"])

    def test_work_kept_in_another_form_is_refused(self):
        loaded("keep2")
        with self.assertRaisesRegex(local_bridge.BridgeError, "earlier version"):
            call("restore", state=dict(call("snapshot"), version=1))

    def test_training_examples_are_the_confirmed_steps(self):
        loaded("train")
        res = call("training")
        self.assertEqual(res["left_out"], 0)
        self.assertEqual({r["source"] for r in res["records"]}, {"loaded"})
        self.assertEqual({r["wave"] for r in res["records"]}, {"sentence", "document"})


class Entry(unittest.TestCase):
    def test_only_the_listed_methods_can_be_called(self):
        loaded("entry")
        for name in ("_finish", "method", "engine", "__init__", "worktree", "nothing"):
            with self.assertRaisesRegex(local_bridge.BridgeError, "has no method"):
                call(name)

    def test_every_listed_method_is_there(self):
        loaded("entry2")
        bridge = local_bridge.bridge()
        for name in sorted(bridge.METHODS):
            self.assertTrue(callable(bridge.SESSION.method(name)), name)

    def test_a_graph_is_kept_only_while_the_page_reads(self):
        loaded("reads")
        engine = local_bridge.bridge().SESSION.engine
        call("graph", i=0)
        call("sentence_flags", i=1)
        self.assertEqual(sorted(engine.assembled), [False, True])      # kept from one read to the next
        kept = engine.assembled[True]
        call("graph", i=1)
        self.assertIs(engine.assembled[True], kept)
        call("confirm", w="sentence", i=0, nid="0")                    # anything that may change a step
        self.assertEqual(engine.assembled, {})
        self.assertFalse(engine.reading)


def another_annotation():
    """The sample as another annotator might have it: nodes named in a way of their own, a concept,
    an attribute and a role that differ, a node left out and two added, an alignment not given, and
    document-level relations relabelled, left out and added."""
    o = GOLD
    for old, new in (
            ("(s1d / die-01", "(s1d / dead-01"),
            ("                    :aspect state)\n                :aspect state)", "                    :aspect state)\n                :aspect activity)"),
            (":ARG3 (s1a / and", ":ARG2 (s1a / and"),
            ('        :aspect process)\n    :place (s1c / country :wiki "Philippines" \n        :name (s1n / name :op1 "Philippines"))))',
             "        :aspect process)\n    :mod (s1h / huge\n        :degree (s1v / very))))"),
            ("s1p2: 4-4", "s1p2: 0-0"), ("s1c: 8-8\ns1n: 0-0", "s1h: 0-0\ns1v: 0-0"),
            ("(s1l :overlap s1d)", "(s1l :before s1d)"), ("            (s1l :overlap s1m))", "            (s1d :overlap s1m))"),
            ("(author :partial-affirmative s1m)", "(author :full-affirmative s1m)"),
            ("(s2t / thing)", "(s2t / event)"), ("(s1p :same-entity s2p)", "(s1p :subset-of s2p)")):
        assert old in o, old
        o = o.replace(old, new)
    for v in ("s1d", "s1f", "s1m", "s1l", "s2p", "s2t"):
        o = re.sub(r"(?<![\w-])%s(?![\w-])" % v, v + "9", o)
    return o


def moderating(name, *others):
    """The sample being adjudicated: the draft starts as ann's (the base), compared with the other
    annotations given (ben: another_annotation(), when none is)."""
    others = others or (another_annotation(),)
    call("import_doc", name=name, text=GOLD, fmt="umr", lang="en")
    call("open", skillset="web-en", doc=name)
    summary = call("iaa_open", annotations=[{"name": "ann", "text": GOLD}] + [{"name": n, "text": t} for n, t in zip(("ben", "cat", "dan"), others)])
    for i in range(summary["count"]):
        res = call("iaa_take", i=i, name="ann", chosen={k: "ann" for k in range(i)})
        assert res["errors"] == [], res
    return summary


def points(i):
    return call("iaa_points", i=i)["points"]


def told(p):
    """A point as a test reads it: its kind, what the draft has, what each annotator has."""
    return (p["kind"], p["current"]["text"]) + tuple(r and r["text"] for r in p["readings"].values())


class Comparison(unittest.TestCase):
    """Several annotators' annotations compared (AnCast++ needs numpy: the page loads it into
    Pyodide when it is first needed) and adjudicated: the draft starts as one annotator's, and every
    place where the annotators do not all have what it has is a point."""

    def test_two_annotations_are_compared_and_one_is_taken(self):
        other = GOLD.replace("(s2t / thing)", "(s2t / event)")
        call("import_doc", name="cmp", text=GOLD, fmt="umr", lang="en")
        call("open", skillset="web-en", doc="cmp")
        summary = call("iaa_open", annotations=[{"name": "ann", "text": GOLD}, {"name": "ben", "text": other}])
        pair = summary["pairs"][0]
        self.assertEqual((pair["a"], pair["b"]), ("ann", "ben"))
        self.assertEqual([s["same"] for s in summary["sentences"]], [True, False])

        res = call("iaa_take", i=1, name="ben", chosen={})
        self.assertEqual((res["made"], res["errors"]), ([2], []))
        self.assertEqual(concepts(1)["s2t"], "event")

    def test_where_the_annotators_differ_is_a_point_with_what_each_has(self):
        moderating("mod_list")
        ps = points(0)
        self.assertLessEqual({("concept", "die-01", "die-01", "dead-01"), ("attribute", ":aspect state", ":aspect state", ":aspect activity"),
                              ("role", ":ARG3", ":ARG3", ":ARG2"), ("document-label", ":overlap", ":overlap", ":before"),
                              ("document-label", ":partial-affirmative", ":partial-affirmative", ":full-affirmative"),
                              ("document", None, None, ":overlap")}, {told(p) for p in ps})
        # the changes that give the draft an annotator's reading, in the words a change of a graph is
        # asked for, with the draft's own names for the nodes; none for the reading it has
        by = {told(p)[:2]: p for p in ps}
        concept = by[("concept", "die-01")]
        self.assertEqual(concept["take"], {"ben": [{"op": "rename_node", "var": "s1d", "concept": "dead-01"}]})
        self.assertEqual(by[("role", ":ARG3")]["take"]["ben"], [{"op": "delete_relation", "source": "s1l", "role": "ARG3", "target": "s1a"},
                                                               {"op": "add_relation", "source": "s1l", "role": "ARG2", "target": "s1a"}])
        # the author's view of an event is its modal strength, and changed there
        self.assertEqual(by[("document-label", ":partial-affirmative")]["take"]["ben"],
                         [{"op": "set_attribute", "var": "s1m", "attribute": "modstr", "value": "full-affirmative"}])
        # a point is named from the annotators' own files, and says where it is written in each text
        self.assertEqual(concept["id"], "concept|ann:s1d")
        self.assertEqual(concept["marks"], {"": [{"t": "node", "var": "s1d"}], "ann": [{"t": "node", "var": "s1d"}], "ben": [{"t": "node", "var": "s1d"}]})
        # each annotator's own text is read beside the draft: its nodes under the draft's names
        self.assertIn("(s1d / dead-01", call("iaa_points", i=0)["texts"]["ben"]["graph"])

    def test_every_reading_of_one_annotator_taken_leaves_the_draft_as_that_annotator_has_it(self):
        moderating("mod_all")
        self.assertEqual([len(ps) > 0 for ps in call("iaa_overview")], [True, True])
        for i in (0, 1):
            ids = [p["id"] for p in points(i)]
            res = call("apply_changes", i=i, name="global_change", changes=[c for p in points(i) for c in p["take"].get("ben", [])])
            self.assertTrue(all(a["ok"] for a in res["applied"]), res)
            # the points are the same ones (named as before, however the draft changed), now with ben's reading
            after = points(i)
            self.assertLessEqual({p["id"] for p in after if not p["id"].startswith(("edge|", "node|"))}, set(ids))
            self.assertTrue(all(p["current"]["key"] == p["readings"]["ben"]["key"] for p in after), [told(p) for p in after])
            self.assertTrue(all(not p["take"].get("ben") and p["take"].get("ann") for p in after))
        text = call("render", auto_align=False)["text"]
        for piece in ("dead-01", ":aspect activity", ":ARG2 (s1a / and", "huge", ":degree", "(s1l :before s1d)",
                      "(s1d :overlap s1m)", "(author :full-affirmative s1m)", "event", "(s1p :subset-of s2p)"):
            self.assertIn(piece, text)
        self.assertNotIn("(s1l :overlap s1m)", text)

    def test_a_point_says_what_every_one_of_several_annotators_has(self):
        cat = GOLD.replace("(s2t / thing)", "(s2t / event)").replace("die-01", "dead-01")
        moderating("mod_three", another_annotation(), cat)
        by = {p["id"]: p for i in (0, 1) for p in points(i)}
        # two of the three have another concept than the draft: one point, each with the same change
        p = by["concept|ann:s1d"]
        self.assertEqual({n: r["key"] for n, r in p["readings"].items()}, {"ann": "die-01", "ben": "dead-01", "cat": "dead-01"})
        self.assertEqual(p["take"]["ben"], p["take"]["cat"])
        self.assertNotIn("ann", p["take"])
        # where only one differs, the two others have the draft's reading
        self.assertEqual({n: r["key"] for n, r in by["attribute|ann:s1f|aspect"]["readings"].items()}, {"ann": "state", "ben": "activity", "cat": "state"})
        # the overview is the same points without their changes; a point with no change that gives a reading is blocked
        overview = call("iaa_overview")
        self.assertEqual([[p["id"] for p in ps] for ps in overview], [[p["id"] for p in points(i)] for i in (0, 1)])
        self.assertTrue(all("take" not in p and p["blocked"] is False for ps in overview for p in ps))

    def test_a_model_is_given_the_annotations_and_the_points_numbered(self):
        moderating("mod_brief")
        req = call("panel_start", name="adjudicate", i=1)
        self.assertEqual(req["role"], "adjudicate")
        self.assertIn("### Annotator ben", req["input"])
        self.assertIn("1. concept — thing: the draft has thing; ann has thing; ben has event", req["input"])
        self.assertEqual(sorted(req["schema"]["properties"]), ["decisions", "summary"])
        done = call("panel_complete", name="adjudicate", i=1, model="test",
                    output={"decisions": [{"point": 1, "take": "ben", "why": "an event"}, {"point": 2, "take": "either", "why": "both"}], "summary": "close"})
        self.assertTrue(done["done"])

    def test_one_reading_taken_changes_that_point_only(self):
        moderating("mod_one", GOLD.replace("(s2t / thing)", "(s2t / event)").replace("(s1p :same-entity s2p)", "(s1p :subset-of s2p)"))
        ps = points(1)
        self.assertEqual(sorted(p["kind"] for p in ps), ["concept", "document-label"])
        concept = next(p for p in ps if p["kind"] == "concept")
        call("apply_changes", i=1, name="global_change", changes=concept["take"]["ben"])
        after = {p["kind"]: p for p in points(1)}
        self.assertEqual((after["concept"]["current"]["key"], after["document-label"]["current"]["key"]), ("event", "same-entity"))
        # the annotators still differ there: the point stays, to be told which way it went
        self.assertEqual(after["concept"]["id"], concept["id"])

    def test_words_only_found_for_a_node_of_the_base_are_not_a_difference(self):
        # the file gives 海绵 no words; the page finds them when the sentence is put in
        text = ("#" * 80 + "\n# :: snt1\nIndex: 1 2 3 4 5 6\nWords: 它 们 吃 海 绵 。\n\n# sentence level graph:\n"
                "(s1x / 吃-01\n    :ARG1 (s1x2 / 海绵))\n\n# alignment:\ns1x: 3-3\ns1x2: 0-0\n\n"
                "# document level annotation:\n(s1s0 / sentence)\n")
        call("import_doc", name="mod_found", text=text, fmt="umr", lang="zh")
        call("open", skillset="web-zh", doc="mod_found")
        call("iaa_open", annotations=[{"name": "ann", "text": text}, {"name": "ben", "text": text.replace("s1x2: 0-0", "s1x2: 4-5")}])
        call("iaa_take", i=0, name="ann", chosen={})
        self.assertEqual(node("s1x2")["align"], "4-5")
        self.assertEqual(points(0), [])


if __name__ == "__main__":
    unittest.main()
