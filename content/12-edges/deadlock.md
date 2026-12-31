---
title: "Deadlock: everybody waits, nobody moves"
key: Deadlock
lead: "Two threads each hold one thing and wait for the other. Neither is broken, neither gives up, and the program stands still without an error. Four conditions must meet for that, so breaking one of them is enough."
hook: "One has the pan and needs the spoon. The other has the spoon and needs the pan. Both are polite, both wait, and lunch is never cooked."
links: "thread-locks: you need two of them to get here; transactions: databases hold locks until the commit, so they meet this often; db-locks: how to lock rows without this trap; timeouts-retries: waiting with an end, between machines; partial-failure: a silent partner looks the same as a waiting one"
terms: "deadlock = a circle of threads in which each waits for something the next one holds; lock ordering = everybody takes several locks in the same fixed order; wait-for graph = a drawing of who waits for whom, in which a circle is a deadlock; livelock = all are busy making way for each other and nobody gets on; starvation = one thread never gets its turn, while others do; back-off = wait a random moment before you try again"
docs: "Hierarchical ordering of sequential processes (EWD 310), Edsger W. Dijkstra | https://www.cs.utexas.edu/~EWD/transcriptions/EWD03xx/EWD310.html; Explicit locking, PostgreSQL documentation | https://www.postgresql.org/docs/current/explicit-locking.html; Deadlock, lecture slides, Virginia Tech | https://rust.cs.vt.edu/documents/deadlock.pdf"
---
```scene alt="A stove between two cooks. Bhola on the left holds a pan and looks at the spoon. A helper on the right holds a spoon and looks at the pan. Both say: after you."
const g=room({lamp:240}); box(190,g-60,100,60,'STOVE',{fill:'steel',size:15}); bhola(92,g,{look:'r',mood:'doubt',hr:[150,140],say:'Spoon, please'}); path('M144 128 h40 q0 26 -20 26 q-20 0 -20 -26 Z',{fill:'dark'}); line(184,132,204,128,{c:'steel',w:6}); person(388,g,{i:3,look:'l',mood:'doubt',hl:[328,142],say:'Pan, please'}); line(328,146,306,112,{c:'wood',w:6}); circle(303,107,9,{fill:'wood'});
```

::: why
A lock makes others wait. That is its job, and it is harmless as long as the owner goes on and lets go in the end. But an owner can be a waiter too. As soon as a thread **holds one lock and waits for a second**, it passes its waiting on to everyone behind it. Follow the chain: who does it wait for, and who does *that* one wait for? If the chain comes back to where it began, there is nobody left who could move. No processor is busy, no error is raised. Time does not heal it, because nothing in the circle depends on time.
:::

## The embrace | the circle | I hold A and want B, you hold B and want A

Moving money between two wallets needs both of them. So it looks natural to lock the first, then the second.

```py run wrong hl="with first.lock: || got = second.lock.acquire(timeout=0.1)"
from dataclasses import dataclass, field
from threading import Barrier, Lock, Thread


@dataclass
class Wallet:
    owner: str
    rupees: int
    lock: Lock = field(default_factory=Lock)


meet = Barrier(2)
stuck: list[str] = []


def move(first: Wallet, second: Wallet) -> None:
    with first.lock:
        meet.wait()  # the unlucky moment: both hold one lock now
        got = second.lock.acquire(timeout=0.1)
        meet.wait()  # both have tried
    if not got:
        stuck.append(f"has {first.owner}, waits for {second.owner}")


asha, ravi = Wallet("Asha", 500), Wallet("Ravi", 500)
jobs = [
    Thread(target=move, args=(asha, ravi)),
    Thread(target=move, args=(ravi, asha)),
]
for j in jobs:
    j.start()
for j in jobs:
    j.join()
print("\n".join(sorted(stuck)))
```

The part that moves the money is left out, because nobody ever gets there. The `timeout` is there only so that this page can finish. With a plain `with second.lock:` both threads would stand there until somebody pulls the plug. Look at the two calls: each of them is fine. The mistake is in the **pair**, and you do not see it in any one function.

```seq alt="Thread 1 locks Asha, thread 2 locks Ravi. Then thread 1 asks for Ravi and waits, thread 2 asks for Asha and waits. Nobody can go on."
actors: a "Thread 1" worker, x "Asha's lock" store, y "Ravi's lock" store, b "Thread 2" worker
a -> x: lock
x --> a: yours
b -> y: lock
y --> b: yours
a -> y: lock
b -> x: lock
note a,b: thread 1 waits for 2, thread 2 waits for 1
```

## Four conditions, all at once | the four | alone, hold and wait, no taking away, a circle

Coffman, Elphick and Shoshani wrote the list down in 1971. A deadlock needs **all four**, so every cure is a way to break one.

| Condition | In the kitchen | Break it by |
| --- | --- | --- |
| **Mutual exclusion**: only one can have it | one pan | not sharing, or sharing only what never changes |
| **Hold and wait**: keep one, wait for the next | pan in hand, waiting for the spoon | taking all at once, or letting go before you wait |
| **No preemption**: nobody can take it away | nobody pulls the pan from Bhola's hand | a timeout, or a referee who picks a victim |
| **Circular wait**: the chain closes | you wait for me, I wait for you | one fixed order for everybody |

The fourth one becomes visible in a **wait-for graph**. Draw an arrow from each waiter to the one it waits for. A chain is normal. A circle is a deadlock.

```flow alt="On the left a chain: thread C waits for B, B waits for A, A works. On the right a circle of three threads D, E and F, each waiting for the next." gx=70
a: ok "A" "works" @0,0
b: step "B" "waits" @0,1
c: step "C" "waits" @0,2
c -> b
b -> a "will end"
d: err "D" "waits" @2,0
e: err "E" "waits" @3,1
f: err "F" "waits" @1,1
d -> e {hv c=r}
e -> f "will never end" {c=r from=b to=b}
f -> d {vh c=r}
```

## Give every lock a number | lock ordering | lowest first, always and everywhere

Suppose every lock has a number, and everybody takes the lowest first. Can there still be a circle? Take the thread in it that holds the **highest** lock of all. It waits for another lock. By the rule that one must be higher still. But there is none. So there is no circle. That is the whole proof, and it is worth being able to say it.

```py run hl="sorted("
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from threading import Lock


@dataclass
class Wallet:
    id: int
    rupees: int
    lock: Lock = field(default_factory=Lock)


def move(giver: Wallet, taker: Wallet, amount: int) -> None:
    low, high = sorted((giver, taker), key=lambda w: w.id)
    with low.lock, high.lock:
        giver.rupees -= amount
        taker.rupees += amount


asha, ravi = Wallet(1, 500), Wallet(2, 500)
with ThreadPoolExecutor(8) as pool:
    for _ in range(5_000):
        pool.submit(move, asha, ravi, 1)
        pool.submit(move, ravi, asha, 1)
print(asha.rupees, ravi.rupees, "together", asha.rupees + ravi.rupees)
```

Ten thousand moves in both directions, and nobody is stuck. What the order *is* does not matter. It must only be the same for all and never change: an id, a primary key, a name. Mind one trap: if giver and taker are the same wallet, the thread waits for itself. Check for that first.

For different **kinds** of locks, write the order down in one place: *first the order, then the kitchen, then the wallet*. A new colleague cannot guess it.

::: predict Five philosophers
Dijkstra's famous puzzle. Five philosophers sit in a circle, with one fork between each two neighbours. To eat, each needs both forks beside them. Everybody reaches for the left fork first. When does it go wrong, and what does the numbering rule change?
---
```ring alt="Five philosophers around a table with five numbered forks between them. Philosopher E sits between fork 5 and fork 1."
node "A" 36 g
node "B" 108 g
node "C" 180 g
node "D" 252 g
node "E" 324 y "takes 1 before 5"
key "fork 1" 0
key "fork 2" 72
key "fork 3" 144
key "fork 4" 216
key "fork 5" 288
```
If all five take their left fork in the same moment, all forks are gone and everybody waits for the right one: a circle of five. With the rule "lowest number first", four of them do what they did before. Only E, who sits between 5 and 1, has to begin on the other side. E now waits for fork 1 with **empty hands**, so fork 5 stays free, and D can eat. One left-hander saves the table.
:::

```py run
from threading import Barrier, Lock, Thread


def dinner(ordered: bool) -> int:
    forks = [Lock() for _ in range(5)]
    together, fed = Barrier(5), list[int]()

    def careful(i: int) -> None:
        low, high = sorted((i, (i + 1) % 5))
        with forks[low], forks[high]:
            fed.append(i)

    def greedy(i: int) -> None:
        with forks[i]:
            together.wait()  # everybody holds the left fork
            if forks[(i + 1) % 5].acquire(timeout=0.1):
                fed.append(i)
            together.wait()  # everybody has tried

    eat = careful if ordered else greedy
    guests = [Thread(target=eat, args=[i]) for i in range(5)]
    for g in guests:
        g.start()
    for g in guests:
        g.join()
    return len(fed)


print("left fork first:  ", dinner(ordered=False), "have eaten")
print("lowest fork first:", dinner(ordered=True), "have eaten")
```

## When you cannot order them | let go | try, give back, wait a random moment

Sometimes you learn only on the way which second lock you need. Then break another condition: do not wait while you hold something. Try the second lock. If it is taken, **give back the first** and begin again.

This has a trap of its own. Two people meet in a corridor. Both step aside, to the same side. Both step back. They are polite, busy, and stuck.

```strip alt="Three panels. Two people meet in a corridor. Both step to the left side, then both to the right side, still face to face. In the third one waits a moment and the other passes."
cap: Both step aside, to the same side.
const g=room({y:200,lamp:0}); person(84,g,{i:0,look:'r',mood:'happy',pose:'give',say:'After you'}); person(222,g,{i:2,look:'l',mood:'happy',pose:'give'}); arrow([84,214],[50,214],{c:'y'}); arrow([184,214],[150,214],{c:'y'});
---
cap: Both step back. Livelock: very busy, no progress.
const g=room({y:200,lamp:0}); person(84,g,{i:0,look:'r',mood:'doubt',pose:'give'}); person(222,g,{i:2,look:'l',mood:'doubt',pose:'give',say:'After you'}); arrow([116,214],[150,214],{c:'y'}); arrow([216,214],[250,214],{c:'y'});
---
cap: One waits a random moment, and the other is through.
const g=room({y:200,lamp:0}); person(80,g,{i:0,look:'r',mood:'happy',pose:'stand',think:'one... two...'}); person(240,g,{i:2,look:'l',mood:'happy',pose:'wave'}); arrow([222,214],[176,214],{c:'g'}); clock(160,60,16);
```

That is a **livelock**. The cure is chance: wait a *random* moment before you try again, and one of them will be first. You know this from [retries between machines](@timeouts-retries). A third relative is **starvation**: the others eat and one never does, because somebody quicker always takes its turn. Dijkstra's own solution for the philosophers had no deadlock, and he remarked that two neighbours could still starve the one between them.

::: trade What do you do about deadlocks?
- One fixed order for all locks | they cannot happen, provably | everybody must know the order, and keep it | the locks are known before you start
- One bigger lock | nothing to order | less can happen at once | the short, simple way, often good enough
- Try, let go, wait a random moment | works without knowing the locks beforehand | work is thrown away, and you must be able to begin again | rare clashes
- A referee that finds circles and stops one | your code may be careless about order | the stopped one must be repeated | databases do this for you
- No second lock: send [a message](@producer-consumer) to the owner | no hold and wait at all | the answer comes later | parts that can work on their own
:::

## The referee in the database | the victim | the database finds the circle and stops one

A database cannot know the order in which your transactions will touch rows. So PostgreSQL looks for circles. If a transaction has waited for a second, it draws the wait-for graph and stops one that stands in the circle.

```sql file=wallets.sql run quiet
CREATE TABLE wallet (owner text PRIMARY KEY, rupees int);
INSERT INTO wallet VALUES ('Asha', 500), ('Ravi', 500);
```

```sql run sessions with=wallets.sql
A> BEGIN;
B> BEGIN;
A> UPDATE wallet SET rupees = rupees - 100 WHERE owner = 'Asha';
B> UPDATE wallet SET rupees = rupees - 50 WHERE owner = 'Ravi';
A> UPDATE wallet SET rupees = rupees + 100 WHERE owner = 'Ravi';
B> UPDATE wallet SET rupees = rupees + 50 WHERE owner = 'Asha';
A> ROLLBACK;
B> COMMIT;
```

One was sacrificed and the other finished. Which one it hits is not promised. So a program that talks to a database must be ready for the error *deadlock detected*, and repeat the **whole** transaction. And it should make it rare: update rows in the order of their key. Threads in your own program have no such referee. There you are the only one who can see the circle.

::: bhola Tell the rider at once
"When an order is ready, call the rider's phone app straight away." The kitchen class does it like this: it takes its lock, marks the order as ready, and calls `rider.notify(order)`, all under the lock. Now and then everything stops. The rider class has a lock too, and when a rider asks for the next box, it calls `kitchen.next_ready()` under its own lock. What happened, and what do you change?
---
Kitchen lock, then rider lock. And the other way round: rider lock, then kitchen lock. Two orders for the same two locks, spread over two files. The rule that prevents it: **never call somebody else's code while you hold a lock.** Collect what must be said, let go, then say it.

```py run
from collections.abc import Callable
from threading import Lock


class Kitchen:
    def __init__(self, tell: Callable[[int], None]) -> None:
        self._lock, self._tell = Lock(), tell
        self._ready: list[int] = []

    def finished(self, order: int) -> None:
        with self._lock:
            self._ready.append(order)
        self._tell(order)  # outside: we hold nothing here

    def next_ready(self) -> int | None:
        with self._lock:
            return self._ready.pop(0) if self._ready else None


def rider(order: int) -> None:
    print("rider is told", order, "and takes", kitchen.next_ready())


kitchen = Kitchen(tell=rider)
kitchen.finished(42)
```
The callback comes straight back into the kitchen and asks for the same lock, and it gets it. With the call under the lock, this small program would hang for ever, with only one thread.
:::

::: draw Three transfers
Thread 1 moves money from wallet 1 to 2, thread 2 from 2 to 3, thread 3 from 3 to 1. Each locks the giver first. Draw the wait-for graph for the worst moment. Then apply the rule "lowest number first" and draw it again.
---
```flow alt="First a circle: T1 waits for T2, T2 for T3, T3 for T1. Then with ordering a chain: T1 and T3 want lock 1 first, one of them holds nothing, so T2 can finish." gx=66
a: err "T1" "has 1, wants 2" @0,0
b: err "T2" "has 2, wants 3" @1,0
c: err "T3" "has 3, wants 1" @2,0
a -> b {c=r}
b -> c {c=r}
c -> a "closes the circle" {c=r from=b to=b}
d: step "T3" "has nothing, wants 1" @0,2
e: step "T1" "has 1, wants 2" @1,2
f: ok "T2" "has 2 and 3, works" @2,2
d -> e
e -> f
```
Only thread 3 changes: it used to take 3 before 1, and now it takes 1 before 3. It waits with empty hands, so wallet 3 stays free, thread 2 finishes, then 1, then 3.
:::

::: quiz All threads take the locks A and B in the same order, A first. Thread 1 holds A and wants B. Thread 2 holds B. Is this a deadlock?
- [x] No: thread 2 will not ask for A any more, so it can finish
- [ ] Yes: thread 1 holds one lock and waits for another
- [ ] It depends on how long thread 2 needs
---
Holding and waiting is only one of the four conditions. A comes before B, so whoever has B is past A. Thread 2 finishes and lets go, and thread 1 goes on. There is no circle. Slow is not stuck.
:::
