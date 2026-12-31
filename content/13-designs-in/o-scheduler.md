---
title: "Design a task scheduler"
key: Scheduler
lead: "Do this at eleven, do that every ten minutes, and if it fails try again. A scheduler keeps a pile of promises, sleeps until the next one is due, and gives it to a worker."
hook: "The slips lie in a pile, the earliest on top. So one look at one slip tells the worker how long to sleep."
links: "producer-consumer: the same condition, but there nobody waits for a time; timeouts-retries: why the waits between tries grow; durable-agents: the same promises, kept through a crash; o-limiter: time handed in from outside, as here; locks: when ten machines hold the same pile"
terms: "min-heap = a tree in a list whose smallest entry is always on top; fixed rate = the next run is counted from when this one was due; fixed delay = the next run is counted from when this one ended; misfire = a run whose time passed while nobody could do it; topological order = an order in which everything comes after what it needs"
docs: "heapq, Python documentation | https://docs.python.org/3/library/heapq.html; ScheduledExecutorService, Java documentation | https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ScheduledExecutorService.html; Apache Kafka, Purgatory, and Hierarchical Timing Wheels, Confluent, 2015 | https://www.confluent.io/blog/apache-kafka-purgatory-hierarchical-timing-wheels/"
---
```scene alt="On a table lies a pile of slips. The top one says 11:00. A worker sleeps standing beside it, under a clock that shows a quarter to eleven. Juhi puts one more slip in."
const g=room({lamp:0}); const t=table(170,g,150,{h:52}); [['14:00','paper'],['12:15','paper'],['11:30','paper'],['11:00','y']].forEach(([w,c],i)=>box(204-i*2,t-24-i*24,84,24,w,{fill:c,size:15,r:3})); clock(245,46,26,-120,-90); person(96,g,{i:2,look:'r',mood:'sleep',pose:'cross',say:'Wake me at 11'}); juhi(396,g,{look:'l',mood:'happy',pose:'give'}); box(318,g-84,50,24,'13:00',{fill:'paper',size:14,r:3});
```

::: why
A computer has no feeling for "at eleven". It can do two things: look at a clock, or sleep for a stated time. Looking all the time burns a processor to find out that nothing is due. Sleeping needs a number: **how long?** The answer is the distance to the *earliest* promise, and no other promise matters until then. So the heart of every scheduler is a structure that is good at exactly one question: what comes first?
:::

::: talk
bhola: At eleven, print the labels. Every ten minutes, look at the fridge. And if the printer sulks, try again!
juhi: What if printing takes twelve minutes?
gadbad grin: And what if I stop the machine from ten to noon?
:::

## Ask about time | ask | how late, how often again, what if missed

| Question | Answer |
| --- | --- |
| What is a task? | a name and a function to call |
| When? | once at a time, or again and again |
| How exact? | a second late is fine, early never |
| If it fails? | three tries, with growing pauses |
| If a repeat comes while the last one still runs? | not two at once |
| If the machine was off and five repeats were missed? | do it once, not five times |
| Does one task need another? | yes: pack only after cooking |
| **Left out** | surviving a restart, more than one machine |

The two answers about late and missed runs are where schedulers really differ. Ask them early.

Two nouns hide in the word "task". *Look at the fridge every ten minutes* is one thing. *Today's look at 10:40, second try* is another. The first is a **Job**, the second a **Run**. If you mix them, you soon have no place for the attempt number.

```class alt="Scheduler has an Agenda and a clock. The Agenda owns many Runs. Each Run belongs to one Job." gx=100
class Scheduler @0,0
- agenda: Agenda
- clock: Clock
+ add(job, delay)
+ step() -> bool
class Agenda @1,0 {c=y}
- heap: list[Run]
+ add(job, due, attempt)
+ pop_due(now) -> Run or None
+ next_due() -> time or None
class Run @1,1
+ due: float
+ seq: int
+ attempt: int
class Job @0,1
+ name: str
+ action: function
+ every: seconds or None
+ tries: int
Scheduler *-- Agenda
Agenda *-- Run {a=1 b=*}
Run --> Job "of" {a=* b=1}
```

## The earliest on top | min-heap | the smallest is on top, adding costs log n

A sorted list would answer "what is first?" too, but each new entry pushes others aside. A **min-heap** promises less: every parent is earlier than its children, and nothing else. That is enough for the top, and an entry climbs or sinks along one branch only. With a million runs a branch is about 20 long.

```tree alt="A heap of five runs: 11:00 on top, below it 11:30 and 12:15, and below 11:30 there are 14:00 and 13:00. Left and right are not in order."
11:00 {y}
  11:30 {b}
    14:00
    13:00
  12:15 {b}
```

```py run as=agenda type hl="order=True || compare=False || heappop"
from collections.abc import Callable
from dataclasses import dataclass, field
from heapq import heappop, heappush
from itertools import count


@dataclass(frozen=True)
class Job:
    name: str
    action: Callable[[], None]
    every: float | None = None
    tries: int = 3


@dataclass(frozen=True, order=True)
class Run:
    due: float
    seq: int
    job: Job = field(compare=False)
    attempt: int = field(default=1, compare=False)


class Agenda:
    def __init__(self) -> None:
        self._heap: list[Run] = []
        self._seq = count()

    def add(self, job: Job, due: float, attempt: int = 1) -> None:
        heappush(self._heap, Run(due, next(self._seq), job, attempt))

    def next_due(self) -> float | None:
        return self._heap[0].due if self._heap else None

    def pop_due(self, now: float) -> Run | None:
        if self._heap and self._heap[0].due <= now:
            return heappop(self._heap)
        return None
```

::: predict Two runs are due at the same second. What would happen without seq?
Think about how a heap decides which of two entries is smaller.
---
It would compare `due`, find them equal, and go on to the next field. A `Job` cannot be compared with `<`, so the program would stop with a `TypeError`, and only on the day when two times are equal. The number `seq` never repeats, so the comparison always ends there. It also makes the order fair: whoever came first goes first. Python's own manual gives this advice for heaps.
:::

## Done, again, or given up | after a run | repeat from the due time, retry with longer waits

```state alt="A run waits, becomes running when due, and then is done, or goes back to waiting as a retry, or is given up after the third failure. A done run of a repeating job gives birth to the next waiting run."
[*] @0,0
wait: state "Waiting" "in the heap" @1,0
run: state "Running" @2,0
done: final "Done" @3,0
dead: bad "Given up" "somebody is told" @3,1
[*] -> wait
wait -> run "due"
run -> done "ok"
run -> wait "failed, tries left" {from=b to=b}
run -> dead "failed, last try" {from=b to=l}
```

When is the next run of a repeating job? There are two honest answers, and Java's library has a method for each.

```time alt="Two rows for a job every 10 minutes that takes 4 minutes. Fixed rate starts at 0, 10, 20 and 30. Fixed delay starts at 0, 14 and 28." unit=min max=40
"fixed rate" 0..4 "0" g
10..14 "10" g
20..24 "20" g
30..34 "30" g
"fixed delay" 0..4 "0" b
14..18 "14" b
28..32 "28" b
```

::: trade From where do you count the next run?
- Fixed rate: from when it was due | stays on the clock: 10:00, 10:10, 10:20 | a slow run eats the pause, and missed runs pile up unless you skip them | reports, anything a person expects at a time
- Fixed delay: from when it ended | always a real pause in between | drifts: after a day nobody knows when it runs | checking a fridge, asking a weak system
:::

Our agenda gets the next run only **after** the last one ended. So the same job never runs twice at once, whichever answer you choose. We take fixed rate, and skip what was missed.

```py run as=sched after=agenda hl="self._clock() || next_time || 2 ** (run.attempt - 1)"
from math import floor


class Scheduler:
    def __init__(self, clock: Callable[[], float]) -> None:
        self._clock = clock
        self._agenda = Agenda()
        self.given_up: list[str] = []

    def add(self, job: Job, delay: float = 0) -> None:
        self._agenda.add(job, self._clock() + delay)

    def step(self) -> bool:
        """Do one run that is due. False if there is none."""
        run = self._agenda.pop_due(self._clock())
        if run is None:
            return False
        try:
            run.job.action()
        except Exception:
            self._failed(run)
        else:
            self._repeat(run)
        return True

    def _failed(self, run: Run) -> None:
        if run.attempt < run.job.tries:
            pause = 10 * 2 ** (run.attempt - 1)
            due = self._clock() + pause
            self._agenda.add(run.job, due, run.attempt + 1)
        else:
            self.given_up.append(run.job.name)
            self._repeat(run)

    def _repeat(self, run: Run) -> None:
        if every := run.job.every:
            missed = max(0, floor((self._clock() - run.due) / every))
            next_time = run.due + every * (missed + 1)
            self._agenda.add(run.job, next_time)
```

Look at the last line of `_failed`. A job that repeats must live on although today's run is given up. In Java's `ScheduledExecutorService` it does not: the manual says that an exception in one run suppresses all later ones. Many a nightly report has died quietly of that.

Now a day in the kitchen, with a clock made of a list. No test should have to wait ten minutes.

```py run after=sched
now = [0.0]
log: list[str] = []
plan = Scheduler(clock=lambda: now[0])


def printer() -> None:
    log.append(f"{now[0]:.0f}s printer")
    if now[0] < 25:
        raise OSError("no paper")


def fridge() -> None:
    log.append(f"{now[0]:.0f}s fridge")


def later(seconds: float) -> None:
    now[0] += seconds
    while plan.step():
        pass


plan.add(Job("labels", printer), delay=5)
plan.add(Job("fridge", fridge, every=600))
for _ in range(1300):
    later(0)
    now[0] += 1
print(log[:4], log[4:], sep="\n")
log.clear()
later(3000)  # the machine slept for 50 minutes
later(500)
print(log)
```

The printer is tried at 5, then 10 seconds later at 15, then 20 seconds later at 35, where paper has arrived. After the long sleep the fridge is looked at **once** and then returns to its old rhythm, on a multiple of 600. (In production add a little chance to each pause, as in [retries](@timeouts-retries), so that a hundred failed jobs do not all return together.)

## Many hands, one pile | workers | sleep until the earliest, and wake for an earlier one

One slow job must not hold up the rest, so several threads take from one agenda. Each does: look; if something is due, take it and do it; if not, sleep until the next due time. The catch is a wish that arrives **during** the sleep and is due earlier.

```seq alt="A worker finds the next run due at eleven and sleeps. Juhi's code adds a run due at half past ten and wakes everyone. The worker looks again and sleeps only until half past ten, then takes the run."
actors: w "Worker" worker, a "Agenda" store, c "Caller" client
w -> a: what is due?
a --> w: nothing, next is 11:00
w -> w: sleep until 11:00
c -> a: add a run for 10:30
a ->> w: wake up, look again
w -> a: what is due?
a --> w: nothing, next is 10:30
w -> w: sleep until 10:30
w -> a: what is due?
a --> w: here, print labels
```

```py run after=sched hl="self._wake.wait || self._wake.notify_all() || self._do(run)"
from threading import Condition, Thread
from time import monotonic, sleep


class Crew:
    def __init__(self, workers: int) -> None:
        self._agenda, self._wake = Agenda(), Condition()
        self._open = True
        self._threads = [
            Thread(target=self._work) for _ in range(workers)
        ]
        for thread in self._threads:
            thread.start()

    def add(self, job: Job, delay: float) -> None:
        with self._wake:
            self._agenda.add(job, monotonic() + delay)
            self._wake.notify_all()

    def _next(self) -> Run | None:
        with self._wake:
            while self._open:
                now = monotonic()
                if run := self._agenda.pop_due(now):
                    return run
                due = self._agenda.next_due()
                self._wake.wait(None if due is None else due - now)
            return None

    def _work(self) -> None:
        while run := self._next():
            self._do(run)  # outside the lock

    def _do(self, run: Run) -> None:
        run.job.action()  # retry and repeat: as before

    def close(self) -> None:
        with self._wake:
            self._open = False
            self._wake.notify_all()
        for thread in self._threads:
            thread.join()


crew, order = Crew(workers=2), list[str]()
crew.add(Job("late", lambda: order.append("late")), 0.30)
crew.add(Job("slow", lambda: sleep(0.25)), 0.0)
crew.add(Job("early", lambda: order.append("early")), 0.05)
sleep(0.5)
crew.close()
print(order)
```

This is right because of one sentence that is always true: **no worker sleeps longer than until the earliest run.** `add` keeps it true by waking everybody. Taking a run off the top keeps it true too, since the next one can only be later. With hundreds of threads it is wasteful to wake them all, and then one of them, a *leader*, sleeps on the clock for the others.

::: trap The wall clock
Never count a pause with the time of day. An administrator or a time server may set it back, and your ten seconds become an hour. `monotonic()` only ever goes forward. For "every day at 11:00" you need the calendar, and then you must also decide what happens on the day when the clocks change and 02:30 comes twice or never.
:::

## First cook, then pack | dependencies | a job is ready when all that it needs is done

Some jobs wait for no time but for each other. Draw them as a graph: an arrow means *before*. Take any job without an open arrow, do it, remove its arrows, repeat. The result is called a **topological order**, and Python has it ready, `graphlib`, with a check for circles.

```py run after=sched hl="self._order.done || self._open_next()"
from functools import partial
from graphlib import CycleError, TopologicalSorter


class Flow:
    """Jobs that need each other, on top of any scheduler."""

    def __init__(
        self,
        plan: Scheduler,
        jobs: list[Job],
        needs: dict[str, set[str]],
    ) -> None:
        self._plan = plan
        self._jobs = {job.name: job for job in jobs}
        self._order = TopologicalSorter(needs)
        self._order.prepare()  # CycleError if they wait in a circle
        self._open_next()

    def _open_next(self) -> None:
        for name in self._order.get_ready():
            self._plan.add(self._with_news(self._jobs[name]))

    def _with_news(self, job: Job) -> Job:
        def action() -> None:
            job.action()  # an error here means: not done, try again
            self._order.done(job.name)
            self._open_next()

        return Job(job.name, action, tries=job.tries)


now, seen, fails = [0.0], list[str](), iter([True, False])


def cook() -> None:
    if next(fails):
        raise OSError("no gas")
    seen.append("cook")


plan = Scheduler(clock=lambda: now[0])
names = ("shop", "labels", "pack")
jobs = [Job(n, partial(seen.append, n)) for n in names]
jobs.append(Job("cook", cook))
Flow(plan, jobs, {"cook": {"shop"}, "pack": {"cook", "labels"}})
for _ in range(30):
    while plan.step():
        pass
    now[0] += 1
print(seen)
try:
    Flow(plan, jobs, {"cook": {"pack"}, "pack": {"cook"}})
except CycleError:
    print("cook waits for pack, pack waits for cook: refused")
```

`Scheduler` was not changed. `Flow` wraps each job in one that also spreads the news, and a cook who fails is tried again before anybody packs. That is the reward for a small interface: the new wish fits **around** it.

## One more thing | the wish | due says when, priority says who first

::: bhola Food first!
"At noon everything is due at once, and the machine prints the monthly report while the rider waits! Food first." Juhi's first idea is to sort by `(due, priority)`. Why does that not help, and what does?
---
The report was due at 11:59:58 and the rider's label at 11:59:59. The two times are almost never **equal**, so the second part of the key is almost never looked at. There are two questions here, so there must be two piles: *who may go at all?* is sorted by time, and *who goes first among those who may?* by importance.

```py run after=agenda hl="self._ready"
class KindAgenda(Agenda):
    def __init__(self, rank: dict[str, int]) -> None:
        super().__init__()
        self._rank = rank
        self._ready: list[tuple[int, Run]] = []

    def pop_due(self, now: float) -> Run | None:
        while run := super().pop_due(now):
            rank = self._rank.get(run.job.name, 9)
            heappush(self._ready, (rank, run))
        return heappop(self._ready)[1] if self._ready else None


agenda = KindAgenda({"label": 1})
due_at = {"report": 58, "fridge": 59, "label": 60}
for name, due in due_at.items():
    agenda.add(Job(name, lambda: None), due)
while run := agenda.pop_due(now=61):
    print(run.job.name, run.due)
```
Only the agenda changed. The price: with enough food, the report never runs at all. That is **starvation**, and the usual cure is to let the rank improve with waiting time. (In `Crew`, `next_due` must also answer "now" while `_ready` is not empty.)
:::

::: exercise A test that can fail
Which single test would catch somebody who changes `run.due + every * (missed + 1)` into `self._clock() + every`?
---
Give the job a clock that has moved on: due at 600, but done at 604. Then ask for the next due time. Right is 1200, the changed code says 1204. With a clock that stands still during the run, both give 1200 and the test sees nothing. Test where the two ideas **differ**.
:::

::: ask How do you cancel a run?
Taking something out of the middle of a heap breaks its order. The usual trick is to mark it: keep a set of cancelled `seq` numbers and throw the run away when it comes to the top. That is cheap, but cancelled runs keep their memory until then. For timeouts, where nearly every timer is cancelled, this hurts. Kafka moved from a heap-like queue to **timing wheels** for this reason in 2015: buckets like the minutes on a clock face, where adding and removing cost the same however many there are.
:::

::: ask The machine restarts. What is left?
Nothing, everything was in memory. Put the runs in a table with `due`, `attempt` and `status`, and let workers take rows that are due with `SELECT ... FOR UPDATE SKIP LOCKED`, so that two never take the same. A worker may die after the work and before the note "done". Then the run comes again, so each job must be safe to do twice: see [idempotency](@idempotency).
:::

::: ask Ten machines, one job at 11:00. Who does it?
Either one machine is chosen as leader and only it hands out work, or all of them race for the same row and one wins. The second is less to build when you have a database anyway. In both cases a slow machine may believe for a moment that it still is the one, which is why [locks between machines](@locks) need a number that grows.
:::

::: quiz All workers sleep until 11:00. Somebody adds a run for 10:30 and nobody is woken. What happens?
- [ ] It runs at 10:30, because the heap puts it on top
- [x] It runs at 11:00, half an hour late
- [ ] It is lost
---
The heap knows the right order at once. But the workers looked at it before, and they sleep with the old answer. Data and sleepers must be told together, and that is why the add and the wake sit in one method, under one lock.
:::
