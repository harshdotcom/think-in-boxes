# How a lesson is written

One file per lesson, `content/<n>-<part>/<id>.md`. The order is in `tools/course.mjs`. **A lesson may only use ideas from lessons before it**, and links to others as `[text](@lesson-id)`. Read these three first, they are the measure: `content/3-kept/caching.md` (a building block), `content/11-act/strategy.md` (a code lesson), `content/7-designs-out/d-shortener.md` (a whole design).

The reader is a working engineer who learns from first principles, for real work and for interviews. English may be their second language. They want breadth **and** depth, exactness, many kinds of drawings, and fun. They should **do** something every few minutes: predict, draw, choose, break, fix.

## The story

**Dabba** is a lunch-box delivery company in Mumbai (a *dabba* is a lunch box, a box of stacked steel tiers). It began with one kitchen and 40 orders a day. Use these numbers, so that all lessons agree:

| | One kitchen | One city | Ten cities |
| --- | --- | --- | --- |
| Orders a day | 40 | 40,000 | 4,000,000 |
| Orders a second at the lunch peak | below 1 | 10 | 1,000 |
| Page and menu reads a second at the peak | 1 | 500 | 50,000 |
| Kitchens | 1 | 1,000 | 20,000 |
| Riders at work | 2 | 2,000 | 100,000 |

Prices in rupees (₹). A lesson may invent other examples when they fit better (a bank, a cinema, a chat), and a whole design in parts 7, 13 and 16 is about its own product.

The cast, in drawings, in `talk` blocks and in the text, always true to what they stand for:

- **Juhi** (she) designs. Curious, precise, draws before she builds. She is the learner's side. A pencil behind her ear.
- **Bhola** (he) runs the kitchen and pays for everything. Warm, impatient, "one more thing". He brings the *requirements*, and the changes that test a design.
- **Gadbad** (it), a small red imp whose name means mess. Pulls cables, loses messages, stops clocks, asks nasty questions. Never evil, always instructive. It is *failure*.
- **Gate** (load balancer, gateway), **Hands** (servers: many, equal, remember nothing), **Sticky** (cache: quick, proud, sometimes out of date), **Ledger** (database: careful, slow, never forgets), **Patience** (queue: calm, keeps things in order), **Maybe** (AI model: fluent, friendly, sometimes wrong, and does not know when). These have no he or she: use "it".

Use the cast where they explain something, with a light hand. A joke must also teach. No clowning in the middle of a proof.

## Words

Short plain sentences. British spelling. "You". Explain a term in the sentence where it first appears, and give its usual English name in **bold**, because the reader will meet it in interviews. **No long dashes** (use a comma, a colon or two sentences). No "simply", "just", "obviously", "easy", "powerful", "robust", "leverage", "delve", "dive". No heading that is a pun nobody can decode. Say what is true, with its limits: which product, which version, which assumption. "Usually" only if it is so.

**Numbers.** A number is one of three things: calculated in the lesson (show the sum), taken from a page in `docs` (then you opened that page and it says so), or an assumption (then call it one). Never invent a measurement. When you say how a real company does something, link its own paper or engineering post and say the year; open it with WebFetch and read that it says what you claim. Prefer papers, standards, official manuals and engineering blogs to tutorials. If you cannot open the source, do not make the claim. Never copy sentences, code or diagrams from a source.

**Every real choice has a price.** When there is more than one good answer, use a `trade` block and say what each costs. Do not crown a winner without saying for whom.

## Front matter

- `title`; `key` (one to three words, at most 18 letters); `lead` (one or two sentences: what it is and why one needs it). In quotes if it contains a colon.
- `hook`: one or two sentences under the opening picture that tie it to the idea. The comparison must be **true in the way that matters**.
- `links`: 3 to 5 cross-connections, `id: why they belong together; id: ...`. No semicolon or colon inside a reason. At least one that crosses to another part.
- `terms`: `word = short meaning; ...` for the words this lesson introduces. They become the glossary.
- `docs`: `Title | https://...; ...`, one to four primary pages. You opened each of them.
- `wide: 1` only when a table or drawing needs the full width.

## Body

1. ` ```scene alt="..." ` first: the hook picture (480 by 270).
2. `::: why` ... `:::`: the **first principle**. Which fact about machines, networks, money or people makes this necessary? Reason from the ground up in 3 to 7 sentences. Not a definition.
3. Usually a `::: talk` of 3 to 5 lines, that raises the question of the lesson. Not in every lesson, never longer.
4. Four to six sections: `## Heading | keyword | what to say from memory`. Keyword at most 22 letters, the sentence at most 65. These become the tiers of the lunch box at the end, so they must be worth remembering on their own.
5. Along the way, where they teach most: drawings (3 to 7 in a lesson, of **different kinds**), code that runs, `trade`, `sim`.
6. At least three of these: `predict`, `gadbad`, `bhola`, `draw`, `exercise`, `trap`. HLD lessons should have a `gadbad`, LLD lessons a `bhola`. `draw` is the heart of this course: use it often.
7. `::: quiz` last (one, sometimes two): options `- [ ]` / `- [x]`, exactly one right, not always in the same place, `---`, why.

No recap and no closing words: the build makes the recap. 9 to 13 KB for a lesson, 12 to 16 KB for a whole design. Depth means: how it really works inside, what the numbers are, where it breaks, what people do instead. Not more adjectives.

Whole designs (`d-`, `a-`): ask, count (run the sums in Python), contract, data, the design **growing in steps** (`arch` with `step`), one or two deep dives into what is hard in *this* system, a `gadbad`, a `bhola`, a section "What they may ask next" with three `ask` blocks, a `draw`, a quiz. Whole designs in code (`o-`): ask, name the objects, class diagram, the behaviour (a `seq` or `state`), the code in two to four pieces that run (`as=`/`after=`), a test or two that could fail, a `bhola` that the design survives with small changes, `ask` blocks, quiz.

## Blocks

`::: why`, `::: idea Title` (one coloured box, at most one in a lesson), `::: note Title`, `::: trap Title` (the mistake people really make), `::: deep Title` (closed, for the curious: a proof, an inside view), `::: ask Question` (a question with its answer folded away).

With an answer after `---`: `::: predict Question`, `::: exercise Title`, `::: draw Title`, `::: gadbad Title`, `::: bhola Title`, `::: quiz Question`.

`::: talk`: each line `who mood: words`. Moods: calm happy sad angry worried shock doubt laugh grin sleep dizzy proud love. Juhi stands on the right.

    ::: trade Which redirect?
    - 301 | what you get | what you pay | choose it when
    :::

`::: sim name Title` with one or two sentences on what to try. The machines: `queueing` (busy share and waiting time), `nines` (availability in a row and side by side), `estimate` (back of the envelope), `balancer`, `cache`, `ring` (consistent hashing), `bloom`, `quorum`, `raft`, `partition` (CAP), `retries`, `bucket` (rate limits), `geogrid`, `race` (two threads, you choose the order), `lift` (elevator scheduling), `patterns` (find a pattern by questions), `tokens` (what an LLM answer costs), `batching`, `nearest` (vector search), `bench` (a small Dabba you can load and break). Each belongs to one lesson.

## Drawings

The build draws them. Boxes make room for their words by themselves. Colour means the same everywhere: **n** cream = people and devices, **b** blue = the way in, **g** green = work, **y** yellow = memory and what matters now, **o** orange = storage, **v** violet = waiting, **m** mint = a model that guesses, **r** red = broken or wrong, grey dashed = not ours. Every drawing has `alt="what one sees, in a sentence"` and may have `cap="..."`. Use `\n` inside quotes for a new line. Text only in letters of the fonts: no arrows or emoji (₹ ≤ ≥ ≠ ≈ × work). At most 6 columns, or it gets too small.

**arch** (systems), **flow** (decisions), **state**, **usecase**: boxes on a grid, `name: kind "Title" "small text" @column,row {options}`. Halves are allowed (`@2.5,1`), also negative, but boxes need a full column between them.

    ```arch alt="..."
    group "Region Mumbai" : a db
    u: client "Customer app" @0,0
    a*3: app "Order service" "keeps nothing" @1,0
    db: db "Ledger" "orders" @2,0
    q: queue "Patience" @2,1
    u -> a "HTTPS"
    a -> db "write"
    a ~> q "later" {from=b to=l}
    ```

Kinds: client web person car box; dns cdn gate auth shield; app worker cron tool; cache; db blob search store vector; queue log topic; model gpu; ext monitor. For flow: start end step ask io sub err ok. State: state final bad, and `[*] @0,0` for the beginning. Use cases: actor, case. Data flow: proc (process), keep (store), ext. Components and packages: comp pack (as kinds of box in an `arch` fence). Also note. `a*3` draws a pile.
Arrows: `->`, `~>` (dashed: later, asynchronous), `<->`, `--` (line), `-x` (broken). Options on an arrow: `{from=r to=t}` (sides l r t b), `{hv}` or `{vh}` (one corner), `{straight}`, `{mid=20}` (move the bend), `{lx=10 ly=-8}` (move the words), `{c=r}`, `{hot}`. On a box: `{hot}` (red), `{c=y}`, `{x}` (crossed out), `{icon=lock}` (phone web person gate dns cdn app worker cache blob search log model gpu ext lock monitor cron file mail vector tool box shield car), `{dx= dy=}`. `gx=80 gy=60` on the fence line gives more room.

**Growing**: `step "One sentence."` starts a step; all that follows belongs to it. Everything stays, unless it has `{till=2}` (gone after step 2). The page gets Next and Back, so tell a story: one new box, one reason.

**state** drawings can be driven by the reader if the arrows have words (events) and there is a `[*] -> first`.

**class**: `class Order @0,0`, then its lines: `- id: str` (private), `+ total() -> Money` (public). Also `interface`, `abstract`, `enum`, `object`. Relations: `A --|> B` inherits, `A ..|> B` implements, `A *-- B "lines" {a=1 b=1..*}` owns (diamond at A), `A o-- B` has, `A --> B "uses"`, `A ..> B` depends for a moment. Put parents above children (row 0, then row 1).

**er**: `table orders @1,0`, lines `id bigint PK`, `customer_id bigint FK`; relations `customers 1--0..* orders "places"` with 1, 0..1, 1..*, 0..* on each side.

**seq**: `actors: a "App" client, s "Order service" app, d "Ledger" db`, then `a -> s: text`, `s --> a: answer`, `s ->> q: does not wait`, `s -x a: lost`, `s -> s: does something`, `note a,s: text`, `alt condition` / `else other` / `end`, also `loop`, `opt`, `par`; `... time passes`; `busy s` / `free s`. The page can play it message by message (`still` on the fence line turns that off).

**time** (`unit=ms max=300`): `"DNS" 0..20 "20 ms" b` (row, from..to, words, colour); a second bar in the same row: `40..60 "again" b`; a mark `at 190 "first byte"`.

**chart** (`x="..." y="..." max= xmax= min= ylog xlog h=300`): `fn y 0..99: x/(100-x) "name"` draws a formula of x, `line b: 0,1 10,4 20,9 "name"` draws points, `at x 80 "80%"`, `at y 5 "limit" r`; or bars: `bar "Memory" 100 y "100 ns"`.

**ring**: `arc 40 160 g "B owns these"`, `node "A" 40 b "machine A"`, `key "order 7" 100` (degrees, 0 at the top). **tree**: indentation of two spaces; `10 | 20 {hot}` is a node with cells; `Text : note below`; colours `{g}`. **cells**: rows of memory, logs, files: `label | a | b {y} | _ | ...`, a line `> note`; `{w=2}` a wider cell. **layers** (`shape=pyramid`): `"Title" "what it does" y`. **quad** (`x="cheap|dear" y="slow|fast"`): `"Memory" .9 .9 y`.

**scene** (480 by 270; `w= h=` for others): a few JavaScript calls. y grows downwards. Begin with a place that returns the ground: `const g=night()` (outside, for HLD), `room({lamp:240})` (inside, for LLD), `fog()` (AI); options `{y:210}` for a higher ground, `{moon:0}`, `{k:.6}` lower houses.
- People and boxes stand on their feet: `juhi(x,g,{...})`, `bhola`, `gadbad`, `gate`, `hands`, `sticky`, `ledger`, `patience`, `maybe`, `person(x,g,{i:0..4})`. Heights: people 125, Bhola 134, Ledger 95, Gate 104, Hands 67, Sticky 80, Maybe 101, Gadbad 76, Patience 57 (and about 142 wide, x is its middle). Options: `look` 'l' 'r'; `mood`; `pose` stand point up cheer hips shrug hold carry think wave push give cross; `say` (speech, `\n` for lines) or `think`; `sx`, `sy` move the bubble; `hold:'word'`; `dabba:'B7'`; `k` size; `up` height above the ground; `label`; `hr:[x,y]` puts a hand somewhere. Also: hands `n:1`, gadbad `cut:1` (pliers), sticky `fast:1`, patience `items:[1,2,3], slots:4`. They return `{hl, hr, head, top}`.
- Things: `dabba(x,g,{code,n,k,c})`, `phone(x,g,'text')`, `box(x,y,w,h,'text',{fill:'paper'|'y'|'b'|'g'|'o'|'v'|'m'|'r'|'steel'|'dark'})`, `sign(x,g,'text',{h})`, `paper(x,y,w,h,4 or 'lines')`, `table(x,g,w)` returns its top, `shelf(x,y,['A',['B','y'],null])`, `clock(x,y,r)`, `door(x,g,{open,label})`, `scooter(x,g)`, `gear(x,y,r)`, `lock(x,y)`, `key(x,y)`, `cable([x,y],[x,y],{cut:1})`, `house(x,g,w,h)`, `spark`, `cross`, `tick`, `arrow([x,y],[x,y],{bend,label,c,dash})`, `line(x1,y1,x2,y2,{c,dash})`, `path(d,{c,fill})`, `circle(x,y,r,{fill})`, `text(x,y,'words',{size,c,b})`, `bubble(cx,top,'text',[tox,toy])`. Colours c: ink soft r g b y o v m.
- Text at least 13. Leave air. Bubbles need 45 above a head. A picture must be understood in two seconds and remembered for a year: **one** idea, few things, no paragraph inside it. Never draw a known character, mascot or logo.

**strip**: a comic of 2 to 4 panels (300 by 230 each), split by a line `---`; each panel may begin with `cap: one sentence under it`. Good for a story with a before and an after: a lost message, a race, a refactoring. In a panel the ground is at about 200 (`night({y:200})`), and two or three figures fit.

Use the whole range over a part: do not make every lesson out of `arch` and `seq`.

## Code

Python 3.13, standard library only, typed, in the form of `ruff format` with lines under 78. Every ` ```py run ` really runs (no network), is checked by mypy and ruff, and the page shows what it printed. **Never write an output by hand**; when the text talks about a result, check it. Under 5 seconds. Use today's Python: `list[int]`, `X | None`, `Protocol`, `dataclass`, `StrEnum`, `match`, `type`, `Self`, `@override`.

- `as=name` names a block, `after=name` runs that block silently first, as in a notebook. Use it to show a program in pieces. `file=shop.py` with `with=shop.py` gives a block as a real file.
- `error="ValueError"` must stop with this error. `wrong` marks code that runs but is bad on purpose. `notype` skips mypy (only where the missing types are the point). `vary` when the output differs each time (times, threads). `quiet` hides the output. `type` lets the reader type the block by hand (one short important block in a lesson, under 25 lines). `hl="text in a line || other text"` marks lines.
- ` ```sql run ` runs in a fresh PostgreSQL 16; `file=schema.sql` and `with=schema.sql`; `fails` when an error is the point; ` ```sql run sessions with=schema.sql ` with lines `A> ` and `B> ` shows two people at once, and who waits.
- Only shown: `http`, `json`, `yaml`, `proto`, `text`, `sh plain`, `py plain`.
- HLD lessons need little code: a calculation, a small model of the mechanism (a ring, a log, a bucket). LLD lessons live from code.

## Check

    node tools/verify.mjs <ids> --show                              runs the new examples and prints what they printed
    node tools/build.mjs --draft --out=/tmp/d-<you> --only=<ids>    warnings about your lessons

"No page called x" is fine while that lesson is not written yet. Open the page in a browser and **look at every drawing**: are words legible, is anything covered, does the arrow go where the text says? Then read your lesson once as the reader, and once as a hostile expert.
