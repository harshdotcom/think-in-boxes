---
title: "Design a shared editor"
key: Shared editor
lead: "Many people type into one document at the same moment, everybody sees every letter at once, and in the end all screens show the same text. The difficulty is hidden in a small word: position."
hook: "Two pens on one sheet. Bhola wants to strike out the last letter while Juhi writes at the beginning. By the time his pen comes down, the last letter is somewhere else."
links: "crdts: the laws behind the second solution; realtime: how the letters travel; locks: why an old owner must not write any more; event-sourcing: the document is the sum of its changes; command: undo in one program, before it gets hard; d-drive: the design that refuses to merge"
terms: "operational transformation = changing a change so that it still means the same after other changes; revision = the number of a change in the one official order; in flight = sent, but not yet confirmed; presence = who is here, and where the cursors are; snapshot = the whole document at one revision, so that nobody has to replay everything; intention = what the writer wanted, as opposed to the number they sent"
docs: "Making collaboration fast, Google Docs 2010 | https://drive.googleblog.com/2010/09/whats-different-about-new-google-docs.html; Conflict resolution, Google Docs 2010 | https://drive.googleblog.com/2010/09/whats-different-about-new-google-docs_22.html; How Figma's multiplayer technology works, 2019 | https://madebyevan.com/figma/how-figmas-multiplayer-technology-works/; Collaborative Text Editing with Eg-walker, 2024 | https://arxiv.org/abs/2409.14252"
---
```scene alt="A large sheet hangs at night with the words idli 40. Juhi on the left pushes a new 2 in at the front. Bhola on the right strikes out the zero at the end."
const g=night({moon:0}); box(120,50,240,74,'',{fill:'paper'}); text(252,98,'idli  40',{size:36,c:'dark',b:1}); box(134,68,34,38,'2',{fill:'y',size:26}); cross(294,86); juhi(62,g,{look:'r',mood:'happy',pose:'point',hr:[124,g-96]}); bhola(424,g,{look:'l',mood:'happy',pose:'point'}); arrow([100,54],[130,72],{c:'y',bend:-.3});
```

::: why
A letter cannot be on two screens at the same moment: the news needs 20, 100 or 300 milliseconds. Nobody will wait that long for their own letter, so each program shows it **at once**, and tells the others later. Therefore, for some moments, every screen shows a slightly different document. In these moments people go on typing. And what they send is a position, "delete letter 6", which was true *on their screen*. Everything in this design follows from repairing that one number.
:::

::: talk
bhola: Lock the document while I type. Finished!
juhi: And I look at a grey page until you have found the letter "ü"?
bhola: Then lock only my line.
gadbad grin: And who unlocks it when you go to lunch?
:::

## Ask, then count | ask and count | little text, many copies, more cursor than letter

Text with simple formats. Up to 100 people in one document. Own letters appear at once, those of others within half a second. Nothing that was confirmed is ever lost, every old version can be opened, and a short tunnel is no problem. At the peak (assumed): one million documents open, three people in each, one in ten of them typing.

```py run
documents, people, typing = 1_000_000, 3, 0.1
bundles = 2  # a second: letters are sent in small bundles

changes = documents * people * typing * bundles
print(f"open lines            {documents * people:12,}")
print(f"changes in            {changes:12,.0f} a second")
print(f"changes in each       {changes / documents:12.1f} a second")
stored = changes / 3 * 86_400 * 100  # the average is a third of the peak
print(f"to keep, 100 B each   {stored / 1e12:12.1f} TB a day")

busy = 100  # one full document: all type, all move the mouse
print(f"full: letters out     {busy * bundles * (busy - 1):12,} a second")
print(f"full: cursors out     {busy * 10 * (busy - 1):12,} a second")
```

Two surprises. First, one document is tiny work: less than one change a second. A single machine can be the only one who decides about it. So we do not need many machines to agree about **one** document. We need many machines because there are many documents. Second, in a full document the moving cursors make five times as many messages as the letters. And a cursor is worthless after a second, while a letter must be kept for ever. They must not travel the same road.

## The number that was true | positions | "delete number 6" is only true in one version

Both screens show `idli 40`. Juhi writes `2 ` in front. At the same moment Bhola deletes the zero, which on his screen is number 6. His change arrives at Juhi's screen.

```cells alt="Both start with idli 40. On Juhi's screen, 2 and a space were added in front. If Bhola's delete 6 is applied as it is, the space between idli and 40 disappears. It must become delete 8." cw=58
number | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8
Bhola sees | i | d | l | i | · | 4 | 0 {r}
Juhi sees | 2 {y} | · {y} | i | d | l | i | · {r} | 4 | 0 {g}
> red: number 6 on each screen. Green: the letter that he meant. The dot is a space.
```

Done blindly, Juhi's copy becomes `2 idli40`, and Bhola's `2 idli 4`. Two different documents, for ever. His change has to be **transformed**: since two letters came in before his place, 6 becomes 8. This is **operational transformation**, OT for short. Here it is for single letters, complete:

```py run type as=ot hl="if a.who > b.who: || return None"
from dataclasses import dataclass, replace


@dataclass(frozen=True)
class Op:
    who: str
    at: int
    letter: str = ""  # empty: delete the letter at this place


def apply(text: str, op: Op | None) -> str:
    if op is None:
        return text
    rest = text[op.at :] if op.letter else text[op.at + 1 :]
    return text[: op.at] + op.letter + rest


def after(a: Op, b: Op) -> Op | None:
    """The same wish as a, for a text in which b already happened."""
    if b.at > a.at:
        return a
    if b.at == a.at:
        if not a.letter and not b.letter:
            return None  # both deleted the same letter
        if a.letter and not b.letter:
            return a
        if a.letter and b.letter:
            if a.who > b.who:
                return replace(a, at=a.at + 1)
            return a
    return replace(a, at=a.at + (1 if b.letter else -1))
```

There is one law, and it can be tested: whoever comes first, the result must be the same.

```py run after=ot
import random

random.seed(1)


def wish(who: str, text: str) -> Op:
    at = random.randrange(len(text))
    return Op(who, at, random.choice(["", "", "x", "y"]))


for _ in range(100_000):
    text = "idli 40"[: random.randint(1, 7)]
    juhi, bhola = wish("juhi", text), wish("bhola", text)
    one = apply(apply(text, juhi), after(bhola, juhi))
    two = apply(apply(text, bhola), after(juhi, bhola))
    assert one == two, (text, juhi, bhola)
print("100,000 pairs, always the same text")
```

Look at the line with `a.who > b.who`. If two people write at exactly the same place, no answer is right. But both screens must choose the *same* wrong one, so the names decide. With words, bold text, tables and lists the number of pairs grows quickly, and each pair needs its own rule. That is the price of OT, and the reason why few people write one twice.

## One line for each document | one order | one machine numbers the changes, one change in flight

If three people send changes in three orders, transforming gets very hard. So let one machine own the document, and let it **number** the changes. This is how Google described Docs in 2010: the server keeps one list of revisions, and a client never has more than one change on the way.

```seq alt="Bhola and Juhi both have revision 7. Juhi sends insert 2 in front, based on 7. The owner makes it revision 8. Bhola's delete 6, based on 7, arrives. The owner transforms it to delete 8 after revision 8 and makes it revision 9 or 10. Both get what they lack."
actors: b "Bhola" client, o "Owner" app, l "Log" log, j "Juhi" client
note b,j: both at revision 7: idli 40
j ->> o: from 7: insert "2 " at 0
b ->> o: from 7: delete at 6
o -> o: Juhi first: revision 8
o -> l: 8
o --> j: yours is 8
o ->> b: 8: insert "2 " at 0
o -> o: Bhola knew only 7: 6 becomes 8
o -> l: 9
o --> b: yours is 9
o ->> j: 9: delete at 8
note b,j: both at revision 9: 2 idli 4
```

Bhola's own program does the same trick in the other direction: when revision 8 arrives, his own delete is still in flight, so it shifts the *incoming* change past his. Why only one in flight? While he waits, new letters gather in a bundle and are sent together with the next message. The program is always in one of three states:

```state alt="The client is calm. When you type, it sends the change and waits. When you type while waiting, it gathers. When the confirmation arrives while waiting it is calm again. While gathering, the confirmation makes it send the bundle and wait."
[*] @0,0
a: state "Calm" "nothing on the way" @1,0
b: state "Waiting" "one in flight" @3,0
c: state "Gathering" "one in flight, and a bundle" @3,1.4
[*] -> a
a -> b "you type"
b -> a "confirmed" {from=t to=t}
b -> c "you type" {from=r to=r lx=26}
c -> c "you type"
c -> b "confirmed: send bundle" {from=l to=l lx=58}
```

A slow line makes larger bundles, not more messages. That is [backpressure](@backpressure), for free.

::: trap The same letter, twice
The owner writes revision 9, and its "yours is 9" gets lost. Bhola's program comes back on a new line and sends the change again. Without care, two letters are deleted. So each change carries the name of the client and a number of its own, and the owner remembers the last number of each client: seen already, here is your answer. It is the [idempotency key](@idempotency) again, in an unusual coat.
:::

## Give the letters names | names, not numbers | a name stays true wherever the letter goes

The other way: do not repair positions, **abolish** them. Every letter gets a name that never changes, made of a counter and the writer. "Insert 5 after letter 6-juhi" is true in every version. A deleted letter keeps its place in the list, invisible, because someone may still write after it. That is a [CRDT](@crdts) for text.

```py run hl="while self.names[i] > name || self.dead.add"
from itertools import permutations

type Name = tuple[int, str]
START, END = (0, ""), (-1, "")


class Text:
    def __init__(self) -> None:
        self.names: list[Name] = [START, END]
        self.letter = {START: "", END: ""}
        self.dead: set[Name] = set()

    def put(self, after: Name, name: Name, letter: str) -> None:
        i = self.names.index(after) + 1
        while self.names[i] > name:  # the same rule on every screen
            i += 1
        self.names.insert(i, name)
        self.letter[name] = letter

    def cut(self, name: Name) -> None:
        self.dead.add(name)

    def __str__(self) -> str:
        return "".join(self.letter[n] for n in self.names if n not in self.dead)


def typed(word: str, after: Name, start: int, who: str) -> list:
    names = [after, *((start + i, who) for i in range(len(word)))]
    return [("put", *step) for step in zip(names, names[1:], word)]


base = typed("idli 40", START, 1, "menu")
three_people = [
    typed("2 ", START, 8, "juhi"),
    typed("hot ", START, 8, "asha"),
    [("cut", (7, "menu")), *typed("5", (6, "menu"), 8, "bhola")],
]
seen = set()
for order in permutations(three_people):
    text = Text()
    for what, *rest in base + [op for part in order for op in part]:
        getattr(text, what)(*rest)
    seen.add(str(text))
print(seen)
```

Three people, six orders of arrival, one result. No owner had to number anything. (A new letter must have a larger counter than all that its writer has seen, and a letter must not arrive before the one it follows.) The cost is the names: each letter drags along a counter, a writer and perhaps a grave. Real libraries store runs of letters as one entry. The Eg-walker paper of 2024 keeps names only while it merges, and reports a tenth or less of the memory of the best CRDT it was compared with.

::: trade How do all screens become equal?
- OT with an owner | small messages, positions, no graves | one owner must be reachable, a rule for each pair of changes, a long time offline is slow to merge | text, always online
- CRDT | works offline and without an owner, any order of arrival | names and graves, and the text can still read strangely after merging | offline first, notes, devices side by side
- Last one wins, for each property | very little code | two people in one text field: one loses | drawings, forms, boards. Figma wrote in 2019 that it does this for the properties of objects
:::

## Let it grow | boxes | one owner, a log, snapshots, and a lossy road for cursors

```arch alt="The editor grows in five steps: people connected to one server; a gate that sends all people of a document to the same owner; a log that is written before confirming; snapshots so that opening is quick; and a register of owners with leases." gx=70
step "All people of a document talk to one server. It keeps the text in memory and numbers the changes."
u*3: person "Writers" "own letters at once" @0,0
o: app "Owner" "one document, one line" @2,0
u <-> o {till=1}
step "A million documents need many servers. Gate looks at the document in the address, and brings all its people to the same one."
g: gate "Gate" "by document" @1,0
u <-> g
g <-> o
step "Memory forgets. Each change goes into a log first, and only then is it confirmed."
l: log "Changes" "document, revision" @3,0
o -> l "first"
step "Opening a document of 200,000 changes must not replay them all. A worker saves the whole text now and then."
w: worker "Saver" "every 500 changes" @3,1
s: store "Snapshots" @2,1
l -> w
w -> s
s -> o "open: text,\nthen the rest"
step "Who owns document 12? A register with a lease says so, and another server takes over when the owner falls silent."
r: db "Register" "document, owner, until" @2,-1
o -> r "still me"
g -> r "who?" {from=t to=l}
```

**Cursors** take the short road: from the owner's memory to the others, never into the log. Send at most some every second, keep only the newest of each person, and drop them if a line is slow. A lost cursor is repaired by the next one. A cursor is also a position, so it is transformed like a change. And better: in a CRDT it holds on to the *name* of a letter.

::: gadbad Two owners
I stop the owner of document 12 for forty seconds, in the middle of a thought. The lease runs out, another server takes over, and people type happily: revisions 812, 813, 814. Then I let the first one wake up. It has no idea. It still has two people on the line, and gives *their* change the number 812. Now what?
---
Without protection there are two histories, and one of them will be lost: confirmed letters disappear. A clock does not help, because the sleeper may check its lease a moment before it falls asleep. The log must say no. Make `(document, revision)` its **primary key**: a second 812 is refused. The old owner sees the refusal, closes its lines, and its people connect again. Their unconfirmed change is still in their programs and is sent to the new owner. This is a [fencing token](@locks) that costs nothing, because the number was there anyway. Notice the order in step 3: *first the log, then the confirmation*. The other way round, no key could save you.
:::

::: bhola "Who deleted my price?"
"Yesterday the menu said 90. Today it says nothing. Who was it? And give me back yesterday, but keep what Juhi wrote this morning!"
---
The first is a gift: the log has every change with name and time, so you can colour each letter by its writer and show the text at any revision (nearest snapshot before it, then replay). The second is harder. "Back to yesterday" as a whole is a new change that replaces the text, and Juhi's morning is gone from view. To take back only *one* change, build its opposite (insert "90" again), and transform it past everything that came after. That is also how **undo** works with several people: your undo takes back *your* last change, not the last one of all. The bill: the log grows for ever. After some months keep only named versions and one snapshot a day, and tell people so.
:::

## What they may ask next | defend | offline, famous documents, secrets

::: ask Somebody works on a train for a day and comes back. What happens?
Their program holds a bundle of a thousand changes from revision 900, and the document is at 4,000. With OT, each of the thousand passes 3,100 others: millions of steps, and the result can be odd where both rewrote the same sentence. With a CRDT the merging is quicker, but the sentence is as odd as before. No algorithm knows what two people *meant*. For long separations show the difference and let a person choose, as with branches in Git.
:::

::: ask 50,000 people watch one document live. And now?
Watchers do not write, so they need no owner. The owner sends each change once to a [topic](@fan-out), and gates pass it on to their watchers, in bundles of a second. New watchers get a snapshot from a [CDN](@cdn). The owner still serves only the writers, and their number has a limit: many products cap it.
:::

::: ask Can the server be kept from reading the text?
With OT, no: the owner has to look at positions and text. With a CRDT, yes: the server passes on sealed packets, and only the devices merge. You then lose search, previews and checks on the server, and a new device needs the key and the whole history. Permissions still belong on the server: who may send changes at all.
:::

::: draw Transform by hand
The text is `poha`. At the same moment, Juhi inserts `s` at 4, and Bhola deletes number 0. The owner receives Bhola's first. Draw both screens step by step: own change, then the other one, transformed. Do they agree?
---
```cells alt="Juhi's screen: poha, then pohas, then Bhola's delete 0 stays delete 0, giving ohas. Bhola's screen: poha, then oha, then Juhi's insert at 4 becomes insert at 3, giving ohas." cw=62
Juhi: start | p | o | h | a
her own: insert at 4 | p | o | h | a | s {y}
his: delete 0, unchanged | o {g} | h {g} | a {g} | s {g}
Bhola: start | p | o | h | a
his own: delete 0 | o | h | a
hers: 4 becomes 3 | o {g} | h {g} | a {g} | s {g}
```
Only the change *behind* the other one had to move. Bhola's was in front, so it stays as it is.
:::

::: quiz Why may a client have only one change in flight?
- [ ] Because the network would otherwise change the order of its messages
- [x] Because then the owner only has to transform against its own list, and never needs to know what each client has seen in between
- [ ] Because the letters of others would arrive too late
---
Each change says "I am made from revision 7", and that is a state the owner knows. A second one in flight would be made from "7 and my own first change", a state that exists only on that client. And typing does not get slower: your own letters appear at once, and the next bundle grows a little.
:::
