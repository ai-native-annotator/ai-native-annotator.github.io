#!/usr/bin/env python3
"""Make data/skillparse/resources/specification/umr_schema.md from the UMR Schema pages
(https://umr4nlp.github.io/web/UMRSchemaPages/index.html), one chapter per page, for the
`umr_specification` tool (data/skillparse/skills/tools/specification.py).

    python3 scripts/build_specification.py <folder with the pages' .html files>

The pages are tables of labels (roles, rolesets, concepts, values) with a definition and examples
each; an example's graph is in a pop-up. Here each table row is one entry:

    ### <the row's own label>
    **<column>**: <cell>          a cell shared by several rows is written with the first of them
    - Example: <sentence>
      ```
      <its graph>
      ```

The Named Entities page is three pictures of the type hierarchy with no text in them: NAMED_ENTITIES
below is that hierarchy read off the pictures (June 2025), written as an indented list.
"""
import html
import os
import re
import sys

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                   "data", "skillparse", "resources", "specification", "umr_schema.md")
SITE = "https://umr4nlp.github.io/web/UMRSchemaPages/"
# the chapters in the order of the site's index
PAGES = ["Roles-and-Reifications", "Abstract-91-Rolesets", "Abstract-Concepts", "Named-Entities", "Aspect",
         "Modal-Annotation", "Nonprototypical-Predication", "Discourse-Relations", "Document-Level-Graph"]

NAMED_ENTITIES = """
thing
person
  individual-person
animal
plant
language
nationality
social-group
  family
  clan
  ethnic-group
  regional-group
  religious-group
  performing-group
  organization
    company
    association
    business
    market-sector
    government-organization
    international-organization
    political-organization
    religious-organization
    criminal-organization
    armed-organization
    academic-organization
    sports-organization
natural-object
  rock
  celestial-entity
    galaxy
    solar-system
    star
    planet
    moon
    small-celestial-body
    constellation
place
  geographical-entity
    water-entity
      ocean
      sea
      lake
      river
      gulf
      bay
      straight
    land-entity
      continent
      island
      peninsula
      mountain
      mountain-range
      pass
      volcano
      glaciological-entity
      valley
      canyon
    ecosystem
      desert
      forest
      wetland
      grassland
      coastland
  region
    world-region
    country-region
    local-region
  geo-political-entity
    country
    country-partition
    nation
    human-settlement
    protected-area
      nature-reserve
      culturally-protected-area
facility
  animal-nest
  station
    airport
    port
    spaceport
  thoroughfare
    tunnel
    bridge
    road
    railway-line
  utility-structure
    canal
    dam
  cultural-facility
    building
    room
    theater
    museum
    palace
    hotel
    worship-place
    sports-facility
    market
    park
    city-square
historical-period
event
  assembly
  incident
  war
  mission
  natural-disaster
    earthquake
    cyclone
    flood
    landslide
    avalanche
    volcanic-disaster
    duststorm
    fire
cultural-activity
  game
  festival
  ceremony
  performance
    dance
cultural-artifact
  product
  weapon-type
  weapon
  food-dish
  music
  work-of-art
  body-of-literature
  publication
    book
    magazine
    journal
    broadcast-program
    broadcast-network
    news-media
    website
  cyber-entity
    computer-program
    social-media
    cyber-attack
vehicle-type
  vehicle
  automobile
  automobile-type
  ship
  ship-type
  aircraft
  aircraft-type
  spacecraft
  spacecraft-type
qualification
  degree
  test
  honor
government-output
  policy
  legislation
    court-decision
    treaty
    tax
    social-program
system
  identification-number
  notational-system
    color
    music-key
    musical-note
    writing-script
    variable
  currency-system
  measurement-system
    unit
biomedical-entity
  molecular-physical-entity
  chemical-compound
  small-molecule
  protein
  protein-family
  protein-segment
  amino-acid
  macro-molecular-complex
  enzyme
  nucleic-acid
  pathway
  gene
  dna-sequence
  cell
  cell-line
  pathogen
  disease
  medical-condition
  behavior
  medicinal-substance
  diet
  therapy
category
  taxon
    species
    breed
conceptualization
  religion
  political-ideology
movement
  religious-movement
  social-movement
  arts-movement
financial-entity
name
"""


def named_entities():
    """The hierarchy: the top-level types, then one entry per top-level type with the types under
    it (what a search for one type finds)."""
    families, path = [], []
    for raw in NAMED_ENTITIES.strip("\n").split("\n"):
        depth = (len(raw) - len(raw.lstrip())) // 2
        path = path[:depth] + [raw.strip()]
        if depth == 0:
            families.append([])
        families[-1].append(path[:])
    out = ["# Named Entities", "",
           "Source: %sNamed-Entities.html (current as of June 2025)." % SITE, "",
           "The types a named entity's node may have as its concept, e.g. `(c / country :name (n / name :op1 \"France\"))`. "
           "A type further in is a kind of the type it is under; use the most specific type that fits, and a type "
           "further out when none of the kinds under it fits. A type that is not in this hierarchy is not a "
           "named-entity type of the specification. The page is three pictures; this is the same hierarchy "
           "as lists (`straight` is written as on the page: a strait).", "",
           "## Top-level types", "",
           ", ".join("`%s`" % f[0][0] for f in families), "",
           "## Each top-level type and the types under it", ""]
    for fam in families:
        out += ["### `%s`" % fam[0][0], ""]
        if len(fam) == 1:
            out += ["A top-level type with no kinds under it.", ""]
            continue
        out += ["%s- `%s`" % ("  " * (len(p) - 1), p[-1]) for p in fam]
        out.append("")
    return "\n".join(out) + "\n"


def _plain(s):
    return html.unescape(re.sub(r"<[^>]+>", "", s))


def _inline(s):
    """A piece of running HTML as Markdown on one line."""
    s = re.sub(r"<code>(.*?)</code>", lambda m: "`%s`" % re.sub(r"\s+", " ", _plain(m.group(1))).strip(), s, flags=re.S)
    s = re.sub(r"</?(strong|b)>", "**", s)
    s = re.sub(r"</?(em|i)>", "*", s)
    s = _plain(s)
    s = re.sub(r"\*\*\s*\*\*", "", s)
    s = re.sub(r"`\*\*([^`]*?)\*\*`", r"`\1`", s)
    return re.sub(r"[ \t\r\n]+", " ", s).strip()


def cell(s):
    """One table cell as Markdown: running text, then its examples (each with its graph)."""
    blocks = []

    def keep(text):
        blocks.append(text)
        return "\x00%d\x00" % (len(blocks) - 1)
    def graph(text):
        return "\n".join("  " + ln.rstrip() for ln in _plain(text).strip("\n").rstrip().split("\n"))

    def popup(m):
        """A pop-up: a graph, or "Ex: <sentence>" and its graph under it (a page leaves some empty)."""
        inner = m.group(1)
        ex = re.match(r"\s*<em>Ex:</em>(.*?)(\n|$)(.*)", inner, flags=re.S)
        if ex:
            sent, g = _inline(ex.group(1)), ex.group(3)
            if not sent and not _plain(g).strip():
                return ""
            return keep("\n- Example: %s\n%s" % (sent, "  ```\n%s\n  ```\n" % graph(g) if _plain(g).strip() else ""))
        return keep("\n  ```\n%s\n  ```\n" % graph(inner)) if _plain(inner).strip() else ""
    # an example sentence with its graph in a pop-up
    s = re.sub(r'<span class="exsent">((?:(?!<span class="exsent">).)*?)<span class="popup">(.*?)(?:</span>\s*(?:</span>)?|$)',
               lambda m: keep("\n- Example: %s\n  ```\n%s\n  ```\n" % (_inline(m.group(1)), graph(m.group(2)))), s, flags=re.S)
    s = re.sub(r'<span class="popup">(.*?)(?:</span>|$)', popup, s, flags=re.S)
    s = re.sub(r'<span class="exsent">(.*?)(?=<span class="exsent">|<br|$)',
               lambda m: keep("\n- Example: %s\n" % _inline(m.group(1))) if _inline(m.group(1)) else "", s, flags=re.S)
    # a roleset's roles, written under it
    s = re.sub(r'<span class="indent">(.*?)(?:</span>|$)',
               lambda m: keep(" (" + "; ".join(x for x in (_inline(p) for p in re.split(r"<br\s*/?>", m.group(1))) if x) + ")"),
               s, flags=re.S)
    parts = [_inline(p) for p in re.split(r"<br\s*/?>", s)]
    text = "; ".join(p for p in parts if p and not re.fullmatch(r"(\x00\d+\x00\s*)+", p))
    tail = "".join(p for p in parts if re.fullmatch(r"(\x00\d+\x00\s*)+", p))
    text = re.sub(r"`\s*\(", "` (", text + tail)
    for _ in range(3):                   # a kept piece may hold another
        text = re.sub(r"[ \t]*\x00(\d+)\x00[ \t]*", lambda m: blocks[int(m.group(1))], text)
    return re.sub(r"\n{3,}", "\n\n", text).strip()


def table(src):
    """A table as entries: one per row, named by the row's own first cell."""
    head = [_inline(h) for h in re.findall(r"<th[^>]*>(.*?)</th>", src.split("</thead>")[0], flags=re.S)]
    body = src.split("</thead>", 1)[-1]
    out, held = [], {}                       # held: column -> [rows left, label of the row that wrote it]
    for row in re.findall(r"<tr[^>]*>(.*?)</tr>", body, flags=re.S):
        cells = re.findall(r"<td([^>]*)>(.*?)</td>", row, flags=re.S)
        cols, k = {}, 0
        for attrs, content in cells:
            while k in held and held[k][0] > 0:
                k += 1
            span = re.search(r'rowspan="(\d+)"', attrs)
            cols[k] = (cell(content), int(span.group(1)) if span else 1)
            k += 1
        if not cols:
            continue
        own = [c for c in sorted(cols)]
        def name(c):
            first = cols[c][0].split("\n")[0]
            code = re.match(r"\s*`\s*([^`]+?)\s*`", first)
            return "`%s`" % code.group(1) if code else first.split(" (")[0].split(";")[0].strip()
        label = name(own[0]) or "…"
        if cols[own[0]][1] > 1 and len(own) > 1 and cols[own[1]][1] == 1 and name(own[1]):
            label = "%s · %s" % (label, name(own[1]))       # the first of the rows a cell spans
        # the label of a row whose first own cell is not the first column: with what it is under
        above = [held[c][1] for c in sorted(held) if held[c][0] > 0 and c < own[0] and held[c][1]]
        title = " · ".join(above[-1:] + [label]) if above else label
        out += ["### " + title[:120], ""]
        for c in range(len(head)):
            if c in cols:
                text = cols[c][0]
                if text:
                    out += ["**%s**: %s" % (head[c] if c < len(head) else "", text), ""]
            elif c in held and held[c][0] > 0 and held[c][2]:
                out += ["**%s**: %s" % (head[c], held[c][2]), ""]
        for c in list(held):
            if held[c][0] > 0:
                held[c][0] -= 1
        for c, (text, span) in cols.items():
            if span > 1:
                first = text.split("\n")[0]
                short = text if len(text) <= 160 and "\n" not in text else "as for %s above" % label.split(" · ")[0]
                held[c] = [span - 1, first.split(" (")[0].split(";")[0].strip(), short]
    return "\n".join(out)


# The six other pictures of the site have no text in them either (the letters are outlines). Each is
# written here as what it shows, read off the picture (June 2025): a lattice as "value -> the finer
# values under it" (a value under two coarser ones is listed under both), the document-level
# picture as its template and its notes.
DIAGRAMS = {
    "personLattice.svg": """### Diagram: the lattice of `:refer-person` values

From coarse to fine; use the finest value the language distinguishes.

- `:refer-person` -> `non-3rd`, `non-1st`
- `non-3rd` -> `1st`, `2nd`
- `non-1st` -> `2nd`, `3rd`
- `1st` -> `1st-inclusive`, `1st-exclusive`""",
    "numberLattice.svg": """### Diagram: the lattice of `:refer-number` values

From coarse to fine; use the finest value the language distinguishes.

- `:refer-number` -> `singular`, `non-singular`
- `non-singular` -> `paucal`, `plural`
- `paucal` -> `dual`, `non-dual-paucal`
- `plural` -> `non-dual-paucal`, `non-trial-paucal`, `greater-plural`
- `non-dual-paucal` -> `trial`, `non-trial-paucal`""",
    "aspectLattice-types.svg": """### Diagram: the lattice of `:aspect` values

From coarse to fine; a value is used when no finer one under it can be decided.

- `:aspect` -> `generic`, `habitual`, `imperfective`, `process`
- `imperfective` -> `state`, `atelic-process`
- `process` -> `atelic-process`, `perfective`
- `atelic-process` -> `activity`, `iterative`, `endeavor`
- `perfective` -> `endeavor`, `performance`
- `state` -> `reversible-state`, `irreversible-state`, `inherent-state`, `point-state`
- `activity` -> `directed-activity`, `undirected-activity`
- `endeavor` -> `semelfactive`, `directed-endeavor`, `undirected-endeavor`
- `performance` -> `inceptive`, `incremental-accomplishment`, `nonincremental-accomplishment`, `directed-achievement`
- `directed-achievement` -> `reversible-directed-achievement`, `irreversible-directed-achievement`""",
    "discourseRelationsLattice.svg": """### Diagram: the lattice of discourse relations

The arrows of the picture, from a relation to the ones it points to (coarser on the left, the finest,
written as roles, on the right).

- Discourse relations -> `or`, `and-but`
- `or` -> `exclusive-disj`, `inclusive-disj`
- `exclusive-disj` -> `:apprehensive`
- `and-but` -> `and`, `and-unexpected`, `and-contrast`, `but-91`
- `and-unexpected` -> `and`, `unexpected-co-occurrence-91`
- `and-contrast` -> `and`, `contrast-91`
- `but-91` -> `unexpected-co-occurrence-91`, `contrast-91`
- `and` -> `consecutive`, `additive`
- `consecutive` -> `:purpose`, `:manner`, `:cause`, `:condition`, `:temporal`
- `additive` -> `:temporal`, `:pure-addition`, `:substitute`
- `unexpected-co-occurrence-91` -> `:concession`, `:concessive-condition`
- `contrast-91` -> `:subtraction`""",
    "nonverbalPredLattices.svg": """### Diagram: the lattices of nonprototypical predication

Five groups; an arrow goes from a roleset to the finer ones under it.

- Possession: `have-possession-91` (`:ARG1` possessor, `:ARG2` possession) -> `thetic-possession-91`
  (`:ARG1` possessor, `:ARG2` possession), `pred-possession-91` (`:ARG1` possession, `:ARG2` possessor)
- Location: `have-place-91` (`:ARG1` theme, `:ARG2` location) -> `thetic-location-91` (`:ARG1` theme,
  `:ARG2` location), `pred-location-91` (`:ARG1` location, `:ARG2` theme); `exist-91` (`:ARG1` theme) ->
  `thetic-location-91`
- Property predication: `have-mod-91` (`:ARG1` entity, `:ARG2` modifier)
- Equational: `identity-91` (`:ARG1` theme, `:ARG2` equated referent)
- Object predication: `have-role-91` (`:ARG1` 1st entity, `:ARG2` (optional) 2nd entity, `:ARG3` object
  category of the 1st entity, `:ARG4` object category of the 2nd entity) -> `have-rel-role-92` (`:ARG1`
  1st entity, `:ARG2` 2nd entity (acquaintance/kin), `:ARG3` role of the 1st entity, `:ARG4` role of the
  2nd entity), `have-org-role-92` (`:ARG1` office holder, `:ARG2` organization, `:ARG3` title or office
  held, `:ARG4` job description, `:ARG5` relationship basis)""",
    "DocumentLevelGraph.svg": """### Diagram: the template of a document-level annotation

```
(s0 / sentence
    :coref ((v2 :same-entity v1)
            (v2 :same-event v1)
            (v2 :subset-of v1))
    :temporal ((v2 :before v1)
               (v2 :after v1)
               (v2 :contained v1)
               (v2 :overlap v1)
               (document-creation-time :before(etc.) v1)
               (past-reference :depends-on t1)
               (present-reference :depends-on t1)
               (future-reference :depends-on t1)
               (root :depends-on t1))
    :modal ((root :modal author)
            (COGNIZER :full-affirmative v1)
            (COGNIZER :partial-affirmative v1)
            (COGNIZER :neutral-affirmative v1)
            (COGNIZER :neutral-negative v1)
            (COGNIZER :partial-negative v1)
            (COGNIZER :full-negative v1)
            (COGNIZER :unspecified v1)
            (COGNIZER :neutral-affirmative have-condition)
            (have-condition :full-affirmative(etc.) v1)
            (have-condition :full-affirmative(etc.) v2)
            (COGNIZER :partial-affirmative purpose)
            (purpose :full-affirmative(etc.) v2)))
```

The notes of the picture:

- The variable is always `s0`.
- Arguments are variables from the sentence.
- Relations read RIGHT-TO-LEFT.
- For establishing tense, use `document-creation-time` with any of the `:temporal` relations.
- For vague temporal expressions, use `past-reference`, `present-reference` or `future-reference`. The
  relation for all of these is always `:depends-on`.
- For fixed dates, use `:depends-on` with a `root` constant.
- `(root :modal author)` is always the top relation (author may be numbered).
- The cognizer is either `author` (may be numbered in dialogues, like `author-2`), or a variable from
  the sentence. The 2nd argument is an event or person (for non-author cognizers) variable.
- The use of `:condition` at the sentence level triggers this: the relation between the cognizer and
  `have-condition` is always `:neutral-affirmative`; the relations between `have-condition` and the
  clauses it joins are whatever is appropriate for the clause.
- The use of `:purpose` at the sentence level triggers this: the relation between the cognizer and
  `purpose` is always `:partial-affirmative`; the relation between `purpose` and the `:purpose` clause
  is whatever is appropriate for the clause.""",
}


def page(name, src):
    body = src.split("<body>", 1)[-1].split("</body>")[0]
    out = []
    for m in re.finditer(r"<(h[1-6])[^>]*>(.*?)</\1>|<p[^>]*>(.*?)</p>|<table[^>]*>(.*?)</table>|<img[^>]*src=\"([^\"]+)\"[^>]*>", body, flags=re.S):
        if m.group(1):
            level = int(m.group(1)[1])
            text = _inline(m.group(2)).rstrip(":")
            out += ["%s %s" % ("#" if level == 1 else "##", text), ""]
            if level == 1:
                out += ["Source: %s%s.html" % (SITE, name), ""]
        elif m.group(3) is not None:
            text = _inline(m.group(3))
            if text:
                out += [text, ""]
        elif m.group(4) is not None:
            out += [table(m.group(4)), ""]
        elif m.group(5):
            out += [DIAGRAMS[os.path.basename(m.group(5))], "", "(Read off the picture %s%s)" % (SITE, m.group(5)), ""]
    return re.sub(r"\n{3,}", "\n\n", "\n".join(out)).strip() + "\n"


def main(folder):
    chapters = []
    for name in PAGES:
        if name == "Named-Entities":
            chapters.append(named_entities())
            continue
        with open(os.path.join(folder, name + ".html"), encoding="utf-8") as f:
            chapters.append(page(name, f.read()))
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        f.write("\n".join(chapters))
    print("%s: %d chapters, %d characters" % (os.path.relpath(OUT), len(chapters), sum(len(c) for c in chapters)))


if __name__ == "__main__":
    main(sys.argv[1])
