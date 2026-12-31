---
title: "Locks inside one program"
key: Locks
lead: "A lock lets one thread at a time through a door. Behind that sentence are three decisions: what the lock guards, how much it covers, and what the others do while they wait."
hook: "One key hangs beside the pantry. Whoever has it goes in alone, and hangs it back on the way out. The others wait, and nobody needs a rule about shelves."
links: "races: the accident that locks prevent; deadlock: what happens when you need two of them; producer-consumer: a condition at work; locks: the same word between machines, and a very different promise; proxy: a place to put a lock that the callers do not see"
terms: "mutex = mutual exclusion, a lock that one thread at a time can hold; granularity = how much data one lock covers; contention = threads waiting for the same lock; read-write lock = many readers together, or one writer alone; condition = a place to sleep until something may have become true; semaphore = a lock with several places; reentrant = the thread that holds it may take it again; compare-and-swap = write only if the value is still the one I read, as one step of the processor"
docs: "threading, Python documentation | https://docs.python.org/3/library/threading.html; ReadWriteLock, Java documentation | https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/locks/ReadWriteLock.html; java.util.concurrent.atomic, Java documentation | https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/atomic/package-summary.html"
---
```scene alt="A closed pantry door with one person's name on a sign: Ravi inside. The key hook beside it is empty. Two people stand in line before the door, one looks at a clock."
const g=room({lamp:0}); door(92,g,{label:'PANTRY'}); box(150,84,34,40,'',{fill:'wood',r:4}); line(167,96,167,106,{c:'steel',w:4}); text(167,142,'no key',{size:13.5,c:'soft'}); person(250,g,{i:0,look:'l',mood:'calm',pose:'cross',say:'Ravi has it'}); person(330,g,{i:3,look:'l',mood:'doubt',pose:'hips'}); clock(355,70,22,-90,60); bhola(420,g,{look:'l',mood:'worried',pose:'think'});
```

::: why
[Races](@races) need a gap: something is true, somebody else gets in, and it is no longer true. A processor can close the gap for one small number. It cannot do it for *your* rule, because it does not know it. "Free places and taken places are always ten together" is a sentence about two numbers, and between the two changes it is false.

So you mark the stretch in which the rule may be false for a moment, and let nobody else look until it is true again. That is all a lock is: an agreement that everybody asks at the same door. It works only if **everybody** does.
:::

## One door for one rule | mutex | a lock guards a rule, not a line

```py run type as=shelf hl="with self._lock:"
from threading import Lock


class Shelf:
    """Always true from outside: free + taken == 10."""

    def __init__(self) -> None:
        self._lock = Lock()
        self._free, self._taken = 10, 0

    def take(self) -> bool:
        with self._lock:
            if self._free == 0:
                return False
            self._free -= 1
            self._taken += 1
            return True

    def look(self) -> tuple[int, int]:
        with self._lock:
            return self._free, self._taken
```

```py run after=shelf
from concurrent.futures import ThreadPoolExecutor

shelf = Shelf()
with ThreadPoolExecutor(8) as pool:
    got = list(pool.map(lambda _: shelf.take(), range(25)))
print(got.count(True), "got a place,", shelf.look())
```

Four things to copy from these few lines. The check is **inside**, so nobody can leap between look and act. `look` takes the lock too, although it changes nothing: without it a reader could see 9 and 0, a moment in which the rule is false. `with` gives the lock back even if an error flies through. And the lock is a private part of the object whose rule it guards, so a caller cannot forget it.

When several threads wait, only one goes on. **Which** one is not defined. Python's manual says so, and most languages are the same unless you ask for a *fair* lock. A lock is not a queue.

::: trap The method that locks itself out
`take` holds the lock and calls `self.look()`, which wants the same lock. The thread now waits for itself, for ever. An `RLock` (reentrant lock) lets its owner in again. But the better cure is usually a private method `_look` that expects the lock to be held, and public ones that take it. An `RLock` hides the question of when the rule is true.
:::

## How much behind one door | granularity | one second inside is one second for all

Threads that wait for the same lock work one after the other. So the time spent **inside** decides how fast all of them together can be. If each job holds the lock for 2 ms, then 1 second has room for 500 jobs. It does not matter whether you have ten threads or a thousand.

```chart x="threads" y="jobs a second" alt="Two lines. With 2 milliseconds inside the lock, throughput rises with the threads up to 500 at ten threads, then stays flat. With 10 milliseconds inside, it stops at 100 jobs a second with two threads." h=280 max=600
fn g 1..24: min(x/0.020, 1/0.002) "2 ms inside"
fn r 1..24: min(x/0.020, 1/0.010) "10 ms inside"
at y 500 "1 s / 2 ms = 500" g
```

Each job takes 20 ms in total here. The red line stops at 1 s / 10 ms = 100. The formula is the smaller of *threads / 20 ms* and *1 / time inside*. A real program stays below it, because the threads do not take turns so neatly.

Two things push the ceiling up. **Hold it shorter**: take what you need, leave, then work. **Split it**: one lock for each kitchen instead of one for all, so that orders for different kitchens never meet.

```arch alt="Two designs. On the left one lock covers all four kitchens and three threads wait in line. On the right each kitchen has its own lock and three threads work at once." gx=50
group "coarse: one lock for all" : a1 a2 k
group "fine: one lock each" : b1 b2 k1 k2
a1: worker "Order for 7" @0,0
a2: worker "Order for 9" "waits" @0,1 {c=r}
k: store "All kitchens" "one lock" @1,0.5 {icon=lock}
b1: worker "Order for 7" @2,0
b2: worker "Order for 9" @2,1
k1: store "Kitchen 7" "its lock" @3,0 {icon=lock}
k2: store "Kitchen 9" "its lock" @3,1 {icon=lock}
a1 -> k
a2 -x k
b1 -> k1
b2 -> k2
```

::: trade How much should one lock cover?
- Everything | hard to get wrong, any rule can be kept | only one works at a time | little traffic, or very short work inside
- One for each thing (kitchen, account, order) | different things do not wait for each other | a job that needs two of them can [deadlock](@deadlock), and you must store the locks | much traffic on many separate things
- A fixed set, say 64, chosen by `hash(key) % 64` | nearly as good, no table of locks that grows | two keys sometimes share a lock for no reason | millions of keys
:::

::: bhola The report that stops the kitchen
"Every five minutes, print me all open orders, nicely sorted. But now the orders stop for a second whenever it prints!" The report runs under the same lock as the orders. The list has 2,000 entries, and laying it out takes a second. What do you change?
---
```py run
from threading import Lock


class Board:
    def __init__(self) -> None:
        self._lock = Lock()
        self._open: dict[int, str] = {}

    def add(self, number: int, dish: str) -> None:
        with self._lock:
            self._open[number] = dish

    def report(self) -> str:
        with self._lock:
            now = list(self._open.items())  # quick: a copy
        lines = [f"{n:>3} {dish}" for n, dish in sorted(now)]
        return "\n".join(lines)  # slow, but nobody waits


board = Board()
board.add(42, "dosa")
board.add(7, "thali")
print(board.report())
```
Copy inside, work outside. The report shows the state of one moment and may be a second old when it is printed. A report always was. The same rule forbids a network call, a disk write or a stranger's callback under a lock: you do not know how long they take, or which lock *they* want.
:::

## Many may read | read-write lock | readers together, a writer alone

Ten threads that only read cannot disturb each other. A **read-write lock** has two ways in: as a reader, together with other readers, or as a writer, alone.

```state alt="A read-write lock is free, or has readers inside, or has one writer inside. From free, a reader leads to reading and a writer to writing. In reading, more readers may come. When the last reader or the writer leaves, it is free again."
[*] @1,0
r: state "Readers inside" "one or more" @0,1
f: state "Free" @1,1
w: bad "One writer inside" "everyone else waits" @2,1 {c=y}
[*] -> f
f -> r "a reader enters"
r -> r "one more reader"
r -> f "the last reader leaves"
f -> w "a writer enters"
w -> f "the writer leaves"
```

Java and Go have one in the standard library, Python does not. Building one shows what a `Condition` is for.

```py run hl="wait_for || notify_all"
from collections.abc import Iterator
from contextlib import contextmanager
from threading import Condition


class ReadWrite:
    def __init__(self) -> None:
        self._cond = Condition()
        self._readers = self._waiting = 0
        self._writing = False

    @contextmanager
    def read(self) -> Iterator[None]:
        with self._cond:
            self._cond.wait_for(
                lambda: not self._writing and self._waiting == 0
            )
            self._readers += 1
        try:
            yield
        finally:
            with self._cond:
                self._readers -= 1
                self._cond.notify_all()

    @contextmanager
    def write(self) -> Iterator[None]:
        with self._cond:
            self._waiting += 1
            self._cond.wait_for(
                lambda: not self._writing and self._readers == 0
            )
            self._waiting -= 1
            self._writing = True
        try:
            yield
        finally:
            with self._cond:
                self._writing = False
                self._cond.notify_all()


menu = ReadWrite()
with menu.read(), menu.read():
    print("two readers at once")
with menu.write():
    print("one writer, alone")
```

Look at `self._waiting == 0`. Without it, new readers could keep slipping in, and at lunch a writer would never get its turn. That is **starvation**. With it, a waiting writer closes the door for new readers. Someone has to be favoured, and you choose who.

It pays less often than people think. The lock itself has more to do than a plain one, so with very short reads it can be *slower*. Java's manual describes the good case: filled once, rarely changed, searched all the time, by many threads at once. It adds that only measuring tells you.

## Sleep until it is true | condition | wait in a loop, for a fact and not for a call

A thread often needs more than its turn. It needs something to be **true**: three boxes on the counter, a free writer. Asking again and again burns the processor. A **condition** is a bell with a lock: `wait` gives back the lock and sleeps in one step, `notify` wakes sleepers.

```py run hl="self.cond.wait() || while len(self.boxes) < 3:"
from threading import Condition, Thread


class Counter:
    def __init__(self) -> None:
        self.cond, self.boxes = Condition(), list[str]()

    def put(self, box: str) -> None:
        with self.cond:
            self.boxes.append(box)
            self.cond.notify_all()

    def take_three(self) -> list[str]:
        with self.cond:
            while len(self.boxes) < 3:
                self.cond.wait()
            three, self.boxes = self.boxes[:3], self.boxes[3:]
            return three


counter = Counter()
rider = Thread(target=lambda: print("rider takes", counter.take_three()))
rider.start()
for box in ("B7", "B8", "C1", "C2"):
    counter.put(box)
rider.join()
print("left", counter.boxes)
```

::: predict `if` instead of `while`
Two riders wait, and boxes arrive one by one. What can happen if you write `if len(self.boxes) < 3: self.cond.wait()`?
---
The very first box rings the bell, and `notify_all` wakes both. The first rider does not look again and leaves with one box, the second with none. Being woken does not mean "it is true". It means "look again". So `wait` always stands in a `while` loop, or you use `wait_for`, which contains the loop. The same holds in Java, C++ and Go.
:::

## Several places, or none | semaphore | n places inside; and the way without any lock

A **semaphore** counts. It starts with a number of places, each `acquire` takes one, and at zero you wait. It protects a *quantity*: five connections, ten calls at a time to a company that allows ten. It does not protect data, because five may be inside together.

```py run hl="with ovens:"
from concurrent.futures import ThreadPoolExecutor
from threading import BoundedSemaphore, Lock
from time import sleep

ovens, lock = BoundedSemaphore(2), Lock()
inside = most = 0


def bake(tray: int) -> None:
    global inside, most
    with ovens:
        with lock:
            inside += 1
            most = max(most, inside)
        sleep(0.01)
        with lock:
            inside -= 1


with ThreadPoolExecutor(8) as pool:
    list(pool.map(bake, range(12)))
print("never more than", most, "trays in the ovens")
```

And can one do without a lock? For **one** value, yes. Processors have an instruction called **compare-and-swap**: *set it to 42 if it is still 41, and tell me whether you did.* You read, compute, and try. If somebody was quicker, you lose nothing but the attempt, and begin again.

```seq alt="Two threads read 41. A swaps 41 for 42 and succeeds. B tries to swap 41 for 42, is refused, reads 42 and swaps it for 43."
actors: a "Thread A" worker, n "sold = 41" store, b "Thread B" worker
a -> n: read
n --> a: 41
b -> n: read
n --> b: 41
a -> n: 41 to 42, if it is still 41
n --> a: done
b -> n: 41 to 42, if it is still 41
n --> b: no
b -> n: read
n --> b: 42
b -> n: 42 to 43, if it is still 42
n --> b: done
```

This is called **lock-free**: nobody can block the others by falling asleep at a bad moment. Java's `AtomicInteger` and Go's `atomic` package offer it. Python's standard library does not. It fits a counter or one reference. For two values that belong together you are back at a lock, or you put both into one frozen object and swap the reference to it. You have met the idea as compare-and-set for [machines](@locks), and you will meet it again as [a version number in a row](@db-locks).

::: draw One minute at the menu
A menu is guarded by the read-write lock from above. Readers R1 (0 to 4 s) and R2 (2 to 6 s). At 3 s a writer arrives who needs 2 s. At 4 s reader R3 arrives, who needs 2 s. Draw the bars: who waits, and until when?
---
```time unit=s max=12 alt="R1 reads from 0 to 4 and R2 from 2 to 6. The writer waits from 3 to 6 and writes until 8. R3 waits from 4 to 8 and reads until 10."
"R1" 0..4 "reads" b
"R2" 2..6 "reads" b
"Writer" 3..6 "waits" n
6..8 "writes" y
"R3" 4..8 "waits" n
8..10 "reads" b
```
R3 could have read together with R2, but the writer was already waiting, and our lock lets nobody pass it. Take out `self._waiting == 0` and R3 reads from 4 to 6, at the same time as R2. The writer still begins at 6 here. With a steady stream of readers it would never begin.
:::

::: quiz Each request holds one shared lock for 5 ms. You go from 50 to 100 threads. How many requests a second can pass now?
- [ ] About twice as many as before
- [x] At most 200, the same as before
- [ ] At most 20,000
---
1 second divided by 5 ms is 200, and it stays 200 with any number of threads. To get more, hold the lock for a shorter time, or split it. More threads only make the line longer.
:::
