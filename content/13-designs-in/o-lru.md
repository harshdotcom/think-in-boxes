---
title: "Design an LRU cache"
key: LRU cache
lead: "A box with room for a fixed number of things. When it is full, the one that was not used for the longest time has to go. Finding, using and throwing out must each take the same few steps, whether the box holds ten things or ten million."
hook: "Sticky has room for four. Whoever is asked for moves to the front, so whoever stands at the back has been forgotten. No clock is needed for that."
links: "caching: what a cache is for, and what it can cost; cache-trouble: many misses at the same moment; thread-locks: why reading needs the lock too; hot-keys: when one entry gets all the questions; o-limiter: another small tool that many threads share"
terms: "LRU = least recently used, throw out what was not used for the longest time; LFU = least frequently used, throw out what was used least often; eviction = throwing something out to make room; sentinel = a node without content that marks the edge, so that no real node has a missing neighbour; model test = run the same random steps on your code and on a slow, obvious version, and compare"
docs: "OrderedDict, with recipes for LRU caches, Python documentation | https://docs.python.org/3/library/collections.html#collections.OrderedDict; functools.lru_cache, Python documentation | https://docs.python.org/3/library/functools.html#functools.lru_cache; Key eviction, Redis documentation | https://redis.io/docs/latest/develop/reference/eviction/; An O(1) algorithm for implementing the LFU cache eviction scheme, Shah, Mitra and Matani, 2010 | https://arxiv.org/abs/2110.11602"
---
```scene alt="A row of four lunch boxes on a table. Sticky puts B7 at the front on the left. At the right end of the table the last box, A1, tips over the edge."
const g=room({lamp:200}); const t=table(110,g,270,{h:54}); sticky(62,g,{look:'r',mood:'proud',pose:'give'}); dabba(150,t,{code:'B7'}); dabba(212,t,{code:'C3'}); dabba(274,t,{code:'D4'}); dabba(336,t,{code:'E2'}); dabba(424,g-8,{code:'A1',c:'r'}); arrow([372,112],[420,150],{c:'r',w:4,bend:-.25}); text(150,92,'used last',{size:15,c:'g',b:1}); text(410,96,'forgotten',{size:15,c:'r',b:1});
```

::: why
Fast memory is small, so something must leave when something new comes in. Best would be to throw out what will not be needed for the longest time, but nobody knows the future. So we guess it from the past: what was used a moment ago will probably be used again. That guess holds for most programs and most people. To act on it, the box must answer two very different questions: *where is this key?* and *which one is the oldest?* No single simple structure is quick at both. Two together are.
:::

::: talk
sticky proud: Ask me anything. I answer at once!
bhola: And when you are full?
sticky: Then I forget somebody.
gadbad grin: The popular one, I hope.
:::

## Ask, and look for the slow step | ask | get and put, both in a fixed number of steps

| Question | Answer |
| --- | --- |
| What can one do with it? | `get(key)` and `put(key, value)` |
| Does `get` count as use? | yes, and so does `put` on a key that is there |
| What is the limit? | a number of entries, at least 1, given at the start |
| What does a miss return? | `None`, and the caller fetches the value |
| How fast? | the same few steps at every size, in interviews called **O(1)** |
| Several threads? | not at first, then yes |
| **Left out** | an age limit, saving to disk, sharing between machines |

The clue is "O(1)". Try the simple structures and look for the step that grows:

::: trade What could hold the order?
- A list, newest first | clear, five lines | finding a key and moving it to the front walks through the list | a dozen entries
- A dict from key to value and time of last use | finding is quick | to throw one out you must look at all times | reads are many and evictions rare
- A dict **and** a doubly linked list | finding, moving and throwing out in a few steps each | two pointers for each entry, and code with many ways to get it wrong | the usual answer
- A dict with times, and look at five **random** entries | no list, less memory | sometimes the wrong one leaves | very many entries: Redis does it like this and lets you set the size of the sample
:::

## One finds, the other orders | two together | the dict points straight at the node to move

A **doubly linked list** is a row in which each node knows its neighbour on both sides. To take a node out, you change two pointers, and nobody else has to move. Its weakness is finding. The dict's weakness is order. So let the dict find the **node**, and the list keep the order. Go through the steps of `get("C")`:

```arch alt="A dict with the keys A to C points at three nodes in a row between two edges. In step two, C is taken out and B is linked to the edge. In step three C stands at the front." gx=46 gy=64
step "The dict points at nodes. The row runs from the newest on the left to the oldest on the right."
d: cache "dict" "A, B, C" @1.5,0
l: box "edge" @0,1 {c=n}
a: box "A" @1,1 {c=y}
b: box "B" @2,1 {c=y}
c: box "C" @3,1 {c=y till=2}
r: box "edge" "(the same one)" @4,1 {c=n}
l <-> a {till=2}
a <-> b
b <-> c {till=1}
c <-> r {till=1}
d -> c "C?" {till=1 hv}
step "Take C out: its two neighbours now hold each other. Two pointers changed, and the length of the row does not matter."
b <-> r {c=g from=t to=t}
step "Put C in front: between the edge and A. Four more pointers. B is the oldest now, and the next to leave."
n: box "C" @0.5,2 {c=g}
l <-> n {c=g}
n <-> a {c=g}
```

Why an **edge** node? Without it, the first node has no left neighbour, the last one no right neighbour, and an empty row has neither. Each of these would need its own `if`, and this is where interviews are lost. One extra node that holds nothing, a **sentinel**, closes the row into a ring. Now every real node always has two neighbours.

```py run as=lru type hl="self.left = self.right = self || self._edge.left || del self._nodes[oldest.key]"
class Node[V]:
    def __init__(self, key: str = "", value: V | None = None) -> None:
        self.key, self.value = key, value
        self.left: Node[V]
        self.right: Node[V]
        self.left = self.right = self


class LRU[V]:
    def __init__(self, room: int) -> None:
        self._room = room
        self._nodes: dict[str, Node[V]] = {}
        self._edge = Node[V]()  # right of it the newest, left the oldest

    def _take_out(self, node: Node[V]) -> None:
        left, right = node.left, node.right
        left.right, right.left = right, left

    def _to_front(self, node: Node[V]) -> None:
        first = self._edge.right
        node.left, node.right = self._edge, first
        self._edge.right = first.left = node

    def get(self, key: str) -> V | None:
        node = self._nodes.get(key)
        if node is None:
            return None
        self._take_out(node)
        self._to_front(node)
        return node.value

    def put(self, key: str, value: V) -> None:
        node = self._nodes.get(key)
        if node is not None:
            self._take_out(node)
            node.value = value
        else:
            if len(self._nodes) == self._room:
                oldest = self._edge.left
                self._take_out(oldest)
                del self._nodes[oldest.key]
            node = self._nodes[key] = Node(key, value)
        self._to_front(node)

    def keys(self) -> list[str]:
        """From newest to oldest."""
        out, node = [], self._edge.right
        while node is not self._edge:
            out.append(node.key)
            node = node.right
        return out


cache = LRU[int](room=3)
for dish, price in ("idli", 60), ("dosa", 90), ("vada", 50):
    cache.put(dish, price)
cache.get("idli")
cache.put("pav bhaji", 120)
print(cache.keys(), " dosa:", cache.get("dosa"))
```

```class alt="LRU has a dict of nodes and owns one edge node. Each Node has a left and a right neighbour." gx=110
class LRU @0,0
- room: int
- nodes: dict[str, Node]
- edge: Node
+ get(key) -> V or None
+ put(key, value)
- take_out(node)
- to_front(node)
class Node @1,0
+ key: str
+ value: V
+ left: Node
+ right: Node
LRU *-- Node {a=1 b=1..*}
```

::: predict Why does the node know its key?
The dict already leads from the key to the node. Then why is the key stored a second time, inside the node?
---
Because of the eviction. There we come from the **list**: the oldest node is `edge.left`, and it has to leave the dict as well. Without its key we would have to search the whole dict for it. This is the most common mistake on a whiteboard, and it shows only when the cache is full for the first time.
:::

## Test it against a slow twin | model test | same random steps on both, compare each answer

Pointer code looks right and is wrong. Examples find the mistakes you thought of. Here is a stronger way: write a second version that is so simple that you can see that it is right, do the **same 50,000 random things** to both, and compare after each one. This is a **model test**.

```py run as=model after=lru hl="self.order.move_to_end || if cache.keys() != twin.keys()"
import random
from collections import OrderedDict


class Twin(LRU[int]):
    """The same behaviour, made from the standard library."""

    def __init__(self, room: int) -> None:
        self.room, self.order = room, OrderedDict[str, int]()

    def get(self, key: str) -> int | None:
        if key in self.order:
            self.order.move_to_end(key)
        return self.order.get(key)

    def put(self, key: str, value: int) -> None:
        self.order[key] = value
        self.order.move_to_end(key)
        if len(self.order) > self.room:
            self.order.popitem(last=False)

    def keys(self) -> list[str]:
        return list(reversed(self.order))


def first_difference(cache: LRU[int], steps: int = 50_000) -> str:
    chance, twin = random.Random(3), Twin(room=5)
    for step in range(steps):
        key = chance.choice("abcdefgh")
        if chance.random() < 0.5:
            same = cache.get(key) == twin.get(key)
            did = f"get {key}"
        else:
            cache.put(key, step)
            twin.put(key, step)
            same, did = True, f"put {key}"
        if cache.keys() != twin.keys() or not same:
            return f"step {step}, {did}: {cache.keys()} not {twin.keys()}"
    return "no difference"


class Forgetful(LRU[int]):
    def put(self, key: str, value: int) -> None:
        if node := self._nodes.get(key):
            node.value = value  # forgets that this is a use
        else:
            super().put(key, value)


print("LRU:      ", first_difference(LRU(room=5)))
print("Forgetful:", first_difference(Forgetful(room=5)))
```

`Forgetful` passes most hand-written tests. The twin finds it in the first dozen steps. And now you may ask: why not use the twin? At work, you should. `OrderedDict` has a linked list inside, and for functions there is `functools.lru_cache`. You build it by hand once, to know what they do.

## Two threads, one row | thread safe | get moves nodes, so even reading needs the lock

"A cache is mostly read, so a [read-write lock](@thread-locks) will let all readers in together." With LRU that is wrong. **`get` changes the list.** Look at what happens when two neighbours are asked for at the same moment:

```strip alt="First panel: A, B, C and D hold hands in a row. Second: one thread takes out B and joins A with C, another takes out C and joins B with D. Third: the row is torn, C still points somewhere, and Gadbad laughs."
cap: A, B, C, D in a row. Two threads ask for B and for C.
const g=room({y:200,lamp:150}); ['A','B','C','D'].forEach((n,i)=>box(22+i*68,120,46,46,n,{fill:i===1?'g':i===2?'b':'y',size:21})); [0,1,2].forEach(i=>{arrow([68+i*68,136],[90+i*68,136],{head:7}); arrow([90+i*68,152],[68+i*68,152],{head:7});}); text(113,106,'thread 1',{size:14,c:'g'}); text(181,106,'thread 2',{size:14,c:'b'});
---
cap: Thread 1 joins A with C. Thread 2 joins B with D. Each saw the old row.
const g=room({y:200,lamp:150}); ['A','B','C','D'].forEach((n,i)=>box(22+i*68,120,46,46,n,{fill:i===1?'g':i===2?'b':'y',size:21})); arrow([46,117],[180,117],{bend:-.35,c:'g',w:4}); arrow([116,169],[248,169],{bend:.3,c:'b',w:4});
---
cap: From the left you reach C, from the right you reach B. Two rows, one dict.
const g=room({y:200,lamp:0}); box(22,70,46,42,'A',{fill:'y',size:20}); box(150,70,46,42,'C',{fill:'b',size:20}); arrow([70,91],[148,91],{c:'g',w:4}); box(90,140,46,42,'B',{fill:'g',size:20}); box(218,140,46,42,'D',{fill:'y',size:20}); arrow([216,161],[138,161],{c:'b',w:4}); gadbad(258,118,{mood:'laugh',k:.62});
```

As always with [races](@races), a normal test stays green. So make the moment between *reading* the neighbours and *joining* them long enough to be hit:

```py run after=lru hl="sleep(0.01 || with self._lock || class Locked"
from concurrent.futures import ThreadPoolExecutor
from contextlib import nullcontext
from threading import Lock
from time import sleep


class SlowHands(LRU[int]):
    def _take_out(self, node: Node[int]) -> None:
        left, right = node.left, node.right
        sleep(0.01 if node.key == "B" else 0.03)  # both have read now
        left.right, right.left = right, left


class Locked[V]:
    def __init__(self, cache: LRU[V], lock: Lock | nullcontext[None]):
        self._cache, self._lock = cache, lock

    def get(self, key: str) -> V | None:
        with self._lock:
            return self._cache.get(key)


def ask_for_neighbours(lock: Lock | nullcontext[None]) -> str:
    cache = SlowHands(room=4)
    for key in "DCBA":
        cache.put(key, 1)
    safe = Locked(cache, lock)
    with ThreadPoolExecutor(2) as threads:
        list(threads.map(safe.get, "BC"))
    return f"{sorted(cache.keys())} in the row, {len(cache._nodes)} in the dict"


print("no lock:", ask_for_neighbours(nullcontext()))
print("lock:   ", ask_for_neighbours(Lock()))
```

A node that is in the dict but not in the row can no longer be thrown out. No error is raised. (If the other thread is quicker, the row even bites its own tail, and a walk along it never ends.) Each lost node takes one place for good, so the cache gets smaller and smaller, and nobody is told.

`Locked` wraps the cache instead of changing it, so whoever has one thread pays nothing. It is the [Decorator](@decorator) again, and the lock guards **both** structures, because they must agree.

::: gadbad A hundred threads miss at once
The entry "menu" is gone. A hundred threads ask, all get `None`, and all hundred run to the database. The lock is perfect. What is missing?
---
The lock protects the cache, not the **work after a miss**. Python's own `lru_cache` has the same limit, and its manual says so: the function may be called more than once if a second thread asks before the first one has finished. The cure is to remember who is already on the way: on a miss, put a *promise* (a `Future`) into the cache, and let all others wait for it. Do not hold the lock during the database call, or everybody waits for one menu. More in [trouble with caches](@cache-trouble).
:::

## Used often, or used lately? | LFU | count the uses, keep one row for each count

LRU has a weak spot. A report that reads hundreds of dishes once each pushes out everything that people really use. **LFU** throws out what was used **least often**. The simple way needs a sorted order of counts. But a count only ever goes up by *one*, so an entry only ever moves to the neighbouring group. Keep one row for each count:

```cells alt="Three rows. Count 1 holds vada and poha, count 2 holds idli, count 7 holds dosa. Poha is the next to leave." cw=92
used 1 × | vada | poha {r}
used 2 × | idli
used 7 × | dosa {g}
> the oldest in the lowest row leaves: LRU decides between equals
```

```py run after=model hl="def _count_up || self._least = 1"
class LFU:
    def __init__(self, room: int) -> None:
        self._room, self._least = room, 0
        self._data: dict[str, tuple[int, int]] = {}  # value, uses
        self._rows: dict[int, OrderedDict[str, None]] = {}

    def _count_up(self, key: str, value: int) -> None:
        uses = self._data[key][1]
        self._rows[uses].pop(key)
        if not self._rows[uses]:
            del self._rows[uses]
            if self._least == uses:
                self._least = uses + 1
        self._enter(key, value, uses + 1)

    def _enter(self, key: str, value: int, uses: int) -> None:
        self._data[key] = value, uses
        self._rows.setdefault(uses, OrderedDict())[key] = None

    def get(self, key: str) -> int | None:
        if key not in self._data:
            return None
        self._count_up(key, self._data[key][0])
        return self._data[key][0]

    def put(self, key: str, value: int) -> None:
        if key in self._data:
            self._count_up(key, value)
            return
        if len(self._data) == self._room:
            row = self._rows[self._least]
            del self._data[row.popitem(last=False)[0]]
            if not row:
                del self._rows[self._least]
        self._enter(key, value, 1)
        self._least = 1


def hits(cache: LRU[int] | LFU, asked: list[str]) -> str:
    found = 0
    for key in asked:
        if cache.get(key) is None:
            cache.put(key, 1)
        elif key.startswith("dish"):
            found += 1
    wanted = sum(key.startswith("dish") for key in asked)
    return f"{found / wanted:4.0%}"


chance = random.Random(5)
people = [f"dish {chance.randrange(40)}" for _ in range(6_000)]
with_reports: list[str] = []
for i in range(60):  # after every 100 people, a report
    with_reports += people[i * 100 : i * 100 + 100]
    with_reports += [f"old {i * 60 + n}" for n in range(60)]
new_menu = people[:4000] + [key + " new" for key in people[4000:]]
for name, asked in ("reports", with_reports), ("new menu", new_menu):
    print(f"{name:9} LRU {hits(LRU(50), asked)}  LFU {hits(LFU(50), asked)}")
```

The code follows the idea of Shah, Mitra and Matani: every step is a few dict operations, at any size. The table shows how many of the questions **of people** were answered from the cache, and it shows both sides. After a report LFU still has what people want. After a change of the menu it clings to the heroes of yesterday, whose counts are high, and the new dishes push each other out. So real LFU caches let the counts **fade**. Redis does this with a small counter that goes down with time.

::: bhola Photos are not all the same size
"Your box has room for 1,000 things. Fine for prices! But I put in photos, and some are 5 MB. Can't it count megabytes?" What do you change?
---
The number of entries was a special case of a **weight**: every entry weighed one. Say how to weigh, and throw out until it fits:

```py run after=lru hl="weigh: Callable || while self._used > self._limit"
from collections.abc import Callable


class Weighted[V](LRU[V]):
    def __init__(self, limit: int, weigh: Callable[[V], int]) -> None:
        super().__init__(room=-1)  # never full by number
        self._limit, self._weigh, self._used = limit, weigh, 0

    def put(self, key: str, value: V) -> None:
        if old := self._nodes.get(key):
            self._drop(old)
        if self._weigh(value) > self._limit:
            return  # would throw out everything, and still not fit
        super().put(key, value)
        self._used += self._weigh(value)
        while self._used > self._limit:
            self._drop(self._edge.left)

    def _drop(self, node: Node[V]) -> None:
        assert node.value is not None
        self._take_out(node)
        del self._nodes[node.key]
        self._used -= self._weigh(node.value)


photos = Weighted[bytes](limit=10, weigh=len)
for name, size in ("idli", 4), ("dosa", 4), ("thali", 5), ("banner", 50):
    photos.put(name, bytes(size))
print(photos.keys())
```

`get`, the ring and the nodes stay. Two new decisions came with the wish: one new entry may push out **several**, and something larger than the whole box is not taken in at all. Without the second rule, one banner would empty the cache.
:::

## What they may ask next | defend | age limits, several locks, and bad guesses

::: ask Entries must not be older than five minutes. Where does that go?
Keep the time of arrival in the node, hand in a clock, and let `get` treat an old entry as a miss and remove it. Do not start a timer for each entry. What nobody asks for stays a little longer and leaves from the back in the end. If the memory matters, a slow sweep takes the old ones out.
:::

::: ask One lock for all threads is too slow. What now?
Split the cache by the hash of the key into, say, 16 small ones, each with its own lock and its own row. Two threads now meet only if their keys fall into the same part. The price: "the oldest" is only the oldest **of its part**, so sometimes the wrong one leaves. For a guess about the future that is good enough.
:::

::: ask Is LRU ever a really bad idea?
Yes: walking in a circle. If you read 101 things in turn and have room for 100, each one is thrown out right before you need it again, and **every** request misses. With a random eviction you would hit most of the time. Look at how the data is used before you choose the rule.
:::

::: draw The full box
Room for two, `idli` and `dosa` are in it, `idli` is older. Now comes `put("vada", 50)`. Draw the sequence with the caller, the cache, the dict and the row. In which order do you change things?
---
```seq alt="The caller puts vada. The cache asks the dict, which does not have it. The cache takes the oldest from the row, which is idli, deletes idli from the dict, adds vada to the dict, and puts vada at the front of the row."
actors: c "Caller" client, l "LRU" app, d "dict" cache, r "Row" keep
c -> l: put("vada", 50)
l -> d: vada?
d --> l: not here, and full
l -> r: who is left of the edge?
r --> l: node "idli"
l -> r: take it out
l -> d: delete "idli" (from the node)
l -> d: "vada" = new node
l -> r: to the front
l --> c: done
note d,r: dosa and vada in both
```
Between the first change and the last one, dict and row do not agree. For one thread this does not matter. For several, all of it belongs into one lock.
:::

::: quiz A cache with LRU is read by many threads and hardly ever written. Which lock is right?
- [ ] A read-write lock, since almost all calls only read
- [ ] No lock, since a dict in Python cannot be damaged
- [x] An ordinary lock, since `get` moves a node too
---
"Read" is what the caller sees. Inside, each hit rearranges the row. A lock is chosen by what the method *does*, not by its name.
:::
