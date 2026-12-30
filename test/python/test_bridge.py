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



def iaa_changes(i, other):
    """What `other` has differently in sentence i, out of the overview of all annotators."""
    ov = call("iaa_overview", i=i)
    return {"items": [{k: v for k, v in it.items() if k != "who"} for it in ov["items"] if other in it["who"]],
            "text": ov["text"][other]}


class Documents(unittest.TestCase):
    def test_the_language_of_a_text_is_found_uzbek_too(self):
        lang = lambda text: call("guess_lang", text=text)  # noqa: E731
        self.assertEqual(lang("玳瑁是海龟。"), {"lang": "zh", "sure": True})
        self.assertEqual(lang("The turtle eats sponges in the sea and it is very old."), {"lang": "en", "sure": True})
        self.assertEqual(lang("Toshbaqa dengizda yashaydi va u juda katta. Bu hayvon uchun suv kerak."), {"lang": "uz", "sure": True})
        self.assertEqual(lang("O‘zbekiston Respublikasi 2023-yil bilan bogʻliq.")["lang"], "uz")
        self.assertEqual(lang("Сув қаерда?"), {"lang": "uz", "sure": True})
        self.assertEqual(lang("Zzz qqq."), {"lang": "en", "sure": False})          # nothing to go by: said, but not sure
        # a text imported with no language said is taken as what was found
        self.assertEqual(call("import_doc", name="t_found", text="Toshbaqa dengizda yashaydi va u juda katta .\n", fmt="txt-lines")["lang"], "uz")

    def test_a_document_is_deleted_with_what_was_kept_for_it(self):
        call("import_doc", name="t_gone", text=GOLD, fmt="umr-load", lang="en")
        call("open", skillset="web-en", doc="t_gone")
        self.assertIn("t_gone", [d["id"] for d in call("docs")])
        res = call("delete_doc", name="t_gone")
        self.assertTrue(res["deleted"])
        self.assertNotIn("t_gone", [d["id"] for d in res["docs"]])
        with self.assertRaisesRegex(local_bridge.BridgeError, "no document is open"):       # the open one was closed
            call("items", w="sentence")
        self.assertFalse(call("delete_doc", name="t_gone")["deleted"])
        with self.assertRaisesRegex(local_bridge.BridgeError, "not a document"):
            call("delete_doc", name="../skills")
        # imported again, it comes without the annotation it had before
        call("import_doc", name="t_gone", text=GOLD, fmt="umr", lang="en")
        self.assertNotIn("loaded", call("open", skillset="web-en", doc="t_gone"))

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

    def test_a_modal_strength_is_changed_as_the_events_attribute_however_it_is_asked_for(self):
        def strength():
            return {r["b"]: (r["rel"], r.get("origin")) for r in call("graph", i=0)["doc"] if r["group"] == "modal" and r["a"] == "author"}
        # an event given a modal strength: the line is written from its modstr, not kept as a relation
        event = next(n["var"] for n in call("graph", i=0)["nodes"] if n["var"] not in strength() and n["concept"] != "name")
        call("apply_changes", i=0, name="global_change", changes=[{"op": "set_attribute", "var": event, "attribute": "modstr", "value": "full-affirmative"}])
        self.assertEqual(strength()[event], ("full-affirmative", None))
        new = "neutral-negative"
        # asked for as a change of the relation (as a model may): it is the attribute that changes
        res = call("apply_changes", i=0, name="global_change",
                   changes=[{"op": "set_doc_relation", "group": "modal", "source": "author", "target": event, "relation": new}])
        self.assertTrue(res["applied"][0]["ok"], res)
        self.assertEqual(strength()[event], (new, None))
        self.assertIn("(author :%s %s)" % (new, event), call("graph", i=0)["document"])
        # and as the attribute itself, which is what the page's own menu does
        call("apply_changes", i=0, name="global_change", changes=[{"op": "set_attribute", "var": event, "attribute": "modstr", "value": "partial-affirmative"}])
        self.assertEqual(strength()[event][0], "partial-affirmative")
        # removed the same way
        res = call("apply_changes", i=0, name="global_change", changes=[{"op": "delete_doc_relation", "source": "author", "target": event}])
        self.assertTrue(res["applied"][0]["ok"], res)
        self.assertNotIn(event, strength())
        # the prompts say so
        asked = call("panel_start", name="global_change", i=0, comment="x")
        self.assertIn("modal strength is an attribute", asked["system"] + asked["instructions"])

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
        self.assertLessEqual({"propbank_lookup", "search_annotations", "search_guidelines", "umr_specification"}, set(specs))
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


class Specification(unittest.TestCase):
    """The UMR specification as a tool: by chapter, and searched by label."""

    def test_the_specification_is_a_tool_of_every_agent_skill(self):
        loaded("spec_listed")
        specs = {s["name"]: s for s in call("tool_specs")}
        self.assertIn("umr_specification", specs)
        self.assertEqual(specs["umr_specification"]["parameters"]["required"], [])
        r = call("panel_start", name="global_change", i=0, comment="is a crater a named entity?")
        self.assertIn("umr_specification", {t["name"] for t in r["tools"]})

    def test_with_nothing_asked_it_lists_its_chapters(self):
        loaded("spec_chapters")
        text = call("call_tool", name="umr_specification", args={})
        for title in ("Specification sheet", "UMR Relations & Rolesets", "Abstract -91 Rolesets", "Abstract Concepts", "Named Entities",
                      "Aspect Annotation", "Modal Annotation", "Nonprototypical Predication", "Discourse Relations", "Document-Level Annotation"):
            self.assertIn(title, text)

    def test_a_chapter_is_given_whole_and_a_long_one_as_its_entries(self):
        loaded("spec_chapter")
        named = call("call_tool", name="umr_specification", args={"chapter": "named entities"})
        self.assertIn("- `volcano`", named)
        self.assertIn("`geo-political-entity`", named)
        roles = call("call_tool", name="umr_specification", args={"chapter": "2"})
        self.assertIn("these are its entries", roles)
        self.assertIn("- `:affectee`", roles)
        self.assertIn("No chapter", call("call_tool", name="umr_specification", args={"chapter": "phonology"}))

    def test_a_label_is_found_with_its_definition_and_a_type_that_is_not_there_is_not(self):
        loaded("spec_search")
        found = call("call_tool", name="umr_specification", args={"keywords": [":affectee"], "max_results": 1})
        self.assertIn("`:affectee`", found.split("\n## 1.")[1].split("\n")[0])
        self.assertIn("**Definition**", found)
        place = call("call_tool", name="umr_specification", args={"chapter": "named", "keywords": ["volcano"]})
        self.assertIn("## 1. `place`", place)
        self.assertIn("No entry", call("call_tool", name="umr_specification", args={"chapter": "named", "keywords": ["crater"]}))
        before = call("call_tool", name="umr_specification", args={"chapter": "document", "keywords": [":before"], "max_results": 1})
        self.assertIn("occurs *before*", before)

    def test_the_guidelines_are_the_revised_ones(self):
        loaded("spec_guidelines")
        text = call("call_tool", name="search_guidelines", args={"keywords": ["modal-strength", "full-affirmative"]})
        self.assertIn("full-affirmative", text)
        self.assertNotIn("FullAff", text)


class Assistant(unittest.TestCase):
    """Expert mode's chat skill: it may answer, is given the conversation so far, and returns notes."""

    def test_it_is_given_the_conversation_and_answers_changes_or_notes(self):
        loaded("assistant")
        r = call("panel_start", name="global_change", i=0, comment="Selected in sentence 1 (UMR): (s1d / die-01\n\nwhy 01?",
                 given={"history": "Person: is die-01 right?\nAssistant: yes."})
        self.assertEqual(sorted(r["schema"]["properties"]), ["answer", "changes", "notes", "summary"])
        self.assertIn("### The conversation so far\n\nPerson: is die-01 right?", r["input"])
        self.assertIn("Selected in sentence 1 (UMR)", r["input"])
        done = call("panel_complete", name="global_change", i=0,
                    output={"answer": "die-01 is the only sense.", "changes": [], "summary": "",
                            "notes": [{"sentence": 1, "about": "s1d", "note": "die-01 or dead-01?"}]})
        self.assertTrue(done["done"])
        self.assertEqual(done["output"]["notes"][0]["about"], "s1d")
        # without a conversation the prompt says so
        r = call("panel_start", name="global_change", i=0, comment="hello")
        self.assertIn("### The conversation so far\n\n(none)", r["input"])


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


def moderating(name, other=None):
    """The sample being moderated: it is the base (ann), compared with another annotation (ben)."""
    other = other or another_annotation()
    call("import_doc", name=name, text=GOLD, fmt="umr", lang="en")
    call("open", skillset="web-en", doc=name)
    summary = call("iaa_open", annotations=[{"name": "ann", "text": GOLD}, {"name": "ben", "text": other}])
    for i in range(summary["count"]):
        res = call("iaa_take", i=i, name="ann", chosen={k: "ann" for k in range(i)})
        assert res["errors"] == [], res
    return summary


class Comparison(unittest.TestCase):
    """Several annotators' annotations compared (AnCast++ needs numpy: the page loads it into
    Pyodide when it is first needed), and one made the base that the others' differences change."""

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

    def test_what_the_other_has_differently_is_listed_as_changes_of_the_base(self):
        moderating("mod_list")
        items = iaa_changes(i=0, other="ben")["items"]
        told = {(it["kind"], it["base"], it["other"]) for it in items}
        self.assertLessEqual({("concept", "die-01", "dead-01"), ("attribute", ":aspect state", ":aspect activity"),
                              ("role", ":ARG3", ":ARG2"), ("document-label", ":overlap", ":before"),
                              ("document-label", ":partial-affirmative", ":full-affirmative"), ("document", None, ":overlap")}, told)
        # each in the words a change of a graph is asked for, with the base's own names for the nodes
        by = {(it["kind"], it["base"], it["other"]): it["changes"] for it in items}
        self.assertEqual(by[("concept", "die-01", "dead-01")], [{"op": "rename_node", "var": "s1d", "concept": "dead-01"}])
        self.assertEqual(by[("role", ":ARG3", ":ARG2")], [{"op": "delete_relation", "source": "s1l", "role": "ARG3", "target": "s1a"},
                                                          {"op": "add_relation", "source": "s1l", "role": "ARG2", "target": "s1a"}])
        # the author's view of an event is its modal strength, and changed there
        self.assertEqual(by[("document-label", ":partial-affirmative", ":full-affirmative")],
                         [{"op": "set_attribute", "var": "s1m", "attribute": "modstr", "value": "full-affirmative"}])
        # the other's own text is read beside the base: its nodes under the base's names
        self.assertIn("(s1d / dead-01", iaa_changes(i=0, other="ben")["text"]["graph"])

    def test_a_node_deleted_takes_its_document_level_relations_and_says_which(self):
        moderating("mod_lost")
        before = call("graph", i=0)["document"]
        self.assertIn("(s1l :overlap s1m)", before)
        res = call("apply_changes", i=0, name="global_change", changes=[{"op": "delete_node", "var": "s1m"}])
        lost = res["doc_followed"]["lost"]
        self.assertEqual(res["doc_followed"]["dropped"], len(lost))
        self.assertIn(("s1l", "overlap", "s1m"), {(x["source"], x["relation"], x["target"]) for x in lost})
        self.assertTrue(all(x["gone"] == ["s1m"] for x in lost))
        self.assertNotIn("s1m", call("graph", i=0)["document"])

    def test_a_modal_strength_that_differs_is_not_drawn_in_the_sentence_graph(self):
        moderating("mod_modstr", GOLD.replace(":full-affirmative", ":partial-affirmative", 1))
        ov = call("iaa_overview", i=0)
        self.assertEqual([it["kind"] for it in ov["items"]], ["document-label"])
        # it is of the document level: no annotator wrote a :modstr in the graph, and none is shown there
        self.assertNotIn("modstr", "".join(x["t"] for ln in (ov["lines"] or []) for x in ln))
        self.assertEqual((ov["items"][0]["base"], ov["items"][0]["other"]), (":full-affirmative", ":partial-affirmative"))

    def test_the_adjudicated_version_is_read_with_how_every_annotator_stands_to_it(self):
        moderating("mod_overview", GOLD.replace("(s2t / thing)", "(s2t / event)").replace("(s1p :same-entity s2p)", "(s1p :subset-of s2p)"))
        ov = call("iaa_overview", i=1)
        self.assertEqual(ov["names"], ["ann", "ben"])
        # it started as ann's: only ben differs, and what ben has is drawn on it as not taken
        self.assertEqual(sorted((it["kind"], it["who"]) for it in ov["items"]), [("concept", ["ben"]), ("document-label", ["ben"])])
        marks = {(x["m"], x["t"]) for ln in ov["lines"] for x in ln if x.get("m")}
        self.assertEqual(marks, {("del", "thing"), ("chg", "event")})
        marks = {(x.get("m"), x["t"]) for ln in ov["doc_lines"] for x in ln}
        self.assertTrue({("del", ":same-entity"), ("chg", ":subset-of")} <= marks)
        self.assertIn("(s2t / event)", ov["text"]["ben"]["graph"])
        self.assertIn("(s2t / thing)", ov["text"]["ann"]["graph"])
        # each reading says whose it is: the version's is ann's, the other is ben's; nothing is decided yet
        self.assertEqual({(it["kind"], tuple(it["same"])) for it in ov["items"]}, {("concept", ("ann",)), ("document-label", ("ann",))})
        opened = lambda o: {x["t"] for part in ("lines", "doc_lines") for ln in o[part] for x in ln if x.get("o")}  # noqa: E731
        self.assertEqual(opened(ov), {"thing", "event", ":same-entity", ":subset-of"})
        # a marked part of the graph says which difference it is of, and each difference its place
        at = ov["items"].index(next(it for it in ov["items"] if it["kind"] == "concept"))
        self.assertEqual({x["t"]: x.get("i") for ln in ov["lines"] for x in ln if x.get("m")}, {"thing": [at], "event": [at]})
        self.assertEqual(len({it["place"] for it in ov["items"]}), 2)
        # ben's concept taken: now ann is the one who differs there, and ben's label is still not taken
        concept = next(it for it in ov["items"] if it["kind"] == "concept")
        call("apply_changes", i=1, name="global_change", changes=concept["changes"])
        ov = call("iaa_overview", i=1, closed=[], seed="ann")
        # the place decided is not marked as open any more; the label is
        self.assertEqual(opened(ov), {":same-entity", ":subset-of"})
        label = next(it for it in ov["items"] if it["kind"] == "document-label")
        self.assertEqual(opened(call("iaa_overview", i=1, closed=[label["key"]], seed="ann")), set())
        self.assertEqual(sorted((it["kind"], it["base"], it["other"], it["who"]) for it in ov["items"]),
                         [("concept", "event", "thing", ["ann"]), ("document-label", ":same-entity", ":subset-of", ["ben"])])
        self.assertEqual({(x["m"], x["t"]) for ln in ov["lines"] for x in ln if x.get("m")}, {("del", "event"), ("chg", "thing")})
        # a sentence nobody differs in has nothing marked
        same = call("iaa_overview", i=0)
        self.assertEqual((same["items"], same["lines"]), ([], None))

    def test_every_change_taken_leaves_the_base_as_the_other_has_it(self):
        moderating("mod_all")
        self.assertEqual([n > 0 for n in call("iaa_pending", bases={"0": "ann", "1": "ann"})], [True, True])
        for i in (0, 1):
            ops = [c for it in iaa_changes(i=i, other="ben")["items"] for c in it["changes"]]
            res = call("apply_changes", i=i, name="global_change", changes=ops)
            self.assertTrue(all(a["ok"] for a in res["applied"]), res)
        self.assertEqual([iaa_changes(i=i, other="ben")["items"] for i in (0, 1)], [[], []])
        self.assertEqual(call("iaa_pending", bases={"0": "ann", "1": "ann"}), [0, 0])
        text = call("render", auto_align=False)["text"]
        for piece in ("dead-01", ":aspect activity", ":ARG2 (s1a / and", "huge", ":degree", "(s1l :before s1d)",
                      "(s1d :overlap s1m)", "(author :full-affirmative s1m)", "event", "(s1p :subset-of s2p)"):
            self.assertIn(piece, text)
        self.assertNotIn("(s1l :overlap s1m)", text)

    def test_one_change_taken_is_gone_and_one_left_is_not_counted(self):
        moderating("mod_one", GOLD.replace("(s2t / thing)", "(s2t / event)").replace("(s1p :same-entity s2p)", "(s1p :subset-of s2p)"))
        items = iaa_changes(i=1, other="ben")["items"]
        self.assertEqual(sorted(it["kind"] for it in items), ["concept", "document-label"])
        self.assertEqual(call("iaa_pending", bases={"1": "ann"}), [0, 2])
        concept = next(it for it in items if it["kind"] == "concept")
        label = next(it for it in items if it["kind"] == "document-label")
        call("apply_changes", i=1, name="global_change", changes=concept["changes"])
        self.assertEqual([it["key"] for it in iaa_changes(i=1, other="ben")["items"]], [label["key"]])
        # the moderator leaves the other one as the base has it: nothing is left to decide
        self.assertEqual(call("iaa_pending", bases={"1": "ann"}, closed={"1": [label["key"]]}), [0, 0])

    def test_a_model_is_asked_stage_by_stage_what_the_annotators_do_not_agree_on(self):
        moderating("mod_stages")
        asked = {st: call("iaa_questions", i=0, stage=st, base="ann") for st in ("concept", "nodes", "attributes", "relations", "document")}
        kinds = {st: sorted({q["kind"] for q in a["questions"]}) for st, a in asked.items()}
        self.assertEqual(kinds["concept"], ["concept"])
        self.assertEqual(kinds["attributes"], ["alignment", "attribute"])
        self.assertEqual(kinds["relations"], ["relation", "role"])
        self.assertEqual(kinds["document"], ["document", "document-label"])
        # a place lists the readings with whose they are: what the version has (ann's, nothing being decided yet), and each
        # other reading with the change that takes it
        q = next(q for q in asked["concept"]["questions"] if q["current"] == "die-01")
        self.assertEqual([(o["who"], o["value"], o["changes"]) for o in q["options"]],
                         [(["ben"], "dead-01", [{"op": "rename_node", "var": "s1d", "concept": "dead-01"}])])
        self.assertEqual(q["same"], ["ann"])
        self.assertIn("- ann: die-01\n   - ben: dead-01", asked["concept"]["text"])
        self.assertNotIn("current", asked["concept"]["text"])
        # the model reads the version being made and every annotator's own annotation: none is the base
        self.assertIn("### The version being made", asked["concept"]["candidates"])
        self.assertIn("### ann's annotation", asked["concept"]["candidates"])
        self.assertIn("### ben's annotation", asked["concept"]["candidates"])
        self.assertNotIn("started as", asked["concept"]["candidates"])
        # a place somebody decided is not asked again
        keys = [k for o in q["options"] for k in o["keys"]]
        left = call("iaa_questions", i=0, stage="concept", base="ann", closed=keys)["questions"]
        self.assertNotIn("die-01", [x["current"] for x in left])

    def test_annotators_who_have_the_same_are_one_option_and_a_third_value_is_another(self):
        cat = GOLD.replace("(s2t / thing)", "(s2t / event)")
        dan = GOLD.replace("(s2t / thing)", "(s2t / fact)")
        call("import_doc", name="mod_three", text=GOLD, fmt="umr", lang="en")
        call("open", skillset="web-en", doc="mod_three")
        call("iaa_open", annotations=[{"name": "ann", "text": GOLD}, {"name": "ben", "text": cat}, {"name": "cat", "text": cat},
                                      {"name": "dan", "text": dan}])
        for i in range(2):
            call("iaa_take", i=i, name="ann", chosen={k: "ann" for k in range(i)})
        qs = call("iaa_questions", i=1, stage="concept", base="ann")["questions"]
        self.assertEqual(len(qs), 1)
        self.assertEqual([(o["who"], o["value"]) for o in qs[0]["options"]], [(["ben", "cat"], "event"), (["dan"], "fact")])
        # the document stage is given the other sentences its relations reach
        other = GOLD.replace("(s1p :same-entity s2p)", "(s1p :subset-of s2p)")
        call("iaa_open", annotations=[{"name": "ann", "text": GOLD}, {"name": "ben", "text": other}])
        asked = call("iaa_questions", i=1, stage="document", base="ann")
        self.assertEqual([q["kind"] for q in asked["questions"]], ["document-label"])
        self.assertIn("### Sentence 1 (the version being made)", asked["candidates"])

    def test_the_adjudication_skills_are_given_the_stage_the_candidates_and_the_places(self):
        moderating("mod_prompt")
        q = call("iaa_questions", i=0, stage="concept", base="ann")
        r = call("panel_start", name="adjudicate", i=0, given={"stage": "concept", "candidates": q["candidates"], "questions": q["text"]})
        self.assertEqual((r["need"], sorted(r["schema"]["properties"])), ("llm", ["decisions", "summary"]))
        self.assertLessEqual({"search_guidelines", "propbank_lookup"}, {t["name"] for t in r["tools"]})
        self.assertIn("### The places to decide (stage: concept)", r["input"])
        self.assertIn("- ann: die-01", r["input"])
        r = call("panel_start", name="adjudicate_review", i=0, given={"adjudicated": call("graph", i=0)["text"], "earlier": "(this is the first round)"})
        self.assertEqual(sorted(r["schema"]["properties"]), ["points", "summary"])
        self.assertIn("# sentence level graph:", r["input"])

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
        self.assertEqual(iaa_changes(i=0, other="ben")["items"], [])


if __name__ == "__main__":
    unittest.main()
