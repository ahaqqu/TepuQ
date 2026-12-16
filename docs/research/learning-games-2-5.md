# Five learning games for ages 2–5: research and designs

Date: 2026-12-14

Status: **TariQ Bentuk is implemented (ADR 0023); the other four are still proposals**.

Implementation and validation plan: [learning-games-2-5-plan.md](learning-games-2-5-plan.md).

Earlier research for ages 2–3: [toddler-learning-games.md](toddler-learning-games.md).
TariQ Bentuk came from that earlier document and is built now (ADR 0023); the other
four designs here broaden the suite into comparison, oral sound awareness,
social-emotional learning, and whole-body play.

## 1. Recommendation

| Game | Suggested age* | New learning | Main interaction |
|---|---:|---|---|
| **TariQ Bentuk** 🔺 | 2–4 | Recognise and name geometric shapes | Drag shapes into silhouettes |
| **TepuQ Ukuran** 📏 | 2–5 | Compare size/length and order objects | Lift-select objects |
| **TepuQ Suku Kata** 🗣️ | 3–5 | Hear and reproduce syllables in spoken words | Tap along with syllables |
| **TepuQ Rasa** 😊 | 3–5 | Name emotions and practise kind responses | Lift-select faces/actions |
| **TepuQ Ayo** 🙌 | 2–5 | Action vocabulary, instruction following, whole-body movement | Copy an action, then tap a star |

\*Age bands are design starting points, not developmental tests or rigid
milestones. Individual readiness matters more than chronological age.

The games add new kinds of thinking and real-world responses, not simply harder
touch gestures. Their novelty is the judgment, spoken-word play, emotional
understanding, or physical action—not a new gesture vocabulary.

## 2. Current coverage and learning gaps

The current suite is strong on naming, listening, counting, auditory imitation,
pre-writing, dragging, and fine-motor control.

| Current coverage | Missing gap |
|---|---|
| Hitung teaches one-to-one counting and number words | Geometry, relative size, comparison, ordering, and visual patterns |
| Kata teaches letters and spelling | Oral sound awareness before and alongside print |
| Tubuh teaches body-part identification | Emotional vocabulary, empathy, and social responses |
| Garis develops fine-motor control; Lari/Tembak control an avatar | Activities where the child physically moves their own body |
| Gambar, Cari, Suara, Taruh provide extensive naming and listening practice | Another photo-naming game would add relatively little |

Visual **patterns** and **daily-routine sequencing** are also genuine gaps. They
are deliberately left for a later batch so these five cover more distinct
developmental areas. A standalone colour-naming game is also lower priority:
colour is a useful later attribute, but it adds less breadth than these five.

## 3. Research basis

### 3.1 Indonesian PAUD is broader than vocabulary, letters, and counting

The BSKAP *Panduan Capaian Pembelajaran Fase Fondasi 2024* describes learning
through enjoyable play and exploration. Its integrated developmental guidance
includes:

- **Mathematics:** shapes, patterns, classification, comparison, measurement,
  and number relationships.
- **Language:** conversation, storytelling, vocabulary, listening, and phonemic
  awareness.
- **Social-emotional development:** recognising, expressing, and managing
  feelings.
- **Physical development:** both fine-motor and whole-body movement.

These outcomes describe the **end of PAUD, around ages 5–6**, and must be
adapted progressively for younger children. They are not rigid age-specific
targets.

The Kementerian Kesehatan *Buku Kesehatan Ibu dan Anak* (2024) gives relevant
activities: grouping and matching objects at ages 2–3, comparing size and shape
at older preschool ages, storytelling, role-play, and physical play. The
Direktorat PAUD *Anakku Siap Sekolah* guide separately names phonological
awareness and early mathematics such as matching, grouping, ordering, patterns,
comparison, and measurement.

### 3.2 Keep the gesture easy; put the challenge in the decision

Research on young children's touchscreen use supports large targets,
demonstrations, and forgiving interactions:

- Nácher et al. studied children aged 24–38 months and found cognitive or
  precision difficulties with more complicated gestures. Whole-hand contact and
  multiple touches also occurred.
- Yadav et al. found that live adult demonstration was important for young
  children; an app should not assume that a two-year-old can follow an in-app
  tutorial independently.
- Fisher et al. found that guided play supported geometric-shape knowledge
  among children aged 4–5 better than free play or direct instruction in that
  study.

The new games should therefore reuse TepuQ's **single-finger lift selection**
and **forgiving slide-to-grab dragging**. No pinch, rotation, double-tap,
required reading, or response timer is necessary for success. Long-press remains
a parent-only kiosk exit, not a child game mechanic.

### 3.3 Include parents and real-world follow-up

The Kemenkes handbook recommends parent accompaniment and, for children older
than 24 months, limiting gadget use to **no more than one hour daily**. Each
design therefore has short rounds, natural stopping points, and an activity that
continues away from the screen.

The games should support adult-child interaction rather than replace it. An
off-screen prompt is part of each design, not an optional educational claim
added afterwards.

### 3.4 Evidence limitations

- The sources support the selected skills and scaffolding principles; they do
  not prove that these particular digital games will cause learning gains.
- The touchscreen studies were not conducted with Indonesian toddlers.
- The guided-shape study involved children aged 4–5, not two-year-olds.
- The Indonesian phonological-awareness study below involved beginner readers
  in Grades 1–2, not preschoolers.
- Emotion and physical-action mechanics are product hypotheses to evaluate with
  Indonesian children and caregivers, not established digital interventions.
- Developmental screening instruments such as KPSP are not a game curriculum.

## 4. Shared design rules

1. **Demonstrate first.** Show one short example before asking the child to act.
2. **Use the established input contracts.** Lift-based, single-finger selection
   for selection games; the shared drag engine with slide-to-grab for dragging.
3. **Start small.** Two choices, a clear visual contrast, and short Indonesian
   voice prompts. Require no reading.
4. **Every touch teaches.** A selected object reacts and is named. There are no
   decorative hotspots.
5. **Never punish.** No lost lives, broken streaks, red crosses, countdowns, or
   forced restarts.
6. **Give focused help.** After inactivity or repeated difficulty, pulse the
   relevant object, reduce the choices, or restore the demonstration. Eight
   seconds is a starting hypothesis to usability-test, not a research threshold.
7. **Grow one dimension at a time.** Change the number of choices, similarity of
   distractors, number of steps, or amount of help—not several at once.
8. **Celebrate personally.** Keep the shared play-kit milestone celebration and
   the logged-in child's name.
9. **Stop naturally.** A milestone is a place for the parent and child to leave
   the screen and continue the related real-world activity.
10. **Default settings must work.** A new game must be playable without admin
    configuration and must remain usable offline.

## 5. Game designs

### 5.1 TariQ Bentuk 🔺

**Picker line:** “Pasang bentuknya.”

**Learning goal:** recognise and name **lingkaran, persegi, segitiga**, then
extend to other shapes.

**Core loop:**

1. A board shows two or three large silhouette holes.
2. Chunky coloured SVG pieces wait in a tray.
3. When picked up, a piece is named: **“Ini segitiga.”**
4. The child drags it into the matching silhouette.
5. It snaps into place, animates, and repeats: **“Segitiga! Hebat!”**

A mismatch gently returns the piece and names its shape. There is no red cross
or lost life.

**Difficulty progression:**

- Two shapes with generous snapping and a demonstrated first piece.
- Add the triangle; keep colours constant initially.
- Later vary piece colours so **shape, not colour**, is the useful clue.
- At ages 4–5, introduce persegi panjang and oval, or match familiar objects by
  their overall shape.

**Off-screen prompt:** find circles, squares, and triangles around the house.

**Build advantage:** a small SVG asset set, the existing drag engine, and shared
play-kit celebrations.

### 5.2 TepuQ Ukuran 📏

**Picker line:** “Mana yang besar?”

**Learning goal:** understand **besar–kecil**, then **panjang–pendek**, and
eventually order three objects by size. This develops comparison and measurement
vocabulary rather than more counting.

**Core loop:**

1. Two copies of the same object appear at clearly different sizes.
2. The voice asks: **“Mana bola besar?”**
3. The child lifts a finger on one.
4. The correct object grows happily: **“Besar! Hebat!”**
5. The other choice is still named: **“Ini bola kecil.”** The question then
   repeats.

Using the same object isolates size as the relevant attribute.

**Difficulty progression:**

- Start with **besar**, using two objects and a strong visual contrast.
- Introduce **kecil**.
- Add **panjang–pendek** with horizontally oriented objects.
- Show three objects and ask for **“paling besar.”**
- For older children, ask them to tap from biggest to smallest, one at a time.

After two unsuccessful choices or approximately eight seconds, pulse the
relevant objects. Reduce the number of choices or restore the demonstration if
help is still needed.

**Off-screen prompt:** compare two cups, shoes, spoons, or family members'
hands.

**Build advantage:** the shared photo library or simple SVG objects and the
existing lift-selection module.

### 5.3 TepuQ Suku Kata 🗣️

**Picker line:** “Dengar bo-la. Ucapkan!”

**Learning goal:** develop oral phonological awareness by hearing a familiar
word as a whole, breaking it into syllables, and blending it back together.

This fills the gap between **TepuQ Suara**, which recognises sounds in the
environment, and **TariQ Kata**, which already requires letters.

**Core loop:**

1. Show a familiar photo and play a clear Indonesian recording: **“Bola!”**
2. Model the parts: **“Bo—la.”** Two large dots light up.
3. Say: **“Giliran kamu!”**
4. Each lift on a large sound drum plays the next syllable and fills one dot.
5. When both dots are filled, the game blends the word: **“Bola! Hebat!”** The
   child is invited to say it.

Extra taps simply replay the completed word. There is no microphone,
pronunciation scoring, or claim that the game can assess the child's speech.
The early rounds are guided oral participation, not a mastery test.

**Difficulty progression:**

- Guided two-syllable words: *bola, buku, susu, nasi*.
- Three syllables: *sepeda, sepatu, kelinci*.
- Occasionally four: *kupu-kupu*.
- Progress from model → together → child tries without the segmented model.
- Optionally display written syllables **after** the spoken activity for older
  children; never require reading.

Use bundled, human-recorded Indonesian audio and hand-authored syllable
metadata. Browser TTS may pronounce isolated syllables inconsistently and must
not be the sole default experience.

Indonesian beginner-reader research supports attention to both phonemes and
syllables, particularly syllables in longer words. Because that research studied
Grades 1–2 rather than preschoolers, this design needs local formative testing
and review by an Indonesian early-literacy specialist. It must not be presented
as a complete reading programme.

**Off-screen prompt:** clap the parts of family names and familiar foods:
**“Qi-la,” “na-si,” “se-pa-tu.”**

### 5.4 TepuQ Rasa 😊

**Picker line:** “Kenali rasanya.”

**Learning goal:** learn emotional vocabulary—**senang, sedih, marah, takut**—and
practise simple kind responses.

**Core loop:**

1. Two large expressions of the familiar mascot appear.
2. The voice asks: **“Mana wajah senang?”**
3. The child lift-selects a face.
4. The selected expression animates and is named.
5. A correct selection triggers a short celebration and another round.

An unsuccessful selection is not punished: **“Ini wajah sedih.”** The prompt
repeats, followed by a visual hint if needed.

**Difficulty progression:**

- Begin with senang and sedih using the same character.
- Add marah and takut.
- Introduce very short listening stories with explicit emotional cues:
  **“Boneka Rani hilang. Rani sedih. Cari wajah Rani.”**
- Later ask: **“Apa yang bisa membantu?”** Accept multiple safe responses, such
  as accompanying the character, offering a toy, or asking an adult for help.

Do not imply that one facial expression always reveals what a real person feels,
and do not grade the child's own emotions. Do not market the game as a way to
calm an upset child.

**Off-screen prompt:** make faces together and name emotions during everyday
experiences or picture-book reading.

**Build advantage:** extend the Tubuh mascot with new expressions. The main work
is careful story and expression content, not a new input system.

### 5.5 TepuQ Ayo 🙌

**Picker line:** “Ayo gerak bersama!”

**Learning goal:** learn action verbs, follow one- and then two-step spoken
instructions, and participate in whole-body play. Unlike Lari or Tembak, **the
child moves—not just an avatar**.

**Core loop:**

1. The mascot and voice demonstrate: **“Tepuk tangan!”**
2. The child and parent perform the action away from the screen.
3. They return and lift a finger on a giant glowing star.
4. The mascot dances: **“Hebat, Qila!”**
5. Another action begins.

There is no camera, microphone, movement detection, countdown, or accuracy
score. The game celebrates participation rather than pretending it can verify
movement.

**Suggested actions:**

- *Tepuk tangan.*
- *Lambaikan tangan.*
- *Angkat tangan.*
- *Sentuh lutut.*
- *Jalan di tempat.*
- *Lompat di tempat bersama Ibu/Ayah.*

Include seated or lower-movement alternatives such as clapping, waving, and
tapping knees.

**Difficulty progression:**

- One action with repeated animation.
- Familiar actions in varied order.
- Two-step sequences for older children: **“Sentuh kepala, lalu tepuk tangan.”**
- Occasionally let the child choose which action the mascot should copy next.

The parent should demonstrate rather than expecting a two-year-old to understand
an on-screen tutorial. Whole-body actions need a safe, open space and adult
supervision.

**Off-screen connection:** the game itself is only the prompt; the real learning
activity is the shared movement.

## 6. Recommended build order

1. **TariQ Bentuk** — the earlier design already exists; smallest content
   requirement.
2. **TepuQ Ukuran** — clear learning gap and existing selection interactions.
3. **TepuQ Ayo** — technically simple and adds a new physical-play dimension.
4. **TepuQ Rasa** — needs careful emotional expressions and story writing.
5. **TepuQ Suku Kata** — highest audio and Indonesian early-literacy validation
   requirement.

Before full implementation, run a small formative pilot with Indonesian parents
and children in separate **2–3** and **4–5** groups, using small Android phones.
Observe comprehension after one adult demonstration, accidental palm input,
audio clarity, hints, and whether the off-screen activity works. This is
usability research, not a developmental assessment of the child.

## 7. Game Picker constraint

Adding all five would produce **19 picker buttons**. Existing project
measurements identify roughly fifteen as the practical flat-picker ceiling;
fifteen buttons already require a deliberate small-phone scrolling decision.
Nineteen buttons need an explicit navigation decision and testing.

Release the games gradually. Do not solve the space problem by shrinking buttons
below 60 px, covering the Admin link, or accidentally introducing a second menu.
The implementation plan includes this as a decision gate rather than assuming
that all five can simply be appended.

## 8. Sources

### Indonesian guidance

- [BSKAP, Kemendikbudristek — Panduan Capaian Pembelajaran Fase Fondasi 2024 (PAUD)](https://paudpedia.kemendikdasmen.go.id/uploads/pdfs/TINY_20241125_121312.pdf).
  Especially printed pp. 4, 7–8, and 11–16. The age limitation and progressive
  adaptation are important.
- [Kementerian Kesehatan RI — Buku Kesehatan Ibu dan Anak, 2024](https://kesprimkom.kemkes.go.id/assets/uploads/contents/others/Buku_KIA_2024.pdf).
  Especially printed pp. 78–83 for shared play, media guidance, and age-banded
  stimulation.
- [Direktorat PAUD, Kemendikbud — Anakku Siap Sekolah: Pedoman & Stimulasi, 2020](https://paudpedia.kemendikdasmen.go.id/uploads/pdfs/TINY_20210918_184001.pdf).
  Especially pp. 1, 6, 11–13, and 19–20.

### Interaction and guided play

- [Nácher et al. (2015), “Multi-touch gestures for pre-kindergarten children”](https://doi.org/10.1016/j.ijhcs.2014.08.004).
  [Repository record and author manuscript](https://riunet.upv.es/handle/10251/64752).
- [Yadav et al. (2020), young children's gestures and instructional prompting](https://pmc.ncbi.nlm.nih.gov/articles/PMC7303424/).
- [Fisher et al. (2013), “Taking shape: Supporting preschoolers’ acquisition of geometric knowledge through guided play”](https://doi.org/10.1111/cdev.12091).
- [Weisberg et al. (2016), “Guided Play: Principles and Practices”](https://doi.org/10.1177/0963721416645512).
- [IES/What Works Clearinghouse — Teaching Math to Young Children](https://ies.ed.gov/ncee/wwc/PracticeGuide/18).

### Indonesian pre-literacy

- [Winskel & Widjaja (2007), “Phonological awareness, letter knowledge, and literacy development in Indonesian beginner readers and spellers”](https://doi.org/10.1017/S0142716407070026).
  [Repository record](https://researchportal.scu.edu.au/esploro/outputs/journalArticle/Phonological-awareness-letter-knowledge-and-literacy/991012820855302368).
- [IES/What Works Clearinghouse — Foundational Skills to Support Reading for Understanding in Kindergarten Through 3rd Grade](https://ies.ed.gov/ncee/wwc/PracticeGuide/21).
  Its direct intervention evidence concerns kindergarten and early primary
  grades; it is used here only for the model → guided practice progression.
