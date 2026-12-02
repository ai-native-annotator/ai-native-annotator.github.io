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


class Comparison(unittest.TestCase):
    def test_two_annotations_are_compared_and_one_is_taken(self):
        # AnCast++ needs numpy (the page loads it into Pyodide when it is first needed)
        other = GOLD.replace("(s2t / thing)", "(s2t / event)")
        call("import_doc", name="cmp", text=GOLD, fmt="umr", lang="en")
        call("open", skillset="web-en", doc="cmp")
        summary = call("iaa_open", annotations=[{"name": "ann", "text": GOLD}, {"name": "ben", "text": other}])
        pair = summary["pairs"][0]
        self.assertEqual((pair["a"], pair["b"]), ("ann", "ben"))
        detail = call("iaa_sentence", i=1, a="ann", b="ben")
        self.assertTrue(detail["differences"])

        res = call("iaa_take", i=1, name="ben", chosen={})
        self.assertEqual((res["made"], res["errors"]), ([2], []))
        self.assertEqual(concepts(1)["s2t"], "event")


if __name__ == "__main__":
    unittest.main()
