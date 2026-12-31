---
title: "Race conditions: two hands, one slate"
key: Races
lead: "Two threads work on the same data, and the result depends on who happens to be quicker. The code reads as if nothing could go wrong, the tests are green, and on a busy day one order is missing."
hook: "Both read 41 on the slate. Both add one in their head. Both write 42. Two lunches were sold, and the slate has counted one."
links: "thread-locks: the usual cure; transactions: the same accident between two database sessions; db-locks: and its cure there; value-objects: what never changes cannot be raced for; locks: when the two hands belong to two machines"
terms: "thread = one line of work inside a program, sharing the memory with all the others; race condition = the result depends on the order in which threads happen to run; critical section = steps that only one thread at a time may be in; atomic = seen by others as one step, never half done; read-modify-write = read a value, compute, write it back; check-then-act = decide on something that may change before you act; GIL = global interpreter lock, which lets one thread at a time run Python code; thread-safe = correct also when several threads use it at once"
docs: "Thread safety guarantees, Python documentation | https://docs.python.org/3/library/threadsafety.html; Python support for free threading | https://docs.python.org/3/howto/free-threading-python.html; Python, is it being replaced by a GIL, Stefan Marr, 2023 | https://stefan-marr.de/2023/11/python-global-interpreter-lock/"
---
```scene alt="A slate on the wall says 41. A helper on the left and a helper on the right both stand before it with chalk, and both think 42."
const g=room({lamp:240}); box(180,66,120,84,'',{fill:'dark',r:4}); text(240,88,'SOLD TODAY',{size:13,c:'soft'}); text(240,131,'41',{size:38,b:1,hand:1}); person(98,g,{i:0,look:'r',mood:'happy',pose:'give',think:'41 + 1 = 42',hr:[176,140]}); person(382,g,{i:3,look:'l',mood:'happy',pose:'give',think:'41 + 1 = 42',hl:[304,140]}); line(176,140,184,132,{c:'paper',w:5}); line(304,140,296,132,{c:'paper',w:5});
```

::: why
A program waits most of its life: for the network, for a disk, for a person. So we let it do other work in the meantime, with **threads**: several lines of work in one program, in the same memory. The operating system decides who runs when, and it may stop a thread between any two steps of the machine. It does not know which of your steps belong together.

Reading this page, you see `sold = sold + 1` as one thing. The machine sees three: fetch, add, store. Between them there is room for somebody else. As long as each thread has its own things, nothing happens. Trouble needs two ingredients: something **shared** that **changes**.
:::

::: talk
bhola: Two helpers at the counter now. Twice as fast!
juhi: And who writes the number on the slate?
bhola proud: Both, of course.
gadbad grin: Both. Of course.
:::

## Read, add, write | lost update | two build on the same old value, one change is gone

Threads usually do not meet in the unlucky moment. For this page I force them to. A `Barrier(2)` lets nobody pass until two have arrived, so both threads have read before either of them writes.

```py run wrong as=slate hl="seen = slate.sold || meet.wait() || slate.sold = seen + 1"
from threading import Barrier, Thread


class Slate:
    sold = 41


slate = Slate()
meet = Barrier(2)


def sell() -> None:
    seen = slate.sold
    meet.wait()  # the other one reads now
    slate.sold = seen + 1


helpers = [Thread(target=sell) for _ in range(2)]
for h in helpers:
    h.start()
for h in helpers:
    h.join()
print("41 + 2 lunches =", slate.sold)
```

No error, no warning, no log line. This is a **lost update**. You know it from [transactions](@transactions), where two database sessions did it to the last dosa. It is the same accident, one storey down.

::: sim race You are the scheduler
Two threads want to add one to the same counter. You decide who moves next. Try to lose an update, then switch the lock on and try again.
:::

How likely is it? Two threads with three steps each can be mixed in 20 ways. Let the computer play them all.

```py run hl="combinations(range(6), 3)"
from itertools import combinations
from math import comb


def play(turns_of_a: tuple[int, ...]) -> int:
    counter, hand, at = 0, {"A": 0, "B": 0}, {"A": 0, "B": 0}
    for turn in range(6):
        who = "A" if turn in turns_of_a else "B"
        match at[who]:
            case 0:
                hand[who] = counter
            case 1:
                hand[who] += 1
            case 2:
                counter = hand[who]
        at[who] += 1
    return counter


ends = [play(order) for order in combinations(range(6), 3)]
print(f"{len(ends)} orders, {ends.count(2)} end right")
print(f"with 10 steps each there are {comb(20, 10):,} orders")
```

Only two are right: A completely before B, or B completely before A. A test tries one of these orders, and nearly always one of the two good ones, because a thread usually runs for a long while before it is stopped. **A green test says nothing here.** It has seen one order out of thousands.

## Look, then leap | check-then-act | what you saw may be over when you act

The second shape has no arithmetic in it at all. Somebody asks a question and acts on the answer, and in between the answer expires.

```strip alt="First panel: one lunch box is left, two customers look at it. Second panel: both say mine and reach for it. Third panel: one of them has it, the other stands with empty hands, Gadbad laughs."
cap: One box is left. Both look, and both see it.
const g=room({y:200,lamp:150}); const t=table(105,g,90,{h:40}); dabba(150,t,{code:'B7'}); person(48,g,{i:0,look:'r',mood:'happy',think:'one left'}); person(252,g,{i:3,look:'l',mood:'happy',think:'one left'});
---
cap: Both pay. The question was answered long ago.
const g=room({y:200,lamp:150}); const t=table(105,g,90,{h:40}); dabba(150,t,{code:'B7'}); person(48,g,{i:0,look:'r',mood:'happy',pose:'give',hold:'₹140',say:'Mine!'}); person(252,g,{i:3,look:'l',mood:'happy',pose:'give',hold:'₹140',say:'Mine!'});
---
cap: The stock says minus one, or the box was sold twice.
const g=room({y:200,lamp:0}); table(118,g,76,{h:40}); person(66,g,{i:0,look:'l',mood:'happy',pose:'hold',dabba:'B7'}); person(252,g,{i:3,look:'l',mood:'shock',pose:'shrug',say:'And mine?'}); gadbad(156,154,{mood:'laugh',k:.75});
```

```py run wrong as=stock hl="if stock.left > 0: || stock.left -= 1"
from threading import Barrier, Thread


class Stock:
    left = 1


stock, meet = Stock(), Barrier(2)
got: list[str] = []


def buy(who: str) -> None:
    if stock.left > 0:
        meet.wait()  # the other one looks now
        stock.left -= 1
        got.append(who)


people = [Thread(target=buy, args=[name]) for name in ("Asha", "Ravi")]
for p in people:
    p.start()
for p in people:
    p.join()
print(len(got), "people got the last box, left:", stock.left)
```

You will find this shape everywhere once you know it: "if the file does not exist, create it", "if the user name is free, register it", "if there is no connection yet, open one". The last one is why a careless [Singleton](@singleton) is sometimes born twice.

::: trap Checking again does not help
"Then I check a second time, right before I act." Between the second check and the act is a gap too. It is smaller, so the bug becomes rarer and harder to find. What helps is to make check and act **one** step that nobody can enter in the middle.
:::

## What the GIL protects | the GIL | Python's own insides, not your rules

Standard Python has a **global interpreter lock**, the GIL. Only the thread that holds it may run Python code. Another one gets its turn when the holder waits for something, or when its time is over (after 5 ms, unless you change it). Many people conclude that Python has no races. See for yourself: four threads count to 200,000 each, once in the plain way and once with a function call in the middle.

```py run vary wrong hl="Box.n += 1 || Box.n = same(Box.n) + 1"
from collections.abc import Callable
from threading import Thread


class Box:
    n = 0


def same(x: int) -> int:
    return x


def plain() -> None:
    for _ in range(200_000):
        Box.n += 1


def with_a_call() -> None:
    for _ in range(200_000):
        Box.n = same(Box.n) + 1


def count(work: Callable[[], None]) -> int:
    Box.n = 0
    threads = [Thread(target=work) for _ in range(4)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    return Box.n


print(f"wanted       {4 * 200_000:>9,}")
print(f"plain        {count(plain):>9,}")
print(f"with a call  {count(with_a_call):>9,}")
```

The plain version came out right. That is luck, and it is worth knowing why. Since version 3.10, CPython gives the GIL away only at a few places: around function calls, and when a loop jumps back. In `Box.n += 1` there is neither. In the second version there is a call between reading and writing, and thousands of updates are gone. Nobody promised you the first behaviour. The Python manual says that `x += 1` is **not atomic**, and the day somebody turns `n` into a property or adds a log call, the race is there.

```cells alt="The machine steps of n plus equals 1: load n, load 1, add, store n. Another thread may come in between load and store." cw=104
n += 1 | read n {b} | add 1 {y} | write n {g}
with a call | read n {b} | call {r} | add 1 {y} | write n {g}
> red: here CPython may hand over to another thread, and what was read gets old
```

So what does the GIL give you? It keeps **Python's own insides** whole. Two threads that append to one list never damage the list. It does not know that *your* two lines belong together.

| | One step, safe | Not one step |
| --- | --- | --- |
| list | `items.append(x)`, `items.pop()` | `items[i] += 1`, `if items: items.pop()` |
| dict | `d.get(k)`, `d.setdefault(k, v)`, `d.pop(k, None)` | `d[k] += 1`, `if k in d: del d[k]` |

Look at the right column: always the two shapes from above. (For keys of ordinary types such as text and numbers. Your own `__eq__` is Python code, and somebody may come in between.) The table also holds for **free-threaded** Python, the build without a GIL, which was an experiment in 3.13 and is officially supported since 3.14. There, threads really run at the same time on several cores, so the rare order becomes a daily one. Its lists and dicts carry small locks of their own to stay whole. The manual still advises to use a `Lock` and not to count on them.

::: predict Which of these four are safe?
Several threads use one dict and one list. (1) `log.append(line)`. (2) `hits[page] = hits.get(page, 0) + 1`. (3) `if order not in seen: seen[order] = True; cook(order)`. (4) `first = seen.setdefault(order, me) == me`, followed by `if first: cook(order)`, where `me` is different for each thread.
---
1 and 4. Number 2 is read-modify-write: two threads can get the same old number. Number 3 is check-then-act: both find nothing, and the order is cooked twice. Number 4 asks and stores in **one** step. `setdefault` returns what is in the dict afterwards, so exactly one thread sees its own name. It turned "look, then leap" into "leap, and look whether you were first".
:::

## Four ways out | the cures | share nothing, change nothing, one step, or a lock

Remember the two ingredients: shared **and** changing. Take one away and there is no race. If you need both, make the steps one.

```flow alt="A decision. Is the data shared between threads? If no, you are safe. Does it change? If no, you are safe. Is there one atomic operation that does it? If yes, use it. Otherwise use a lock." gx=30
a: ask "Do several\nthreads use it?" @0,0
b: ask "Does it\nchange?" @1,0
c: ask "Is one safe\nstep enough?" @2,0
s1: ok "Nothing to do" "each has its own" @0,1
s2: ok "Nothing to do" "frozen data" @1,1
s3: ok "Use that step" "setdefault, a queue" @2,1
s4: step "A lock around\nall the steps" @3,0 {c=y}
a -> b "yes"
b -> c "yes"
c -> s4 "no"
a -> s1 "no"
b -> s2 "no"
c -> s3 "yes"
```

::: trade How do you get rid of a race?
- Give each thread its own data, and add up at the end | no waiting, no lock, easy to reason about | the total exists only at the end | counting, sums, work that can be split
- Share only [values that never change](@value-objects) | as many readers as you like | every change makes a new object, and somebody must hand it out | settings, menus, prices
- Hand things over through [a queue](@producer-consumer) | each thing has one owner at a time | you must think in messages | pipelines, background work
- Put [a lock](@thread-locks) around the steps | works for any rule over any data | threads wait, and you can forget one place | several values must fit together
:::

The first one is used too rarely. Here nobody shares anything until all are finished:

```py run
from concurrent.futures import ThreadPoolExecutor

orders = ["dosa", "idli", "dosa", "vada", "dosa", "idli"] * 1_000


def count(part: list[str]) -> int:
    return sum(1 for dish in part if dish == "dosa")


parts = [orders[i::4] for i in range(4)]
with ThreadPoolExecutor(4) as pool:
    print(sum(pool.map(count, parts)))
```

::: bhola A live number on the wall
"I want the number of lunches sold on a screen, always up to date, and three helpers sell at once." Adding up at the end is not good enough now. How do you build it without a race?
---
```py run
from concurrent.futures import ThreadPoolExecutor
from threading import Lock


class Sold:
    def __init__(self) -> None:
        self._n = 0
        self._lock = Lock()

    def one(self) -> None:
        with self._lock:
            self._n = self._n + 1

    @property
    def now(self) -> int:
        with self._lock:
            return self._n


sold = Sold()
with ThreadPoolExecutor(3) as pool:
    for _ in range(30_000):
        pool.submit(sold.one)
print(sold.now)
```
The lock lives **in the same object** as the number it guards, and the number is private. So nobody can forget the lock, because nobody else can touch the number. That is [encapsulation](@encapsulation) with a second reason to exist.
:::

## How to find one | the hunt | read for shared and changing, do not wait for the bug

Searching for a race with a debugger often fails: it changes the timing, and the bug hides. Read instead. Go through a class that several threads use, and mark each attribute that is written after the constructor. For each one, ask: *which lock guards it?* If the answer is "none" or "it depends", you have found something. Then prove it with a `Barrier` in the gap, as on this page. A test with a barrier fails every time, and that is what you want from a test. (Use `wait(timeout=1)`: once a lock cures the race, the two can no longer meet in the gap.)

::: draw Two helpers, one wallet
Asha's wallet holds ₹200. Two threads pay for her at the same moment: 150 and 120. Each does: read the balance, compare, write the new balance. Draw the sequence in which both payments go through. What does the wallet say at the end, and how much has she really spent?
---
```seq alt="Thread A reads 200, thread B reads 200, both find it enough, A writes 50, B writes 80." still
actors: a "Thread A, ₹150" worker, w "Wallet" store, b "Thread B, ₹120" worker
a -> w: balance?
w --> a: 200, enough
b -> w: balance?
w --> b: 200, enough
a -> w: set 50
b -> w: set 80
note w: says 80, she spent 270
```
₹270 left a wallet with ₹200, and it still says 80. Both shapes are in this one picture: the comparison is check-then-act, and the new balance is read-modify-write. A lock only around the writing would cure neither.
:::

::: quiz A class has `if key not in cache: cache[key] = load(key)`. Several threads use it. What can go wrong in standard Python?
- [ ] The dict can be damaged, because two threads write at once
- [ ] Nothing, the GIL runs one thread at a time
- [x] `load` can run twice for the same key
---
The dict stays whole, that much the GIL promises. But both threads can find the key missing before either has stored it. If `load` only reads, this costs time. If it charges a card, it costs a customer.
:::
