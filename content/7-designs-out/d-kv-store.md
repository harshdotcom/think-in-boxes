---
title: "Design a key-value store that never says no"
key: Key-value store
lead: "Put a value under a key, get it back, on fifty machines of which one is always broken. Amazon's Dynamo paper from 2007 joined six known ideas into one store that takes every write. You will join them again, and see where each one is needed."
hook: "The basket has three keepers. One is asleep, and still the customer hears \"kept\" at once. Later the two who were awake tell the third."
links: "consistent-hashing: which machine owns a key; quorums: how many copies must answer; lsm-trees: what each machine does with its own disk; clocks: how to see that two writes knew nothing of each other; crdts: values that can merge themselves; d-drive: keeps its list of files in a store of the other kind, with a leader"
terms: "coordinator = the machine that takes a request and speaks with the copies; preference list = the machines that should hold a key, in order, with spare ones behind; sibling = one of several versions of a value that were written without knowing each other; context = the version note that a reader gets and gives back with the next write; Merkle tree = a tree of hashes in which two copies find their differences with few messages; gossip = each machine tells a random other one what it knows"
docs: "Dynamo: Amazon's Highly Available Key-value Store, SOSP 2007 | https://www.cs.princeton.edu/courses/archive/fall15/cos518/papers/dynamo.pdf; Dynamo-style architecture, Cassandra documentation | https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html; Amazon DynamoDB, USENIX ATC 2022 | https://usenix.org/system/files/atc22-elhemali.pdf"
---
```scene alt="Three databases stand in a row. The first two hold a lunch box with the label basket 7. The third one sleeps. A customer looks happy because the first says: kept."
const g=night({moon:240}); person(56,g,{i:1,look:'r',mood:'happy',pose:'give'}); ledger(180,g,{look:'l',mood:'happy',k:.95,say:'Kept!',sx:-6}); ledger(296,g,{look:'l',mood:'calm',k:.95}); ledger(414,g,{look:'l',mood:'sleep',k:.95}); dabba(238,g,{code:'7',k:.95,c:'y'}); dabba(355,g,{code:'7',k:.95,c:'y'}); box(376,40,80,28,'later',{fill:'v',size:15}); arrow([414,70],[414,108],{c:'v',dash:1});
```

::: why
One machine with one disk will break, and you do not know when. So a value must lie on several machines. But a message to several machines never arrives everywhere at the same moment, and with fifty machines one of them is *always* restarting, slow or dead.

If a write must wait until all is well, it will often wait. If it may go on without the absent ones, the copies differ for a while. This design chooses the second, everywhere, and then pays its debts: it notices differences, compares versions, and repairs. All the complicated parts of this store are repairs.
:::

::: talk
bhola: A customer puts a biryani into the basket. When may that fail?
juhi: When the database is d...
bhola angry: *Never!* A basket that fails is money that walks away.
juhi think: Then I must take the write even if I cannot reach everybody.
:::

## Ask before you draw | ask | only by key, always writable, small values

| Question | Answer | What follows |
| --- | --- | --- |
| What is stored? | baskets, sessions, settings, about 1 KB each | one value fits in one message |
| How do people ask? | always by the full key | no joins, no "all keys between" |
| How many? | 2 billion keys, 100,000 reads and 50,000 writes a second | too much for one machine |
| Is an old value acceptable? | yes, for moments | copies may differ |
| Is a refused write acceptable? | no | no leader that must be alive |
| How fast? | 300 ms for 999 of 1,000 requests, at the peak | the slowest machines matter, not the average |

The last line is the one from the Dynamo paper. A page at Amazon asked a hundred services and more, so the rare slow answer was [met by nearly every customer](@latency).

## Do the sums | count | 6 TB is little, 450,000 small jobs are not

```py run
KEYS, SIZE, N = 2_000_000_000, 1_000, 3
READS, WRITES = 100_000, 50_000
NODE_OPS, BUSY = 15_000, 0.6  # one machine, assumed

disk = KEYS * SIZE * N
ops = (READS + WRITES) * N  # all three copies are asked
nodes = ops / (NODE_OPS * BUSY)
share = disk / nodes
print(f"disk         {disk / 1e12:6.1f} TB with three copies")
print(f"small jobs   {ops:6,} a second")
print(f"machines     {nodes:6.0f}, each with {share / 1e9:.0f} GB")
one, many = share / 100e6, share / ((nodes - 1) * 10e6)
print(f"rebuild      {one / 60:6.0f} min from one, at 100 MB/s")
print(f"             {many / 60:6.0f} min from all, at 10 MB/s each")
```

Look at the last two lines. While a machine is being rebuilt, its keys have one copy less. The shorter this time, the smaller the chance that a second loss meets the same keys. That is the true reason why a machine should share its keys with *many* others.

## The contract | get, put, context | the reader hands back what it has seen

```http
GET /basket/cust-7 HTTP/1.1

HTTP/1.1 200 OK
Context: A:3 B:1

{"values": [{"biryani": 1, "raita": 2}]}

PUT /basket/cust-7 HTTP/1.1
Context: A:3 B:1

{"biryani": 1, "raita": 1}
```

Two things look odd, and both are the heart of the design. `values` is a **list**. And the writer gives back the **context** from the last read. It says "I have seen everything up to here, and my value replaces it". Without it, the store could not tell a correction from an accident.

## Who keeps a key | ring, list | the next three different machines, and spares behind

```ring alt="A ring with nine places for five machines. Basket 7 lies at 75 degrees. The next places clockwise are B, C, B again, then D. The keepers are B, C and D, because the second place of B is skipped."
arc 60 100 g "in this part"
node "A" 20 n "machine A"
node "B" 100 g "1st keeper"
node "C" 140 g "2nd keeper"
node "B" 180 n "B again: skipped"
node "D" 220 g "3rd keeper"
node "E" 260 v "spare"
node "A" 300 n "machine A"
node "C" 335 n "machine C"
key "basket 7" 75
```

You know the [ring](@consistent-hashing). For copies, go on clockwise and collect **different** machines until you have N. Skip a second place of the same machine, and, if you can, a machine in the same rack. The order of this walk is the key's **preference list**. Everyone can compute it, so nobody has to be asked.

Dynamo's authors first gave machines random places. Later they cut the ring into Q equal parts and gave each of the S machines Q / S of them. Then a part is one file: a new machine gets whole files copied, and the hash trees that you will meet below stay valid. The list of who owns what became a thousand times smaller.

## Let it grow | boxes | one machine, a ring, copies, stand-ins, repair

```arch gx=84 alt="The design grows in five steps: one machine, then a ring of machines, then three copies with a coordinator, then a stand-in with a note, then gossip and repair in the background."
step "One machine, with an LSM tree inside. Fast for writes, right in every answer, and gone when it is gone."
c: client "Shop" @0,1
a: db "A" "all keys" @2,1 {till=1}
c -> a {till=1}
step "Split the keys over a ring. The client library knows the ring, so there is no box in the middle that could fail."
x1: db "B" "a part" @2,0 {till=2}
x2: db "C" "a part" @2,1 {till=2}
x3: db "D" "a part" @2,2 {till=2}
c -> x1 {till=2}
c -> x2 {till=2}
c -> x3 "one of them" {till=2}
step "Each key gets three keepers. One of them, the coordinator, sends the write on and says 'kept' when two have it."
b1: db "B" "keeper 1" @2,0
b2: db "C" "keeper 2" @2,1
b3: db "D" "keeper 3" @2,2
c -> b1 "put, N = 3, W = 2"
b1 -> b2
b1 -> b3 {till=3 from=l to=l}
step "D does not answer. E, the next on the list, takes the write and a note: for D. The customer notices nothing."
b3x: note "D is asleep" @1,2 {till=4}
e: db "E" "for D" @3,1 {c=v}
b1 -> e {from=r to=t}
step "D is back. E hands over its mail. And all the time neighbours whisper who is alive, and compare what they have."
e ~> b3 "hand over" {from=b to=r}
b2 <-> b3 "compare"
```

Every idea in this picture existed before. What was new in 2007 was the proof that they work *together* in a real shop. A part that you leave out leaves a hole: without stand-ins, writes fail when two keepers of a key are away. Without comparing, a lost note means a copy that is wrong for ever.

**Who coordinates?** Either a balancer picks any machine, or the client library goes straight to a keeper. The paper measured both for a day: 99.9% of reads were done within 68.9 ms with the balancer and within 30.4 ms with the library. One hop less, and no unlucky machine in between. The price: every client carries the library and must refresh its map, there every 10 seconds.

## Two baskets for one customer | siblings | if neither knew the other, keep both

The phone adds a dosa. At the same moment the laptop, which read the same version, removes the raita. They reach different coordinators.

```py run hl="if not seen(ctx, other)"
type Clock = dict[str, int]
type Version = tuple[Clock, frozenset[str]]


def seen(a: Clock, b: Clock) -> bool:  # does a include all of b?
    return all(a.get(node, 0) >= n for node, n in b.items())


def put(
    kept: list[Version], node: str, ctx: Clock, value: set[str]
) -> list[Version]:
    new = {**ctx, node: ctx.get(node, 0) + 1}
    rest = [
        (other, v) for other, v in kept if not seen(ctx, other)
    ]
    return rest + [(new, frozenset(value))]


start = put([], "B", {}, {"biryani", "raita"})
read = start[0][0]
phone = put(start, "B", read, {"biryani", "raita", "dosa"})
laptop = put(start, "C", read, {"biryani"})

both = [phone[0], laptop[0]]
a, b = both[0][0], both[1][0]
print("does one include the other?", seen(a, b) or seen(b, a))
for clock, value in both:
    print(clock, sorted(value))
merged = both[0][1] | both[1][1]
print("union:", sorted(merged))
```

Neither clock includes the other, so these are **siblings**. The store cannot know what a basket is. It keeps both and gives both to the next reader, who merges them and writes the result back with a context that covers the two. In the day that the paper measured, 99.94% of the requests saw exactly one version, so this path is rare. That is a danger too: it is rarely tested.

::: predict The program merges by taking the union, as Amazon's basket did. Look at the output. What will the customer complain about?
---
The raita is back. They removed it on the laptop, and the phone's basket still had it. A union cannot tell "never seen" from "removed". Amazon accepted that: an item too many is seen and removed again, an item *lost* is a lost sale. If that is not good enough, removals must be written down as well. That is what an [OR-set](@crdts) does.
:::

::: trade What do you do with two versions side by side?
- Keep both, let the program merge | nothing is lost | every program needs merge code that is used once in a thousand requests | baskets, notes
- Last write wins, by the clock | one value, no code | one of two confirmed writes disappears, and a [wrong clock](@clocks) decides which | sensor values, caches, "last seen"
- A type that merges itself | nothing lost, no code in the program | only certain types, more bytes | counters, sets, likes
:::

Cassandra took the ring and the copies from Dynamo, and decided for the second row.

## Find the difference | Merkle tree | compare one hash first, then only where it differs

Notes get lost, disks forget. So at night two keepers of the same part ask each other: are we equal? They share 40 million keys. Sending all of them to find three differences would be absurd. Build a tree: the leaves are hashes of small groups of keys, and each node above is the hash of its two children.

```tree alt="A tree of hashes. The roots differ. The left half is equal, so it is not opened. The right half differs, and in it only the last group. Only that group of keys is exchanged."
root: 7f / 3c {r}
  left half: a1 / a1 {g} : equal, do not open
  right half: 9e / 04 {r}
    group 3: 5b / 5b {g} : equal
    group 4: e2 / 18 {r} : exchange these keys
```

```py run hl="bad = [i for i in open_"
from hashlib import blake2b

type Tree = list[list[bytes]]  # the root first, the leaves last
LEAVES = 1024


def tree(data: dict[str, int]) -> Tree:
    groups: list[list[str]] = [[] for _ in range(LEAVES)]
    for key, version in data.items():
        h = int.from_bytes(blake2b(key.encode()).digest()[:4])
        groups[h % LEAVES].append(f"{key}:{version}")
    row = [
        blake2b("|".join(sorted(g)).encode()).digest() for g in groups
    ]
    levels = [row]
    while len(row) > 1:
        pairs = zip(row[::2], row[1::2], strict=True)
        row = [blake2b(x + y).digest() for x, y in pairs]
        levels.append(row)
    return levels[::-1]


def differ(a: Tree, b: Tree) -> tuple[int, int]:
    asked, open_, level = 0, [0], 0
    while open_:
        asked += len(open_)
        bad = [i for i in open_ if a[level][i] != b[level][i]]
        if level == len(a) - 1:
            return asked, len(bad)
        open_ = [c for i in bad for c in (2 * i, 2 * i + 1)]
        level += 1
    return asked, 0


one = {f"basket-{i}": 1 for i in range(100_000)}
two = one | {"basket-7": 2, "basket-4711": 2, "basket-90000": 3}
asked, groups = differ(tree(one), tree(two))
print(f"hashes compared  {asked}")
print(f"groups to send   {groups} of {LEAVES}")
keys = groups * 100_000 // LEAVES
print(f"keys to send     about {keys} of 100,000")
```

This is **anti-entropy**: a repair that needs no reader and no memory of what went wrong. Each part of the ring has its own tree, because two machines share only some of their parts.

The third repair is about the machines themselves. Every second each machine picks another one at random and they exchange what they know: who is here, who has left, who seems silent. This **gossip** reaches everybody in a few rounds, since the number of those who know roughly doubles each time. "Seems silent" stays a private opinion. A machine that I cannot reach may be well for you.

::: gadbad The machine that is not dead
Gadbad does not pull a cable this time. He makes the disk of B slow: every answer takes 2 seconds. B still gossips happily. W = 2 and R = 2 of three. Who notices, and who suffers?
---
Where B is only a *copy*, nobody notices: the two others answer first. That is a hidden gift of quorums.

But for the keys whose first keeper is B, B is the **coordinator**, and all those requests go through it. With 50 machines that is about one request in fifty, and at Amazon's 99.9% that is a disaster. "Alive" was the wrong question. Clients must measure *how fast* each machine answers and choose another coordinator from the list when one is slow. This works because any keeper can coordinate: there is no leader to vote out.
:::

::: bhola One voucher, one customer
"A voucher for the first who types LUNCH50. Only the first! Put it into your wonderful store, it is so fast." What do you tell him?
---
Not into this store. "Write only if nobody has written" needs a single order of all attempts, and two coordinators can both say yes at the same moment. R + W > N does not help, [as you saw](@quorums). You need a leader for each key, chosen by [consensus](@consensus), or a relational database with a unique constraint. The voucher code is one small, precious row, not two billion. Give it a home that says no.
:::

::: trap Dynamo is not DynamoDB
The names are nearly the same, the designs are not. Amazon's service DynamoDB has, by its paper from 2022, a **leader** for each part of the data, chosen with Multi-Paxos. Writes and strongly consistent reads go through it, and a write counts when two of three copies in different buildings have it in their logs. There are no siblings, and "only if" writes work. When the leader fails, that part waits for a new one. On Amazon's Prime Day 2021 it served up to 89.2 million requests a second. So a leader for each small part scales as well. It gives up a little of "always", and programs become simpler.
:::

## What they may ask next | defend | scans, a new machine, a loud key

::: ask Can I get all keys that begin with "cust-7"?
Not from this ring: the hash has scattered them. Put what belongs together under one key as one value, or let the hash use only the first part of the key and sort the rest inside the part, as Cassandra does. A full range over all customers needs a store that is [split by range](@sharding).
:::

::: ask How does a new machine join without disturbing anybody?
It gets some parts of the ring. The old owners send those files slowly, with a limit on the speed. Until a part has arrived completely, the old owners answer for it, and new writes go to both. Then the map changes, and gossip spreads it. Requests that arrive with an old map are passed on.
:::

::: ask One key gets a tenth of all reads. What now?
The ring cannot help, a key has three keepers and no more. Three copies can share the reads if R = 1 is allowed for it. After that, put a [cache in each server](@hot-keys) in front. The store is the wrong place to solve it.
:::

::: draw A read that heals
Take paper. N = 3, R = 2. Copy D slept and has version 2, the others have version 3. Draw a read with all messages. Mark for which ones the customer **waits**. How does D get well, and what if nobody ever reads this key?
---
```seq alt="The client asks coordinator B. B reads its own copy, asks C and D. D answers first with version 2. B's own copy has version 3, so B answers with version 3. C's answer comes later. B sends version 3 to D without waiting."
actors: u "Shop" client, b "B, coordinator" db, c "C" db, d "D" db
u -> b: get basket 7
par ask everybody
b -> b: own copy: version 3
b -> c: basket 7?
b -> d: basket 7?
end
d --> b: version 2
note b: two answers, 3 includes 2
b --> u: version 3
c --> b: version 3, too late to matter
b ->> d: write version 3
```
The customer waits for two answers, here for B's own and D's. The repair costs them nothing. A key that nobody reads is healed by the hand-over of mail, and if the mail was lost, by the night's comparison of trees. Three repairs, each for the cases that the one before misses.
:::

::: quiz Two versions of a basket have the clocks {B: 2, C: 1} and {B: 1, C: 2}. What does the store do?
- [ ] It keeps the one that was written later
- [ ] It keeps the one with the larger sum
- [x] It keeps both and gives them to the next reader
---
Each has seen something that the other has not, so neither may replace the other. The sums are equal, and even unequal sums would prove nothing.
:::
