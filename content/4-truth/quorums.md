---
title: "Quorums: ask enough copies to meet the truth"
key: Quorums
lead: "Write to some of the copies, read from some of the copies, and make the two groups so large that they must share at least one member. That one has seen the newest value. Three small numbers decide how fast, how safe and how available this is."
hook: "Juhi does not have to ask all three. If two of them wrote the new price down, then any two she asks include one who knows it."
links: "replication: this is replication without a leader; cap: a small quorum answers more, a large one is more often right; consensus: a majority that agrees on order, not only on values; clocks: how copies tell which value is newer; d-kv-store: a whole store built on these three numbers"
terms: "quorum = the number of copies that must take part for an operation to count; N = how many copies of each item exist; W = how many must confirm a write; R = how many must answer a read; read repair = a reader who notices an old copy brings it up to date; hinted handoff = a stand-in keeps a write with a note for whom it is meant; sloppy quorum = a quorum in which stand-ins count; anti-entropy = copies compare themselves in the background and exchange what is missing"
docs: "Dynamo: Amazon's Highly Available Key-value Store, SOSP 2007 | https://www.cs.princeton.edu/courses/archive/fall15/cos518/papers/dynamo.pdf; Dynamo-style architecture, Cassandra documentation | https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html; Hints, Cassandra documentation | https://cassandra.apache.org/doc/latest/cassandra/managing/operating/hints.html"
---
```scene alt="Three databases stand in a row. Two show the price 140, the third still shows 120. Juhi says: any two of you, please."
const g=night({moon:440}); juhi(66,g,{look:'r',pose:'point',mood:'happy',say:'Any two of\nyou, please!'}); for(const [x,t,m] of [[190,'140','happy'],[300,'140','proud'],[410,'120','calm']]) { ledger(x,g,{look:'l',mood:m,k:.9}); box(x-27,g-132,54,28,'₹'+t,{fill:t==='140'?'g':'y',size:16}); }
```

::: why
If a write has to reach **all** copies, one dead copy stops every write. If it has to reach only **one**, a reader who asks another copy sees the old value. The way between comes from counting. Put 3 copies in a room, let 2 of them learn something, then let someone ask 2 of them. Two groups of 2 do not fit into a room of 3 without sharing a person. This is true whichever copies are asked, and whichever one is asleep. No leader is needed for it, and nobody has to know who is alive.
:::

## The groups must overlap | R + W > N | then every read meets the newest write

**N** is the number of copies of one item, **W** how many must confirm a write, **R** how many must answer a read. The rule is **R + W > N**.

```cells alt="Three copies. The write reached copies one and two. The read asked copies two and three. Copy two is in both groups." cw=92
copies | copy 1 | copy 2 | copy 3
write 140, W = 2 | 140 {g} | 140 {g} | 120
read, R = 2 | _ | 140 {y} | 120 {y}
> the reader gets two answers and takes the one with the higher version: 140
```

The reader sends its question to all three and takes the first two answers. They may differ. Each value carries a **version**, and the higher one wins. The common setting is N = 3, W = 2, R = 2, also in Amazon's Dynamo (2007), the store that made this design famous.

::: sim quorum Turn the three dials
Write a new price, then read 1,000 times. Find a setting that gives old prices although no copy is down, and one that never does. Then stop a copy: which settings still read and still write?
:::

## What the dials do | N, R, W | small waits less, large is right more often

You wait for the **slowest member of your quorum**. If you ask three copies and need one answer, you get the fastest. If you need all three, you get the slowest. The next program counts both effects, with an invented spread of answer times, and with copies that are each up 99% of the time, independently of each other.

```py run
import random
from math import comb

random.seed(2)
N, UP = 3, 0.99


def chance(need: int) -> float:
    return sum(
        comb(N, k) * UP**k * (1 - UP) ** (N - k) for k in range(need, N + 1)
    )


rounds = [
    sorted(random.lognormvariate(1.6, 0.9) for _ in range(N))
    for _ in range(100_000)
]
print("need  works        p50      p99")
for need in (1, 2, 3):
    times = sorted(r[need - 1] for r in rounds)
    p50, p99 = times[50_000], times[99_000]
    print(f"{need}     {chance(need):.4%} {p50:5.1f} ms {p99:5.1f} ms")
```

| Setting for N = 3 | Reads | Writes | Overlap? |
| --- | --- | --- | --- |
| W = 3, R = 1 | fast, survive two dead copies | one dead copy stops them | yes |
| W = 2, R = 2 | survive one | survive one | yes |
| W = 1, R = 3 | one dead copy stops them | fast, survive two | yes |
| W = 1, R = 1 | fast | fast | **no**: old values possible |

The last row is not a mistake. For a counter of likes it is a good choice, and many stores let you choose for each request.

::: predict You have W = 1 and N = 3. The one copy that confirmed the write burns down a second later, before it told the others. What is lost?
---
The write, for good, although the customer was told "saved". W is not only about reading fresh values. It is also the number of copies that are **known to exist** when you say "done". For anything that must not be lost, W = 1 is wrong even if nobody ever reads quickly.
:::

## Bringing the late ones up to date | repair | by readers, by neighbours, by night

A copy that slept has holes. Three things fill them.

```seq alt="A reader asks three copies. Two answer 140 version 8, one answers 120 version 7. The coordinator gives the customer 140 and then writes version 8 to the late copy."
actors: c "Customer" client, k "Coordinator" app, a "Copy 1" db, b "Copy 3" db
c -> k: price?
k -> a: price?
k -> b: price?
a --> k: 140, version 8
b --> k: 120, version 7
k --> c: 140
k ->> b: write 140, version 8
note b: healed by a reader
```

- **Read repair**: a reader who sees two versions writes the newer one back. Good for popular items, useless for those that nobody reads.
- **Hinted handoff**: while a copy is away, somebody keeps its mail. See below.
- **Anti-entropy**: in the background, two copies compare everything they have. To avoid sending it all, they compare hashes of whole ranges first, and look closer only where the hashes differ. The tree of hashes is called a **Merkle tree**.

::: deep Which version is newer?
With one leader, versions are numbers: 7, 8. Without a leader, two customers may write at the same time to different copies, and then neither value is "newer".

*Last write wins* takes the one with the later clock time. Cassandra does this. It always finds a winner, and the other write disappears without a sound, although its author was told "saved". It also trusts [clocks](@clocks), so the clocks must be kept in step.

*Version vectors* can say "these two happened side by side". Then the store keeps both and gives them to the application, which must merge them. Dynamo did this for shopping baskets. In the 24 hours that its authors measured, 99.94% of requests saw exactly one version. A type that knows how to merge itself is a [CRDT](@crdts).
:::

## When the right ones are away | sloppy quorum | a stand-in takes the write, with a note

Copies 2 and 3 are unreachable. With W = 2 the write would have to be refused. Dynamo did not want to refuse a basket, so it lets other machines stand in.

```arch alt="In step one the coordinator reaches copy 1, but copies 2 and 3 are cut off. In step two, a stand-in takes the write with a note for copy 2, so two have confirmed. In step three copy 2 is back and receives its mail."
step "The write reaches copy 1. Copies 2 and 3 do not answer. One confirmation is not enough."
k: app "Coordinator" "wants W = 2" @1,0
a: db "Copy 1" "140" @0,1
b: db "Copy 2" "120" @1,1 {till=2}
c: db "Copy 3" "120" @2,1
k -> a "saved" {hv}
k -x b {till=2}
k -x c {hv}
step "Machine 9 owns other data. It takes the write in a separate drawer, with a note: for copy 2. Now two have confirmed."
s: db "Machine 9" "140, for copy 2" @3,1 {c=v dy=14}
k -> s "saved" {hv fo=-10}
step "Copy 2 is back. Machine 9 hands over the mail and empties its drawer."
b2: db "Copy 2" "140" @1,1
s ~> b2 "hinted\nhandoff" {from=b to=b}
```

Now two machines hold the value, so it is not easily lost. But a reader who asks copies 2 and 3 meets **nobody** who knows it: the overlap is gone, although R + W > N on paper. That is the meaning of *sloppy*. It is a decision for availability, the A in [CAP](@cap).

Products differ here, so read the manual. Cassandra also leaves hints for absent copies, by default for three hours, and calls them "best effort". They do not replace a real repair. Only the weakest setting for writes, `ANY`, is satisfied by a hint alone.

## Why this is still not one copy | the gap | a write takes time, and reads fall into it

Many books say: R + W > N gives strong consistency. Look closer. A write is not a moment, it is three messages on their way.

```seq alt="The writer sends 140 to three copies. It has reached only copy 1. Asha reads copies 1 and 2 and sees 140. After her, Ravi reads copies 2 and 3 and sees 120. Then the write arrives at copies 2 and 3."
actors: w "Writer" app, a "Copy 1" db, b "Copy 2" db, c "Copy 3" db, r "Readers" client
w -> a: 140
r -> a: Asha asks copies 1 and 2
note r: Asha sees 140
r -> b: Ravi asks copies 2 and 3, later
note r: Ravi sees 120
w -> b: 140, a little late
w -> c: 140, a little late
```

All rules were kept: W = 2, R = 2, N = 3. Still, Asha saw the new price, and **after her** Ravi saw the old one. That is not [linearizable](@consistency). The overlap promises something only about writes that are **finished**.

Three more gaps: a write that failed halfway stays on the copies that it reached. Last write wins can prefer the wrong value if clocks differ. A sloppy quorum has no overlap at all.

The gap in the picture can be closed: before a reader answers, it writes the newest value back to a majority and waits. Then whoever comes later must meet it. This costs a second round trip for each read. For "set the value only if it is still 7", even that is not enough, and you need the copies to agree on an **order** of operations. That is [consensus](@consensus).

::: trade Copies without a leader, or with one?
- Quorum without a leader | no pause when a machine dies, any copy takes writes | writes side by side need a rule for merging, and no "only if" writes | baskets, sensor data, very many writes
- A leader chosen by a majority | one order for everything, "only if" works | a pause of seconds while a new leader is chosen | money, stock, anything with rules
- Leader with lazy copies | fast writes, simple | a few seconds of writes can be lost when the leader dies | [replication](@replication), with a price you know
:::

::: gadbad The write that failed, and did not
N = 3, W = 2. A new price reaches copy 1. Copies 2 and 3 do not answer in time, so the coordinator tells Bhola: "Failed". An hour later all copies are awake. What is the price?
---
Perhaps the new one. Copy 1 still has it, with the higher version. The next reader who meets copy 1 returns it, and read repair spreads it to the others. "Failed" meant "**not confirmed**", not "not done". There is no rollback here, unlike in a [transaction](@transactions). So a failed quorum write must be repeated until it succeeds, or overwritten with a newer value. And the repeat must be harmless, which you know how to do.
:::

::: draw Five copies in three cities
Dabba keeps order data with N = 5: two copies in Mumbai, two in Delhi, one in Pune. Choose R and W so that reads and writes survive the loss of any one city. Draw it, and mark what is left when Mumbai burns.
---
```arch alt="Five copies: two in Mumbai, which is lost, two in Delhi and one in Pune. The three that are left are enough for W equals three and R equals three."
group "Mumbai: lost" {c=r} : a b
group "Delhi" : c d
group "Pune" : e
a: db "1" @0,0 {x}
b: db "2" @1,0 {x}
c: db "3" @2,0 {c=g}
d: db "4" @3,0 {c=g}
e: db "5" @4,0 {c=g}
n: note "3 of 5 left: W = 3 and R = 3 still work" @2,1
```
W = 3 and R = 3: 3 + 3 > 5. When the largest city is lost, three copies are left, and that is a quorum. Now try it with two cities instead of three: whichever way you divide five copies, one city holds at least three, and losing it stops you. **Surviving the loss of a place takes three places.** The price: every write from Mumbai has to wait for Delhi or Pune.
:::

::: quiz N = 5 and W = 2. How large must R be, so that a read meets every finished write?
- [ ] 2
- [ ] 3
- [x] 4
- [ ] 5
---
R + 2 > 5 gives R = 4. Three readers could be exactly the three copies that did not get the write.
:::
