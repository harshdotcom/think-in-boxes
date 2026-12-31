---
title: "CRDTs: data that merges by itself"
key: CRDTs
lead: "Let every copy accept changes at once, even without a connection, and merge later. A CRDT is a data type whose merge always gives the same result, in whatever order and however often the pieces arrive."
hook: "Mumbai counted three, Pune counted two. Each writes only on its own line. So both papers can be laid on top of each other a hundred times, and the sum is always five."
links: "cap: this is what the A choice looks like when it is done well; consistency: eventual, but with a guarantee that all copies end up equal; quorums: what to do with two versions that nobody can order; clocks: tags and counters come from there; d-editor: many people typing in one document"
terms: "CRDT = conflict-free replicated data type, a type whose copies can be changed separately and always merge to the same value; merge = the function that joins two states; G-counter = a counter that only grows, with one number for each copy; PN-counter = two G-counters, one for plus and one for minus; OR-set = a set in which a removal only removes the additions it has seen; tombstone = a note that something was deleted, kept so that old news cannot bring it back; strong eventual consistency = copies that have received the same changes are equal, without asking each other"
docs: "A comprehensive study of Convergent and Commutative Replicated Data Types, Shapiro and others 2011 | https://www.csa.iisc.ac.in/~raghavan/CleanedPods2021/crdt-shapiro-2011-techreport.pdf; Conflict-free Replicated Data Types, an overview, 2018 | https://arxiv.org/pdf/1806.10254; Develop applications with Active-Active databases, Redis documentation | https://redis.io/docs/latest/operate/rs/databases/active-active/develop/develop-for-aa/"
---
```scene alt="Two people hold up counting papers. The left paper says Mumbai 3, Pune 0. The right paper says Mumbai 0, Pune 2. Between them the merged paper says Mumbai 3, Pune 2, and below it a green box: 5."
const g=night({moon:0}); person(52,g,{i:0,look:'r',pose:'give',mood:'happy'}); paper(96,112,88,56,'Mumbai 3\nPune   0',{size:14}); person(428,g,{i:3,look:'l',pose:'give',mood:'happy'}); paper(296,112,88,56,'Mumbai 0\nPune   2',{size:14}); paper(196,48,88,56,'Mumbai 3\nPune   2',{size:14,fill:'y'}); arrow([146,106],[190,78],{bend:-.2}); arrow([334,106],[290,78],{bend:.2}); box(216,g-46,48,36,'5',{fill:'g',size:22}); text(240,g-60,'always',{size:15,hand:1,c:'soft'});
```

::: why
Suppose copies may be changed without asking each other: in two cities during a [cut](@cap), or on a phone in a lift. Later they exchange what they have. The network does not promise much: pieces come late, in another order, or twice. If the result depended on the order of arrival, two copies could receive the same pieces and still end up different, for ever. So we need a way of merging for which **order and repetition do not matter**. That is a property of arithmetic, not of networks. The larger of two numbers has it. The sum of two numbers does not.
:::

## Three laws for merging | merge | order, grouping and repeats must not matter

| Law | In words | `max(a, b)` | `a + b` |
| --- | --- | --- | --- |
| commutative | a with b is the same as b with a | yes | yes |
| associative | the grouping does not matter | yes | yes |
| idempotent | the same piece twice changes nothing | **yes** | **no** |

A type whose merge keeps all three laws, and whose own changes only ever move the state **forward**, is a CRDT. Then copies that have received the same changes are equal. No vote, no leader, no waiting. This is called **strong eventual consistency**. "Strong" does not mean up to date. It means that nobody has to clean up afterwards.

::: predict Two cities count orders, each on its own. When they meet, each sends its total, and the other adds it. What goes wrong when a message is sent twice?
---
Mumbai has 3, Pune has 2. Mumbai receives "2" and has 5. The answer gets lost, so Pune sends "2" again, and Mumbai has 7. Two orders were invented. Sums break the third law, and a [repeated message](@timeouts-retries) is not a rare event but the normal way of dealing with silence.
:::

## A counter with one line for each city | G-counter | write only on your own line, merge by the larger

Do not keep the total. Keep **one number for each copy**, and let each copy raise only its own. To merge, take the larger number on each line. To read, add the lines up.

```cells alt="Mumbai knows Mumbai 3 and Pune 1. Pune knows Mumbai 2 and Pune 2. Merged by the larger number on each line: Mumbai 3, Pune 2, sum 5." cw=110
| Mumbai's line | Pune's line | sum
copy in Mumbai | 3 {g} | 1 | 4
copy in Pune | 2 | 2 {g} | 4
merged, both | 3 {g} | 2 {g} | 5 {y}
> the larger number on a line is always the newer one, because only its owner writes there
```

```py run type as=counter hl="max(self.lines.get"
from dataclasses import dataclass, field


@dataclass
class GCounter:
    me: str
    lines: dict[str, int] = field(default_factory=dict)

    def add(self, n: int = 1) -> None:
        self.lines[self.me] = self.lines.get(self.me, 0) + n

    def merge(self, other: "GCounter") -> None:
        for who, n in other.lines.items():
            self.lines[who] = max(self.lines.get(who, 0), n)

    @property
    def value(self) -> int:
        return sum(self.lines.values())


mumbai, pune = GCounter("Mumbai"), GCounter("Pune")
mumbai.add(3)
pune.add(2)
for _ in range(100):
    mumbai.merge(pune)
pune.merge(mumbai)
print(mumbai.value, pune.value)
```

This is the **G-counter**, where G stands for "grow only". Views, likes, orders of the day.

::: exercise A counter that can go down
Someone takes a like back. If Pune lowers its own line from 2 to 1, the larger number wins at the next merge, and the 2 is back. Build a counter that can also go down, out of what you have.
---
```py run after=counter
@dataclass
class PNCounter:
    plus: GCounter
    minus: GCounter

    def add(self, n: int) -> None:
        (self.plus if n >= 0 else self.minus).add(abs(n))

    def merge(self, other: "PNCounter") -> None:
        self.plus.merge(other.plus)
        self.minus.merge(other.minus)

    @property
    def value(self) -> int:
        return self.plus.value - self.minus.value


a = PNCounter(GCounter("Mumbai"), GCounter("Mumbai"))
b = PNCounter(GCounter("Pune"), GCounter("Pune"))
a.add(5)
b.add(-2)
a.merge(b)
b.merge(a)
print(a.value, b.value)
```
Two counters that only grow: one for plus, one for minus. This is the **PN-counter**. The trick returns everywhere in this field: *never take away, only add the news that something was taken away*.
:::

## A set in which things can be removed | OR-set | a removal only removes what it has seen

A basket on the phone and on the laptop. The phone removes the dosa. At the same time the laptop, which has not heard of it, adds a dosa. Is there a dosa in the merged basket? Neither came first. The type has to decide, in a way that all copies decide alike.

The **observed-remove set** gives every addition its own tag. A removal lists the tags it has *seen*. An addition that it had not seen survives. So "add" wins, and that is what a hungry customer expects.

```seq alt="Phone and laptop both have dosa with tag 1. The phone removes tag 1. The laptop adds dosa with tag 2. They exchange. Both remove tag 1 and keep tag 2, so both have one dosa."
actors: p "Phone" client, l "Laptop" client
note p,l: both have: dosa (tag 1)
p -> p: remove dosa: tag 1 is dead
l -> l: add dosa: tag 2
p -> l: tag 1 is dead
l -> p: tag 2 is new
note p,l: both have: dosa (tag 2)
```

```py run
import random
from dataclasses import dataclass, field
from itertools import count

tags = count(1)


@dataclass
class ORSet:
    added: set[tuple[str, int]] = field(default_factory=set)
    dead: set[tuple[str, int]] = field(default_factory=set)

    def add(self, item: str) -> None:
        self.added.add((item, next(tags)))

    def remove(self, item: str) -> None:
        self.dead |= {(i, tag) for i, tag in self.added if i == item}

    def merge(self, other: "ORSet") -> None:
        self.added |= other.added
        self.dead |= other.dead

    @property
    def items(self) -> list[str]:
        return sorted({item for item, _ in self.added - self.dead})


random.seed(5)
copies = [ORSet() for _ in range(4)]
for _ in range(200):  # changes and merges, in a wild order
    one, other = random.choice(copies), random.choice(copies)
    dish = random.choice(["dosa", "idli", "vada", "thali", "poha"])
    random.choice([one.add, one.remove, one.remove])(dish)
    if random.random() < 0.3:
        one.merge(other)
for a in copies * 2:  # in the end everybody hears everything
    for b in copies:
        a.merge(b)
for copy in copies:
    print(copy.items, "from", len(copy.added), "additions")
```

Four copies, 200 changes and random merging, and all agree in the end. (Joining two sets keeps all three laws, that is the whole secret.) In a real system a tag is the name of the copy plus a counter, so that no two copies make the same one.

::: gadbad The dosa that would not die
"All these dead tags cost memory," says a new colleague, and deletes `dead` every night. A tablet was in a drawer for two weeks. I put its plug in. What happens?
---
The tablet still has "dosa, tag 1" and has never heard that tag 1 is dead. Now nobody else remembers it either. The merge brings the dosa back, on every device. The notes about dead tags are called **tombstones**, and they may only go when **every** copy has seen them. Redis does this in its geo-distributed databases: a tombstone goes only after all of them have observed the deletion. The cost: one copy that stays away stops the cleaning for all. So give copies a limit: who is away longer than 30 days must start again from a fresh copy.
:::

## The family | types | counters, sets, values, maps, text

```tree alt="The family of CRDTs: values with last writer wins or keep all, counters G and PN, sets grow-only and OR, maps built of the others, and sequences for text."
CRDTs {y}
  one value {b}
    last write wins : loses one
    keep both : somebody picks
  counters {g}
    G-counter : only up
    PN-counter : up and down
  sets {o}
    grow only : no removal
    OR-set : add wins
  sequences {v}
    lists and text : editors
```

Maps are built from these: a basket is a map from dishes to PN-counters. Even "last write wins" is a CRDT: the larger time stamp wins, and this keeps all three laws. That shows how little the word promises. Copies that agree have not necessarily kept what you wanted.

::: deep What travels between the copies?
**The whole state**, as in the code above. It may be lost, doubled or reordered, but it gets large. **Only the operations** ("add dosa, tag 2"): small, but now the network must deliver each one, usually once and with causes before effects. **Deltas**: only the part of the state that has changed since last time, merged like a state. This joins the advantages of both, and many newer systems work this way.
:::

## Where they fit, and where not | fit | all copies agree, but nobody checked a limit

A CRDT guarantees that copies become **equal**. It does not guarantee that a **rule** holds. "The stock never goes below zero" is a rule about all copies at one moment, and at this moment they do not talk.

::: trade May this data be changed in several places at once?
- One leader or a majority | rules hold: no negative stock, each name only once | waiting, and refusals during a cut | money, seats, stock, permissions
- CRDT | always writable, also offline; no conflict is ever lost by accident | more memory, tombstones, and results that may surprise | baskets, likes, presence, notes, drawing boards, text
- Last write wins | very small and simple | one of two changes disappears in silence | a value that only one person changes, or nobody misses
:::

They are in use: Redis offers them for databases in several regions, where counters add up and sets merge. Riak and Akka have them too. Editors in which several people type use relatives of the sequence type, as you will see in [the editor design](@d-editor).

::: bhola Stock without waiting
"Make the stock a CRDT! Then both cities can always sell." One thali is left, the cable is cut, and both sell it. What does the counter say after the merge? What can you offer him?
---
Both copies say **-1**, in perfect agreement. The type did its job, the rule was broken. Offer him the shares from [CAP](@cap): each city owns some thalis and may sell only those. A share can be moved to the other city while the cable works. This too exists as a data type, called a bounded counter. Or offer him the honest way: sell, find -1 after the merge, and let the software write the apology.
:::

::: draw The basket of a family
Three phones share one basket. One person adds two dosas, another adds one, a third one removes the idli, all in a train tunnel, where the phones cannot talk to each other. Draw what each phone stores and what they have after the tunnel. Which type do you use for "how many"?
---
```cells alt="Rows for three phones. Phone A stores dosa plus 2, phone B dosa plus 1, phone C the dead tag of idli. After merging everyone has three dosas and no idli." cw=104
| dosa, plus | dosa, minus | idli, tag 7
before | _ | _ | alive {g}
phone A | A: 2 {g} | _ | alive
phone B | B: 1 {g} | _ | alive
phone C | _ | _ | dead {r}
after | A: 2, B: 1 {y} | _ | dead {r}
> 3 dosas, no idli, on all three phones
```
If "how many" were one value with last write wins, the result would be 2 or 1, depending on somebody's clock. With a counter for each dish, the wishes add up. But is that what they *meant*? If each was hungry, three is right. If both were thinking of the same evening meal for all, there is now one too many. No data type knows what people mean. Show the merged basket before they pay.
:::

::: quiz Which of these can be used as the merge of a CRDT?
- [ ] The sum of both numbers
- [ ] The average of both numbers
- [x] The larger of both numbers
- [ ] The number that arrived last
---
The sum changes when a message is repeated. The average depends on the grouping. "Arrived last" differs from copy to copy. The larger number does not care about order, grouping or repetition.
:::
