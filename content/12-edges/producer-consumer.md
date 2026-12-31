---
title: "Producer and consumer: a counter between two speeds"
key: Producer, consumer
lead: "Some threads make work, others do it, and they are never equally fast. Put a short counter between them. It keeps both busy, and when it is full it says to the faster one: wait."
hook: "The cook is quick, the packer is slow, and the counter has three places. When all three are taken, the cook has to pause. Nobody shouts, the counter says it."
links: "queues: the same idea between machines; backpressure: what a full counter tells the rest of the system; queueing: how long the line gets; thread-locks: the condition used here; patterns-together: a pipeline of small parts; async: the same pattern without threads"
terms: "producer = a thread that makes work and puts it down; consumer = a thread that picks work up and does it; bounded queue = a queue with a largest length, which makes the producer wait; sentinel = a special item that means \"no more work\"; thread pool = a fixed number of threads that take jobs from one queue; future = a receipt for a result that is not there yet"
docs: "queue, Python documentation | https://docs.python.org/3/library/queue.html; concurrent.futures, Python documentation | https://docs.python.org/3/library/concurrent.futures.html; threading.Condition, Python documentation | https://docs.python.org/3/library/threading.html#condition-objects"
---
```scene alt="A counter with three lunch boxes. Bhola on the left holds a fourth box and has to wait. A helper on the right slowly packs the first one."
const g=room({lamp:250}); const t=table(170,g,150,{h:48}); dabba(196,t,{code:'3',k:.85}); dabba(245,t,{code:'2',k:.85}); dabba(294,t,{code:'1',k:.85}); bhola(92,g,{look:'r',mood:'worried',pose:'hold',dabba:'4',say:'No room!'}); person(388,g,{i:1,look:'l',mood:'calm',hl:[318,t-22],say:'One at\na time'});
```

::: why
If the cook hands each box directly to the packer, both must be ready in the same second. So the faster one always waits for the slower one, and each small delay stops both. Put something **between** them, and each can work at its own speed for a while. The counter takes up the unevenness.

But a counter cannot repair a difference that lasts. If the cook makes 10 a minute and the packer packs 8, two more boxes stand there every minute, for ever. So the counter needs an edge. Without an edge, it is only a slow way to run out of memory.
:::

## Build it once by hand | the counter | one lock, two reasons to wait

There are two reasons to wait: the producer waits while it is **full**, the consumer waits while it is **empty**. Each gets its own [condition](@thread-locks), and both conditions share one lock, because they talk about the same boxes.

```py run type as=counter hl="self.not_full.wait_for || self.not_empty.wait_for || self.not_empty.notify() || self.not_full.notify()"
from collections import deque
from threading import Condition, Lock


class Counter[T]:
    def __init__(self, places: int) -> None:
        self.items: deque[T] = deque()
        lock = Lock()
        self.not_full = Condition(lock)
        self.not_empty = Condition(lock)
        self.places = places

    def put(self, item: T) -> None:
        with self.not_full:
            self.not_full.wait_for(lambda: len(self.items) < self.places)
            self.items.append(item)
            self.not_empty.notify()

    def take(self) -> T:
        with self.not_empty:
            self.not_empty.wait_for(lambda: self.items)
            item = self.items.popleft()
            self.not_full.notify()
            return item
```

```py run after=counter
from threading import Thread

counter, packed = Counter[int](places=3), list[int]()
fullest = 0


def cook() -> None:
    global fullest
    for box in range(1, 1_001):
        counter.put(box)
        fullest = max(fullest, len(counter.items))


def pack() -> None:
    for _ in range(1_000):
        packed.append(counter.take())


threads = [Thread(target=cook), Thread(target=pack)]
for t in threads:
    t.start()
for t in threads:
    t.join()
print(len(packed), "packed, in order:", packed == sorted(packed))
print("never more than", fullest, "on the counter")
```

Read `put` once more, slowly. It waits with `wait_for`, so it looks again after waking. It rings the **other** bell: a new box is news for the packer. And `wait` gives the lock away while it sleeps. If it kept it, the packer could never come in to make room, and you would have a [deadlock](@deadlock).

Languages that care about every byte build the counter as a **ring buffer**: a fixed array and two positions that walk round and round. Nothing is ever moved or allocated.

```cells alt="A ring buffer of six places. Box 9 stands at place 0 and box 10 at place 1, then two empty places, then box 7 at place 4 and box 8 at place 5. Take from place 4, put into place 2." cw=62
place | 0 | 1 | 2 | 3 | 4 | 5
box | 9 {y} | 10 {y} | _ | _ | 7 {g} | 8 {y}
> take next from place 4, put next into place 2; after place 5 comes place 0 again
```

## The ready-made one | queue.Queue | thread-safe, blocking, and unbounded unless you say so

You will not write this class at work. `queue.Queue` does the same, comes with Python, and has more safety inside than ours.

```py run
from queue import Full, Queue

orders: Queue[str] = Queue(maxsize=2)
orders.put("thali")
orders.put("dosa")
try:
    orders.put("idli", timeout=0.05)
except Full:
    print("counter full: tell the customer now, not in an hour")
print(orders.get(), orders.get())
```

What should happen when it is full is a decision about people, not about threads. `put` waits. `put` with a timeout gives up and tells somebody. That signal, *not so fast*, is called [backpressure](@backpressure).

::: gadbad The counter without an edge
You wrote `Queue()` and left out the number, so it has no limit. At lunch 1,000 orders a second arrive, and your threads manage 900. Each waiting order takes 2 KB of memory. I do nothing at all. I sit and watch. What do I see after an hour, and what do the customers see?
---
100 too many each second make 360,000 waiting orders after an hour, that is 720 MB, and it goes on until the process is killed. But the customers suffer much earlier. After one minute 6,000 orders are waiting, and a new one waits 6,000 / 900 = 6.7 s. After an hour it waits 400 s, and by then the customer is gone, while your threads cook for somebody who has left. Then the process dies and **all** 360,000 are lost, because a queue in memory is not stored anywhere. With `maxsize=1000` nobody waits longer than 1.1 s, and a tenth of the customers hear at once: *please try again*. That is the better kind of bad.
:::

## Closing time | shut down | no new work, finish the rest, then go home

Stopping is the part that is forgotten. A consumer sits in `get()` and sleeps. If nobody ever puts anything again, it sleeps for ever, and the program does not end.

```state alt="A queue is open. Shutdown leads to draining: nothing new comes in, the rest is worked off. When it is empty it is closed. Shutdown with immediate leads directly from open to closed."
[*] @0,0
o: state "Open" "put and get" @1,0
d: state "Draining" "put fails, get works" @2,0 {c=y}
c: final "Closed" "get fails too" @3,0
[*] -> o
o -> o "put, get"
o -> d "shutdown()"
d -> d "get"
d -> c "the last item\nis taken"
o -> c "shutdown(immediate=True)" {from=b to=b}
```

Python has this since 3.13. After `shutdown()`, a `put` raises `ShutDown`, and `get` goes on until the queue is empty and raises it then.

```py run hl="orders.shutdown() || except ShutDown:"
from queue import Queue, ShutDown
from threading import Thread

orders: Queue[int] = Queue(maxsize=5)
done: list[int] = []


def worker() -> None:
    while True:
        try:
            order = orders.get()
        except ShutDown:
            return
        done.append(order)


crew = [Thread(target=worker) for _ in range(3)]
for w in crew:
    w.start()
for order in range(20):
    orders.put(order)
orders.shutdown()
for w in crew:
    w.join()
print(len(done), "orders done, everybody has gone home")
```

In older code you will meet the **sentinel**: put a special item, often `None`, once for *each* consumer, and whoever takes one goes home. Count well: one too few, and one thread stays for ever.

::: trap The worker that dies in silence
An order with a missing address raises an error inside `worker`. That thread ends. The message is on the screen, but nobody looks there, and the other threads go on. After three such orders all three workers are dead, the queue fills up, and `put` waits for ever. So catch errors **for each item**, inside the loop: note them, put the item aside, take the next one.
:::

## A crew you can hire | thread pool | fixed threads, one queue, a receipt for each job

Worker threads around a queue are so common that they come as one object. A **thread pool** has a queue inside. `submit` puts a job into it and gives you a **future**, a receipt that you can exchange for the result later.

```arch alt="Requests submit jobs into the pool's queue. Three worker threads take from the queue. Each caller holds a future, into which the worker puts the result."
group "ThreadPoolExecutor(3)" : q w
c: person "Caller" @0,0.5
q: queue "Queue" "no limit" @1,0
w*3: worker "Thread" @2,0
f: store "Future" "empty until done" @1,1
c -> q "submit(job)"
q -> w "next"
w -> f "result, or error" {vh}
c -> f "result()" {hv}
```

```py run hl="job.result()"
from concurrent.futures import ThreadPoolExecutor


def distance(address: str) -> int:
    if not address:
        raise ValueError("no address")
    return len(address)


with ThreadPoolExecutor(max_workers=3) as pool:
    jobs = [pool.submit(distance, a) for a in ("Dadar", "", "Bandra")]
for job in jobs:
    try:
        print(job.result(), "km")
    except ValueError as error:
        print("failed:", error)
```

The error waited inside the receipt. If you never call `result()`, you never hear of it. Two more facts to know. The queue inside has no limit, so everything Gadbad said applies here too. And a job must never wait for another job of the **same** pool: if all threads are waiting, nobody is left to do the work.

**How many threads?** For work that waits (network, disk), use [Little's law](@queueing): threads = jobs a second × seconds each one takes. 40 calls a second to a card company, 0.7 s each: 40 × 0.7 = **28 threads**, plus some air. For work that computes, more threads than cores do not help, and in standard Python threads that compute in pure Python do not help at all: that is a job for processes, as the next lesson shows.

::: trade How do you hand work to other threads?
- A new thread for each job | nothing to manage | no limit: 10,000 jobs start 10,000 threads | a handful of long jobs
- A thread pool | limited threads, results and errors come back | the waiting line has no edge unless you add one | many short jobs that wait for something
- Your own queue and workers | you choose the edge, the order, the closing time | you write the loop and the error handling | a stream that never ends
- A [queue on another machine](@queues) | survives a restart, many servers can help | slower, one more system to run | work that must not be lost
:::

::: bhola The office party first
"Orders for more than 20 people go first. Always!" Change the queue, not the workers.
---
```py run
from dataclasses import dataclass, field
from itertools import count
from queue import PriorityQueue

ticket = count()


@dataclass(order=True)
class Job:
    urgency: int
    number: int = field(default_factory=lambda: next(ticket))
    dish: str = field(default="", compare=False)


orders: PriorityQueue[Job] = PriorityQueue(maxsize=100)
for people, dish in [(2, "dosa"), (25, "biryani"), (1, "idli"), (40, "thali")]:
    orders.put(Job(urgency=0 if people > 20 else 1, dish=dish))
while not orders.empty():
    print(orders.get().dish, end="  ")
```
`PriorityQueue` hands out the smallest item first. The running number keeps orders of equal urgency in the order of arrival. And tell Bhola the price: if big orders never stop coming, the small ones never get their turn. That is starvation, and the usual cure is to let an order become more urgent the longer it waits.
:::

::: draw A line with three stations
Orders are checked (5 ms, computing), then priced by a slow outside service (200 ms, waiting), then saved (10 ms). 50 orders arrive each second. Draw the stations with queues between them, and write the number of threads at each one.
---
```arch alt="Orders go to one checking thread, then to a queue with 100 places, then to 12 pricing threads, then to a second queue with 100 places, then to one saving thread."
a: worker "Check" "1 thread" @0,0
q1: queue "Queue" "at most 100" @1,0
b*12: worker "Price" "outside service" @2,0
q2: queue "Queue" "at most 100" @2,1
c: worker "Save" "1 thread" @3,1
a -> q1
q1 -> b
b -> q2 {from=b to=t}
q2 -> c
```
Threads = arrivals × time. Checking: 50 × 0.005 = 0.25, so 1. Pricing: 50 × 0.2 = 10, so 12 with some air. Saving: 50 × 0.01 = 0.5, so 1. If the outside service becomes slow, the first queue fills, then checking has to wait, and the customers hear it at the door. The pressure walks backwards through the line, and nothing overflows.
:::

::: quiz Four threads take work from one `Queue`. You want to stop them all and use `None` as the sign to go home. What do you put?
- [ ] One `None`, all of them will see it
- [x] Four times `None`
- [ ] Nothing, they stop when the queue is empty
---
An item is taken by exactly one consumer, and the sign is an item like any other. With a single `None`, one thread goes home and three wait for ever. `shutdown()` from Python 3.13 does not have this problem: it speaks to all of them.
:::
