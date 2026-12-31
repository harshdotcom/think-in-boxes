---
title: "Async: one waiter, many tables"
key: Async
lead: "Most programs do not compute, they wait. With async, one thread looks after thousands of waiting jobs, because a job that waits says so and steps aside. It works as long as nobody blocks the way."
hook: "One waiter for all the tables. While one guest is still reading the menu, the other gets the bill. Nobody has a waiter of their own, and nobody notices."
links: "races: there are fewer places for one, but they still exist; producer-consumer: asyncio has a queue too; realtime: ten thousand open connections in one process; latency: ask at the same time and wait only for the slowest; llm-gateway: calls that last many seconds"
terms: "event loop = one thread that keeps many jobs and continues whichever is ready; coroutine = a function that can pause at an await and go on later; task = a coroutine that the loop runs alongside others; blocking call = a call that keeps the thread while it waits; structured concurrency = child jobs never outlive the block that started them; cancellation = asking a task to stop, which reaches it at its next await"
docs: "Coroutines and tasks, Python documentation | https://docs.python.org/3/library/asyncio-task.html; Developing with asyncio, Python documentation | https://docs.python.org/3/library/asyncio-dev.html; Notes on structured concurrency, Nathaniel J. Smith, 2018 | https://vorpus.org/blog/notes-on-structured-concurrency-or-go-statement-considered-harmful/"
---
```scene alt="One waiter stands in the middle with a notepad. On the left a guest is still reading the menu, on the right another one has finished and waves for the bill."
const g=room({lamp:250}); table(16,g,96,{h:42}); person(64,g,{i:0,look:'r',mood:'calm',pose:'hold',hold:'menu',k:.9}); table(330,g,70,{h:42}); dabba(365,g-46,{n:2,k:.8}); person(432,g,{i:3,look:'l',mood:'happy',pose:'wave',say:'The bill!',k:.9}); person(236,g,{i:2,look:'r',mood:'happy',pose:'point',hold:'1 2 3',say:"I'm coming!"});
```

::: why
Ask another machine in the same building and you wait about a quarter of a millisecond. In that time a processor could do hundreds of thousands of steps. A thread that waits does nothing, and yet it costs something: a stack of its own, a place in the system's list, and time to switch to it and back. For a hundred connections that does not matter. For ten thousand it does.

So turn it round. Not one worker for each job, but one worker for **all jobs that are ready**. For this to work, a job must say honestly: *I am waiting now, take the next one.* In Python the word for that is `await`.
:::

## Waiting together | await | the waits overlap, the work does not

```py run as=calls hl="await asyncio.sleep(seconds) || async with asyncio.TaskGroup() as group:"
import asyncio


async def ask(name: str, seconds: float) -> str:
    print("asked   ", name)
    await asyncio.sleep(seconds)  # stands for a call over the network
    print("answered", name)
    return f"{name} ok"


async def page() -> None:
    async with asyncio.TaskGroup() as group:
        menu = group.create_task(ask("menu", 0.03))
        price = group.create_task(ask("prices", 0.05))
        group.create_task(ask("open?", 0.01))
    print(menu.result(), "and", price.result())


asyncio.run(page())
```

All three were asked before the first one answered, and the answers came in the order of their speed. One after the other it would take 30 + 50 + 10 = 90 ms. Together it takes 50, the slowest of the three.

```time unit=ms max=90 alt="One after the other: menu 0 to 30, prices 30 to 80, open 80 to 90. Together: all start at 0, the slowest ends at 50."
"One by one" 0..30 "menu 30" b
30..80 "prices 50" y
80..90 "10" g
"Together: menu" 0..30 "30" b
"prices" 0..50 "50" y
"open?" 0..10 "10" g
at 50 "all there"
```

An `async def` function is a **coroutine**: it can stop in the middle and go on later. Calling it does nothing at all, it only makes the object. It runs when somebody writes `await`, or makes a **task** of it. A task runs *beside* the code that created it. `await ask(...)` three times in a row is again one after the other. That is the most frequent disappointment with async.

## What the loop does | event loop | take a ready one, run it until it waits, repeat

There is no magic inside. Here is an event loop in twenty lines. The jobs are Python generators, `yield 20` means *wake me in 20 ms*, and the clock is a number, so that you can check it by hand.

```py run hl="heappop || pause = next(job) || heappush(sleeping, (now + pause, name, job))"
from collections.abc import Iterator
from heapq import heappop, heappush

type Job = Iterator[int]


def dish(name: str, *waits: int) -> Job:
    for i, ms in enumerate(waits, 1):
        print(f"  {name}: step {i}, then waits {ms} ms")
        yield ms
    print(f"  {name}: finished")


def run(jobs: dict[str, Job]) -> None:
    sleeping: list[tuple[int, str, Job]] = []
    for name, job in jobs.items():
        heappush(sleeping, (0, name, job))
    while sleeping:
        now, name, job = heappop(sleeping)  # who wakes first?
        print(f"{now} ms")
        try:
            pause = next(job)  # run it until it waits again
        except StopIteration:
            continue
        heappush(sleeping, (now + pause, name, job))


run({"dosa": dish("dosa", 20, 20), "chai": dish("chai", 30)})
```

The real loop also asks the operating system *which of these ten thousand connections has something for me?*, and that is one single question. Then it goes the same way: take one that is ready, run it until its next `await`, take the next.

```state alt="A task is ready, then runs. At an await it waits. When the answer comes it is ready again. When the function returns it is done." gx=70
[*] @0,0
r: state "Ready" "in the line" @1,0
x: state "Running" "only one at a time" @2,0 {c=y}
w: state "Waiting" "costs no thread" @2,1 {c=v}
d: final "Done" "result or error" @3,0
[*] -> r
r -> x "its turn"
x -> w "await"
w -> r "the answer is here" {hv}
x -> d "return"
```

Two things follow. Only one task runs at any moment, and it gives up its turn **only at an `await`** (`async with` and `async for` contain one). So between two `await`s no other task can interfere, and you need no lock there. And a task that never awaits stops *all* the others.

::: predict Is there a race?
Two tasks run this function for the last dosa. Can both get it?

```py plain
async def buy(who: str) -> None:
    if stock["dosa"] > 0:
        await charge(who)
        stock["dosa"] -= 1
```
---
Yes. There is an `await` between the look and the act, and in it the other task looks too. This is [check-then-act](@races) with a gap that you can see, for once. Take the dosa first and give it back if the payment fails, or hold an `asyncio.Lock` around all three lines. If the `await` stood outside, there would be no race.
:::

## Children stay in the house | structured concurrency | the block ends when all its tasks have ended

What if one of three calls fails? In older code each task was started into the open and forgotten. Its error was noticed late or never, and the others went on working for a page that nobody would send. Nathaniel J. Smith compared this in 2018 to the old `goto`: the program jumps away, and from the text you cannot see when it comes back.

A `TaskGroup` gives tasks a house. The block does not end before all of them have ended. If one fails, the others are cancelled, and the error comes out at the bottom of the block, where you can catch it.

```py run hl="except* ConnectionError as errors:"
import asyncio


async def ask(name: str, ms: int, broken: bool = False) -> str:
    try:
        await asyncio.sleep(ms / 1000)
        if broken:
            raise ConnectionError(f"{name} does not answer")
        return name
    except asyncio.CancelledError:
        print(name, "was told to stop, and cleans up")
        raise


async def page() -> None:
    try:
        async with asyncio.TaskGroup() as group:
            group.create_task(ask("menu", 200))
            group.create_task(ask("prices", 10, broken=True))
    except* ConnectionError as errors:
        print("caught:", errors.exceptions[0])
    print("nobody is still running")


asyncio.run(page())
```

```tree alt="A tree of tasks. The page has the children menu, prices and suggestions. Suggestions has two children of its own. When prices fails, menu and suggestions with its children are cancelled."
page
  menu {r} : cancelled
  prices {y} : fails first
  suggestions {r}
    history {r} : cancelled
    model {r} : cancelled
```

It is `except*`, with a star, because several tasks can fail together, and they come as an `ExceptionGroup`. And note the `raise` after cleaning up: a task that swallows its cancellation and works on keeps the whole house open.

## Do not block the way | blocking call | one slow line without await stops everyone

```py run vary wrong hl="time.sleep(0.08) || await asyncio.to_thread(time.sleep, 0.08)"
import asyncio
import time


async def heartbeat() -> float:
    longest, last = 0.0, time.perf_counter()
    for _ in range(30):
        await asyncio.sleep(0.01)
        now = time.perf_counter()
        longest, last = max(longest, now - last), now
    return longest * 1000


async def bad() -> None:
    time.sleep(0.08)  # an old library, a big file, a long sum


async def good() -> None:
    await asyncio.to_thread(time.sleep, 0.08)


async def main() -> None:
    for name, job in (("bad", bad), ("good", good)):
        async with asyncio.TaskGroup() as group:
            beat = group.create_task(heartbeat())
            group.create_task(job())
        print(f"{name:4} longest pause of the others: {beat.result():.0f} ms")


asyncio.run(main())
```

The heart should beat every 10 ms. One blocking line, and **every** customer of this process waits, also those who asked for something quick. It is worse than with threads, because there only one would wait.

`asyncio.to_thread` moves the call to a helper thread. That is right for calls that *wait*. For long *computing* it does not help much in standard Python, since the helper needs the same [GIL](@races). That is work for another process. To find such lines, run with `asyncio.run(main(), debug=True)`: it reports every step that took longer than 100 ms.

::: gadbad One innocent import
Your async service answers 2,000 requests a second. A colleague adds a line that checks the address with a well-known HTTP library, the ordinary one, without `await`. It takes 20 ms. All tests are green. What happens in production?
---
Each request now holds the only thread for 20 ms. So at most 1 s / 20 ms = **50 requests a second** pass, instead of 2,000. The processor is nearly idle, memory is fine, and still everything queues. In the tests there was one request at a time, so nobody saw it. Remember the pattern *idle processor, long queue, low throughput*: somebody blocks the loop. The cure is a library that knows `await`, or `to_thread`.
:::

## Threads, processes or async? | the choice | waiting: async or threads; computing: processes

```flow alt="A decision tree. Does the job compute or wait? If it computes, use processes. If it waits: thousands at once? If yes and the libraries know await, async. Otherwise threads." gx=34
a: ask "Does it mostly\nwait?" @0,0
b: ask "Thousands\nat once?" @1,0
c: ask "Libraries with\nawait?" @2,0
p: step "Processes" "one for each core" @0,1 {c=o}
t: step "Threads" "a pool" @1,1 {c=b}
s: step "Async" "one loop" @3,0 {c=g}
a -> p "no, it computes"
a -> b "yes"
b -> t "no"
b -> c "yes"
c -> s "yes"
c -> t "no" {vh}
```

::: trade How do you do several things at once in Python?
- Async | very many waiting jobs in one thread, clear places where switching can happen | every library on the way must play along, one mistake stops all | gateways, chats, many slow calls
- Threads | old, blocking code works unchanged | some memory for each, races anywhere | tens or hundreds of waiting jobs
- Processes | all cores compute | nothing is shared, everything must be packed and sent across | pictures, large sums, models
- A build [without the GIL](@races) | threads that compute at the same time | some libraries are not ready, one thread alone runs a little slower | computing over shared data, after you have measured
:::

They combine: a server often runs one process for each core, with one loop in each, and a small thread pool for the old library.

::: bhola Suggestions, but not at any price
"Show dishes that people like you ate! But the page must never wait longer than 300 ms for that." The suggestion service sometimes takes two seconds. Build it.
---
```py run hl="async with asyncio.timeout(0.03):"
import asyncio


async def suggest(ms: int) -> list[str]:
    await asyncio.sleep(ms / 1000)
    return ["pav bhaji", "misal"]


async def suggestions(ms: int) -> list[str]:
    try:
        async with asyncio.timeout(0.03):  # 300 ms in real life
            return await suggest(ms)
    except TimeoutError:
        return []  # the page is fine without them


async def main() -> None:
    print("quick:", await suggestions(5))
    print("slow: ", await suggestions(200))


asyncio.run(main())
```
The timeout cancels the call at its `await`, so nothing goes on in the background. And the function promises a list in every case, so the page needs no `if`. That works for suggestions. For the bill you would not return an empty list.
:::

::: draw Two thousand open lines
2,000 riders in one city send their position every 4 seconds, over connections that stay open. Handling one message needs 0.2 ms of computing and a 3 ms wait for the cache. Draw what one second looks like for one loop, and work out how busy it is.
---
```time unit=ms max=5 alt="The first milliseconds: the loop computes 0.2 ms for rider 1, then 0.2 for rider 2, and so on, while the 3 ms waits for the cache overlap."
"The loop" 0..0.2 "" g
0.2..0.4 "" g
0.4..0.6 "" g
0.6..3 "free for others" n
"Rider 1" 0..0.2 "" g
0.2..3.2 "waits for the cache" v
"Rider 2" 0.2..0.4 "" g
0.4..3.4 "waits for the cache" v
"Rider 3" 0.4..0.6 "" g
0.6..3.6 "waits for the cache" v
```
2,000 / 4 = 500 messages a second. Computing: 500 × 0.2 ms = 100 ms in each second, so the loop is **10% busy**. The waits overlap and cost nothing: at any moment 500 × 0.003 = 1.5 of them are open. One thread is enough, for all 2,000 connections. With ten times the riders it would be 100% busy, and [long before that](@queueing) you start a second process.
:::

::: quiz An async function has a loop that computes for two seconds and contains no `await`. Another task waits for a network answer that arrives after 10 ms. When does the other task go on?
- [ ] After 10 ms, the loop interrupts the computing
- [x] After two seconds
- [ ] After 5 ms, when the interpreter changes tasks
---
The loop never interrupts anybody. A task keeps the thread until its next `await`, or until it returns. The 5 ms rule of Python is about **threads**, and here there is only one.
:::
