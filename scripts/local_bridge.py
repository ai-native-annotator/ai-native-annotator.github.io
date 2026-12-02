"""The page's Python, run here: no browser, no model.

    import local_bridge
    call = local_bridge.load()          # call(method, **args) -> what the page's py(method, args) gets
    local_bridge.bridge()               # the sp_bridge module itself (its SESSION, its engine)

data/skillparse/ is laid out in a temporary folder the way the browser lays it out under /sp
(MANIFEST.json says which file holds each path), with the vendored penman and ancast unpacked.
Needs PyYAML (the browser gets it from Pyodide); the comparison of annotations also needs numpy.
Used by scripts/export_snapshot.py and by the tests under test/python/.
"""
import json
import os
import shutil
import sys
import tempfile
import zipfile

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = os.path.join(REPO, "data", "skillparse")
_bridge = None


def bridge():
    """sp_bridge, imported once over a fresh copy of the files."""
    global _bridge
    if _bridge is None:
        fs = tempfile.mkdtemp(prefix="sp-")
        with open(os.path.join(BASE, "MANIFEST.json"), encoding="utf-8") as f:
            manifest = json.load(f)
        for dest, src in manifest["files"].items():
            path = os.path.join(fs, dest)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            shutil.copyfile(os.path.join(BASE, src), path)
        for wheel in manifest["vendor"]:
            with zipfile.ZipFile(os.path.join(BASE, wheel)) as z:
                z.extractall(os.path.join(fs, "vendor"))
        os.environ["SP_FS"] = fs
        os.environ["SP_RESOURCES"] = os.path.join(BASE, "resources")
        sys.path.insert(0, os.path.join(fs, "bridge"))
        import sp_bridge
        _bridge = sp_bridge
    return _bridge


class BridgeError(RuntimeError):
    """The page's Python answered with an error (the page's py() rejects with the same text)."""


def load():
    """call(method, **args): the result, or BridgeError with the Python error and its trace."""
    b = bridge()

    def call(method, **args):
        r = json.loads(b.call(method, json.dumps(args)))
        if "error" in r:
            raise BridgeError(method + ": " + r["error"] + "\n" + r.get("trace", ""))
        return r["ok"]
    return call
