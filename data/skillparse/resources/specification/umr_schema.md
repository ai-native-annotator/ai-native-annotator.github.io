# UMR Relations & Rolesets

Source: https://umr4nlp.github.io/web/UMRSchemaPages/Roles-and-Reifications.html

This is a reference page with lists of UMR participant roles, non-participant roles, and attribute roles, along with their inverse forms and reifications. Examples are given in English with English PropBank roleset labels (for sense disambiguation), but without the numbered args associated with the rolesets.

(Current as of June 2025.)

## Participant Roles

These roles are central to events

### `:actor`

**Role**: `:actor`
- Example: **He** ate the corn.
  ```
      (e / eat-01
          :actor (p / person
              :refer-person 3rd
              :refer-number singular)
          :undergoer (c / corn)
          :aspect performance
          :modal-strength full-affirmative)
  ```

**Inverse**: `:actor-of`
- Example: **the boy** who ate the corn
  ```
      (b / boy
          :actor-of (e / eat-01
              :undergoer (c / corn)
              :aspect performance
              :modal-strength full-affirmative))
  ```

**Reification**: `have-actor-91` (:ARG1 event; :ARG2 actor)

**Definition**: Animate entity that initiates the action.
- Example: **The doctor** laughed.
  ```
  (l / laugh-01
    :actor (d / doctor)
    :aspect performance
    :modal-strength full-affirmative)
  ```

- Example: **The doctor** ate a salad.
  ```
  (e / eat-01
    :actor (d / doctor)
    :undergoer (s / salad)
    :aspect performance
    :modal-strength full-affirmative)
  ```

### `:co-actor`

**Role**: `:co-actor`
- Example: I was arguing with **him**.
  ```
      (a / argue-01
          :actor (p / person
              :refer-person 1st
              :refer-number singular)
          :co-actor (p2 / person
              :refer-person 3rd
              :refer-number singluar)
          :aspect activity
         :modal-strength full-affirmative)
  ```

**Inverse**: `:co-actor-of`
- Example: **the man** I was arguing with
  ```
      (m / man
          :co-actor-of (a / argue-01
              :actor (p2 / person
                 :refer-person 1st
                 :refer-number singular)
             :aspect activity
             :modal-strength full-affirmative))
  ```

**Reification**: `have-co-actor-91` (:ARG1 event; :ARG2 co-actor)

**Definition**: Secondary parallel Actor who is acting independently of the primary :actor.
- Example: James battled **the dragon**.
  ```
  (b / battle-01
      :actor (p / person
          :name (n / name :op1 "James"))
      :co-actor (d / dragon)
      :aspect activity
      :modal-strength full-affirmative)
  ```

### `:undergoer`

**Role**: `:undergoer`
- Example: He ate **the corn**.
  ```
      (e / eat-01
          :actor (p / person
              :refer-person 3rd
              :refer-number singular)
          :undergoer (c / corn)
          :aspect performance
          :modal-strength full-affirmative)
  ```

**Inverse**: `:undergoer-of`
- Example: **the corn** the boy ate
  ```
      (c / corn
         :undergoer-of (e / eat-01
              :actor (b / boy)
              :aspect performance
             :modal-strength full-affirmative))
  ```

**Reification**: `have-undergoer-91` (:ARG1 event; :ARG2 undergoer)

**Definition**: Entity (animate or inanimate) that is affected by the action.
- Example: **The papers ** burned.
  ```
  (b / burn-01
      :undergoer (p / paper
          :refer-number plural)
      :aspect activity
      :modal-strength full-affirmative)
  ```

- Example: He burned **the onions**.
  ```
  (b / burn-01
      :actor (p / person
          :refer-person 3rd
          :refer-number singular)
      :undergoer (o / onion
          :refer-number plural)
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `:theme`

**Role**: `:theme`
- Example: She put **the books** on the shelf.
  ```
      (p / put-01
          :actor (p2 / person
              :refer-person 3rd
              :refer-number singular)
          :theme (b / book
              :refer-number plural)
          :goal (s / shelf)
          :aspect performance
          :modal-strength full-affirmative)
  ```

**Inverse**: `:theme-of`
- Example: **the books** she had put on the shelf
  ```
       (p2 / put-01
              :actor (p3 / person
                  :refer-person 3rd
                  :refer-number singular)
              :goal (s / shelf)
              :aspect performance
              :modal-strength full-affirmative))
  ```

**Reification**: `have-theme-91` (:ARG1 event; :ARG2 theme)

**Definition**: Entity (animate, inanimate, or abstract) that moves from one entity to another entity, either spatially or metaphorically.
- Example: She put **the books** on the shelf.
  ```
  (p / put-01
      :actor (p / person
          :refer-person 3rd
          :refer-number singular)
      :theme (b / book
          :refer-number plural)
      :aspect performance
      :modal-strength full-affirmative)
  ```

- Example: She tore **a page** from the book.
  ```
  (t /tear-01
      :actor (p / person
          :refer-person 3rd
          :refer-number singular)
      :theme (p2 / page
          :refer-number singular)
      :source (b / book
          :refer-number plural)
      :aspect performance
      :modal-strength full-affirmative)
  ```

- Example: He gave me **a sandwich**.
  ```
  (g / give-01
      :actor (p / person
          :refer-person 3rd
          :refer-number singular)
      :theme (s / sandwich
          :refer-number singular)
      :recipient (p2 / person
          :refer-person 1st
          :refer-number singular)
      :aspect performance
      :modal-strength full-affirmative)
  ```

- Example: She told him **a story**.
  ```
  (t / tell-01
      :actor (p / person
          :refer-person 3rd
          :refer-number singular)
      :theme (s / story
          :refer-number singular)
      :recipient (p2 / person
          :refer-person 3rd
          :refer-number singular)
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `:recipient`

**Role**: `:recipient`
- Example: I gave **Martha** a book.
  ```
      (g / give-01
          :actor (p / person
              :refer-person 1st
              :refer-number singular)
          :recipient (p2 / person :name (n / name :op1 "Martha"))
          :theme (b / book)
          :aspect performance
          :modal-strength full-affirmative)
  ```

**Inverse**: `:recipient-of`
- Example: **The book** I gave Martha was old.
  ```
      (h / have-age-91
          :ARG1 (b / book
              :theme-of (g / give-01
                  :actor (p / person
                      :refer-person 1st
                      :refer-number singular)
                  :recipient (p2 / person :name (n / name :op1 "Martha"))
                  :aspect performance
                  :modal-strength full-affirmative))
          :ARG2 (o / old)
  ```

**Reification**: `have-recipient-91` (:ARG1 event; :ARG2 recipient)

**Definition**: Animate entity that gains possession (or at least temporary control) of another entity.
- Example: He gave **me** a sandwich.
  ```
  (g / give-01
      :actor (p / person
          :refer-person 3rd
          :refer-number singular)
      :theme (s / sandwich
          :refer-number singular)
      :recipient (p2 / person
          :refer-person 1st
          :refer-number singular)
      :aspect performance
      :modal-strength full-affirmative)
  ```

- Example: She told **him** a story.
  ```
  (t / tell-01
      :actor (p / person
          :refer-person 3rd
          :refer-number singular)
      :theme (s / story
          :refer-number singular)
      :recipient (p2 / person
          :refer-person 3rd
          :refer-number singular)
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `:force`

**Role**: `:force`
- Example: **The storm** damaged the power lines.
  ```
      (d/ damage-01
          :force (s/ storm)
          :undergoer (l/ line
              :purpose (p/ power)
              :refer-number plural)
          :aspect performance
          :modal-strength full-affirmative)
  ```

**Inverse**: `:force-of`
- Example: **the storm** that damaged the power lines
  ```
      (s/ storm
          :force-of (d/ damage-01
              :undergoer (l/ line
                  :purpose (p/ power)
                  :refer-number plural)
            	:aspect performance
            	:modal-strength full-affirmative))
  ```

**Reification**: `have-force-91` (:ARG1 event; :ARG2 force)

**Definition**: Inanimate entity that initiates the action.
- Example: **The wind** knocked down the tree.
  ```
  (k / knock-down-02
      :force (w / wind)
      :undergoer (t / tree)
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `:causer`

**Role**: `:causer`
- Example: 
  ```
      Parte   in    Cinte a         hni-ter
      Parte   ERG   Cinte 3SG.NOM   laugh.1-CAUS
      ‘Parte made Cinte laugh.’
      (h/ hniter-00 ‘make laugh’
          :causer (p/ person
              :name (n/ name :op1 "Parte"))
          :actor (p2/ person
              :name (n2/ name :op1 "Cinte"))
          :aspect performance
          :modal-strength full-affirmative)
  ```

**Inverse**: `:causer-of`

**Reification**: `have-causer-91` (:ARG1 event; :ARG2 causer)

**Definition**: Animate entity that acts on another animate entity to initiate the action.
- Example: **The mother** made her child eat the broccoli.
  ```
  (m / make-01
      :causer (p / person
          :ARG1-of (h / have-rel-role-91
              :ARG2 (p2 / person)
              :ARG3 (m / mother)
              :ARG4 (c / child)))
      :theme (e / eat-01
          :actor p2
          :undergoer (b / broccoli)
      :aspect performance
      :modal-strength full-affirmative))
  ```

### `:experiencer`

**Role**: `:experiencer`

**Inverse**: `:experiencer-of`

**Reification**: `have-experience-91` (:ARG1 experiencer; :ARG2 the experience; :ARG3 stimulus; :ARG4 the event, if separate)

**Definition**: Animate entity that cognitively or sensorily experiences a stimulus.
- Example: **The dog** heard a sound.
  ```
  (h / hear-01
      :experiencer (d / dog)
      :stimulus (s / sound)
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `:stimulus`

**Role**: `:stimulus`

**Inverse**: `:stimulus-of`

**Reification**: `have-experience-91` (:ARG1 experiencer; :ARG2 the experience; :ARG3 stimulus; :ARG4 the event, if separate)

**Definition**: Entity (animate or inanimate) that is experienced by an :experiencer
- Example: The dog heard **a sound**.
  ```
  (h / hear-01
      :experiencer (d / dog)
      :stimulus (s / sound)
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `:instrument`

**Role**: `:instrument`

**Inverse**: `:instrument-of`

**Reification**: `have-instrument-91` (:ARG1 event; :ARG2 instrument)

**Definition**: Inanimate entity that is manipulated by an external Causer in order to initiate the action.
- Example: She hit him with **a broom**.
  ```
  (h / hit-01
      :actor (p / person
          :refer-person 3rd
          :refer-number singular)
      :undergoer (p2 / person
          :refer-person 3rd
          :refer-number singular)
      :instrument (b / broom)
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `:companion`

**Role**: `:companion`

**Inverse**: `:companion-of`

**Reification**: `have-companion-91` (:ARG1 event; :ARG2 companion)

**Definition**: Animate entity that acts with the actor to initiate the action.
- Example: He cooked dinner with **his wife**.
  ```
  (c / cook-01
      :actor (p / person
          :refer-person 3rd
          :refer-number singular)
      :undergoer (d / dinner)
      :companion (p2 / person
          :refer-person 3rd
          :refer-number singular)
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `:material`

**Role**: `:material`

**Inverse**: `:material-of`

**Reification**: `have-material-91` (:ARG1 event; :ARG2 material)

**Definition**: Entity (inanimate) that is transformed into a new entity.
- Example: He made a roux with **flour and butter**.
  ```
  (m / make-01
      :actor (p / person
          :refer-person 3rd
          :refer-number singular)
      :undergoer (r / roux)
      :material (a / and
          :op1 (f / flour)
          :op2 (b / butter))
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `:source`

**Role**: `:source`

**Inverse**: `:source-of`

**Reification**: `have-source-91` (:ARG1 event; :ARG2 source)

**Definition**: Entity from which the :theme detaches.
- Example: He plucked a flower from **the bush**.
  ```
  (p / pluck-01
      :actor (p2 / person
          :refer-person 3rd
          :refer-number singular)
      :theme (f / flower)
      :source (b / bush)
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `:place`

**Role**: `:place`

**Inverse**: `:place-of`

**Reification**: `have-place-91` (:ARG1 event; :ARG2 place)

**Definition**: Location at which the action takes place.
- Example: He read a book **in the garden**.
  ```
  (r / read-01
      :actor (p2 / person
          :refer-person 3rd
          :refer-number singular)
      :theme (b / book)
      :place (g / garden)
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `:start`

**Role**: `:start`

**Inverse**: `:start-of`

**Reification**: `have-start-91` (:ARG1 event; :ARG2 start)

**Definition**: Location at which a motion event begins.
- Example: She biked **from her house**.
  ```
  (b / bike-01
      :actor (p2 / person
          :refer-person 3rd
          :refer-number singular)
      :start (h / house
          :possessor p2)
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `:goal`

**Role**: `:goal`

**Inverse**: `:goal-of`

**Reification**: `have-goal-91` (:ARG1 event; :ARG2 goal)

**Definition**: Location at which the action ends, the end point at which the theme arrives.
- Example: She put the books **on the shelf**.
  ```
  (p / put-01
      :actor (p2 / person
          :refer-person 3rd
          :refer-number singular)
      :theme (b / book
          :refer-number plural)
      :goal (s / shelf)
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `:affectee`

**Role**: `:affectee`

**Inverse**: `:affectee-of`

**Reification**: `have-affectee-91` (:ARG1 event; :ARG2 affectee)

**Definition**: Animate entity which the action has a positive or negative influence on, i.e. beneficiary or maleficiary.
- Example: He made a cake for**the dog**.
  ```
  (m / make-01
      :actor (p2 / person
          :refer-person 3rd
          :refer-number singular)
      :theme (c / cake)
      :affectee (d / dog)
      :aspect performance
      :modal-strength full-affirmative)
  ```

- Example: She twisted his words **against him**.
  ```
  (t / twist-01
      :actor (p2 / person
          :refer-person 3rd
          :refer-number singular)
      :theme (w / word
          :refer-number plural
          :possessor (p / person
              :refer-person 3rd
              :refer-number singular)
      :affectee p
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `:cause`

**Role**: `:cause`

**Inverse**: `:cause-of`

**Reification**: `have-cause-91` (:ARG1 event; :ARG2 cause)

**Definition**: Inanimate entity that causes the action to happen.
- Example: He was late because of **the fire**.
  ```
  (l / late-02
      :theme (p2 / person
          :refer-person 3rd
          :refer-number singular)
      :cause (f / fire-05
          :aspect process
          :modal-strength full-affirmative)
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `:manner`

**Role**: `:manner`

**Inverse**: `:manner-of`

**Reification**: `have-manner-91` (:ARG1 event; :ARG2 manner)

**Definition**: Manner in which the action takes place.
- Example: She exercised by**lifting weights**.
  ```
  (e / exercise-01
      :actor (p / person
          :refer-person 3rd
          :refer-number singular)
      :manner (l / lift-01
          :actor p
          :theme (w / weight
              :refer-number plural)
          :aspect performance
          :modal-strength full-affirmative)
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `:reason`

**Role**: `:reason`

**Inverse**: `:reason-of`

**Reification**: `have-reason-91` (:ARG1 event; :ARG2 reason)

**Definition**: Motivation for the :actor to initiate the action.
- Example: They got married because **they were in love**.
  ```
  (m / marry-01
      :actor (p / person
          :refer-person 3rd
          :refer-number plural)
      :reason (l / love-01
          :actor p
          :aspect state
          :modal-strength full-affirmative)
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `:purpose`

**Role**: `:purpose`

**Inverse**: `:purpose-of`

**Reification**: `have-purpose-91` (:ARG1 event; :ARG2 purpose)

**Definition**: Intended event that results from the action.
- Example: They dropped water in order to **fight fires**.
  ```
  (d / drop-01
      :actor (p / person
          :refer-person 3rd
          :refer-number plural)
      :theme (w / water)
      :purpose (f / fight-01
          :actor p
          :force (f2 / fire-05
              :refer-number plural
              :aspect process)
          :aspect habitual
          :modal-strength partial-affirmative)
      :aspect habitual
      :modal-strength full-affirmative)
  ```

### `:result`

**Role**: `:result`

**Inverse**: `:result-of`

**Reification**: `have-result-91` (:ARG1 event; :ARG2 result)

**Definition**: Event or state that comes about in some way that is contingent on another event.
- Example: She worked her fingers **raw**.
  ```
  (w / work-10
      :actor (p / person
          :refer-person 3rd
          :refer-number singular)
      :undergoer (f / finger
          :part-of p
          :refer-number plural)
      :result (r / raw-01
          :theme f
          :aspect state
          :modal-strength full-affirmative)
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `:temporal`

**Role**: `:temporal`

**Inverse**: `:temporal-of`

**Reification**: `have-temporal-91` (:ARG1 event; :ARG2 temporal)

**Definition**: Element (event or time expression) that has a temporal relation with the action.
- Example: She left **after dinner**.
  ```
  (l / leave-11
      :actor (p / person
          :refer-person 3rd
          :refer-number singular)
      :temporal (a / after
          :op1 (d / dinner))
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `:extent`

**Role**: `:extent`

**Inverse**: `:extent-of`

**Reification**: `have-extent-91` (:ARG1 event; :ARG2 extent)

**Definition**: Measurement phrase.
- Example: He ran **7 miles**.
  ```
  (r / run-02
      :actor (p / person
          :refer-person 3rd
          :refer-number singular)
      :extent (d / distance-quantity
          :quant 7
          :unit (m / mile))
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `:other-role`

**Role**: `:other-role`

**Inverse**: `:other-role-of`

**Reification**: `have-other-role-91` (:ARG1 event; :ARG2 other role)

**Definition**: This role can be used when an annotator is unsure of which role is appropriate.

## Non-Participant Roles

These roles are less central to events than participant roles. Some may modify entities as well as events.

### `:direction`

**Role**: `:direction`
- Example: Move that block **the other way**
  ```
      (m / move-01
          :mode imperative
          :actor (p / person
              :refer-person 2nd
              :refer-number singular)
          :theme (b / block
              :mod (t / that))
          :direction (w / way
                  :mod-of (o / other-01))
          :aspect performance
          :modal-strength partial-affirmative)
  ```

**Inverse**: `:direction-of`

**Reification**: `have-direction-91` (:ARG1 event; :ARG2 direction)

**Definition**: Direction of motion event.
- Example: He drove **west**.
  ```
  (d / drive
      :actor (p / person
          :refer-person 3rd
          :refer-number singular)
      :direction (t / trajectory
          :direction-of (w / west-01))
      :aspect activity
      :modal-strength full-affirmative)
  ```

### `:path`

**Role**: `:path`

**Inverse**: `:path-of`

**Reification**: `have-path-91` (:ARG1 event/entity; :ARG2 path)

**Definition**: Path of motion event.
- Example: I walked **the track** at the highschool.
  ```
  (w / walk-01
      :actor (p / person
          :refer-person 1st
          :refer-number singular)
      :path (t / track)
      :place (h / highschool)
      :aspect activity
      :modal-strength full-affirmative)
  ```

### `:quant`

**Role**: `:quant`

**Inverse**: `:quant-of`

**Reification**: `have-quant-91` (:ARG1 entity; :ARG2 quant)

**Definition**: Quantity of an entity.
- Example: My brother has **12** pets.
  ```
  (h / have-91
      :ARG1 (p / person
          :ARG1-of (h2 / have-rel-role-91
              :ARG2 (p / person
                  :refer-person 1st
                  :refer-number singular)
              :ARG3 (b / brother)))
      :ARG2 (p2 / pet
          :quant 12)
      :aspect state
      :modal-strength full-affirmative)
  ```

### `:degree`

**Role**: `:degree`

**Inverse**: (see under Attributes)

### `:duration`

**Role**: `:duration`

**Inverse**: `:duration-of`

**Reification**: `have-duration-91` (:ARG1 event; :ARG2 duration)

**Definition**: Duration of an event.
- Example: The commencement ceremony went on **for 4 hours**.
  ```
  (g / go-on-15
      :theme (c / ceremony-01
          :purpose (c2 / commencement)
          :aspect process
          :modal-strength full-affirmative)
      :duration (t / temporal-quantity
          :quant 4
          :unit (h2 / hour))
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `:frequency`

**Role**: `:frequency`

**Inverse**: `:frequency-of`

**Reification**: `have-frequency-91` (:ARG1 event; :ARG2 frequency)

**Definition**: How often an event occurs.
- Example: My dog runs around the yard **whenever it rains**.
  ```
  (r / run-02
      :actor (d / dog
          :possessor (p / person
              :refer-person 1st
              :refer-number singular))
      :path (a / around
          :op1 (y / yard))
      :frequency (r2 / rate-entity-91
          :ARG4 (r3 / rain-01
              :aspect performance
              :modal-strength partial-affirmative))
      :aspect habitual
      :modal-strength full-affirmative)
  ```

- Example: My cat hit my dog on the nose **3 times**.
  ```
  (h / hit-01
      :actor (c / cat
          :possessor (p / person
              :refer-person 1st
              :refer-number singular))
      :undergoer (d / dog
          :possessor p)
      :place (n / nose
          :part-of d)
      :frequency 3
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `:mod`

**Role**: `:mod`

**Inverse**: `:mod-of`

**Reification**: `have-mod-91` (:ARG1 entity; :ARG2 modifier)

**Definition**: For generic modifiers of entities and events.;
- Example: I don't want to wear **those** shoes.
  ```
  (w / want-01
      :polarity -
      :experiencer (p / person
          :refer-person 1st
          :refer-number singular)
      :stimulus (w2 / wear-01
          :actor p
          :theme (s / shoe
              :refer-number plural
              :mod (t / that))
          :aspect state
          :modal-strength partial-negative
          :modal-predicate w)
      :aspect state
      :modal-strength full-negative)
  ```
</span
- Example: The **tall** man reached the mayonnaise for me.
  ```
  (r / reach-01
      :actor (m / man
          :mod (t / tall))
      :theme (m2 / mayonnaise)
      :affectee (p / person
          :refer-person 1st
          :refer-number singular)
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `:topic`

**Role**: `:topic`

**Inverse**: `:topic-of`

**Reification**: `have-topic-91` (:ARG1 event/entity; :ARG2 topic)

**Definition**: The subject matter of an event or entity.
- Example: The cobbler wrote a book **about shoes**.
  ```
  (w / write-01
      :actor (p / person
          :ARG1-of (h / have-role-91
              :ARG2 (c / cobbler)))
      :theme (b / book
          :topic (s / shoe
              :refer-number plural))
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `:vocative`

**Role**: `:vocative`

**Inverse**: `:vocative-of`

**Reification**: `have-vocative-91` (:ARG1 event; :ARG2 person addressed)

**Definition**: Within utterances, when the addressee is called out.
- Example: "Good morning, **Bert**."
  ```
  (s / say-91
      :ARG1 (g / good-02
          :theme (m / morning)
          :vocative (p / person
              :name (n / name :op1 "Bert"))
          :aspect state
          :modal-strength full-affirmative
          :quote s)
      :ARG2 p)
  ```

### `:medium`

**Role**: `:medium`

**Inverse**: `:medium-of`

**Reification**: `have-medium-91` (:ARG1 event/entity; :ARG2 medium)

**Definition**: The medium through which an event is carried out.
- Example: I called my mother **on the phone**.
  ```
  (c / call-02
      :actor (p / person
          :refer-person 1st
          :refer-number singular)
      :theme (p2 / person
          :ARG1-of (h / have-rel-role-91
              :ARG2 (p3 / person)
              :ARG3 (m / mother)))
      :medium (p4 / phone)
          :aspect performance
          :modal-strength full-affirmative)
  ```

- Example: a **French** song
  ```
  (s / song
      :medium (l / language
          :name (n / name :op1 "French")))
  ```

### `:possessor`

**Role**: `:possessor`

**Inverse**: `:possessor-of`

**Reification**: `have-poss-91` (:ARG1 possessed entity; :ARG2 possessor)

**Definition**: The entity who has possession (or temporary control) over something.
- Example: **His** shoes are on the floor.
  ```
  (h / have-place-91
      :ARG1 (s / shoe
          :refer-number plural
          :possessor (p / person
              :refer-person 3rd
              :refer-number singular))
      :ARG2 (f / floor)
      :aspect state
      :modal-strength full-affirmative)
  ```

### `:part`

**Role**: `:part`

**Inverse**: `:part-of`

**Reification**: `have-part-91` (:ARG1 whole entity; :ARG2 part)

**Definition**: A component part of a whole.
- Example: My **nose** itched.
  ```
  (i / itch-01
      :experiencer (n / nose
          :part-of (p / person
              :refer-person 1st
              :refer-number singular))
      :aspect state
      :modal-strength full-affirmative)
  ```

- Example: The movers lay the box on its **side**.
  ```
  (l / lay-01
      :actor (p / person
          :refer-number plural
          :actor-of (m / move-01))
      :theme (b / box)
      :orientation (o / on-04
          :theme b
          :part (s / side
          :part-of b)
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `:group`

**Role**: `:group`

**Inverse**: `:group-of`

**Reification**: `have-group-91` (:ARG1 members; :ARG2 group)

**Definition**: For set/member relationships.
- Example: **a swarm** of bees
  ```
  (s / swarm
      :group-of (b / bee
          :refer-number plural))
  ```

### `:age`

**Role**: `:age`
- Example: .

**Inverse**: `:age-of`

**Reification**: `have-age-91` (:ARG1 entity; :ARG2 age
- Example: The book I gave Martha was **old**.
  ```
      (h / have-age-91
          :ARG1 (b / book
              :theme-of (g / give-01
                  :actor (p / person
                      :refer-person 1st
                      :refer-number singular)
                  :recipient (p2 / person :name (n / name :op1 "Martha"))
                  :aspect performance
                  :modal-strength full-affirmative))
          :ARG2 (o / old))
  ```
)

**Definition**: The age of an entity.
- Example: the **3 year old** boy
  ```
  (b / boy
      :age (t / temporal-quantity
          :quant 3
          :unit (y / year))
  ```

### `:example`

**Role**: `:example`

**Inverse**: `:example-of`

**Reification**: `have-example-91` (:ARG1 event/entity; :ARG2 example)

**Definition**: For exemplars.
- Example: Countries **like Germany and France**.
  ```
  (c / country
      :refer-number plural
      :example (a / and
          :op1 (c2 / country
              :name (n / name :op1 "Germany"))
          :op2 (c3 / country
              :name (n2 / name :op2 "France")))))
  ```

### `:ord`

**Role**: `:ord`; child concept:; ((o / ordinal-entity))subroles:; :range; :range-start; :range-trajectory
- Example: 
  ```
            popup
  ```
 (:value)

**Inverse**: `:ord-of`

**Reification**: `have-ord-91` (:ARG1 main entity; :ARG2 ord; :ARG3 range; :ARG4 range-start; :ARG5 range-trajectory)

**Definition**: Ordinal relations. This role takes the concept ordinal-entity as its value, with one mandatory subrole (:value, for the number), and three optional subroles that give further information about how the counter is thinking about the counting.
- Example: the **last** man standing
  ```
  (m / man
      :actor-of (s / stand-01
          :ord (o / ordinal-entity :value "-1")
          :aspect state
          :modal-strength full-affirmative))
  ```

- Example: the **first** book **in the stack**
  ```
  (b / book
      :ord (o / ordinal-entity :value "1")
          :range (s / stack))
  ```

- Example: the **3rd** block **from the lefthand side**
  ```
  (b / block
      :ord (o / ordinal-entity :value "3")
          :range-start (s / side
              :ARG2-of (l / left-24)))
  ```

- Example: the **2nd** chair **toward the front**
  ```
  (c / chair
      :ord (o / ordinal-entity :value "2")
          :range-trajectory (f / front-03))
  ```

### `:list-item`

**Role**: `:list-item`

**Inverse**: `:list-item-of`

**Reification**: `have-list-item-91` (:ARG1 entity; :ARG2 number/value)

**Definition**: For enumeration of items in lists.
- Example: I like two things: **1.** dogs, and **2.** coffee.
  ```
  (l / like-01
      :experiencer (p / person
          :refer-person 1st
          :refer-number singular)
      :stimulus (t / thing
          :quant 2
          :ARG1-of (i / identity-91
              :ARG2 (a / and
                  :op1 (d / dog
                      :refer-number plural
                      :list-item "1")
                  :op1 (c / coffee
                      :list-item "2")))))
  ```

## Spatial Relations

These relations originated with the Spatial AMR project and appear in the UMR 2.0 release. They are being adopted by UMR but may be considered an add-on for projects that opt to utilize this level of spatial detail.

### `:size`

**Role**: `:size`

**Inverse**: `:size-of`

**Reification**: `have-size-91` (:ARG1 entity; :ARG2 size)

**Definition**: For size modifiers.
- Example: Build a **3 by 3** square.
  ```
  (b / build-01
      :mode imperative
      :ARG0 (p / person
          :refer-person 2nd
          :refer-number singular)
      :ARG1 (s / square
          :size (a / and
              :op1 (d / dimension-entity :value "3")
              :op2 (d2 / dimension-entity :value "3")))
      :aspect performance
      :modal-strength partial-affirmative)
  ```

### `:color`

**Role**: `:color`

**Inverse**: `:color-of`

**Reification**: `have-color-91` (:ARG1 entity; :ARG2 color)

**Definition**: For colors.
- Example: Build a **red** triangle.
  ```
  (b / build-01
      :mode imperative
      :ARG0 (p / person
          :refer-person 2nd
          :refer-number singular)
      :ARG1 (t / triangle
          :color (r / red))
      :aspect performance
      :modal-strength partial-affirmative)
  ```

### `:configuration`

**Role**: `:configuration`

**Inverse**: `:configuration-of`

**Reification**: `have-configuration-91` (:ARG1 components; :ARG2 configuration)

**Definition**: For configurations, where individual, separable component parts are arranged in a particular way.
- Example: Now take the orange blocks and build a **=**strong>.
  ```
  (a / and
      :op1 (t / take-01
          :mode imperative
          :ARG0 (p / person
              :refer-person 2nd
              :refer-number singular)
          :ARG1 (b / block
              :refer-number plural
              :color (o / orange))
          :aspect performance
          :modal-strength partial-affirmative)
      :op2 (b2 / build-01
          :mode imperative
          :ARG0 p
          :ARG1 (t / thing
              :configuration (s / string-entity :value "="))
          :ARG2 b
          :aspect performance
          :modal-strength partial-affirmative))
  ```

### `:orientation`

**Role**: `:orientation`

**Inverse**: `:orientation-of`

**Reification**: `have-orientation-91` (:ARG1 entity; :ARG2 orientation)

**Definition**: For orientations of entities who are facing a particular way.
- Example: The painting was **upside-down**strong>.
  ```
  (h / have-orientation-91
      :ARG1 (t / thing
          :ARG1-of (p / paint-01))
      :ARG2 (u / upside-down)
      :aspect state
      :modal-strength full-affirmative)
  ```

### `:anchor`

**Role**: `:anchor`

**Inverse**: `:anchor-of`

**Reification**: `have-anchor-91` (:ARG1 spatial relation; :ARG2 anchor)

**Definition**: Marks the spatial frame of reference (usually a defined spatial framework) the speaker is referencing.
- Example: My laptop is **on top**strong> of my desk.
  ```
  (o / on-top-03
      :ARG1 (l / laptop
          :possessor (p / person
              :refer-person 1st
              :refer-number singular))
      :ARG2 (d / desk
          :possessor p)
      :anchor (c / cartesian-framework-91
          :ARG1 (e / environment))
      :aspect state
      :modal-strength full-affirmative)
  ```

### `:axis`

**Role**: `:axis`

**Inverse**: `:axis-of`

**Reification**: `have-axis-91` (:ARG1 spatial relation; :ARG2 axis)

**Definition**: For directed spatial relations, the ray that points in the eponymous direction. May be an abstract ray, or may be a physical structure.
- Example: The church is down **the street** from the school.
  ```
  (d / down-05
      :ARG1 (c / church)
      :ARG2 (s / school)
      :axis (s2 / street)
      :aspect state
      :modal-strength full-affirmative)
  ```

- Example: He drove **west**.
  ```
  (d / drive
      :actor (p / person
          :refer-person 3rd
          :refer-number singular)
      :direction (t / trajectory
          :axis-of (w / west-01))
      :aspect activity
      :modal-strength full-affirmative)
  ```

## Attribute Roles

Attributes take their values from fixed sets of Constant Concepts. (Note that :aspect and the :modal attributes are found on their own pages)

## Attributes that modify events and states

### `:polite` · `+`

**Role, Inverse, Reification**: `:polite`; (no inverse); `be-polite-91` (:ARG1 proposition; :ARG2 politeness value)

**Values**: `+`

**Definitions**: Politeness constructions.
- Example: **Please** pass the sugar.

### `:polite` · `-`

**Role, Inverse, Reification**: `:polite`; (no inverse); `be-polite-91` (:ARG1 proposition; :ARG2 politeness value)

**Values**: `-`

**Definitions**: Rudeness constructions.

### `:polarity` · `-`

**Role, Inverse, Reification**: `:polarity`; `:polarity-of`; `have-polarity-91` (:ARG1 proposition; :ARG2 polarity value)

**Values**: `-`

**Definitions**: Simple negation.
- Example: We **don't** have money.

### `:polarity` · `-intense`

**Role, Inverse, Reification**: `:polarity`; `:polarity-of`; `have-polarity-91` (:ARG1 proposition; :ARG2 polarity value)

**Values**: `-intense`

**Definitions**: Double negation that adds emphasis.
- Example: We **ain't** got **no** money.

### `:polarity` · `+`

**Role, Inverse, Reification**: `:polarity`; `:polarity-of`; `have-polarity-91` (:ARG1 proposition; :ARG2 polarity value)

**Values**: `+`

**Definitions**: Explicit affirmation.
- Example: **Doch**. 'yes it does so'

### `:polarity` · `(t / truth-value)`

**Role, Inverse, Reification**: `:polarity`; `:polarity-of`; `have-polarity-91` (:ARG1 proposition; :ARG2 polarity value)

**Values**: ` (t / truth-value)`

**Definitions**: 'Whether' constructions.
- Example: I don't know **if** I have money.

### `:polarity` · `(u / umr-unknown)`

**Role, Inverse, Reification**: `:polarity`; `:polarity-of`; `have-polarity-91` (:ARG1 proposition; :ARG2 polarity value)

**Values**: ` (u / umr-unknown)`

**Definitions**: Yes/no questions.
- Example: **Do** you have money?

### `:mode` · `interrogative`

**Role, Inverse, Reification**: `:mode`; (no inverse); (no reification)

**Values**: `interrogative`

**Definitions**: Questions.
- Example: **Who** at the cheese?

### `:mode` · `imperative`

**Role, Inverse, Reification**: `:mode`; (no inverse); (no reification)

**Values**: `imperative`

**Definitions**: Commands, suggestions.
- Example: **Move** that block the other way.
  ```
  (m / move-01
          :mode imperative
          :actor (p / person
              :refer-person 2nd
              :refer-number singular)
          :theme (b / block
              :mod (t / that))
          :direction (w / way
                  :mod-of (o / other-01))
          :aspect performance
          :modal-strength partial-affirmative)
  ```

### `:mode` · `expressive`

**Role, Inverse, Reification**: `:mode`; (no inverse); (no reification)

**Values**: `expressive`

**Definitions**: Expressive constructions, profanity.
- Example: I can't find my **flippin** socks.
  ```
  (f / find-01
      :mode expressive
      :polarity -
      :actor (p / person
          :refer-person 1st
          :refer-number singular)
      :theme (s / sock
          :refer-number plural
          :mod (f / flippin))
      :aspect state
      :modal-strength full-negative)
  ```

### `:degree` · `intensifier`

**Role, Inverse, Reification**: `:degree`; `:degree-of`; `have-degree-91` (:ARG1 entity; :ARG2 attribute; :ARG3 degree; :ARG4 compared to; :ARG5 reference to superset; :ARG6 threshold of sufficiency)
- Example: The girl **is taller than** the boy.
  ```
      (h / have-degree-91
          :ARG1 (g / girl)
          :ARG2 (t / tall-01)
          :ARG3 (m / more)
          :ARG4 (b / boy)
          :aspect state
          :modal-strength full-affirmative)
  
  Ex: He runs as fast as lightning.
      (h / have-degree-91
          :ARG1 (r / run-02
              :ARG1 (p / person
                  :refer-person 3rd
                  :refer-number singular
              :aspect habitual
              :modal-strength full-affirmative))
          :ARG2 (f / fast)
          :ARG3 (e / equal)
          :ARG4 (l / lightning)
          :aspect state
          :modal-strength full-affirmative)
  
  Ex: It is too early to reach any conclusion as to the motive and identity of the attackers .
      (h / have-degree-91
          :ARG2 (e / early-01)
          :ARG3 (t / too)
          :ARG6 (c / conclude-01
              :ARG2 (a / and
                  :op1 (t2 / thing
                      :ARG0-of (m / motivate-01
                          :ARG1 (p / person
                              :ARG0-of (a / attack-01))))
                  :op2 (p2 / person
                      :ARG1-of (i / identity-91
                          :ARG2 p)))
              :aspect performance
              :modal-strength partial-affirmative)
          :aspect state
          :modal-strength full-affirmative)
  
  Ex: the most intelligent girl on the team
      (g / girl
          :ARG1-of (h / have-degree-91
              :ARG2 (i / intelligent)
              :ARG3 (m / most)
              :ARG5 (g2 / girl
                  :ARG1-of (h2 / have-org-role-92
                      :ARG2 (t / team)))))
  ```
; `have-degree-92` (:ARG1 state; :ARG2 degree value)
- Example: I know that he is of **high** intelligence.
  ```
      (k / know-01
          :ARG0 (p / person
              :refer-person 1st
              :refer-number singular)
          :ARG1 (h / have-degree-92
              :ARG1 (i / intelligent-01
                  :ARG1 (p / person
                      :refer-person 3rd
                      :refer-number singular))
              :ARG2 intensifier
              :aspect state
              :modal-strength full-affirmative))
          :aspect state
          :modal-strength full-affirmative)
  ```

**Values**: `intensifier`

**Definitions**: Modifiers that increase the degree to which a state holds.
- Example: The man is **very** tall.
  ```
  (t / tall-01
      :theme (m / man)
      :degree intensifier
      :aspect state
      :modal-strength full-affirmative)
  ```

### `:degree` · `downtoner`

**Role, Inverse, Reification**: as for `:degree` above

**Values**: `downtoner`

**Definitions**: Modifiers that reduce the degree to which a state holds.
- Example: The taxi is **almost** there.
  ```
  (h / have-place-91
      :ARG1 (m / man)
      :ARG2 (t / there)
      :degree downtoner
      :aspect state
      :modal-strength full-affirmative)
  ```

### `:degree` · `equal`

**Role, Inverse, Reification**: as for `:degree` above

**Values**: `equal`

**Definitions**: Modifiers that indicate a state holds for two entities to an equal degree.
- Example: The woman is **highly** intelligent.
  ```
  (i / intelligent-01
      :ARG1 (w / woman)
      :degree (h / high)
      :aspect state
      :modal-strength full-affirmative)
  ```

### `:degree` · `(some concept)`

**Role, Inverse, Reification**: as for `:degree` above

**Values**: ` (some concept)`

**Definitions**: For cases where you want to insert a lexical item from the sentence.

## Attributes that modify pronouns and other nominals

Note that these values are arranged into lattices, and no language is expected to use all of the tags. Languages may choose which of the tags are the best fit for their annotation project to capture distinctions that are intuitive to their speakers.

### Diagram: the lattice of `:refer-person` values

From coarse to fine; use the finest value the language distinguishes.

- `:refer-person` -> `non-3rd`, `non-1st`
- `non-3rd` -> `1st`, `2nd`
- `non-1st` -> `2nd`, `3rd`
- `1st` -> `1st-inclusive`, `1st-exclusive`

(Read off the picture https://umr4nlp.github.io/web/UMRSchemaPages/images/personLattice.svg)

### Diagram: the lattice of `:refer-number` values

From coarse to fine; use the finest value the language distinguishes.

- `:refer-number` -> `singular`, `non-singular`
- `non-singular` -> `paucal`, `plural`
- `paucal` -> `dual`, `non-dual-paucal`
- `plural` -> `non-dual-paucal`, `non-trial-paucal`, `greater-plural`
- `non-dual-paucal` -> `trial`, `non-trial-paucal`

(Read off the picture https://umr4nlp.github.io/web/UMRSchemaPages/images/numberLattice.svg)

### `:refer-person` · `non-1st`

**Role, Inverse, Reification**: `:refer-person`; (no inverse); (no reification)

**Values**: `non-1st`

**Definitions**: 2nd and 3rd are clustered together

### `:refer-person` · `non-3rd`

**Role, Inverse, Reification**: `:refer-person`; (no inverse); (no reification)

**Values**: `non-3rd`

**Definitions**: 1st and 2nd are clustered together

### `:refer-person` · `1st`

**Role, Inverse, Reification**: `:refer-person`; (no inverse); (no reification)

**Values**: `1st`

**Definitions**: 1st person.
- Example: **I, me, my, we, us, etc.**

### `:refer-person` · `2nd`

**Role, Inverse, Reification**: `:refer-person`; (no inverse); (no reification)

**Values**: `2nd`

**Definitions**: 2nd person.
- Example: **you, y'all, you guys, etc.**

### `:refer-person` · `3rd`

**Role, Inverse, Reification**: `:refer-person`; (no inverse); (no reification)

**Values**: `3rd`

**Definitions**: Third person.
- Example: **he, she, it, they, one, etc.**

### `:refer-person` · `1st-inclusive`

**Role, Inverse, Reification**: `:refer-person`; (no inverse); (no reification)

**Values**: `1st-inclusive`

**Definitions**: Includes you as well as me or us.

### `:refer-person` · `1st-exclusive`

**Role, Inverse, Reification**: `:refer-person`; (no inverse); (no reification)

**Values**: `1st-exclusive`

**Definitions**: Includes me or us without you.

### `:refer-number` · singular.

**Role, Inverse, Reification**: `:refer-number`; (no inverse); (no reification); `singular`

**Values**: singular.

### `:refer-number` · `nonsingular`

**Role, Inverse, Reification**: `:refer-number`; (no inverse); (no reification); `singular`

**Values**: `nonsingular`

**Definitions**: Everything but singular, may refer to a group, class or type.

### `:refer-number` · `paucal`

**Role, Inverse, Reification**: `:refer-number`; (no inverse); (no reification); `singular`

**Values**: `paucal`

**Definitions**: A small imprecise number (maybe 3-10).

### `:refer-number` · `plural`

**Role, Inverse, Reification**: `:refer-number`; (no inverse); (no reification); `singular`

**Values**: `plural`

**Definitions**: More than one.

### `:refer-number` · `dual`

**Role, Inverse, Reification**: `:refer-number`; (no inverse); (no reification); `singular`

**Values**: `dual`

**Definitions**: Exactly 2.

### `:refer-number` · `non-dual-paucal`

**Role, Inverse, Reification**: `:refer-number`; (no inverse); (no reification); `singular`

**Values**: `non-dual-paucal`

**Definitions**: A small imprecise number other than 2. (English annotation has not typically used the paucal tag, but 'a few' is a paucal concept.)
- Example: There were only **a few** radishes.

### `:refer-number` · `greater-plural`

**Role, Inverse, Reification**: `:refer-number`; (no inverse); (no reification); `singular`

**Values**: `greater-plural`

**Definitions**: Category captures a larger number than the regular plural class.

### `:refer-number` · `trial`

**Role, Inverse, Reification**: `:refer-number`; (no inverse); (no reification); `singular`

**Values**: `trial`

**Definitions**: Exactly 3.

### `:refer-number` · `non-trial-paucal`

**Role, Inverse, Reification**: `:refer-number`; (no inverse); (no reification); `singular`

**Values**: `non-trial-paucal`

**Definitions**: A small imprecise number greater than 3.

### `:refer-definiteness`

**Role, Inverse, Reification**: `:refer-definiteness`; (no inverse); (no reification)

**Values**: `class`

**Definitions**: Use for generic pronouns. Other uses not explored yet.
- Example: **One** does not simply walk into Mordor.
  ```
  (w / walk-01
      :polarity -
      :ARG0 (p / person
          :refer-person 3rd
          :refer-definiteness class)
      :goal (p2 / place
          :name (n / name :op1 "Mordor"))
      :manner (s / simple)
      :aspect state
      :modal-strength full-negative)
  ```

- Example: **You** shouldn't judge a book by its cover.
  ```
  (j / judge-01
      :mode imperative
      :ARG0 (p / person
          :refer-person 2nd
          :refer-definiteness class)
      :ARG1 (b / book)
      :ARG3 (c / cover
          :part-of b)
      :aspect state
      :modal-strength partial-negative)
  ```

# Abstract -91 Rolesets

Source: https://umr4nlp.github.io/web/UMRSchemaPages/Abstract-91-Rolesets.html

These rolesets cover implicit relations not necessarily tied to a specific lexical item. (Current as of June 2025.)

### `byline-91`

**Roleset**: `byline-91` **:ARG1** news organization **:ARG2** author **:ARG3** photographer, illustrator **:ARG4** translator **:ARG5** means

**Definition**: Bylines in newspaper articles that name the writer, etc.
- Example: **Xinhua New Agency, Shanghai, February 10, by wire (reporters Jinhu Xie and Chijian Zhang) **
  ```
  (b / byline-91
      :ARG0 (n5 / news-media
          :name (n / name :op1 "Xinhua" :op2 "New" :op3 "Agency"))
      :ARG1 (a / and
          :op1 (p / person
              :name (n2 / name :op1 "Jinhu" :op2 "Xie"))
          :op2 (p2 / person
              :name (n3 / name :op1 "Chijian" :op2 "Zhang"))
          :ARG0-of (r / report-01))
      :ARG5 (w / wire)
      :time (d / date-entity
          :month 2
          :date 10)
      :place (h / human-settlement
          :name (n4 / name :op1 "Shanghai")))
  ```

### `confirm-91`

**Roleset**: `confirm-91` **:ARG0** entity confirming **:ARG1** proposition confirmed (or not) **:ARG2** conversation partner

**Definition**: (Under development. Could be used for confirmation responses in dialogue.)
- Example: 
  ```
  
  ```

### `correlate-91`

**Roleset**: `correlate-91` **:ARG1** X; first item changing in relation to another **:ARG2** Y; second item ARG1 is changing in relation to

**Definition**: For *the X-er the Y-er* constructions.
- Example: **The lower** the price, **the more** you sell.
  ```
  (c / correlate-91
      :ARG1 (h / have-degree-91
          :ARG1 (p / price)
          :ARG2 (l / low-04)
          :ARG3 (m / more)
          :aspect state
          :modal-strength partial-affirmative)
      :ARG2 (h2 / have-quant-91
          :ARG1 (t / thing
              :ARG1-of (s / sell-01
                  :ARG0 (y / you)))
          :ARG3 (m2 / more)
          :aspect state
          :modal-strength full-affirmative))
  ```

### `course-91`

**Roleset**: `course-91` **:ARG1** topic **:ARG2** number **:ARG3** section **:ARG4** institution **:ARG5** instructor

**Definition**: For school course enrollment information.
- Example: He enrolled in **Economy 101 at Harvard**.
  ```
  (e / enroll-01
      :ARG1 (p / person
          :refer-person 3rd
          :refer-number singular)
      :ARG2 (c / course-91
          :ARG1 (e2 / economy)
          :ARG2 101
          :ARG4 (a / academic-organization
              :name (n / name :op1 "Harvard")))
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `distribution-range-91`

**Roleset**: `distribution-range-91` **:ARG1** center, mean **:ARG2** lower bound **:ARG3** upper bound **:ARG4** radius, distance from center to bounds **:ARG5** confidence that value is in range, typically a percentage, e.g. 95% **:ARG6** deviation covered by range, e.g. standard-deviation, standard-error-of-the-mean **:ARG7** type of distribution, e.g. normal-distribution

**Definition**: For statistical distributions:
- Example: **142.0 ±15.7nM**
  ```
  (d / distribution-range-91
      :ARG1 (c / concentration-quantity :quant 142.0
          :unit (n / nanomolar))
      :ARG4 (c2 / concentration-quantity :quant 15.7
          :unit (n2 / nanomolar)))
  ```

- Example: **a range of 16.4%-19% (17.7% being the average)**
  ```
  (d / distribution-range-91
      :ARG1 (p / percentage-entity :value 17.7)
      :ARG2 (p2 / percentage-entity :value 16.4)
      :ARG3 (p3 / percentage-entity :value 19))
  ```

- Example: **With 95% confidence, 42-45% of voters** will vote for John Smith.
  ```
  (i2 / include-91
      :ARG1 (p / person
          :ARG0-of (v / vote-01
              :ARG1 (p2 / person
                  :name (n / name :op1 "John" :op2 "Smith"))
              :aspect performance
              :modal-strength full-affirmative))
      :ARG2 (p3 / person
          :refer-number plural
          :ARG0-of (v2 / vote-01))
      :ARG3 (d / distribution-range-91
          :ARG2 (p4 / percentage-entity :value 42)
          :ARG3 (p5 / percentage-entity :value 45)
          :ARG5 (p6 / percentage-entity :value 95)))
  ```

- Example: The gestational age was determined to be **28.5 weeks ±10 days (2 standard deviations)**.
  ```
  (d / determine-01
      :ARG1 (h / have-age-91
          :ARG1 (p / person
              :ARG1-of (g / gestate-01))
          :ARG2 (d2 / distribution-range-91
              :ARG1 (t / temporal-quantity :quant 28.5
                  :unit (w / week))
              :ARG4 (t2 / temporal-quantity :quant 10
                  :unit (d3 / day))
              :ARG6 (p2 / product-of :op1 2
                  :op2 (s / standard-deviation))))
      :aspect performance
      :modal-strength full-affirmative)
  ```

- Example: **65 ±3% (mean ±SEM)**
  ```
  (d / distribution-range-91
      :ARG1 (p / percentage-entity :value 65)
      :ARG4 (p2 / percentage-entity :value 3)
      :ARG6 (s / standard-error-of-the-mean))
  ```

### `emit-sound-91`

**Roleset**: `emit-sound-91` **:ARG1** entity emitting sound **:ARG2** the sound (may use (s / string-entity))

**Definition**: For transcription of noises that occur outside of quotative predicates.
- Example: What do you call those little... um... paddleball? You know, with the ball on a string? **Chong chong chong chong**.
  ```
  (e / emit-sound-91
      :ARG1 (t / thing)
      :ARG2 (s / string-entity :value "chong-chong-chong-chong"))
  ```

### `gesture-91`

**Roleset**: `gesture-91` **:ARG0** gesturer **:ARG1** the gesture **:ARG2** audience

**Definition**: A preliminary roleset for incorporating gestures into multimodal UMR graphs.
- Example: And he goes... **{counting gesture}**
  ```
  (g / go-23
      :ARG0 (p / person
          :refer-person 3rd
          :refer-number singular)
      :ARG1 (g / gesture-91
          :ARG0 p
          :ARG1 (c / count-01))
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `hyperlink-91`

**Roleset**: `hyperlink-91` **:ARG1** text being hyperlinked **:ARG3** url-entity

**Definition**: For hyperlinks.
- Example: ``
  ```
  (c / cultural-artifact
      :name (n / name :op1 "Declaration" :op2 "of" :op3 "Independence")
      :ARG1-of (h / hyperlink-91
          :ARG3 (u / url-entity :value "https://www.monticello.org/sites/default/files/uploaded-content-images/Declaration_Engrav_Pg1of1_doctored_0.jpg")))
  ```

### `in-text-reference-91`

**Roleset**: `in-text-reference-91` **:ARG1** text accompanied by a citation or reference **:ARG2** source publication (publication-91), table, or figure, etc. **:ARG3** the reference label itself (e.g., 'Smith, 2009" or "Fig 2")

**Definition**: For in-text citations and references to figures, illustrations, tables, examples, etc.
- Example: French military defeats have been studied extensively **(1-7)**.
  ```
  (s / study-01
      :ARG1 (d / defeat-01
          :refer-number plural
          :ARG1 (m / military
              :mod (c / country
                  :name (n / name :op1 "France"))))
      :extent (e / extensive)
      :aspect state
      :modal-strength full-affirmative
      :ARG1-of (i / in-text-reference-91
          :ARG3 (r / range-91
              :ARG1 (t / thing
                  :list-item 1)
              :ARG2 (t2 / thing
                  :list-item 7))))
  ```

### `include-91`

**Roleset**: `include-91` **:ARG1** subset **:ARG2** superset **:ARG3** relative size of subset compared to superset

**Definition**: For relative size of subset compared to superset.
- Example: **10% of smokers** die of lung cancer.
  ```
  (i / include-91
      :ARG1 (p / person
          :refer-number plural
          :ARG1-of (d / die-01
              :cause (d2 / disease :wiki "Lung_cancer"
                  :name (n / name :op1 "lung" :op2 "cancer"))
              :aspect performance
              :modal-strength full-affirmative)))
      :ARG2 (p2 / person
          :refer-number plural
          :ARG0-of (s2 / smoke-02))
      :ARG3 (p3 / percentage-entity :value 10))
  ```

- Example: **26 of the 44 countries in Europe** are members of NATO .
  ```
  (i / include-91
      :ARG1 (c / country :quant 26
          :ARG0-of (h / have-org-role-91
              :ARG1 (a / armed-organization :wiki "NATO"
                  :name (n2 / name :op1 "NATO"))
              :ARG2 (m2 / member)
              :aspect state
              :modal-strength full-affirmative))
      :ARG2 (c2 / country :quant 44
          :place (c3 / continent :wiki "Europe"
              :name (n / name :op1 "Europe"))))
  ```

### `infer-91`

**Roleset**: `infer-91` **:ARG0** inference-maker **:ARG1** belief **:ARG2** source of belief

**Definition**: For presentation of inferences.
- Example: **So, you want me to make it longer.**
  ```
  (i / infer-91
      :ARG1 (w / want-01
          :ARG0 (p / person
              :refer-person 2nd
              :refer-number singular)
          :ARG1 (m / make-02
              :ARG0 (p2 / person
                  :refer-person 1st
                  :refer-number singular)
              :ARG1 (h / have-degree-91
                  :ARG1 (t / thing
                      :refer-person 3rd
                      :refer-number singular)
                  :ARG2 (l / long-03)
                  :ARG3 (m2 / more)
                  :aspect state
                  :modal-strength full-affirmative)
              :aspect performance
              :modal-strength partial-affirmative
              :modal-predicate w)
          :aspect state
          :modal-strength partial-affirmative
          :modal-predicate i))
  ```

### `mean-91`

**Roleset**: `mean-91` **:ARG0** agent **:ARG1** element containing meaning **:ARG2** meaning **:ARG3** perceiver, beneficiary

**Definition**: For cases where an element signifies a meaning.
- Example: **purp = purple**
  ```
  (m / mean-91
      :ARG1 (s / string-entity :value "purp")
      :ARG2 (p / purple)
      :aspect state
      :modal-strength full-affirmative)
  ```

### `proverb-91`

**Roleset**: `proverb-91` **:ARG1** proverb **:ARG2** 2nd part of a two-part allegorical expression. Gives a focused interpretation of ARG1

**Definition**: For fixed/semi-fixed expressions that are allegorical or convey wisdom.
- Example: **The mountains are high and the emperor is far away.**
  ```
  (p / proverb-91
      :ARG1 (a / and
          :op1 (h / high-05
              :ARG1 (m / mountain
                  :refer-number plural)
              :aspect state
              :modal-strength full-affirmative)
          :op2 (a2 / away-01
              :ARG1 (p / person
                  :ARG1-of (h2 / have-org-role-91
                      :ARG3 (e / emperor)))
              :extent (f / far-01)
              :aspect state
              :modal-strength full-affirmative)))
  ```

- Example: **Life is like a box of chocolates; you never know what you're gonna get.**
  ```
  (p / proverb-91
      :ARG1 (r / resemble-91
          :ARG1 (l / live-01
              :aspect process
              :modal-strength full-affirmative)
          :ARG2 (c / chocolate
              :unit (b / box))
          :aspect state
          :modal-strength full-affirmative)
      :ARG2 (k / know-01
          :polarity -
          :ARG0 (p2 / person
              :refer-person 2nd
              :refer-definiteness class)
          :ARG1 (t / thing
              :ARG1-of (g / get-01
                  :ARG0 p2
                  :aspect performance
                  :modal-strength full-affirmative
                  :modal-predicate k))
          :mod (e / ever)
          :aspect state
          :modal-strength full-negative))
  ```

### `publication-91`

**Roleset**: `publication-91` **:ARG0** author(s) **:ARG1** title **:ARG2** abstract **:ARG3** full text **:ARG4** venue (journal, conference, etc.) **:ARG5** volume **:ARG6** issue **:ARG7** pages **:ARG8** id (e.g., PubMed) **:ARG9** editor(s) **:ARG10** publisher **:ARG11** url

**Definition**: For publication information, bibliographic references/entries
- Example: **Albert Einstein: Zur Elektrodynamik bewegter Körper (1905) Annalen der Physik, 322(10): 891-921 **
  ```
  (p / publication-91
      :ARG0 (p2 / person :wiki "Albert_Einstein"
          :name (n / name :op1 "Albert" :op2 "Einstein"))
      :ARG1 (p3 / publication :wiki "Annus_Mirabilis_papers#Special_relativity"
          :name (n2 / name :op1 "Zur" :op2 "Elektrodynamik" :op3 "bewegter" :op4 "Körper"))
      :ARG4 (j / journal :wiki "Annalen_der_Physik"
          :name (n3 / name :op1 "Annalen" :op2 "der" :op3 "Physik"))
      :ARG5 322
      :ARG6 10
      :ARG7 (v / value-interval
          :op1 891
          :op2 921)
      :time (d / date-entity
          :year 1905)
      :medium (l / language :wiki "German_language"
          :name (n4 / name :op1 "German")))
  ```

### `range-91`

**Roleset**: `range-91` **:ARG1** start of the range **:ARG2** end of the range

**Definition**: not a reification of :range-- this is for instances not involved in ordinals
- Example: French military defeats have been studied extensively **(1-7)**.
  ```
  (s / study-01
      :ARG1 (d / defeat-01
          :refer-number plural
          :ARG1 (m / military
              :mod (c / country
                  :name (n / name :op1 "France"))))
      :extent (e / extensive)
      :aspect state
      :modal-strength full-affirmative
      :ARG1-of (i / in-text-reference-91
          :ARG3 (r / range-91
              :ARG1 (t / thing
                  :list-item 1)
              :ARG2 (t2 / thing
                  :list-item 7))))
  ```

- Example: Ahasuerus ascended the throne in Shush and ruled over 127 provinces **from India to Cush**.

### `rate-entity-91`

**Roleset**: `rate-entity-91` **:ARG1** quantity (with an implied default of 1) **:ARG2** per quantity **:ARG3** regular interval between events **:ARG4** entity on which recurring event happens

**Definition**: For complex frequencies.
- Example: **twice a year**
  ```
  (e / event
      :frequency (r / rate-entity-91
          :ARG1 2
          :ARG2 (y / year :quant 1)))
  ```

- Example: **$3 per gallon **
  ```
  (r / rate-entity-91
      :ARG1 (m / monetary-quantity
          :quant 3
          :unit (d / dollar))
      :ARG2 (v / volume-quantity
          :quant 1
          :unit (g / gallon)))
  ```

- Example: **every other week **
  ```
  (e / event
      :frequency (r / rate-entity-91
          :ARG3 (t / temporal-quantity
              :quant 2
              :unit (w / week))))
  ```

- Example: **every other Wednesday **
  ```
  (e / event
      :frequency (r / rate-entity-91
          :ARG3 (t / temporal-quantity
              :quant 2
              :unit (w / week))
          :ARG4 (d / date-entity
              :weekday (w2 / wednesday))))
  ```

- Example: **$2 a person every 5 miles whenever it snows **
  ```
  (e / event
      :frequency (r / rate-entity-91
          :ARG1 (m / monetary-quantity
              :quant 2
              :unit (d / dollar))
          :ARG2 (p / person
              :quant 1)
          :ARG3 (d2 / distance-quantity
              :quant 5
              :unit (m2 / mile))
          :ARG4 (s / snow-01
              :aspect activity
              :modal-strength full-affirmative)))
  ```

### `request-confirmation-91`

**Roleset**: `request-confirmation-91` **:ARG0** entity requesting confirmation **:ARG1** thing to be confirmed **:ARG2** entity requestion is being made to

**Definition**: For tag questions, or rephrasing received instructions in order to request confirmation of understanding.
- Example: He's hungry, **isn't he?**
  ```
  (h / hunger-01
      :ARG0 (p / person
          :refer-person 3rd
          :refer-number singular)
      :ARG1-of (r / request-confirmation-91)
      :aspect state
      :modal-strength partial-affirmative)
  ```

- Example: Come here, **will you?**
  ```
  (c / come-01
      :mode imperative
      :ARG1 (p / person
          :refer-person 2nd
          :refer-number singular)
      :ARG4 (h / here)
      :ARG1-of (r / request-confirmation-91)
      :aspect performance
      :modal-strength partial-affirmative)
  ```

- Example: You must be Jack, **right**?
  ```
  (i / infer-01
      :ARG1 (i2 / identity-91
          :ARG1 (p2 / person
              :refer-person 2nd
              :refer-number singular)
          :ARG2 (p / person
              :name (n / name :op1 "Jack"))
          :ARG1-of (r / request-confirmation-91)
          :aspect state
          :modal-strength partial-affirmative
          :modal-predicate i))
  ```

- Example: A green one**?**
  ```
  (h / have-color-91
      :ARG1 (t / thing
          :refer-person 3rd
          :refer-number singular)
      :ARG2 (g / green)
      :ARG1-of (r / request-confirmation-91))
  ```

### `request-response-91`

**Roleset**: `request-response-91` **:ARG0** entity requesting confirmation **:ARG1** thing to be confirmed **:ARG2** entity requestion is being made to

**Definition**: For requests for response (e.g. "hello? ...Julia?").
- Example: **well?**
  ```
  (r / request-response-91)
  ```

### `resemble-91`

**Roleset**: `resemble-91` **:ARG1** the copy **:ARG2** the original

**Definition**: For simile.
- Example: Life is like a box of chocolates.
  ```
  (r / resemble-91
      :ARG1 (l / live-01
          :aspect process
          :modal-strength full-affirmative)
      :ARG2 (c / chocolate
          :unit (b / box))
      :aspect state
      :modal-strength full-affirmative)
  ```

### `say-91`

**Roleset**: `say-91` **:ARG0** speaker, communication attributed to **:ARG1** quote, communicated thing (add :quote relation to this argument) **:ARG2** audience

**Definition**: For vocatives and unattributed speech in dialogues.
- Example: "Good morning, **Bert**."
  ```
  (s / say-91
      :ARG1 (g / good-02
          :theme (m / morning)
          :vocative (p / person
              :name (n / name :op1 "Bert"))
          :aspect state
          :modal-strength full-affirmative
          :quote s)
      :ARG2 p)
  ```

### `score-on-scale-91`

**Roleset**: `score-on-scale-91` **:ARG1** score **:ARG2** worst score on scale **:ARG3** best score on scale

**Definition**: For score ranges.
- Example: Jacques scored a **18/20** in math.
  ```
  (s / score-01
      :ARG1 (p / person
          :name (n / name :op1 "Jacques"))
      :ARG2 (s2 / score-on-scale-91
          :ARG1 18
          :ARG3 20)
      :ARG3 (m / mathematics)
      :aspect performance
      :modal-strength full-affirmative)
  ```

- Example: **On a scale of 1 to 10**, how much pain do you feel?
  ```
  (f / feel-01
      :mode interrogative
      :ARG0 (p2 / person
          :refer-person 2nd
          :refer-number singular)
      :ARG1 (p / pain
          :quant (s / score-on-scale-91
              :ARG1 (u / umr-unknown)
              :ARG2 1
              :ARG3 10))
      :aspect state
      :modal-strength full-affirmative)
  ```

- Example: John received **a B on the Amrican five-letter grade scale, A-F.**
  ```
  (r / receive-01
      :ARG0 (p / person
          :name (n / name :op1 "John"))
      :ARG1 (s / score-on-scale-91
          :ARG1 "B"
          :ARG2 "F"
          :ARG3 "A"
          :scale (s2 / scale
              :mod (c / country
                  :name (n2 / name :op1 "America"))
              :mod (l / letter
                  :quant 5)))
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `statistical-test-91`

**Roleset**: `statistical-test-91` **:ARG1** finding **:ARG2** p-value (probability of null-hypothesis) **:ARG3** r-squared (coefficient of determination) **:ARG4** significance test (e.g., t-test, Chi-square test, Fisher's exact test) **:ARG5** alternative hypothesis (vs...)

**Definition**: For p-values.
- Example: Protein expression increased 10-fold **(p=0.05)**.
  ```
  (i / increase-01
      :ARG1 (e / express-03
            :ARG2 (p / protein)
            :aspect process
            :modal-strength full-affirmative)
      :ARG2 (t / times :quant 10)
      :ARG1-of (s / statistical-test-91
            :ARG2 (l / less-than :op1 0.05))
      :aspect performance
      :modal-strength full-affirmative)
  ```

- Example: Raf-1 also correlated with nuclear activated MAPK **(p=0.0022, r2=0.1525)**.
  ```
  (c / correlate-01
      :ARG1 (e / enzyme :wiki "C-Raf"
          :name (n / name :op1 "Raf-1"))
      :ARG2 (e2 / enzyme :wiki "Mitogen-activated_protein_kinase"
          :name (n2 / name :op1 "MAPK")
          :place (n3 / nucleus)
          :ARG1-of (a / activate-01))
      :ARG1-of (s / statistical-test-91
          :ARG2 0.0022
          :ARG3 0.1525)
      :mod (a2 / also)
      :aspect state
      :modal-strength full-affirmative)
  ```

### `street-address-91`

**Roleset**: `street-address-91` **:ARG1** street number **:ARG2** street **:ARG3** unit (apartment, suite, etc.) **:ARG4** city **:ARG5** state, province, district **:ARG6** zip code **:ARG7** country

**Definition**: For street address information.
- Example: **1600 Pennsylvania Ave, Washington DC, 20006**
  ```
  (s / street-address-91
      :ARG1 1600
      :ARG2 (r / road :wiki "Pennsylvania_Avenue"
          :name (n / name :op1 "Pennsylvania" :op2 "Ave"))
      :ARG4 (h / human-settlement :wiki "Washington,_D.C."
          :name (n2 / name :op1 "Washington"))
      :ARG6 20006)
  ```

### `weather-91`

**Roleset**: `weather-91` **:ARG1** location **:ARG2** environmental condition

**Definition**: For environmental conditions.
- Example: It's **graupeling** outside.
  ```
  (w / weather-91
      :ARG1 (o / outside)
      :ARG2 (g / graupel-00)
      :aspect activity
      :modal-strength full-affirmative)
  ```

## Abstract Spatial -91 Rolesets

These rolesets originated with Spatial AMR and appear in the UMR 2.0 release. They are being adopted but continue to be developed for UMR purposes.

### `cartesian-framework-91`

**Roleset**: `cartesian-framework-91` **:ARG1** entity whose centerpoint defines the origin **:ARG2** x-axis **:ARG3** y-axis **:ARG4** z-axis **:ARG5** origin coordinates (or marker) **:ARG6** anchoring entity **:ARG7** (a / armature) (see below)

**Definition**: Used to define Cartesian frameworks, which can be defined for spaces and entities in a spatial environment. These frameworks are leveraged as spatial frames of reference, particularly when speakers use directed spatial terms (like 'up').; This roleset can be used for either 2D or 3D frameworks-- if 2D, simply leave out the z-axis.
- Example: (an **absolute framework** for the Minecraft environment)
  ```
  (b / build-space
      :ARG1-of (c / cartesian-framework-91
          :ARG2 (x / x-axis)
          :ARG3 (y / y-axis)
          :ARG4 (z / z-axis)
          :ARG7 (a / armature
              :axis-layout right-handed
              :frame-of-reference-type absolute)))
  ```

- Example: (a **relative framework** for some object a viewer is interacting with. This framework is a mirror image of the viewer's)
  ```
  (o / object
      :ARG1-of (c / cartesian-framework-91
          :ARG2 (x / x-axis)
          :ARG3 (y / y-axis)
          :ARG4 (z / z-axis)
          :ARG6 (p / person
              :name (n / name :op1 "Builder"))
          :ARG7 (a / armature
              :axis-layout left-handed
              :frame-of-reference-type relative
              :translation reflected)))
  ```

### `(a / armature`

**Roleset**: ` (a / armature` **:axis-layout:frame-of-reference-type:translation**)

**Definition**: Mandatory value for :ARG7 of cartesian-framework-91.; :axis-layout tells the orientation of the axes in the framework relative to one another based on their polarities. In a 3d left-handed framework, if one axis's positive end is pointing upward and another is pointing towards the right (from your perspective as the viewer), the third axis's positive end will be pointing towards you. In a right-handed framework, the third axis's positive end will point away from you.; (Values:)left-handed, right-handed; :frame-of-reference-type provides an opportunity to add a frame of reference type label, using whatever labels from the literature the user wishes. The obvious three to start with are absolute, intrinsic, and relative.; (Possible values:)absolute, intrinsic, relative, etc.; :translation tells how the present framework relates to the framework of an anchoring entity (useful for *relative* framework-types). If the framework is reflected, it is a mirror image (so if the anchor framework was left-handed, this one will be right-handed). If rotated, the framework is isomorphic to the anchor framework but rotated 180° so it is facing the anchor. If translated, the framework is purely isomorphic with no further restrictions.; (Values:)rotated, reflected, translated

### `(s / spatial-sequence`

**Roleset**: ` (s / spatial-sequence` **:axis** relations defining the trajectory of the sequence **:op1** first entity in sequence **:op2** second entity in sequence **:op3** third entity in sequence (etc.))

**Definition**: This concept with subroles allows annotation of lists of items whose order is meant to convey a spatial sequence, often understood to proceed in a certain direction.
- Example: Now put **red, red, green, blue going up**.
  ```
  (p / put-01
      :mode imperative
      :ARG0 (p / person
          :refer-person 2nd
          :refer-number singular)
      :ARG1 (s / spatial-sequence
          :axis (t / trajectory
              :ARG3-of (u / up-03
                  :ARG4 (c / cartesian-framework-91
                      :ARG1 (b / build-space))))
          :op1 (t2 / thing
              :color (r / red))
          :op2 (t3 / thing
              :color (r2 / red))
          :op3 (t4 / thing
              :color (g / green))
          :op4 (t5 / thing
              :color (b / blue))))
  ```

# Abstract Concepts

Source: https://umr4nlp.github.io/web/UMRSchemaPages/Abstract-Concepts.html

These are generic concepts that can be used as leaf nodes in a graph, serving various purposes. (Current as of June 2025.)

## Basic concepts for pronouns and implicit arguments.

### `(p / person)`

**Concept**: ` (p / person)`

**Subroles**: `:refer-person`; `:refer-number`; `:refer-definiteness`

**Definition**: Top-level Named Entity types can be used as head concepts for pronouns or other places where you need a simple implicit concept. The most common ones are listed here.
- Example: **The teacher** ate an apple.
  ```
  (e / eat-01
      :ARG0 (p / person
          :ARG0-of (t / teach-01))
      :ARG1 (a / apple)
      :aspect performance
      :modal-strength full-affirmative)
  ```

- Example: **It** tasted mealy.
  ```
  (t / tast-02
      :ARG1 (t / thing
          :refer-person 3rd
          :refer-number singular)
      :ARG2 (m / mealy)
      :aspect state
      :modal-strength full-affirmative)
  ```

- Example: My dog came up to me. **He** said "rwawr".
  ```
  (s / say-91
      :ARG0 (a / animal
          :refer-person 3rd
          :refer-number singular)
      :ARG1 (s / string-entity :value "rwawr"
          :quote s)
      :ARG2 (p / person)  *implicit argument, links to 'me'
      :aspect performance
      :modal-strength full-affirmative)
  ```

- Example: **It** has no bearing on our work force today .
  ```
  (s30s / say-91
      :ARG0 (s30p / person)
      :ARG1 (s30b / bear-06
          :polarity -
          :ARG1 (s30e / event
              :refer-person 3rd
              :refer-number singular)
          :ARG2 (s30f / force
              :ARG0-of (s30w / work-01)
              :possessor (s30p2 / person
                  :refer-person 1st
                  :refer-number plural))
          :temporal (s30t / today)
          :aspect state
          :quote s30s))
  ```

### `(t / thing)`

**Concept**: ` (t / thing)`

**Subroles**: `:refer-person`; `:refer-number`; `:refer-definiteness`

**Definition**: as for `(p / person)` above

### `(a / animal)`

**Concept**: ` (a / animal)`

**Subroles**: `:refer-person`; `:refer-number`; `:refer-definiteness`

**Definition**: as for `(p / person)` above

### `(e / event)`

**Concept**: ` (e / event)`

**Subroles**: `:refer-person`; `:refer-number`; `:refer-definiteness`

**Definition**: as for `(p / person)` above

### `(p / place)`

**Concept**: ` (p / place)`

**Subroles**: `:refer-number`

**Definition**: Other common implicit concepts can come from the names of roles. Some common ones are listed.
- Example: Well it's another Sunday and I'm here **at work** again!
  ```
  (s1a / and
      :op1 (s1h3 / have-temporal-91
          :ARG1 (s1n / now)
          :ARG2 (s1d / date-entity
              :weekday (s1s / sunday)
              :mod (s1a2 / another))
          :aspect state
          :modal-strength full-affirmative)
      :op2 (s1h2 / have-place-91
          :ARG1 (s1p / person
              :refer-person 1st
              :refer-number singular)
          :ARG2 (s1h / here
              :place (s1p2 / place
                  :place-of (s1w2 / work-01
                      :ARG0 s1p)))
          :mod (s1a3 / again)
          :aspect state
          :modal-strength full-affirmative))
  ```

- Example: **Average maturity** of the funds' investments lengthened by a day to 41 days, **the longest** since early August, according to Donoghue's.
  ```
  (s4s2 / say-91
      :ARG0 (s4c / company :wiki -
          :name (s4n / name :op1 "Donoghue's"))
      :ARG1 (s4l / lengthen-01
          :ARG1 (s4t4 / temporal
              :duration-of (s4m / mature-01
                  :ARG1 (s4t3 / thing
                      :refer-number plural
                      :ARG2-of (s4i / invest-01
                          :ARG0 (s4f / fund)))
                  :ARG1-of (s4a2 / average-01)
                  :aspect process))
          :ARG2 (s4t / temporal-quantity :quant 1
              :unit (s4d / day))
          :ARG4 (s4t2 / temporal-quantity :quant 41
              :unit (s4d2 / day)
              :ARG1-of (s4h / have-degree-91
                  :ARG2 (s4l2 / long-03
                      :ARG1 s4t2)
                  :ARG3 (s4m2 / most)
                  :ARG5 (s4t5 / temporal
                      :temporal (s4s / since
                          :op1 (s4e2 / early-01
                              :ARG2 (s4d4 / date-entity :month 8))))))
          :aspect performance)
      :aspect state)
  ```

- Example: The total of 18 deaths from malignant mesothelioma, lung cancer and asbestosis was far higher **than expected**, the researchers said.
  ```
  (s15s / say-01
      :ARG0 (s15p / person
          :ARG0-of (s15r / research-01))
      :ARG1 (s15h2 / have-degree-91
          :ARG1 (s15q / quantity :quant 18
              :ARG2-of (s15h3 / have-quant-91
                  :ARG1 (s15s2 / sum-of
                      :op1 (s15d / die-01
                          :cause (s15d4 / disease :wiki "Mesothelioma"
                              :name (s15n / name :op1 "malignant" :op2 "mesothelioma"))
                          :aspect performance)
                      :op2 (s15d5 / die-01
                          :cause (s15d2 / disease :wiki "Lung_cancer"
                              :name (s15n2 / name :op1 "lung" :op2 "cancer"))
                          :aspect performance)
                      :op3 (s15d6 / die-01
                          :cause (s15d3 / disease :wiki "Asbestosis"
                              :name (s15n3 / name :op1 "asbestosis"))
                          :aspect performance))))
          :ARG2 (s15h / high-02)
          :ARG3 (s15m / more
              :degree intensifier)
          :ARG4 (s15q2 / quantity
              :ARG1-of (s15e / expect-01
                  :ARG0 s15p
                  :aspect state))
          :aspect state
          :quote s15s)
      :aspect performance)
  ```

### `(t / temporal)`

**Concept**: ` (t / temporal)`

**Subroles**: `:refer-number`

**Definition**: as for `(p / place)` above

### `(q / quantity)`

**Concept**: ` (q / quantity)`

**Subroles**: `:refer-number`

**Definition**: as for `(p / place)` above

## UMR-labeled concepts for questions, options, and meta-labeling

### `(u / umr-unknown)`

**Concept**: ` (u / umr-unknown)`

**Definition**: Concept takes the place of the unknown argument in WH questions.
- Example: **Who** put the cookie in the cookie jar?
  ```
  (p / put-01
      :mode interrogative
      :ARG0 (u / umr-unknown)
      :ARG1 (c / cookie)
      :ARG2 (j / jar
          :purpose (c2 / cookie
              :refer-number plural))
      :aspect performance
      :modal-strength neutral-affirmative)
  ```

### `(t / truth-value)`

**Concept**: ` (t / truth-value)`

**Subroles**: `:polarity-of`

**Definition**: Used for 'whether' or 'if' phrases when they are used to indicate that the truth value of a proposition is not known.
- Example: The man doesn't know **whether** it's raining.
  ```
  (k / know-01
      :ARG0 (m / man)
      :ARG1 (t / truth-value
          :polarity-of (r / rain-01
              :aspect activity
              :modal-strength undefined))
      :aspect state
      :modal-strength neutral-negative)
  ```

### `(u / umr-choice)`

**Concept**: ` (u / umr-choice)`

**Subroles**: `:op1` ... `:opX`

**Definition**: Used for questions in which a choice is being offered. (Very similar to exclusive-disjunction, but use this for questions.)
- Example: **Would you like coffee or tea?**
  ```
  (l / like-02
      :mode interrogative
      :ARG0 (p / person
          :refer-person 2nd
          :refer-number singular)
      :ARG1 (u / umr-choice
          :op1 (c / coffee)
          :op2 (t / tea))
      :aspect state
      :modal-strength neutral-affirmative)
  ```

### `(u / umr-empty)`

**Concept**: ` (u / umr-empty)`

**Subroles**: ``

**Definition**: Used if there is no text in a sentence presented for annotation.

### `(u / umr-unintelligible)`

**Concept**: ` (u / umr-unintelligible)`

**Subroles**: ``

**Definition**: Used if there is no understandable text in a sentence, preventing annotation.
- Example: **&&sssffsd
  ```
  (u / umr-unintelligible)
  ```

## Entity types and other special concepts

### `(d / date-entity)` · `:calendar`

**Concept**: ` (d / date-entity)`

**Subroles**: `:calendar`

**Definition**: - Example: **The academic year**
  ```
  (d / date-entity
      :calendar (y / year
          :mod (a / academia)))
  ```

### ` · `:century`

**Concept**: ` (d / date-entity)`

**Subroles**: `:century`

**Definition**: - Example: **The 18th century**
  ```
  (d / date-entity
      :century 18)
  ```

### ` · `:day`

**Concept**: ` (d / date-entity)`

**Subroles**: `:day`

**Definition**: - Example: June **24th**
  ```
  (d / date-entity
      :day 24
      :month 6)
  ```

### ` · `:dayperiod`

**Concept**: ` (d / date-entity)`

**Subroles**: `:dayperiod`

**Definition**: - Example: **The morning**
  ```
  (d / date-entity
      :dayperiod (m / morning))
  ```

### ` · `:decade`

**Concept**: ` (d / date-entity)`

**Subroles**: `:decade`

**Definition**: - Example: **The 1950s**
  ```
  (d / date-entity
      :decade 1950)
  ```

### ` · `:era`

**Concept**: ` (d / date-entity)`

**Subroles**: `:era`

**Definition**: - Example: 24th year of **Heisei era**
  ```
  (d / date-entity
     :era (h / heisei)
     :year 24)
  ```

### ` · `:month`

**Concept**: ` (d / date-entity)`

**Subroles**: `:month`

**Definition**: - Example: **June** 24th
  ```
  (d / date-entity
      :day 24
      :month 6)
  ```

### ` · `:quarter`

**Concept**: ` (d / date-entity)`

**Subroles**: `:quarter`

**Definition**: - Example: **4th quarter**, 2011
  ```
  (d / date-entity
      :year 2011
      :quarter 4)
  ```

### ` · `:season`

**Concept**: ` (d / date-entity)`

**Subroles**: `:season`

**Definition**: - Example: **Winter** 2011-2012
  ```
  (d / date-entity
     :year 2011
     :year2 2012
     :season (w / winter))
  ```

### ` · `:time`

**Concept**: ` (d / date-entity)`

**Subroles**: `:time`

**Definition**: - Example: 4:30 pm
  ```
  (d / date-entity
     :time "16:30")
  ```

### ` · `:timezone`

**Concept**: ` (d / date-entity)`

**Subroles**: `:timezone`

**Definition**: - Example: 4:30 pm **MDT**
  ```
  (d / date-entity
     :time "16:30"
     :timezone (m / MDT))
  ```

### ` · `:weekday`

**Concept**: ` (d / date-entity)`

**Subroles**: `:weekday`

**Definition**: - Example: Thursday
  ```
  (d / date-entity
      :weekday (t / thursday))
  ```

### ` · `:year`

**Concept**: ` (d / date-entity)`

**Subroles**: `:year`

**Definition**: - Example: 4th quarter, **2011**
  ```
  (d / date-entity
      :year 2011
      :quarter 4)
  ```

### ` · `:year2`

**Concept**: ` (d / date-entity)`

**Subroles**: `:year2`

**Definition**: - Example: Winter 2011-**2012**
  ```
  (d / date-entity
     :year 2011
     :year2 2012
     :season (w / winter))
  ```

### `string-entity`

**Concept**: `string-entity`

**Subroles**: `:value`

**Definition**: Use for strings that represent sounds or references to text or words themselves (rather than references to the meanings of the text or words).
- Example: Now take the orange blocks and build a **=**.
  ```
  (a / and
      :op1 (t / take-01
          :mode imperative
          :ARG0 (p / person
              :refer-person 2nd
              :refer-number singular)
          :ARG1 (b / block
              :refer-number plural
              :color (o / orange))
          :aspect performance
          :modal-strength partial-affirmative)
      :op2 (b2 / build-01
          :mode imperative
          :ARG0 p
          :ARG1 (t / thing
              :configuration (s / string-entity :value "="))
          :ARG2 b
          :aspect performance
          :modal-strength partial-affirmative))
  ```

### `ordinal-entity`

**Concept**: `ordinal-entity`

**Subroles**: `:value`; `:range`; `:range-start`; `:range-trajectory`

**Definition**: For ordinals.
- Example: the **last** man standing
  ```
  (m / man
      :actor-of (s / stand-01
          :ord (o / ordinal-entity :value "-1")
          :aspect state
          :modal-strength full-affirmative))
  ```

- Example: the **first** book **in the stack**
  ```
  (b / book
      :ord (o / ordinal-entity :value "1")
          :range (s / stack))
  ```

- Example: the **3rd** block **from the lefthand side**
  ```
  (b / block
      :ord (o / ordinal-entity :value "3")
          :range-start (s / side
              :ARG2-of (l / left-24)))
  ```

- Example: the **2nd** chair **toward the front**
  ```
  (c / chair
      :ord (o / ordinal-entity :value "2")
          :range-trajectory (f / front-03))
  ```

### `url-entity`

**Concept**: `url-entity`

**Subroles**: `:value`

**Definition**: For URLs.
- Example: **https://umr4nlp.github.io/web/**
  ```
  (u / url-entity :value "https://umr4nlp.github.io/web/")
  ```

### `percentage-entity`

**Concept**: `percentage-entity`

**Subroles**: `:value`

**Definition**: For percentages
- Example: **40%**
  ```
  (p / percentage-entity :value 40)
  ```

### `phone-number-entity`

**Concept**: `phone-number-entity`

**Subroles**: `:value`

**Definition**: For phone numbers.
- Example: **555-867-5309**
  ```
  (p / phone-number-entity :value "555-867-5309")
  ```

### `email-address-entity`

**Concept**: `email-address-entity`

**Subroles**: `:value`

**Definition**: For email addresses.
- Example: **John.Doe@gmail.com**
  ```
  (e / email-address-entity :value "John.Doe@gmail.com")
  ```

### `score-entity`

**Concept**: `score-entity`

**Subroles**: `:op1`... `:opX`

**Definition**: def
- Example: We lost **1-10**.
  ```
  (l / lose-03
      :ARG0 (p / person
          :refer-person 1st
          :refer-number plural)
      :extent (s / score-entity
          :op1 1
          :op2 10)
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `date-interval`

**Concept**: `date-interval`

**Subroles**: `:op1`; `:op2`

**Definition**: - Example: I will be away June **9-13**.
  ```
  (a / away-01
      :ARG1 (p / person
          :refer-person 1st
          :refer-number singular)
      :temporal (d / date-interval
          :op1 (d2 / date-entity
              :month 6
              :day 9)
          :op2 (d3 / date-entity
              :month 6
              :day 13))
      :aspect state
      :modal-strength full-affirmative)
  ```

### `value-interval`

**Concept**: `value-interval`

**Subroles**: `:op1`; `:op2`

**Definition**: Refers to all parts within an interval.
- Example: Please read pages **320-325**.
  ```
  (r / read-01
      :mode imperative
      :polite +
      :ARG0 (p / person
          :refer-person 2nd
          :refer-number plural)
      :ARG1 (p2 / page
          :refer-number plural
          :mod (v / value-interval
              :op1 320
              :op2 325))
      :aspect performance
      :modal-strength partial-affirmative)
  ```

### `between`

**Concept**: `between`

**Subroles**: `:op1`... `:opX`

**Definition**: For ranges, where some number in the interval holds, but not all numbers.
- Example: **between four and five thousand boys**
  ```
  (b / boy
      :quant (b2 / between
          :op1 4000
          :op2 5000))
  ```

### `slash`

**Concept**: `slash`

**Subroles**: `:op1`; `:op2`

**Definition**: For slashes that indicate alternation.
- Example: **terrorist/political** instability in oil-producing countries
  ```
  (s / slash
      :op1 (s2 / stable-02
          :polarity -
          :cause (t / terrorism-03)
          :aspect state
          :modal-strength full-affirmative)
      :op2 (s3 / stable-02
          :polarity -
          :cause (p / politics)
          :aspect state
          :modal-strength full-affirmative)
      :place (c9 / country
          :refer-number plural
          :ARG0-of (p5 / produce-01
              :ARG1 (o4 / oil)
              :aspect habitual
              :modal-strength full-affirmative)))
  ```

### `emoticon`

**Concept**: `emoticon`

**Subroles**: `:value`

**Definition**: For emoticons
- Example: very **:)**
  ```
  (h / have-degree-91
      :ARG3 (v / very)
          :mod (e / emoticon :value ":)"))
  ```

### `relative-position`

**Concept**: `relative-position`

**Subroles**: `:op1`; `:quant`; `:direction`

**Definition**: For spatial relations, if spatial relation rolesets don't exist.
- Example: The plane crash occurred **50 miles east of Moscow.**
  ```
  (c / crash-01
      :ARG1 (p / plane)
      :place (r / relative-position
          :op1 (h / human-settlement :wiki "Moscow"
              :name (n / name :op1 "Moscow"))
          :quant (d / distance-quantity
              :quant 50
              :unit (m / mile))
          :direction (e / east))
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `relative-orientation`

**Concept**: `relative-orientation`

**Subroles**: `:op1`; `:quant`; `:orientation`

**Definition**: - Example: so from there add two **90 degrees to what you just made**.
  ```
  (a / add-02
      :mode imperative
      :ARG0 (p / person
          :refer-person 2nd
          :refer-number singular)
      :ARG1 (t / thing
          :quant 2)
      :start (t2 / there)
      :manner (h / have-orientation-91
          :ARG1 t
          :ARG2 (r / relative-orientation
              :op1 (t3 / thing
                  :ARG1-of (m / make-01
                      :ARG0 p
                      :temporal (j / just)
                      :aspect performance
                      :modal-strength full-affirmative))
              :quant (a2 / angle-quantity
                  :unit (d / degree)
                  :quant 90)))
      :aspect performance
      :modal-strength partial-affirmative)
  ```

### `less-than`

**Concept**: `less-than`

**Subroles**: `:op1`

**Definition**: - Example: The exam will take **less than** 5 minutes.
  ```
  (t / take-10
      :ARG0 (e / exam)
      :ARG1 (l / less-than
          :op1 (t2 / temporal-quantity
              :quant 5
              :unit (m / minute)))
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `more-than`

**Concept**: `more-than`

**Subroles**: `:op1`

**Definition**: - Example: Jim retired **more than** five years ago.
  ```
  (r / retire-01
      :ARG0 (p / person
          :name (n / name :op1 "Jim"))
      :time (b / before
          :op1 (n / now)
          :quant (m / more-than
              :op1 (t / temporal-quantity
                  :quant 5
                  :unit (y / year))))
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `at-least`

**Concept**: `at-least`

**Subroles**: `:op1`

**Definition**: - Example: 300 grams **or more** of heroin
  ```
  (h / heroin
      :quant (a / at-least
          :op1 (m / mass-quantity
              :quant 300
              :unit (g / gram))))
  ```

### `at-most`

**Concept**: `at-most`

**Subroles**: `:op1`

**Definition**: - Example: Mary planned to spend **up to** $5 on the gift.
  ```
  (p / plan-01
      :ARG0 (p / person
          :name (n / name :op1 "Mary"))
      :ARG1 (s / spend-01
          :ARG0 p
          :ARG1 (g / gift)
          :ARG3 (a / at-most
              :op1 (m / monetary-quantity
                  :quant 5
                  :unit (d / dollar))))
      :aspect state
      :modal-strength full-affirmative)
  ```

### `sum-of`

**Concept**: `sum-of`

**Subroles**: `:op1`... `:opX`

**Definition**: - Example: Patrick Makau finished running the marathon in **2 hours, 3 minutes and 38 seconds.**
  ```
  (r / run-02
      :ARG0 (p / person
          :wiki "Patrick_Makau_Musyoki"
          :name (n / name :op1 "Patrick" :op2 "Makau"))
      :ARG1 (m / marathon)
      :duration (s2 / sum-of
          :op1 (t2 / temporal-quantity
              :quant 2
              :unit (h / hour))
          :op2 (t3 / temporal-quantity
              :quant 3
              :unit (m2 / minute))
          :op3 (t4 / temporal-quantity
              :quant 38
              :unit (s3 / second))))
  ```

### `product-of`

**Concept**: `product-of`

**Subroles**: `:op1`... `:opX`

**Definition**: - Example: The aircraft's velocity reached **three times** the speed of sound.
  ```
  (r / reach-01
      :ARG0 (v / velocity
          :possessor (a / aircraft))
      :ARG1 (p / product-of
          :op1 3
          :op2 (s / speed
              :possessor (s2 / sound))))
  ```

### `ratio-of`

**Concept**: `ratio-of`

**Subroles**: `:op1`... `:opX`

**Definition**: - Example: The ratio of boys to girls in the class is **3:2**.
  ```
  (i / identity-91
      :ARG1 (r / ratio-of
          :op1 (q / quantity
              :quant-of (b / boy
                  :place (c / class)))
          :op2 (q / quantity
              :quant-of (g / girl
                  :place c)))
      :ARG2 "3/2"
      :aspect state
      :modal-strength full-affirmative)
  ```

### `difference-of`

**Concept**: `difference-of`

**Subroles**: `:op1`... `:opX`

**Definition**: - Example: **Seven minus two is five.**
  ```
  (i / identity-91
      :ARG1 (d / difference-of
          :op1 7
          :op2 2)
      :ARG2 5
      :aspect state
      :modal-strength full-affirmative)
  ```

### `quotient-of`

**Concept**: `quotient-of`

**Subroles**: `:op1`... `:opX`

**Definition**: - Example: **12 divided by 3 equals 4. **
  ```
  (i / identity-91
      :ARG1 (q / quotient-of
          :op1 12
          :op2 3)
      :ARG2 4
      :aspect state
      :modal-strength full-affirmative)
  ```

### `power-of`

**Concept**: `power-of`

**Subroles**: `:op1`; `:op2`

**Definition**: - Example: **2^3 = 8**
  ```
  (e / equal-01
      :ARG1 (p / power-of
          :op1 2
          :op2 3)
      :ARG2 8
      :aspect state
      :modal-strength full-affirmative)
  ```

### `root-of`

**Concept**: `root-of`

**Subroles**: `:op1`; `:op2`

**Definition**: - Example: **square root of 25**
  ```
  (r / root-of
      :op1 25
      :op2 2)
  ```

### `logarithm-of`

**Concept**: `logarithm-of`

**Subroles**: `:op1`; `:op2`

**Definition**: - Example: **The natural logarithm of 7.5 is approximately 2.0149.**
  ```
  (i / identity-91
       :ARG1 (l / logarithm-of
            :op1 7.5
            :op2 (m / mathematical-constant-e))
       :ARG2 (a / approximately
            :op1 2.0149))
  ```

## Quantity Types

### `monetary-quantity` · `:quant`

**Concept**: `monetary-quantity`

**Subroles**: `:quant`

**Possible Values**: - Example: 
  ```
  
  ```

### `monetary-quantity` · `:unit`

**Concept**: `monetary-quantity`

**Subroles**: `:unit`

**Possible Values**: dollar, euro, pound, yen, yuan

### `distance-quantity` · `:quant`

**Concept**: `distance-quantity`

**Subroles**: `:quant`

**Possible Values**: - Example: 
  ```
  
  ```

### `distance-quantity` · `:unit`

**Concept**: `distance-quantity`

**Subroles**: `:unit`

**Possible Values**: meter, kilometer, inch, foot, yard, mile, light-year, kilo-base-pair

### `area-quantity` · `:quant`

**Concept**: `area-quantity`

**Subroles**: `:quant`

**Possible Values**: - Example: 
  ```
  
  ```

### `area-quantity` · `:unit`

**Concept**: `area-quantity`

**Subroles**: `:unit`

**Possible Values**: square-meter, square-kilometer, square-foot, acre, hectare, square-mile

### `volume-quantity` · `:quant`

**Concept**: `volume-quantity`

**Subroles**: `:quant`

**Possible Values**: - Example: 
  ```
  
  ```

### `volume-quantity` · `:unit`

**Concept**: `volume-quantity`

**Subroles**: `:unit`

**Possible Values**: liter, cubic-meter, fluid-ounce, pint, gallon, cubic-mile

### `temporal-quantity` · `:quant`

**Concept**: `temporal-quantity`

**Subroles**: `:quant`

**Possible Values**: - Example: 
  ```
  
  ```

### `temporal-quantity` · `:unit`

**Concept**: `temporal-quantity`

**Subroles**: `:unit`

**Possible Values**: second, minute, hour, day, week, month, year, decade, century

### `frequency-quantity` · `:quant`

**Concept**: `frequency-quantity`

**Subroles**: `:quant`

**Possible Values**: - Example: 
  ```
  
  ```

### `frequency-quantity` · `:unit`

**Concept**: `frequency-quantity`

**Subroles**: `:unit`

**Possible Values**: hertz

### `speed-quantity` · `:quant`

**Concept**: `speed-quantity`

**Subroles**: `:quant`

**Possible Values**: - Example: 
  ```
  
  ```

### `speed-quantity` · `:unit`

**Concept**: `speed-quantity`

**Subroles**: `:unit`

**Possible Values**: meter-per-second, mile-per-hour

### `acceleration-quantity` · `:quant`

**Concept**: `acceleration-quantity`

**Subroles**: `:quant`

**Possible Values**: - Example: 
  ```
  
  ```

### `acceleration-quantity` · `:unit`

**Concept**: `acceleration-quantity`

**Subroles**: `:unit`

**Possible Values**: meter-per-second-squared

### `mass-quantity` · `:quant`

**Concept**: `mass-quantity`

**Subroles**: `:quant`

**Possible Values**: - Example: 
  ```
  
  ```

### `mass-quantity` · `:unit`

**Concept**: `mass-quantity`

**Subroles**: `:unit`

**Possible Values**: kilogram, ounce, pound, ton, atomic-mass-unit, kilodalton

### `force-quantity` · `:quant`

**Concept**: `force-quantity`

**Subroles**: `:quant`

**Possible Values**: - Example: 
  ```
  
  ```

### `force-quantity` · `:unit`

**Concept**: `force-quantity`

**Subroles**: `:unit`

**Possible Values**: newton

### `pressure-quantity` · `:quant`

**Concept**: `pressure-quantity`

**Subroles**: `:quant`

**Possible Values**: - Example: 
  ```
  
  ```

### `pressure-quantity` · `:unit`

**Concept**: `pressure-quantity`

**Subroles**: `:unit`

**Possible Values**: pascal, bar, psi, atmosphere, torr

### `energy-quantity` · `:quant`

**Concept**: `energy-quantity`

**Subroles**: `:quant`

**Possible Values**: - Example: 
  ```
  
  ```

### `energy-quantity` · `:unit`

**Concept**: `energy-quantity`

**Subroles**: `:unit`

**Possible Values**: joule, calorie, kilowatt-hour, btu, electron-volt

### `power-quantity` · `:quant`

**Concept**: `power-quantity`

**Subroles**: `:quant`

**Possible Values**: - Example: 
  ```
  
  ```

### `power-quantity` · `:unit`

**Concept**: `power-quantity`

**Subroles**: `:unit`

**Possible Values**: watt, horsepower

### `charge-quantity` · `:quant`

**Concept**: `charge-quantity`

**Subroles**: `:quant`

**Possible Values**: - Example: 
  ```
  
  ```

### `charge-quantity` · `:unit`

**Concept**: `charge-quantity`

**Subroles**: `:unit`

**Possible Values**: coulomb

### `potential-quantity` · `:quant`

**Concept**: `potential-quantity`

**Subroles**: `:quant`

**Possible Values**: - Example: 
  ```
  
  ```

### `potential-quantity` · `:unit`

**Concept**: `potential-quantity`

**Subroles**: `:unit`

**Possible Values**: volt

### `resistance-quantity` · `:quant`

**Concept**: `resistance-quantity`

**Subroles**: `:quant`

**Possible Values**: - Example: 
  ```
  
  ```

### `resistance-quantity` · `:unit`

**Concept**: `resistance-quantity`

**Subroles**: `:unit`

**Possible Values**: ohm

### `inductance-quantity` · `:quant`

**Concept**: `inductance-quantity`

**Subroles**: `:quant`

**Possible Values**: - Example: 
  ```
  
  ```

### `inductance-quantity` · `:unit`

**Concept**: `inductance-quantity`

**Subroles**: `:unit`

**Possible Values**: henry

### `magnetic-field-quantity` · `:quant`

**Concept**: `magnetic-field-quantity`

**Subroles**: `:quant`

**Possible Values**: - Example: 
  ```
  
  ```

### `magnetic-field-quantity` · `:unit`

**Concept**: `magnetic-field-quantity`

**Subroles**: `:unit`

**Possible Values**: tesla, gauss

### `magnetic-flux-quantity` · `:quant`

**Concept**: `magnetic-flux-quantity`

**Subroles**: `:quant`

**Possible Values**: - Example: 
  ```
  
  ```

### `magnetic-flux-quantity` · `:unit`

**Concept**: `magnetic-flux-quantity`

**Subroles**: `:unit`

**Possible Values**: maxwell, weber

### `radiation-quantity` · `:quant`

**Concept**: `radiation-quantity`

**Subroles**: `:quant`

**Possible Values**: - Example: 
  ```
  
  ```

### `radiation-quantity` · `:unit`

**Concept**: `radiation-quantity`

**Subroles**: `:unit`

**Possible Values**: becquerel, curie, sievert, rem, gray, rad

### `fuel-consumption-quantity` · `:quant`

**Concept**: `fuel-consumption-quantity`

**Subroles**: `:quant`

**Possible Values**: - Example: 
  ```
  
  ```

### `fuel-consumption-quantity` · `:unit`

**Concept**: `fuel-consumption-quantity`

**Subroles**: `:unit`

**Possible Values**: liter-per-100-kilometer, mile-per-gallon

### `numerical-quantity` · `:quant`

**Concept**: `numerical-quantity`

**Subroles**: `:quant`

**Possible Values**: - Example: 
  ```
  
  ```

### `numerical-quantity` · `:unit`

**Concept**: `numerical-quantity`

**Subroles**: `:unit`

**Possible Values**: point, mole

### `information-quantity` · `:quant`

**Concept**: `information-quantity`

**Subroles**: `:quant`

**Possible Values**: - Example: 
  ```
  
  ```

### `information-quantity` · `:unit`

**Concept**: `information-quantity`

**Subroles**: `:unit`

**Possible Values**: bit, gigabit, byte, kilobyte, megabyte, gigabyte, terabyte, petabyte, exabyte, zettabyte, yottabyte, nibble

### `concentration-quantity` · `:quant`

**Concept**: `concentration-quantity`

**Subroles**: `:quant`

**Possible Values**: - Example: 
  ```
  
  ```

### `concentration-quantity` · `:unit`

**Concept**: `concentration-quantity`

**Subroles**: `:unit`

**Possible Values**: molar , micromolar , kilogram-per-cubit-meter, parts-per-million, katal , microkatal, nanokatal, enzyme-unit

### `catalytic-activity-quantity` · `:quant`

**Concept**: `catalytic-activity-quantity`

**Subroles**: `:quant`

**Possible Values**: - Example: 
  ```
  
  ```

### `catalytic-activity-quantity` · `:unit`

**Concept**: `catalytic-activity-quantity`

**Subroles**: `:unit`

**Possible Values**: katal , microkatal, nanokatal, enzyme-unit

### `acidity-quantity` · `:quant`

**Concept**: `acidity-quantity`

**Subroles**: `:quant`

**Possible Values**: - Example: 
  ```
  
  ```

### `acidity-quantity` · `:scale`

**Concept**: `acidity-quantity`

**Subroles**: `:scale`

**Possible Values**: ph

### `seismic-quantity` · `:quant`

**Concept**: `seismic-quantity`

**Subroles**: `:quant`

**Possible Values**: - Example: 
  ```
  
  ```

### `seismic-quantity` · `:scale`

**Concept**: `seismic-quantity`

**Subroles**: `:scale`

**Possible Values**: richter

### `temperature-quantity` · `:quant`

**Concept**: `temperature-quantity`

**Subroles**: `:quant`

**Possible Values**: - Example: 
  ```
  
  ```

### `temperature-quantity` · `:unit`

**Concept**: `temperature-quantity`

**Subroles**: `:unit`

**Possible Values**: degree

### `temperature-quantity` · `:scale`

**Concept**: `temperature-quantity`

**Subroles**: `:scale`

**Possible Values**: celsius, kelvin, farenheit,

### `seismic-quantity` · `:quant`

**Concept**: `seismic-quantity`

**Subroles**: `:quant`

**Possible Values**: - Example: 
  ```
  
  ```

### `seismic-quantity` · `:scale`

**Concept**: `seismic-quantity`

**Subroles**: `:scale`

**Possible Values**: degree, radian

## Spatial Concepts

### `cartesian-coordinate-entity`

**Concept**: `cartesian-coordinate-entity`

**Subroles**: `:x`; `:y`; `:z`; `:framework`

**Definition**: For Cartesian coordinates.
- Example: [Builder puts down a green block at **X:0 Y:1 Z:-3**]
  ```
  (p / put-down-17
      :ARG0 (b / builder)
      :ARG1 (b2 / block
          :color (g / green))
      :ARG2 (s / space
          :place (c / cartesian-coordinate-entity
              :x 0
              :y 1
              :z -3)))
  ```

### `dimension-entity`

**Concept**: `dimension-entity`

**Subroles**: `:value`; `:unit`

**Definition**: For references to dimension measurements of objects.
- Example: we're going to build a **3 by** square
  ```
  (b / build-01
      :ARG0 (p / person
          :refer-person 1st
          :refer-number plural)
      :ARG1 (s / square
          :size (d / dimension-entity :value 3))
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `slope-quantity`

**Concept**: `slope-quantity`

**Subroles**: `:quant`; `:rise-axis`; `:run-axis`; `:quant`

**Definition**: Can be used to document the slope measurements, but also to ground the axes of the diagonal to spatial relations.
- Example: From the red block, make **a diagonal of 3 green going down and to the right.**
  ```
  (m / make-01
      :mode imperative
      :ARG0 (p / person
          :refer-person 2nd
          :refer-number singular)
      :ARG1 (c3 / composite-entity
          :ARG1-of (d / diagonal-02
              :ARG3 (s / slope-quantity
                  :rise-axis (a / axis
                      :ARG4-of (d2 / down-03
                          :ARG5 (c / cartesian-framework-91
                              :ARG1 (b2 / build-space))))
                  :run-axis (a2 / axis
                      :ARG4-of (r / right-04
                          :ARG3 (c2 / cartesian-framework-91
                              :ARG1 p)))))
          :consist-of (t2 / thing
              :color (g / green)
              :quant 3))
      :source (b / block
          :color (r2 / red))
      :aspect performance
      :modal-strength partial-affirmative)
  ```

- Example: (from a grounding graph in the Minecraft Corpus)
  ```
  :configuration (s / stack
      :ARG1-of (d / diagonal-02
          :ARG3 (a6 / and
              :op1 (s2 / slope-quantity
                  :rise-axis y
                  :run-axis x
                  :quant 1)
              :op2 (s3 / slope-quantity
                  :rise-axis y
                  :run-axis z
                  :quant "-1"))))
  ```

### `composite-entity`

**Concept**: `composite-entity`

**Subroles**: -

**Definition**: Used as a general concept for block constructions in Minecraft, or other composite entities.
- Example: (from a grounding graph in Minecraft Corpus)
  ```
  :snt8 (c7 / composite-entity
      :configuration (e / eye)
      :ARG1-of (c8 / cartesian-framework-91
          :ARG2 (x5 / x-axis)
          :ARG3 (y5 / y-axis)
          :ARG4 (z5 / z-axis)
          :ARG6 (b / builder)
          :ARG7 (a / armature
              :axis-layout right-handed
              :frame-of-reference-type relative
              :translation rotated))
      :ARG1-of (c9 / cartesian-framework-91
          :ARG2 (x6 / x-axis)
          :ARG3 (y6 / y-axis)
          :ARG4 (z6 / z-axis)
          :ARG7 (a / armature
              :axis-layout left-handed
              :frame-of-reference-type intrinsic)))
  ```

### `space`

**Concept**: `space`

**Subroles**: -

**Definition**: Abstract concept that refers to a volume of space. Typically this space can be described spatially, and is used as a destination for a placement instruction (etc.).
- Example: [Builder puts down a green block at **X:0 Y:1 Z:-3**]
  ```
  (p / put-down-17
      :ARG0 (b / builder)
      :ARG1 (b2 / block
          :color (g / green))
      :ARG2 (s / space
          :place (c / cartesian-coordinate-entity
              :x 0
              :y 1
              :z -3)))
  ```

### `trajectory`

**Concept**: `trajectory`

**Subroles**: `:axis-of` `:direction-of`

**Definition**: Abstract concept for paths, directions. Used as a head concept node that spatial rolesets can attach to.
- Example: Now make a 3 block long line **going away from you**
  ```
  (m / make-01
      :mode imperative
      :ARG0 (p / person
          :refer-person 2nd
          :refer-number singular)
      :ARG1 (l / line
          :ARG1-of (l2 / long-03
              :ARG2 (d / distance-quantity
                  :unit (b / block)
                  :quant 3))
          :ARG1-of (g / go-35
              :direction (t / trajectory
                  :ARG3-of (a / away-01
                      :ARG2 p))))
      :temporal (n / now))
  ```

# Named Entities

Source: https://umr4nlp.github.io/web/UMRSchemaPages/Named-Entities.html (current as of June 2025).

The types a named entity's node may have as its concept, e.g. `(c / country :name (n / name :op1 "France"))`. A type further in is a kind of the type it is under; use the most specific type that fits, and a type further out when none of the kinds under it fits. A type that is not in this hierarchy is not a named-entity type of the specification. The page is three pictures; this is the same hierarchy as lists (`straight` is written as on the page: a strait).

## Top-level types

`thing`, `person`, `animal`, `plant`, `language`, `nationality`, `social-group`, `natural-object`, `place`, `facility`, `historical-period`, `event`, `cultural-activity`, `cultural-artifact`, `vehicle-type`, `qualification`, `government-output`, `system`, `biomedical-entity`, `category`, `conceptualization`, `movement`, `financial-entity`, `name`

## Each top-level type and the types under it

### `thing`

A top-level type with no kinds under it.

### `person`

- `person`
  - `individual-person`

### `animal`

A top-level type with no kinds under it.

### `plant`

A top-level type with no kinds under it.

### `language`

A top-level type with no kinds under it.

### `nationality`

A top-level type with no kinds under it.

### `social-group`

- `social-group`
  - `family`
  - `clan`
  - `ethnic-group`
  - `regional-group`
  - `religious-group`
  - `performing-group`
  - `organization`
    - `company`
    - `association`
    - `business`
    - `market-sector`
    - `government-organization`
    - `international-organization`
    - `political-organization`
    - `religious-organization`
    - `criminal-organization`
    - `armed-organization`
    - `academic-organization`
    - `sports-organization`

### `natural-object`

- `natural-object`
  - `rock`
  - `celestial-entity`
    - `galaxy`
    - `solar-system`
    - `star`
    - `planet`
    - `moon`
    - `small-celestial-body`
    - `constellation`

### `place`

- `place`
  - `geographical-entity`
    - `water-entity`
      - `ocean`
      - `sea`
      - `lake`
      - `river`
      - `gulf`
      - `bay`
      - `straight`
    - `land-entity`
      - `continent`
      - `island`
      - `peninsula`
      - `mountain`
      - `mountain-range`
      - `pass`
      - `volcano`
      - `glaciological-entity`
      - `valley`
      - `canyon`
    - `ecosystem`
      - `desert`
      - `forest`
      - `wetland`
      - `grassland`
      - `coastland`
  - `region`
    - `world-region`
    - `country-region`
    - `local-region`
  - `geo-political-entity`
    - `country`
    - `country-partition`
    - `nation`
    - `human-settlement`
    - `protected-area`
      - `nature-reserve`
      - `culturally-protected-area`

### `facility`

- `facility`
  - `animal-nest`
  - `station`
    - `airport`
    - `port`
    - `spaceport`
  - `thoroughfare`
    - `tunnel`
    - `bridge`
    - `road`
    - `railway-line`
  - `utility-structure`
    - `canal`
    - `dam`
  - `cultural-facility`
    - `building`
    - `room`
    - `theater`
    - `museum`
    - `palace`
    - `hotel`
    - `worship-place`
    - `sports-facility`
    - `market`
    - `park`
    - `city-square`

### `historical-period`

A top-level type with no kinds under it.

### `event`

- `event`
  - `assembly`
  - `incident`
  - `war`
  - `mission`
  - `natural-disaster`
    - `earthquake`
    - `cyclone`
    - `flood`
    - `landslide`
    - `avalanche`
    - `volcanic-disaster`
    - `duststorm`
    - `fire`

### `cultural-activity`

- `cultural-activity`
  - `game`
  - `festival`
  - `ceremony`
  - `performance`
    - `dance`

### `cultural-artifact`

- `cultural-artifact`
  - `product`
  - `weapon-type`
  - `weapon`
  - `food-dish`
  - `music`
  - `work-of-art`
  - `body-of-literature`
  - `publication`
    - `book`
    - `magazine`
    - `journal`
    - `broadcast-program`
    - `broadcast-network`
    - `news-media`
    - `website`
  - `cyber-entity`
    - `computer-program`
    - `social-media`
    - `cyber-attack`

### `vehicle-type`

- `vehicle-type`
  - `vehicle`
  - `automobile`
  - `automobile-type`
  - `ship`
  - `ship-type`
  - `aircraft`
  - `aircraft-type`
  - `spacecraft`
  - `spacecraft-type`

### `qualification`

- `qualification`
  - `degree`
  - `test`
  - `honor`

### `government-output`

- `government-output`
  - `policy`
  - `legislation`
    - `court-decision`
    - `treaty`
    - `tax`
    - `social-program`

### `system`

- `system`
  - `identification-number`
  - `notational-system`
    - `color`
    - `music-key`
    - `musical-note`
    - `writing-script`
    - `variable`
  - `currency-system`
  - `measurement-system`
    - `unit`

### `biomedical-entity`

- `biomedical-entity`
  - `molecular-physical-entity`
  - `chemical-compound`
  - `small-molecule`
  - `protein`
  - `protein-family`
  - `protein-segment`
  - `amino-acid`
  - `macro-molecular-complex`
  - `enzyme`
  - `nucleic-acid`
  - `pathway`
  - `gene`
  - `dna-sequence`
  - `cell`
  - `cell-line`
  - `pathogen`
  - `disease`
  - `medical-condition`
  - `behavior`
  - `medicinal-substance`
  - `diet`
  - `therapy`

### `category`

- `category`
  - `taxon`
    - `species`
    - `breed`

### `conceptualization`

- `conceptualization`
  - `religion`
  - `political-ideology`

### `movement`

- `movement`
  - `religious-movement`
  - `social-movement`
  - `arts-movement`

### `financial-entity`

A top-level type with no kinds under it.

### `name`

A top-level type with no kinds under it.


# Aspect Annotation

Source: https://umr4nlp.github.io/web/UMRSchemaPages/Aspect.html

(Current as of June 2025.)

### Diagram: the lattice of `:aspect` values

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
- `directed-achievement` -> `reversible-directed-achievement`, `irreversible-directed-achievement`

(Read off the picture https://umr4nlp.github.io/web/UMRSchemaPages/images/aspectLattice-types.svg)

### `:aspect` · `habitual`

**Role, Inverse, Reification**: `:aspect`; (no inverse); `have-aspect-91` (:ARG1 event; :ARG2 aspect value)

**Values**: `habitual`

**Definitions**: Occurs/occurred usually or habitually.
- Example: He bakes pies.
  ```
  (b / bake-01
      :actor (p / person
          :refer-person 3rd
          :refer-number singular)
      :undergoer (p2 / pie
          :refer-number plural)
      :aspect habitual
      :modal-strength full-affirmative)
  ```

### `:aspect` · `generic`

**Role, Inverse, Reification**: `:aspect`; (no inverse); `have-aspect-91` (:ARG1 event; :ARG2 aspect value)

**Values**: `generic`

**Definitions**: The event is a hallmark characteristic of a class of entities.
- Example: Platypuses lay eggs.
  ```
  (l / lay-01
      :actor (p / platypus
          :refer-number plural)
      :undergoer (e / egg
          :refer-number plural)
      :aspect generic
      :modal-strength full-affirmative)
  ```

### `:aspect` · `imperfective`

**Role, Inverse, Reification**: `:aspect`; (no inverse); `have-aspect-91` (:ARG1 event; :ARG2 aspect value)

**Values**: `imperfective`

**Definitions**: Ambiguous between state and atelic-process.
- Example: 
  ```
  
  ```

### `:aspect` · (`state`)

**Role, Inverse, Reification**: `:aspect`; (no inverse); `have-aspect-91` (:ARG1 event; :ARG2 aspect value)

**Values**: (`state`)

**Definitions**: Unspecified type of state.
- Example: My cat loves tuna.
  ```
  (l / love-01
      :actor (c / cat
          :possessor (p / person
              :refer-person 1st
              :refer-number singular))
      :undergoer (t / tuna)
      :aspect state
      :modal-strength full-affirmative)
  ```

- Example: I didn't go to the store.
  ```
  (g / go-02
      :polarity -
      :actor (p / person
              :refer-person 1st
              :refer-number singular)
      :goal (s / store)
      :aspect state
      :modal-strength full-negative)
  ```

### `:aspect` · (`reversible-state`)

**Role, Inverse, Reification**: `:aspect`; (no inverse); `have-aspect-91` (:ARG1 event; :ARG2 aspect value)

**Values**: (`reversible-state`)

**Definitions**: Acquired state that is not permanent.
- Example: My cat is hungry.
  ```
  (h / hunger-01
  	  :ARG0 (c / cat
  		    :refer-number singular
  		    :possessor (p / person
  			      :refer-person 1st
  			      :refer-number singular)))
      :aspect reversible-state
      :modal-strength full-affirmative)
  ```

### `:aspect` · (`irreversible-state`)

**Role, Inverse, Reification**: `:aspect`; (no inverse); `have-aspect-91` (:ARG1 event; :ARG2 aspect value)

**Values**: (`irreversible-state`)

**Definitions**: Acquired state that is permanent.
- Example: The wine glass is shattered.
  ```
  (s / shatter-01
  	  :ARG1 (g / glass
  		    :refer-number singular
  		    :purpose (w / wine))
  	  :aspect irreversible-state
      :modal-strength full-affirmative)
  ```

### `:aspect` · (`point-state`)

**Role, Inverse, Reification**: `:aspect`; (no inverse); `have-aspect-91` (:ARG1 event; :ARG2 aspect value)

**Values**: (`point-state`)

**Definitions**: State that is acquired and reversed at a single point in time.
- Example: It is 2:30pm.
  ```
  (h / have-temporal-91
      :ARG1 (n / now)
      :ARG2 (d / date-entity
  		    :time 14:30)
  	  :aspect point-state
      :modal-strength full-affirmative)
  ```

### `:aspect` · (`inherent-state`)

**Role, Inverse, Reification**: `:aspect`; (no inverse); `have-aspect-91` (:ARG1 event; :ARG2 aspect value)

**Values**: (`inherent-state`)

**Definitions**: State that is not acquired and permanent.
- Example: My cat is black and white.
  ```
  (h / have-mod-91
      :ARG1 (c / cat
  	      :refer-number singular
  		    :possessor (p / person
  		        :refer-person 1st
  		        :refer-number singular))
  	  :ARG2 (a / and
  		    :op1 (b / black)
  		    :op2 (w / white)
  	  :aspect inherent-state
      :modal-strength full-affirmative))
  ```

### `:aspect` · `process`

**Role, Inverse, Reification**: `:aspect`; (no inverse); `have-aspect-91` (:ARG1 event; :ARG2 aspect value)

**Values**: `process`

**Definitions**: Unspecified type of eventuality.
- Example: He was late because of the fire.
  ```
  (l / late-02
      :theme (p2 / person
          :refer-person 3rd
          :refer-number singular)
      :cause (f / fire-05
          aspect process
          :modal-strength full-affirmative)
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `:aspect` · (`atelic-process`)

**Role, Inverse, Reification**: `:aspect`; (no inverse); `have-aspect-91` (:ARG1 event; :ARG2 aspect value)

**Values**: (`atelic-process`)

**Definitions**: Process that does not reach a result state.
- Example: I heard about his travels.
  ```
  (h / hear-01
  	  :ARG0 (p / person
  		    :ref-person 1st
  		    :ref-number singular)
  	  :ARG1 (t / travel-01
  		    :ARG0 (p2 / person
  			      :ref-person 3rd
  			      :ref-number singular)
  		    :aspect process
  		    :modal-strength full-affirmative)
  	  :aspect state
  	  :modal-strength full-affirmative)
  ```

### `:aspect` · (`activity`)

**Role, Inverse, Reification**: `:aspect`; (no inverse); `have-aspect-91` (:ARG1 event; :ARG2 aspect value)

**Values**: (`activity`)

**Definitions**: Process that does not end.
- Example: He drove west.
  ```
  (d / drive
      :actor (p / person
          :refer-person 3rd
          :refer-number singular)
      :direction (t / trajectory
          :axis-of (w / west-01))
      :aspect activity
      :modal-strength full-affirmative)
  ```

### `:aspect` · (`directed-activity`)

**Role, Inverse, Reification**: `:aspect`; (no inverse); `have-aspect-91` (:ARG1 event; :ARG2 aspect value)

**Values**: (`directed-activity`)

**Definitions**: Processprocess that does not end and does progress linearly along a scale.
- Example: The soup was cooling on the counter.
  ```
  (c / cool-01
  	  :theme (s / soup)
  	  :place (c2 / counter)
  	  :aspect directed-activity
      :modal-strength full-affirmative)
  ```

### `:aspect` · (`undirected-activity`)

**Role, Inverse, Reification**: `:aspect`; (no inverse); `have-aspect-91` (:ARG1 event; :ARG2 aspect value)

**Values**: (`undirected-activity`)

**Definitions**: Process that does not end and does not progress linearly along a scale.
- Example: The cat was meowing outside the door.
  ```
  (m / meow-01
  	  :actor (c / cat
  		    :refer-number singular)
  	  :place (o / outside
  		    :op1 (d / door))
  	  :aspect undirected-activity
      :modal-strength full-affirmative)
  ```

### `:aspect` · (`iterative`)

**Role, Inverse, Reification**: `:aspect`; (no inverse); `have-aspect-91` (:ARG1 event; :ARG2 aspect value)

**Values**: (`iterative`)

**Definitions**: Process that occurs repetitively and ongoingly.
- Example: He tapped his foot to the beat.
  ```
  (t / tap-01
  	  :actor (p / person
  	      :refer-person 3rd
  		    :refer-number singular)
  	  :instrument (f / foot
  	      :part-of p)
      :manner (r / rate-entity-91
          :ARG4 (b / beat))
      :aspect iterative
      :modal-strength full-affirmative)
  ```

### `:aspect` · (`perfective`)

**Role, Inverse, Reification**: `:aspect`; (no inverse); `have-aspect-91` (:ARG1 event; :ARG2 aspect value)

**Values**: (`perfective`)

**Definitions**: Process that comes to an end.
- Example: He stopped singing.
  ```
  (s / sing-01
  	  :actor (p / person
  	      :refer-person 3rd
  		    :refer-number singular)
      :aspect perfective
      :modal-strength full-affirmative)
  ```

### `:aspect` · (`endeavor`)

**Role, Inverse, Reification**: `:aspect`; (no inverse); `have-aspect-91` (:ARG1 event; :ARG2 aspect value)

**Values**: (`endeavor`)

**Definitions**: Process that ends without reaching a result state.
- Example: He hit the stick against the fence.
  ```
  (h / hit-01
  	  :actor (p / person
  	      :refer-person 3rd
  		    :refer-number singular)
      :instrument (s / stick)
      :goal (f / fence)
      :aspect endeavor
      :modal-strength full-affirmative)
  ```

### `:aspect` · (`semelfactive`)

**Role, Inverse, Reification**: `:aspect`; (no inverse); `have-aspect-91` (:ARG1 event; :ARG2 aspect value)

**Values**: (`semelfactive`)

**Definitions**: Process that ends without reaching a result state and happens at a single point in time.
- Example: The cat blinked.
  ```
  (b / blink-01
  	  :actor (c / cat)
      :aspect semelfactive
      :modal-strength full-affirmative)
  ```

### `:aspect` · (`undirected-endeavor`)

**Role, Inverse, Reification**: `:aspect`; (no inverse); `have-aspect-91` (:ARG1 event; :ARG2 aspect value)

**Values**: (`undirected-endeavor`)

**Definitions**: Process that ends without reaching a result state and does not progress linearly along a scale.
- Example: The cat meowed for two hours until I woke up.
  ```
  (m / meow-01
  	  :actor (c / cat)
  	  :duration (t / temporal-quantity
  		    :quant 2
  		    :unit (h / hour))
      :temporal (u / until
  		    :op1 (w / wake-01
  			      :theme (p / person
  				        :refer-person 1st
  				        :refer-number singular)
  			      :aspect performance
  			      :modal-strength full-affirmative))
      :aspect undirected-endeavor
      :modal-strength full-affirmative)
  ```

### `:aspect` · (`directed-endeavor`)

**Role, Inverse, Reification**: `:aspect`; (no inverse); `have-aspect-91` (:ARG1 event; :ARG2 aspect value)

**Values**: (`directed-endeavor`)

**Definitions**: Process that ends without reaching a result state and progresses linearly along a scale.
- Example: The soup cooled for an hour before we ate it.
  ```
  (c / cool-01
  	  :theme (s / soup)
  	  :duration (t / temporal-quantity
  		    :quant 1
  		    :unit (h / hour))
  	  :temporal (b / before
  		    :op1 (e / eat-01
  			      :actor (p / person
  				        :refer-person 1st
  				        :refer-number plural)
  			      :undergoer s
  			      :aspect performance
  			      :modal-strength full-affirmative))
      :aspect directed-activity
      :modal-strength full-affirmative)
  ```

### `:aspect` · (`performance`)

**Role, Inverse, Reification**: `:aspect`; (no inverse); `have-aspect-91` (:ARG1 event; :ARG2 aspect value)

**Values**: (`performance`)

**Definitions**: Process that ends and reaches a result state.
- Example: The soup cooled for an hour before we ate it.
  ```
  (c / cool-01
  	  :theme (s / soup)
  	  :duration (t / temporal-quantity
  		    :quant 1
  		    :unit (h / hour))
  	  :temporal (b / before
  		    :op1 (e / eat-01
  			      :actor (p / person
  				        :refer-person 1st
  				        :refer-number plural)
  			      :undergoer s
  			      :aspect performance
  			      :modal-strength full-affirmative))
      :aspect directed-activity
      :modal-strength full-affirmative)
  ```

### `:aspect` · (`inceptive`)

**Role, Inverse, Reification**: `:aspect`; (no inverse); `have-aspect-91` (:ARG1 event; :ARG2 aspect value)

**Values**: (`inceptive`)

**Definitions**: An activity or state starts.
- Example: He started singing.
  ```
  (s / sing-01
  	  :actor (p / person
  	      :refer-person 3rd
  		    :refer-number singular)
      :aspect inceptive
      :modal-strength full-affirmative)
  ```

### `:aspect` · (`incremental-accomplishment`)

**Role, Inverse, Reification**: `:aspect`; (no inverse); `have-aspect-91` (:ARG1 event; :ARG2 aspect value)

**Values**: (`incremental-accomplishment`)

**Definitions**: Process that ends and reaches a result state, and progresses linearly along a scale.
- Example: I ate an apple pancake.
  ```
  (e / eat-01
  	  :actor (p / person
  		    :refer-person 1st
  		    :refer-number singular)
  	  :undergoer (p2 / pancake
  		    :refer-number singular
  		    :mod (a / apple))
      :aspect incremental-accomplishment
      :modal-strength full-affirmative)
  ```

### `:aspect` · (`nonincremental-accomplishment`)

**Role, Inverse, Reification**: `:aspect`; (no inverse); `have-aspect-91` (:ARG1 event; :ARG2 aspect value)

**Values**: (`nonincremental-accomplishment`)

**Definitions**: Process that ends and reaches a result state, and does not progress linearly along a scale.
- Example: Harry repaired the computer.
  ```
  (r / repair-01
  	  :actor (p / person
  		    :name (n / name :op1 "Harry"))
  	  :undergoer (c / computer
  		    :refer-number singular)
      :aspect nonincremental-accomplishment
      :modal-strength full-affirmative)
  ```

### `:aspect` · (`directed-achievement`)

**Role, Inverse, Reification**: `:aspect`; (no inverse); `have-aspect-91` (:ARG1 event; :ARG2 aspect value)

**Values**: (`directed-achievement`)

**Definitions**: Process that ends and reaches a result state within a single point in time, and progresses linearly along a scale.
- Example: 
  ```
  
  ```

### `:aspect` · (`reversible-directed-achievement`)

**Role, Inverse, Reification**: `:aspect`; (no inverse); `have-aspect-91` (:ARG1 event; :ARG2 aspect value)

**Values**: (`reversible-directed-achievement`)

**Definitions**: Process that ends and reaches a result state, which is not permanent, within a single point in time, and progresses linearly along a scale.
- Example: The door opened.
  ```
  (o / open-01
  	  :theme (d / door
  		    :refer-number singular)
      :aspect reversible-directed-achievement
      :modal-strength full-affirmative)
  ```

### `:aspect` · (`irreversible-directed-achievement`)

**Role, Inverse, Reification**: `:aspect`; (no inverse); `have-aspect-91` (:ARG1 event; :ARG2 aspect value)

**Values**: (`irreversible-directed-achievement`)

**Definitions**: Process that ends and reaches a result state, which is permanent, within a single point in time, and progresses linearly along a scale.
- Example: The window shattered.
  ```
  (s / shatter-01
  	  :undergoer (w / window
  		    :refer-number singular)
      :aspect irreversible-directed-achievement
      :modal-strength full-affirmative)
  ```

# Modal Annotation

Source: https://umr4nlp.github.io/web/UMRSchemaPages/Modal-Annotation.html

## Modal Attribute Roles Used During Sentence-level Annotation

These roles are used during sentence level annotation to help track the modal relationships. The UMR-writer post-processes these values and automatically generates Document-level annotations based on them. If you are not using UMR-writer, you may wish to skip straight to document-level annotations. (Current as of June 2025.)

### `:modal-strength` · `full-affirmative`

**Role, Inverse, Reification**: `:modal-strength`; (no inverse); `have-modal-strength-91` (:ARG1 proposition; :ARG2 value)

**Values**: `full-affirmative`

**Definitions**: Simple assertions and facts:; Predictive future:
- Example: The dog **barked** last night. Certainty;

- Example: Mary **will go** to Santa Fe.

### `:modal-strength` · `partial-affirmative`

**Role, Inverse, Reification**: `:modal-strength`; (no inverse); `have-modal-strength-91` (:ARG1 proposition; :ARG2 value)

**Values**: `partial-affirmative`

**Definitions**: Strong epistemic modals, adverbs and adjectives:; The dog **probably barked** last night. Strong imperatives:; Obligation:
- Example: Mary **must have gone** to Santa Fe.

- Example: **Go** to Santa Fe, Mary. Strong deontic modals:

- Example: Mary **must go** to Santa Fe. Intention (*intend, plan, decide*);

- Example: Mary **needs to go** to Santa Fe. Purpose clauses:

- Example: Mary went to Santa Fe **to buy a new dog**.

### `:modal-strength` · `neutral-affirmative`

**Role, Inverse, Reification**: `:modal-strength`; (no inverse); `have-modal-strength-91` (:ARG1 proposition; :ARG2 value)

**Values**: `neutral-affirmative`

**Definitions**: Weak epistemic modals, adverbs, and adjectives:
- Example: The dog **may have barked** last night. Ability:

- Example: Mary **can drive** a car. Conditional phrases:

- Example: **If the dog barks**, Mary will buy earplugs. Hopes and fears:

- Example: I **hope** the dog doesn't bark. Weak deontic modals including desire and permission:

- Example: Mary **wants to go** to Santa Fe.

- Example: Mary **is allowed to go **to Santa Fe.

### `:modal-strength` · `neutral-negative`

**Role, Inverse, Reification**: `:modal-strength`; (no inverse); `have-modal-strength-91` (:ARG1 proposition; :ARG2 value)

**Values**: `neutral-negative`

**Definitions**: Combination of (some) neutral-affirmative lexical items with negation.; Mary **doesn't want to go** to Santa Fe.; I **don't hope** the dog doesn't bark.; **If the dog does'nt bark**, Mary will buy earplugs.
- Example: The dog **may not have barked** last night.

### `:modal-strength` · `partial-negative`

**Role, Inverse, Reification**: `:modal-strength`; (no inverse); `have-modal-strength-91` (:ARG1 proposition; :ARG2 value)

**Values**: `partial-negative`

**Definitions**: Negative imperatives;; Combination of (some) partial-affirmative lexical items with negation:
- Example: The dog **probably didn't bark** last night.
; Mary **shouldn't go** to Santa Fe.; Mary is **probably not going** to Santa Fe.; **Don't go** to Santa Fe, Mary.; Mary went to Santa Fe **to not get woken up in the night**.

### `:modal-strength` · `full-negative`

**Role, Inverse, Reification**: `:modal-strength`; (no inverse); `have-modal-strength-91` (:ARG1 proposition; :ARG2 value)

**Values**: `full-negative`

**Definitions**: Negation: *not, never, no*;; Counterfactuals
- Example: The dog **didn't bark** last night.
; Mary **won't go** to Santa Fe.

### `:modal-strength` · `undefined`

**Role, Inverse, Reification**: `:modal-strength`; (no inverse); `have-modal-strength-91` (:ARG1 proposition; :ARG2 value)

**Values**: `undefined`

**Definitions**: when the modal strength is not specified, not inferrable.
- Example: I wonder **whether Mary went** to Santa Fe.

### `:modal-predicate`

**Role, Inverse, Reification**: `:modal-predicate`; (no inverse); (no reification)

**Values**: (variable of pred)

**Definitions**: Marks the complement of a modalizing predicate.
- Example: The dog wants **to go outside**.
  ```
  (w / want-01
      :ARG0 (d / dog)
      :ARG1 (g / go-02
          :ARG1 d
          :AG4 (o / outside)
          :aspect performance
          :modal-strength partial-affirmative
          :modal-predicate w)
      :aspect state
      :modal-strength full-affirmative)
  ```

### `:quote`

**Role, Inverse, Reification**: `:quote`; (no inverse); (no reification)

**Values**: (variable of pred)

**Definitions**: Marks the utterance argument of a communication/speech predicate.
- Example: The dog said **"arf arf, barkity bark bark"**.
  ```
  (s / say-01
      :ARG0 (d / dog)
      :ARG1 (s / string-entity :value "arf-arf-barkity-bark-bark"
          :quote s)
      :aspect performance
      :modal-strength full-affirmative)
  ```

- Example: I says to him **"drop the ball, Kevin."**.
  ```
  (s / say-01
      :ARG0 (p / person
          :refer-person 1st
          :refer-number singular)
      :ARG1 (d / drop-01
          :mode imperative
          :ARG0 a
          :ARG1 (b / ball)
          :vocative (a / animal
              :name (n / name :op1 "Kevin"))
          :quote s)
      :ARG2 a
      :aspect performance
      :modal-strength full-affirmative)
  ```

# Nonprototypical Predication

Source: https://umr4nlp.github.io/web/UMRSchemaPages/Nonprototypical-Predication.html

These rolesets cover several semantic categories whose predication is often expressed non-prototypically across many languages (via copular expressions, juxtaposition, etc.). For possession and location, many languages distinguish thetic from predicational expressions of information status (meaning they distinguish which arguments are new or old information). These categories are arranged into lattices so that users may choose whether or not to annotate this level of detail.

(Current as of June 2025.)

Note: it is always possible that lexeme-specific rolesets may be created and used in place of these. Ideally, those rolesets should include in their lexical files an indication which of these categories they fall under.

### Diagram: the lattices of nonprototypical predication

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
  held, `:ARG4` job description, `:ARG5` relationship basis)

(Read off the picture https://umr4nlp.github.io/web/UMRSchemaPages/images/nonverbalPredLattices.svg)

### Possession · `(h / have-possession-91 (**:ARG1** possessor) (**:ARG2** possession))`

**Semantic Category**: Possession

**Roleset & Associated Role**: ` (h / have-possession-91 (**:ARG1** possessor) (**:ARG2** possession))`; `:possession`

**Definition**: Generic reification of :poss, or for nonprototypical predications that are agnostic for presentation strategy. Use for languages in which it is difficult to determine which information is new/old.
- Example: The dog **is mine**.
  ```
  *Note: annotation for English copular construction, where the choice has been made not to use the finer-grained possession rolesets.
  (h / have-possession-91
      :ARG1 (p / person
          :refer-person 1st
          :refer-number singular)
      :ARG2 (d / dog)
      :aspect state
      :modal-strength full-affirmative)
  ```

### Possession · **(t / thetic-possession-91**

**Semantic Category**: Possession

**Roleset & Associated Role**: **(t / thetic-possession-91** (**:ARG1** possessor) (**:ARG2** possession))

**Definition**: Thetic presentation of possession. Possessor in focus, possession is the argument turned into the predicate in some languages.
- Example: The teacher **has a dog**.
  ```
  *Note: English would typically still use the lexeme-specific have-03 roleset for this. But if no such roleset existed, and if English were using the finer-grained possession rolesets, this annotation would reflect the 'teacher' being in focus and the 'dog' being (probably) new information.
  (t / thetic-possession-91
      :ARG1 (p / person
          :ARG0 (t2 / teach-01))
      :ARG2 (d / dog)
      :aspect state
      :modal-strength full-affirmative)
  ```

- Example: Mijiri-tin **ɨara-yara** 'Miguel **does have a canoe**.' (lit. 'Miguel is a canoe-owner.')
  ```
  *Note: English would typically still use the lexeme-specific have-03 roleset for this. But if no such roleset existed, and if English were using the finer-grained possession rolesets, this annotation would reflect the 'teacher' being in focus and the 'dog' being (probably) new information.
  Mijiri-tin	ɨara-yara
  Miguel-CER	canoe-owner
  (h / have-91
  :ARG1 (p / person
    :name (n / name :op1 "Mijiri")
        :refer-number Singular)
  :ARG2 (a / ɨarayara)  'canoe'
  :aspect state
  :modal-strength full-affirmative)
  ```

### Possession · **(p / pred-possession-91**

**Semantic Category**: Possession

**Roleset & Associated Role**: **(p / pred-possession-91** (**:ARG1** possession) (**:ARG2** possessor))

**Definition**: Predicative presentation of possession. Possessum in focus, possessor is the argument turned into the predicate in some languages.
- Example: The dog **belongs to** a neighbor.
  ```
  *Note: English would typically still use the lexeme-specific belong-01 roleset for this. But if no such roleset existed, and if English were using the finer-grained possession rolesets, this annotation would reflect the 'dog' being in focus and the 'neighbor' being new information.
  (p / pred-possession-91
      :ARG1 (d / dog)
      :ARG2 (p2 / person
          :ARG1-of (h / have-rel-role-91
              :ARG3 (n / neighbor)))
      :aspect state
      :modal-strength full-affirmative)
  ```

### Location · **(e / exist-91**

**Semantic Category**: Location

**Roleset & Associated Role**: **(e / exist-91** (**:ARG1** theme))

**Definition**: Quantification of existence only, e.g., 'there is a god'. Not just introducing an entity in discourse, but actually asserting existence as if existence were in question. The consensus is that if additional arguments are presented, this roleset should not be used, but a reification roleset for the other role. For example, *'There were good seeds from good plants'* would use have-source-91.
- Example: **There is a god.**
  ```
  (e / exist-91
      :arg1 (g / god)
      :aspect state
      :modal-strength full-affirmative)
  ```

### Location · **(h / have-place-91**

**Semantic Category**: Location

**Roleset & Associated Role**: **(h / have-place-91**; `:place` (**:ARG1** theme) (**:ARG2** location))

**Definition**: Generic reification of :place, or for nonprototypical predications that are agnostic for presentation strategy
- Example: **There is a knife in the drawer**.
  ```
  (h / have-place-91
      :ARG1 (k / knife)
      :ARG2 (i / in
          :op1 (d / drawer))
      :aspect state
      :modal-strength full-affirmative)
  ```

### Location · **(t / thetic-location-91**

**Semantic Category**: Location

**Roleset & Associated Role**: **(t / thetic-location-91** (**:ARG1** location) (**:ARG2** theme))

**Definition**: Thetic presentation of location. Location in focus, theme is new information, and theme may be the argument turned into the predicate in some languages. *Note: if it is not clear which presentation strategy is being used, default to have-place-91.
- Example: The rock **has a sigil on it**.
  ```
  (t / thetic-location-91
      :ARG1 (r / rock)
      :ARG2 (s / sigil)
      :aspect state
      :modal-strength full-affirmative)
  ```

### Location · **(p / pred-location-91**

**Semantic Category**: Location

**Roleset & Associated Role**: **(p / pred-location-91** (**:ARG1** theme) (**:ARG2** location))

**Definition**: Predicative presentation of location. Theme in focus, location is (probably) new information, and location may be the argument turned into the predicate in some languages.
- Example: The shoes **are on a rock by the creek**.
  ```
  (p / pred-location-91
      :ARG1 (s / shoe
          :refer-number plural)
      :ARG2 (r / rock
          :place (b / by
              :op1 (c / creek)))
      :aspect state
      :modal-strength full-affirmative)
  ```

### Property Predication

**Semantic Category**: Property Predication

**Roleset & Associated Role**: ` (h / have-mod-91 (**:ARG1** theme) (**:ARG2** property))`; `:mod`

**Definition**: Predication of properties. Pay close attention and make sure to annotate the overall *main point* of the proposition. Sometimes, predication of properties is packaged in such a way that it looks like object predication. This occurs sometimes when a copular construction is used with a noun phrase as the direct object, but the noun is not the main idea being conveyed-- it's just a carrier (already known information) for the property, which is presented as a modifier (e.g., an adjective). For example, consider the difference between *"We studied Shakespeare, Napoleon, and Muhammed. These are Great Men according to Carlyle's Great Men Theory."*, *"both of my grandfathers were great men"*, and *"these men are great".* The first example is object predication because "Great Men" is a Named Entity, a category in and of itself. In the second, we understand that my grandfathers are men, and the main point of the sentence is that they were great even though this property is embedded inside a redundant NP-- so have-mod-91 is a better option. The general idea is that a speaker might say *"These men are great"* or *"These are great men"* to convey the same main idea, and we want the annotations to be the same because UMR is supposed to be highlighting semantics over syntax.
- Example: My cat Carrot **is overweight**.
  ```
  (h / have-mod-91
      :ARG1 (c / cat
          :possessor (p / person
              :refer-person 1st
              :refer-number singular)
          :ARG1-of (i / identity-91
              :ARG2 (a / animal
                  :name (n / name :op1 "Carrot"))))
      :ARG2 (o / overweight)
      :aspect state
      :modal-strength full-affirmative)
  ```

- Example: My grandfathers **were both great**.
  ```
  (h / have-mod-91
      :ARG1 (p / person
          :quant (b / both)
          :ARG1-of (h2 / have-rel-role-91
              :ARG2 (p2 / person
                  :refer-person 1st
                  :refer-number singular)
              :ARG3 (g / grandfather)))
      :ARG2 (g2 / great)
      :aspect state
      :modal-strength full-affirmative)
  ```

- Example: My grandfathers **were both great** men. (interpreted as property carrier here)
  ```
  (h / have-mod-91
      :ARG1 (p / person
          :quant (b / both)
          :ARG1-of (h2 / have-rel-role-91
              :ARG2 (p2 / person
                  :refer-person 1st
                  :refer-number singular)
              :ARG3 (g / grandfather)))
      :ARG2 (g2 / great
          :mod-of (m / man
              :refer-number plural))
      :aspect state
      :modal-strength full-affirmative)
  ```

### Equational

**Semantic Category**: Equational

**Roleset & Associated Role**: **(i / identity-91** (**:ARG1** theme) (**:ARG2** equated referent))

**Definition**: Predication of equation, also used for apposition.
- Example: **My cat carrot** is overweight. (apposition)
  ```
  (h / have-mod-91
      :ARG1 (c / cat
          :ARG1-of (i / identity-91
              :ARG2 (a / animal
                  :name (n / name :op1 "Carrot")))
          :possessor (p / person
              :refer-person 1st
              :refer-number singular))
      :ARG2 (o / overweight)
      :aspect state
      :modal-strength full-affirmative)
  ```

- Example: **Neil Armstrong **was the first person on the moon**. (equivalence of two specific referents)
  ```
  (i / identity-91
      :ARG1 (p / person
          :name (n / name :op1 "Neil" :op2 "Armstrong"))
      :ARG2 (p2 / person
          :ord (o / ordinal-entity :value 1
              :range (p3 / person
                  :refer-number plural
                  :place (m / moon))))
      :aspect state
      :modal-strength full-affirmative)
  ```

### Object predication. · `(h / have-role-91 (**:ARG1** 1st entity) (**:ARG2** (optional) 2nd entity) (**:ARG3** object cate

**Semantic Category**: Object predication.

**Roleset & Associated Role**: ` (h / have-role-91 (**:ARG1** 1st entity) (**:ARG2** (optional) 2nd entity) (**:ARG3** object category, 1st entity) (**:ARG4** (optional) object category, 2nd entity))`; `:role (under development)`

**Definition**: For predication of objects, categorization, roles played.
- Example: Carrot **is a cat.**
  ```
  (h / have-role-91
      :ARG1 (a / animal
          :name (n / name :op1 "Carrot"))
      :ARG2 (c / cat)
      :aspect state
      :modal-strength full-affirmative)
  ```

- Example: **The gymnast** broke her foot.
  ```
  (b / break-01
      :ARG0 (p / person
          :ARG1-of (h / have-role-91
              :ARG2 (g / gymnast)))
      :ARG1 (f / foot
          :part-of p)
      :aspect state
      :modal-strength full-affirmative)
  ```

- Example: We studied Shakespeare, Napoleon, and Muhammed. These **are Great Men** according to Carlyle's Great Men Theory.
  ```
  (h / have-role-91
      :ARG1 (p / person
          :refer-number plural
          :mod (t / this))
      :ARG2 (c / conceptualization
          :name (n / name :op1 "Great" :op2 "Men"))
      :ARG1-of (s / say-91
          :ARG0 (c2 / conceptualization
              :name (n2 / name :op1 "Great" :op2 "Men" :op3 "Theory")
              :possessor (p2 / person
                  :name (n3 / name :op1 "Carlyle"))))
      :aspect state
      :modal-strength full-affirmative)
  ```

### Object predication. · **(h / have-rel-role-92**

**Semantic Category**: Object predication.

**Roleset & Associated Role**: **(h / have-rel-role-92** (**:ARG1** 1st entity) (**:ARG2** 2nd entity (acquaintance/kin)) (**:ARG3** role of 1st entity relative to 2nd entity) (**:ARG4** role of 2nd entity relative to 1st))

**Definition**: For expression of kinship and other inter-personal relationships. Covers predication as well as modification and reference.
- Example: **My grandfathers** were both great.
  ```
  (h / have-mod-91
      :ARG1 (p / person
          :quant (b / both)
          :ARG1-of (h2 / have-rel-role-91
              :ARG2 (p2 / person
                  :refer-person 1st
                  :refer-number singular)
              :ARG3 (g / grandfather)))
      :ARG2 (g2 / great)
      :aspect state
      :modal-strength full-affirmative)
  ```

### Object predication. · **(h / have-org-role-92**

**Semantic Category**: Object predication.

**Roleset & Associated Role**: **(h / have-org-role-92** (**:ARG1** office holder) (**:ARG2** 2nd entity (acquaintance/kin)) (**:ARG3** role of 1st entity relative to 2nd entity) (**:ARG4** role of 2nd entity relative to 1st) (**:ARG5** relationship basis))

**Definition**: For expression of organizational relationships. Covers predication as well as modification and reference.
- Example: I met **the President of the University of New Mexico**.
  ```
  (m / meet-03
  	:ARG0 (p / person
  		:refer-person 1st
  		:refer-number Singular)
  	:ARG1 (p2 / person
  		:ARG1-of (h / have-org-role-92
  			:ARG2 (a / academic_organization
                  :wiki "University_of_New_Mexico"
  				:name (n / name :op1 "University :op2 "of" :op3 "New" :op4 "Mexico"))
  			:ARG2 (p3 / president)))
  	:aspect performance
  	:modal-strength full-affirmative)
  ```

# Discourse Relations

Source: https://umr4nlp.github.io/web/UMRSchemaPages/Discourse-Relations.html

(Current as of June 2025.)

### Diagram: the lattice of discourse relations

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
- `contrast-91` -> `:subtraction`

(Read off the picture https://umr4nlp.github.io/web/UMRSchemaPages/images/discourseRelationsLattice.svg)

### **(o / or**

**Discourse Relation**: **(o / or** (**:op1**) (**:op2**) (**etc.)**)

**Definition**: Construes two (or more) events or entities as being alternatives of each other in some way.
- Example: I will **go for a walk or play some soccer**.
  ```
  (o / or
      :op1 (w / walk-01
         	:ARG0 (p / person
              :refer-person 1st
              :refer-number Singular)
        	:aspect process
        	:modal-strength full-affirmative)
      :op2 (p2 / play-01
          :ARG0 p
          :ARG1 (s / soccer)
          :aspect process
          :modal-strength full-affirmative))
  ```

### (**(e / exclusive-disj**

**Discourse Relation**: (**(e / exclusive-disj**; **:op1**) (**:op2**) (**etc.)**)

**Definition**: Indicates that the construed alternatives are presented as mutually exclusive options.
- Example: You can have **coffee or tea** [but not both].
  ```
  (h / have-03
      :ARG0 (p / person
          :refer-person 2nd
          :refer-number singular)
      :ARG1 (e / exclusive-disj
          :op1 (c / coffee)
          :op2 (t / tea))
      :aspect state
      :modal-strength partial-affirmative)
  ```

### `:apprehensive-of`

**Discourse Relation**: `:apprehensive-of`; **(h / have-apprehensive-91** (`:apprehensive`) (**:ARG1** main event) (**:ARG2** apprehension)**)

**Definition**: Two events are mutually exclusive alternatives, but more specifically, one event is carried out with the intention of preventing the other event from happening.
- Example: Grab a stick **lest he attack you**!
  ```
  (g / grab-01
      :mode imperativis
      :ARG0 (p / person
          :refer-person 2nd
          :refer-number singular)
      :ARG1 (s / stick
          :refer-number singular)
      :apprehensive (a / attack-01
          :ARG0 (p2 / person
              :refer-person 3rd
              :refer-number singular)
          :ARG1 p
          :aspect performance
          :modal-strength full-affirmative)
      :aspect performance
      :modal-strength partial-affirmative)
  ```

### (**(i / inclusive-disj**

**Discourse Relation**: (**(i / inclusive-disj**; **:op1**) (**:op2**) (**etc.)**)

**Definition**: Indicates that either any of the construed alternatives can be chosen individually or in combination.
- Example: If we go down to a 'crazy place' to **bash pandanus, husk and eat corn, or plant bananas**, we don't sleep with women.
  ```
  mnu'bo		hatai-supi'ba-ve	kire'bo	kro-de-supi'ba-ve	egemo	bre-supi'ba-ve		degi	kiko-pi'	rmi-supamo	a-ki'		a'-vo-g-une
  pandanus	bash-PURP.1PL-NONEX	corn	husk-eat-PURP.1PL-NONEX	banana	plant-PURP.1PL-NONEX	crazy	place-in
  (h / have-condition-91
      :ARG1 (a / a'vogune-00  'sleep'
          :actor (p / person
              :refer-person 1st
              :refer-number plural)
          :companion (a2 / aki')  'woman'
          :aspect habitual
          :modal-strength full-negative)
      :ARG2 (r / rmisupamo-00  'go down'
          :actor p
          :goal (k / kikopi'  'place'
              :mod (d / degi))  'crazy'
          :purpose (i / inclusive-disj
              :op1 (h2 / hataisupi'bave-00  'bash'
                  :actor p
                  :undergoer (m / mnu'bo)  'pandanus'
                  :aspect performance
                  :modal-strength full-affirmative)
              :op2 (k2 / krodesupi'bave-00  'husk and eat'
                  :actor p
                  :undergoer (k3 / kire'bo)  'corn'
                  :aspect performance
                  :modal-strength full-affirmative)
              :op3 (b / bresupi'bave-00 'plant'
                  :actor p
                  :undergoer (e / egemo)  'banana'
                  :aspect performance
                  :modal-strength full-affirmative))
          :aspect performance
          :modal-strength full-affirmative))
  ```

### **(a / and-but**

**Discourse Relation**: **(a / and-but** (**:op1**) (**:op2**) (**etc.)**)

**Definition**: For languages that conflate addition and contrast.
- Example: 
  ```
  
  ```

### (**(a / and**

**Discourse Relation**: (**(a / and**; **:op1**) (**:op2**) (**etc.)**)

**Definition**: General addition.
- Example: I like **coffee and tea**.
  ```
  (l / like-01
      :ARG0 (p / person
          :refer-person 1st
          :refer-number singular)
      :ARG1 (a / and
          :op1 (c / coffee)
          :op2 (t / tea))
      :aspect state
      :modal-strength full-affirmative)
  ```

### (**(c / consecutive**

**Discourse Relation**: (**(c / consecutive**; **:op1**) (**:op2**) (**etc.)**)

**Definition**: Expresses two or more events as a complex figure, with additional information on their temporal and/or logical sequencing.
- Example: I **boiled the water and poured it into my cup**.
  ```
  (a / and
      :op1 (b / boil-01
          :ARG0 (p / person
              :refer-person 1st
              :refer-number singular)
          :ARG1 (w / water)
          :aspect performance
          :modal-strength full-affirmative)
      :op2 (p2 / pour-01
          :ARG0 p
          :ARG1 w
          :ARG2 (c / cup
              :possessor p)
          :aspect performance
          :modal-strength full-affirmative))
  ```

### `:purpose-of`

**Discourse Relation**: `:purpose-of`; ` (h / have-purpose-91` (`:purpose`) (**:ARG1** main event) (**:ARG2** purpose)**)

**Definition**: Expresses the intention on the part of the agent of one event towards bringing about another event.
- Example: I grabbed a stick **in order to defend myself**.
  ```
  (g / grab-01
      :ARG0 (p / person
          :refer-person 1st
          :refer-number singular)
      :ARG1 (s / stick
          :refer-number singular)
      :purpose (d / defend
          :ARG0 p
          :ARG1 p
          :aspect performance
          :modal-strength full-affirmative)
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `:manner-of`

**Discourse Relation**: `:manner-of`; ` (h / have-manner-91` (`:manner`) (**:ARG1** main event) (**:ARG2** manner)**)

**Definition**: Expresses a relation where one event accompanies another and characterizes more specifically what happened (or didn’t happen) in another event.
- Example: He got into the army **by lying about his age**.
  ```
  (g / get-05
      :ARG1 (p / person
          :refer-person 3rd
          :refer-number singular)
      :ARG2 (a / army)
      :manner (l / lie-08
          :ARG0 p
          :ARG1 (t / thing
              :ARG2-of (h / have-age-91
                  :ARG1 p))
          :aspect performance
          :modal-strength full-affirmative)
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `:cause-of`

**Discourse Relation**: `:cause-of`; ` (h / have-cause-91` (`:cause`) (**:ARG1** main event) (**:ARG2** cause)**)

**Definition**: Expresses a relation between a causing event and a resulting event, where the former explicitly brings about the latter.
- Example: Sarah moved back to California **because she couldn't find a job in Washington**.
  ```
  (m / move-01
      :ARG0 (p / person
          :name (n / name :op1 "Sarah))
      :ARG2 (c / country-partition :wiki "California"
          :name (n2 / name :op1 "California))
      :ARG1-of (b / back-17)
      :cause (f / find-01
          :polarity -
          :ARG0 p
          :ARG1 (j / job)
          :place (c2 / country-partition :wiki "Washington"
              :name (n3 / name :op1 "Washington"))
          :aspect state
          :modal-strength full-negative)
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `:condition-of`

**Discourse Relation**: `:condition-of`; **(h / have-condition-91**; (**:ARG1** main event) (**:ARG2** condition)**)** (`:condition`)

**Definition**: Expresses a relation where one event is contingent upon the occurrence of another event.
- Example: **If you touch it**, it might explode.
  ```
  (e / explode-01
      :ARG1 (t / thing
          :refer-number singular)
      :condition (t2 / touch-01
          :ARG0 (p / person)
          :ARG1 t
          :aspect performance
          :modal-strength full-affirmative)
      :aspect performance
      :modal-strength neutral-affirmative)
  ```

### `:temporal-of`

**Discourse Relation**: `:temporal-of`; ` (h / have-temporal-91` (`:temporal`) (**:ARG1** main event) (**:ARG2** temporal phrase)**)

**Definition**: Expresses that one event takes place before, after, or at the same time as another. This can either be expressed through an adverbial construction with the earlier event in the main clause and the later event in a subordinate clause, or through iconicity of tense in coordinated clauses.
- Example: I fed my dog **before going to the office**.
  ```
  (f / feed-01
      :ARG0 (p / person
          :refer-person 1st
          :refer-number singular)
      :ARG2 (d / dog
          :possessor p
          :refer-number singular)
      :temporal (b / before
          :op1 (g / go-01
              :ARG1 p
              :ARG4 (o / office
                  :refer-number singular)
              :aspect performance
              :modal-strength full-affirmative))
      :aspect performance
      :modal-strength full-affirmative)
  ```

### (**(a / additive**

**Discourse Relation**: (**(a / additive**; **:op1**) (**:op2**) (**etc.)**)

**Definition**: Expresses the addition of one ‘figure’ (foregrounded participant or event) to another one in order to form a complex figure.
- Example: 
  ```
  
  ```

### `:pure-addition-of`

**Discourse Relation**: `:pure-addition-of`; **(h / have-pure-addition-91**; (**:ARG1** main event) (**:ARG2** additional event)**)** (`:pure-addition`)

**Definition**: Expresses no temporal specification of the sequencing of events, but rather that the two events that form a complex figure cannot occur separately from each other in the context of the utterance.
- Example: **In addition to having your hand stamped, you have to show your ticket to get into the concert**.
  ```
  (h / have-04
      :ARG0 (p / person
          :refer-person 2nd
          :refer-number singular)
      :ARG1 (s / stamp-01
          :ARG0 (p2 / person)
          :ARG1 (h2 / hand
              :part p)
          :aspect performance
          :modal-strength partial-affirmative)
      :pure-addition (s2 / show-01
          :ARG0 p
          :ARG1 (t / ticket
              :possessor p
              :refer-number singular)
          :ARG2 (p3 / person)
          :aspect performance
          :modal-strength partial-affirmative)
          :purpose (g / get-05
              :ARG0 p
              :ARG2 (c / concert
                  :refer-number singular)
          :aspect performance
          :modal-strength full-affirmative)
      :aspect performance
      :modal-strength partial-affirmative)
  ```

### `:substitute-of`

**Discourse Relation**: `:substitute-of`; **(h / have-substitute-91**; (**:ARG1** main event) (**:ARG2** substituted event)**)** (`:substitute`)

**Definition**: Expresses that one of the events that together form a complex figure is offered as an 'alternative' or 'replacement' for the other-- this is typically expressed through the negation of one of the two coordinands.
- Example: **Instead of going out to eat**, we barbecued chicken at home.
  ```
  (b / barbecue-01
      :ARG0 (p / person
          :refer-person 1st
          :refer-number plural)
      :ARG1 (c / chicken)
      :place (h / home)
      :substitute (g / go-out-17
          :ARG0 p
          :purpose (e / eat-01
              :ARG0 p
              :aspect endeavor
              :modal-strength full-affirmative)
          :aspect performance
          :modal-strength full-negative)
      :aspect performance
      :modal-strength full-affirmative)
  ```

### (**(a / and-unexpected**

**Discourse Relation**: (**(a / and-unexpected**; **:op1**) (**:op2**) (**etc.)**)

**Definition**: Ambiguous between unexpected-co-occurrence, :concession, and :concessive-condition.
- Example: 
  ```
  
  ```

### (**(u / unexpected-co-occurence-91**

**Discourse Relation**: (**(u / unexpected-co-occurence-91**; **:ARG1** main event) (**:ARG2** unexpected event))

**Definition**: Juxtaposition between 2 events where the 2nd event is unexpected in the case the first occurs
- Example: Vanja caught a cold **but went to school**.
  ```
  Vanja	prostudilsja,	no	poshël	v	shkolu
  Vanja	caught_cold	CONJ	went	to	school
  (u / unexpected-co-occurrence-91
      :ARG1 (p / prostudilsja-00   'catch a cold'
         	:experiencer (p2 / person
              :name (n / name :op1 "Vanja"))
         	:aspect performance
         	:modal-strength full-affirmative)
      :ARG2 (p3 / poshël-00  'go'
         	:actor p2
         	:goal (s / shkolu)  'school'
         	:aspect performance
         	:modal-strength full-affirmative))
  ```

### `:concession-of`

**Discourse Relation**: `:concession-of`; **(h / have-concession-91**; (**:ARG1** main event) (**:ARG2** concession)**)** (`:concession`)

**Definition**: Expresses a relation between two events towards which the speaker has a positive epistemic stance (i.e. the speaker believes they both occurred/will occur), but specifies that this co-occurrence is unexpected.
- Example: **Even though he was broke**, he bought a new guitar.
  ```
  (b / buy-01
      :ARG0 (p / person
          :refer-person-person 3rd
          :refer-number singular)
      :ARG1 (g / guitar
          :mod (n / new)
          :ref-number singular)
      :concession (h / have-mod-91
          :ARG1 p
          :ARG2 (b2 / broke)
          :aspect state
          :modal-strength full-affirmative)
      :aspect performance
      :modal-strength full-affirmative)
  ```

### `:concessive-concession-of`

**Discourse Relation**: `:concessive-concession-of`; **(h / have-concessive-concession-91**; (**:ARG1** main event) (**:ARG2** concessive concession)**)** (`:concessive-condition`)

**Definition**: Expresses that the state of affairs described in the apodosis will be true under the entire range of conditions described in the protasis. These are different from regular conditionals in that they imply an expectation that the event expressed in the protasis may not lead to the event expressed in the apodosis happening.
- Example: **Even if you arrive only 5 minutes late**, you will be fired.
  ```
  (f / fire-02
      :ARG1 (p / person
          :refer-person 2nd
          :refer-number singular)
      :aspect performance
      :modal-strength full-affirmative
    	:concessive-condition (a / arrive-01
          :ARG1 p
          :temporal (l / late
              :extent (t / temporal-quantity
                  :quant 5
                  :unit (m / minute)))
          :aspect performance
          :modal-strength full-affirmative))
  ```

### (**(a / and-contrast**

**Discourse Relation**: (**(a / and-contrast**; **:op1**) (**:op2**) (**etc.)**)

**Definition**: Ambiguous between addition, contrast and subtraction.
- Example: 
  ```
  
  ```

### (**(c / contrast-91**

**Discourse Relation**: (**(c / contrast-91**; **:ARG1 **main event) (**:ARG2 **contrastive event))

**Definition**: Expresses a relation of contrast in some way between events, without an element of unexpectedness.
- Example: Peter is diligent, **but Vanja is lazy**.
  ```
  Petja	staratel'nyi,	a	Vanja	lenivyj
  Peter	diligent	CONJ	Vanja	lazy
  (c / contrast-91
        :ARG1 (h / have-mod-91
           	:ARG1 (p / person
           	    :name (n / name :op1 "Peter"))
           	:ARG2 (s / staratel'nyi)  'diligent'
           	:aspect state
           	:modal-strength full-affirmative)
        :ARG2 (h2 / have-mod-91
           	:ARG1 (p2 / person
           	    :name (n2 / name :op1 "Vanja"))
           	:ARG2 (l / lenivyj 'lazy')
           	:aspect state
           	:modal-strength full-affirmative))
  ```

### `:subtraction-of`

**Discourse Relation**: `:subtraction-of`; **(h / have-subtraction-91**; (**:ARG1** main event) (**:ARG2** subtracted event)**)** (`:subtraction`)

**Definition**: One event is additionally characterized by the absence of a second event that is normally a part of the first event.
- Example: People don't own tigers, **except for Joe Exotic**.
  ```
  (o / own-01
      :polarity -
      :ARG0 (p / person
          :refer-person plural)
      :ARG1 (t / tiger
          :refer-number plural)
      :subtraction (p2 / person
          :name (n / name :op1 "Joe" :op2 "Exotic"))
      :aspect state
      :modal-strength full-negative)
  ```

# Document-Level Annotation

Source: https://umr4nlp.github.io/web/UMRSchemaPages/Document-Level-Graph.html

Unlike the sentence-level graph, each of the three top-level relations in the dependency (:coref, :temporal, and :modal) can as many children as necessary. Each of these children consists of a relation with two arguments. Importantly, some relations that fall under :coref and :temporal have a directional relationship between their two arguments, these should be read right-to-left, rather than left-to-right (opposite of the sentence-level graph). Arguments are either variables from the sentence or a constant value.

### Diagram: the template of a document-level annotation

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
  is whatever is appropriate for the clause.

(Read off the picture https://umr4nlp.github.io/web/UMRSchemaPages/images/DocumentLevelGraph.svg)

## Coreference Dependency

(Current as of June 2025.)

### `:same-entity`

**Relation**: `:same-entity`

**Definition**: Two entity concepts have the same referent.
- Example: 
  ```
  
  ```

### `:same-event`

**Relation**: `:same-event`

**Definition**: Two event concepts have the same referent.
- Example: 
  ```
  
  ```

### `:subset-of`

**Relation**: `:subset-of`

**Definition**: A set/member or part/whole relationship between two events or entities.
- Example: 
  ```
  
  ```

## Temporal Dependency

These relations should be read right-to-left. Arguments are either variables from the sentence (all events and all time-expressions should receive a :temporal annotation at the document level), or constants that represent certain document-related temporal landmarks. The constant **document-creation-time** can be used to establish the tense of an event and also to anchor 'now' type time-expressions. The other constants represent vague temporal regions, used for vague time-expressions. (Current as of June 2025.)

### `:before`

**Relation**: `:before`

**Constant Arg**: `document-creation-time`

**Definition**: The argument on the right occurs *before* the argument on the left.
- Example: Pope **was in remission** from a rare form of bone cancer when he was arrested in Russia.
  ```
  (s7h / have-mod-91
      :ARG1 (s7p / person :wiki "Edmond_Pope"
          :name (s7n / name :op1 "Pope"))
      :ARG2 (s7r / remission-02
          :ARG1 (s7d / disease :wiki -
                  :name (s7n2 / name :op1 "bone" :op2 "cancer")
                  :ARG1-of (s7r2 / rare-02))
          :temporal (s7a / arrest-01
                  :ARG1 s7p
                  :place (s7c / country :wiki "Russia"
                      :name (s7n3 / name :op1 "Russia")))
          :aspect performance)
      :aspect state)
  
  (s7s0 / sentence
      :coref ((s6p :same-entity s7p))
      :temporal ((s2c :before s7a)
              (s7a :overlap s7h))
      :modal ((author :full-affirmative s7h)
              (author :full-affirmative s7a)))
  ```

### `:after`

**Relation**: `:after`

**Constant Arg**: `document-creation-time`

**Definition**: The argument on the right occurs *after* the argument on the left.
- Example: Abdel-Maksoud stated the confiscation **will affect** the Brotherhood's financial bases.
  ```
  (s / state-01
      :ARG0 (p / person
  	    :name (n / name :op1 "Abdel-Maksoud"))
      :ARG1 (a / affect-01
          :ARG0 (c / confiscate-01)
          :ARG1 (b / base
              :poss (o / organization
          :name (n2 / name :op1 "Brotherhood"))
              :mod (f / finance))
  	    :aspect performance
  	    :quot s)
        :aspect performance)
  
  (s2/ sentence
      :coref ((s1c :same-event s2c))
      :temporal ((s1c :after s2s)
    	        (s2s :after s2a))
      :modal ((author :full-affirmative s2s)
    	    (author :full-affirmative s2p)
  	    (s2p :full-affirmative s2c)
  	    (s2p :full-affirmative s2a)))
  ```

### `:contained`

**Relation**: `:contained`

**Constant Arg**: `document-creation-time`

**Definition**: The argument on the right occurs *entirely within* the duration of the argument on the left.; Arguments may be variables from the sentence (events or time-expressions), or document-creation-time.
- Example: Edmund Pope tasted freedom today for the first time in more than eight months.
  ```
  (t / taste-01
      :ARG0 (p / person
          :name (n / name :op1 "Edmund" :op2 "Pope"))
      :ARG1 (f / free-04
          :ARG1 p)
      :temporal (t2 / today)
      :ord (o / ordinal-entity :value 1
          :range (m / more-than
              :op1 (t3 / temporal-quantity :quant 8
                  :unit (m2 / month))))
      :aspect performance)
  
  (s0 / sentence
      :temporal ((document-creation-time :depends-on t2)
  	        (t2 :contained t))
      :modal (author :full-affirmative t))
  ```

### `:overlap`

**Relation**: `:overlap`

**Constant Arg**: `document-creation-time`

**Definition**: There is overlap between the time spans of the two events. This includes exact overlap, when the two events occur at the same time for the same duration.; Arguments may be variables from the sentence (events or time-expressions), or document-creation-time.
- Example: Pope was in remission from a rare form of bone cancer **when he was arrested in Russia**.
  ```
  (s7h / have-mod-91
      :ARG1 (s7p / person
          :name (s7n / name :op1 "Pope"))
      :ARG2 (s7r / remission-02
          :ARG1 (s7d / disease
                  :name (s7n2 / name :op1 "bone" :op2 "cancer")
                  :ARG1-of (s7r2 / rare-02))
          :temporal (s7a / arrest-01
                  :ARG1 s7p
                  :place (s7c / country
                      :name (s7n3 / name :op1 "Russia")))
          :aspect performance)
      :aspect state)
  
  (s7s0 / sentence
      :coref (s6p :same-entity s7p)
      :temporal ((s2c :before s7a)
              (s7a :overlap s7h))
      :modal ((author :full-affirmative s7h)
              (author :full-affirmative s7a)))
  ```

### `:depends-on` · `document-creation-time`

**Relation**: `:depends-on`

**Constant Arg**: `document-creation-time`

**Definition**: For 'now' type time-expressions.; Left argument must be document-creation-time, right argument must be a time expression variable, and the relation must be :depends-on.
- Example: Edmund Pope tasted freedom **today** for the first time in more than eight months.
  ```
  (t / taste-01
      :ARG0 (p / person
          :name (n / name :op1 "Edmund" :op2 "Pope"))
      :ARG1 (f / free-04
          :ARG1 p)
      :temporal (t2 / today)
      :ord (o / ordinal-entity :value 1
          :range (m / more-than
              :op1 (t3 / temporal-quantity :quant 8
                  :unit (m2 / month))))
      :aspect performance)
  
  (s0 / sentence
      :temporal ((document-creation-time :depends-on t2)
  	        (t2 :contained t))
      :modal (author :full-affirmative t))
  ```

### `:depends-on` · `past-reference`

**Relation**: `:depends-on`

**Constant Arg**: `past-reference`

**Definition**: For vague time-expressions that lie in the past relative to the document-creation-time.; Left argument must be past-reference, right argument must be a time expression variable, and the relation must be :depends-on.
- Example: **In days of yore**, Pekinese were popular.
  ```
  (p / popular-01
      :ARG1 (a / animal
          :refer-number plural
          :mod (b / breed
              :name (n / name :op1 "Pekinese")))
      :temporal (d / day
          :refer-number plural
          :mod (y / yore))
      :aspect state)
  
  (s0 / sentence
      :temporal ((past-reference :depends-on d)
              (d :contained p)))
  ```

### `:depends-on` · `present-reference`

**Relation**: `:depends-on`

**Constant Arg**: `present-reference`

**Definition**: For vague time-expressions that overlap the present relative to the document-creation-time.; Left argument must be present-reference, right argument must be a time expression variable, and the relation must be :depends-on.
- Example: **Nowadays**, Doodle dogs are popular.
  ```
  (p / popular-01
      :ARG1 (d / dog
          :refer-number plural
          :mod (b / breed
              :name (n / name :op1 "Doodle")))
      :temporal (n2 / nowadays)
      :aspect state)
  
  (s0 / sentence
      :temporal ((present-reference :depends-on n2)
              (n2 :contained p)))
  ```

### `:depends-on` · `future-reference`

**Relation**: `:depends-on`

**Constant Arg**: `future-reference`

**Definition**: For vague time-expressions that lie in the future relative to the document-creation-time.; Left argument must be future-reference, right argument must be a time expression variable, and the relation must be :depends-on.
- Example: **Someday**, a new breed will be popular.
  ```
  (p / popular-01
      :ARG1 (b / breed
          :ARG1-of (n / new-01))
      :temporal (s / someday)
      :aspect state)
  
  (s0 / sentence
      :temporal ((future-reference :depends-on s)
              (s :contained p)))
  ```

### `:depends-on` · `root`

**Relation**: `:depends-on`

**Constant Arg**: `root`

**Definition**: For absolute time expressions (dates).; Left argument must be root, right argument must be a time expression variable, and the relation must be :depends-on.
- Example: **On Dec. 15, 2024**, I got an Australian Mountain Doodle puppy.
  ```
  (g / get-01
      :ARG0 (p / person
          :refer-person 1st
          :refer-number singular)
      :ARG1 (p2 / puppy
          :mod (b / breed
              :name (n / name :op1 "Australian" :op2 "Mountain" :op2 "Doodle")))
      :temporal (d / date-entity
          :day 15
          :month 12
          :year 2024)
      :aspect performance)
  
  (s0 / sentence
      :temporal ((root :depends-on d)
              (d :contained g))
      :modal ((root :modal author)
          (author :full-affirmative g)))
  ```

## Modal Dependency

The :modal-strength, :modal-predicate, and :quote relations, as well as :purpose and :condition discourse relations, trigger and may be automatically converted into annotations at the document level. When this occurs, the sentence-level relations become redundant and do not need to be retained. The basic idea is that all event that are described by the speaker are asserted with some amount of modal strength on the part of the speaker. Some events also have modal strength that is attributed to some cognizer other than the speaker. For example, sensations, cognitive processes, and quoted/attributed speech are all related to a cognizer who may be different from the speaker. In the document-level modal dependency, all events from the sentence are assigned cognizers and labeled with the modal strengths those cognizers hold. If the author is the cognizer, the constant author is used. (In dialogues, there may be multiple authors, labeled like 'author-1,', 'author-62', etc.). The following table shows how sentence-level :modal annotations convert to document-level :modal annotations. (Current as of June 2025.)

### `:modal-strength VALUE`

**Sent-Relation**: `:modal-strength VALUE`

**Doc-Annotation**: `:modal ((cognizer :VALUE event-var))`

**Description**: :modal-strength is a relation between a parent event and a constant value. At the sentence level, the cognizer isn't listed, so this information needs to be filled in at the document level. At the doc-level, the cognizer becomes the left argument, the modal-strength value becomes the relation (e.g. :modal-strength full-affirmative → :full-affirmative), and the right argument is the parent event's variable from the sentence.
- Example: I got an Australian Mountain Doodle puppy.
  ```
  (g / get-01
      :ARG0 (p / person
          :refer-person 1st
          :refer-number singular)
      :ARG1 (p2 / puppy
          :mod (b / breed
              :name (n / name :op1 "Australian" :op2 "Mountain" :op2 "Doodle")))
      :aspect performance
      :modal-strength full-affirmative)
  
  (s0 / sentence
      :temporal ((document-creation-time :before g))
      :modal ((root :modal author)
          (author :full-affirmative g)))
  ```

- Example: Mary thought that John didn't go.
  ```
  (t / think-01
      :ARG0 (p / person
          :name (n / name :op1 "Mary"))
      :ARG1 (g / go-02
          :ARG0 (p2 / person
              :name (n2 / name :op2 "John"))
          :aspect performance
          :modal-strength full-negative)
      :aspect state
      :modal-strength full-negative)
  
  (s0 / sentence
      :temporal ((document-creation-time :before k))
      :modal ((root :modal author)
          (author :unspecified t)
              (author :full-affirmative p)
              (p :full-negative g)))
  ```

### (m / modal-event

**Sent-Relation**: (m / modal-event (:ARG0 (c / cognizer)) (:ARG1 (c2 / complement; :modal-predicate m)):modal-strength VALUE)

**Doc-Annotation**: :modal ((author :VALUE m) ((author :full-affirmative c); (c :entailed-modstr-from-m)c2))

**Description**: There is a modalizing predicate in the sentence whose complement inherits an entailed modal strength. :modal-predicate is marked on the complement argument event at the sentence level. The cognizer of this complement event can be automatically extracted from the parent verb, for which it is the :ARG0.
- Example: He denied any wrongdoing.
  ```
  (d / deny-01
      :ARG0 (p /person
          :refer-person 3rd
          :refer-number singular)
      :ARG1 (t / thing
          :ARG1-of (d2 / do-02
              :ARG0 p
              :ARG1-of (w / wrong-02)
          :modal-predicate d))
      :aspect performance
      :modal-strength full-affirmative)
  
  (s3/ sentence
      :coref ((s2p :same-entity s3p))
      :temporal ((document-creation-time :before s3d)
              (s3d :before s3d2))
      :modal ((author :full-affirmative s3d)
  	        (author :unspecified s3d2)
      	    (author :full-affirmative s3p)
              (s3p :full-negative s3d2)))
  ```

### (s / speech-event

**Sent-Relation**: (s / speech-event (:ARG0 (c / cognizer)) (:ARG1 (u / utterance :modal-strength VALUE; :quote s)))

**Doc-Annotation**: :modal ((author :full-affirmative s) ((author :full-affirmative c); (c :VALUE u)))

**Description**: For quoted or attributed speech predicates. The author is the cognizer who asserts that the speech event occurred, but the actor in the speech event is the cognizer of the events relayed in the utterance.
- Example: She told me that they they're not attending.
  ```
  (t / tell-01
  	:actor (p / person
  		:refer-person 3rd
  		:refer-number singular)
  	:theme (a / attend-01
          :polarity -
  		:actor (p2 / person
  			:refer-person 3rd
  			:refer-number Plural)
  		:aspect activity
  		:modal-strength full-negative
  		:quote t)
      :recipient (p3 / person
          :refer-person 1st
          :refer-number singular)
  	:aspect performance
  	:modal-strength full-affirmative)
  
  (s0 / sentence
      :modal ((author :full-affirmative t)
              (author :full-affirmative p)
              (p :full-negative a)))
  ```

### (e / event

**Sent-Relation**: (e / event (:actor (c / cognizer)) (:purpose (p / purpose-event; :modal-strength VALUE-1)):modal-strength VALUE-2)

**Doc-Annotation**: :modal ((author :VALUE-2 e) ((author :full-affirmative c); (c :partial-affirmative purpose); (purpose :VALUE-1 p)))

**Description**: Purpose clauses automatically have partial modal-strength, and their cognizer is the actor of the parent event with a subordinate purpose clause.
- Example: They dropped water **in order to** fight the fire.
  ```
  (d / drop-01
  	:ARG0 (p / person
  		:refer-person 3rd
  		:refer-number Plural)
  	:ARG1 (w / water)
  	:purpose (f / fight-01
  		:ARG0 p
  		:ARG1 (f / fire)
  		:aspect activity
  		:modal-strength full-affirmative)
  	:aspect performance
  	:modal-strength full-affirmative)
  
  (s0 / sentence
  	:temporal ((past-reference :contained s1d)
  		   (s1d :after :s1f))
  	:modal ((author :full-affirmative s1d)
  		(author :full-affirmative s1p)
  		(s1p :partial-affirmative purpose)
  		(purpose :full-affirmative s1f)))
  ```

### (e / event

**Sent-Relation**: (e / event (:condition (c2 / conditional-event :modal-strength VALUE-1)):modal-strength VALUE-2)

**Doc-Annotation**: :modal ((author :neutral-affirmative condition) ((condition :VALUE-1 c2); (condition :VALUE-2 e)))

**Description**: The conditional discourse relationship is itself neutral-affirmative, but each of the clauses involved (the main event and the conditional event) also have individual modal strength. The author therefore has a :neutral-affirmative relationship with the **have-condition** concept, and that concept has modal-strength relations with the two constituent events that align with their individual modal strengths.
- Example: **If she's hungry, I'll probably cook pasta.**
  ```
  (c / cook-01
  	:ARG0 (p / person
  		:refer-person 1st
  		:refer-number singular)
  	:ARG1 (p2 / pasta)
  	:condition (h / hunger-01
  		:ARG0 (p3 / person
  			:refer-person 3rd
  			:refer-number singular)
  		:aspect state
  		:modal-strength full-affirmative)
  	:aspect performance
  	:modal-strength partial-affirmative)
  
  (s0 / sentence
  	:modal ((author :neutral-affirmative condition)
  		(condition :full-affirmative h)
  		(condition :neutral-affirmative c)))
  ```
