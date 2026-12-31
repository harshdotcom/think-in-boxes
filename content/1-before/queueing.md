---
title: "Queueing: why 80% busy already hurts"
key: Queueing
lead: "Requests do not arrive like a train timetable, they arrive like people: in bunches. So lines form long before a machine is full, and one small formula tells you how long they get."
hook: "One counter, and there is time for everyone, if only they came one by one. They come together. The clerk stood idle for two minutes, and now four people wait."
links: "estimates: where the number 60% full came from; latency: waiting is the largest part of the slow tail; queues: a line that you build on purpose; backpressure: what to do when more arrives than can leave; thread-locks: a lock is a counter with one clerk; llm-serving: a dear machine that must run nearly full, and how it copes"
terms: "utilisation = the share of time in which a machine is busy; service time = how long the work itself takes, without waiting; Little's law = people inside = arrivals per second × seconds each one stays; saturation = the point at which more arrives than can leave; connection pool = a fixed number of open lines to a database that requests share"
docs: "Queueing Theory, lecture notes, Adan and Resing, Eindhoven | https://www.win.tue.nl/~iadan/queue/queueing.pdf; Little's Law as Viewed on Its 50th Anniversary, 2011 | https://people.cs.umass.edu/~emery/classes/cmpsci691st/readings/OS/Littles-Law-50-Years-Later.pdf"
---
```scene alt="At night a small counter with one busy server. Four people stand in a tight line in front of it. A sign says 80 percent busy. Bhola shrugs behind them."
const g=night({moon:0}); hands(424,g,{n:1,up:44,look:'l',mood:'worried'}); table(388,g,76,{h:44}); sign(286,g,'80% busy',{fill:'y',h:146,size:17}); person(338,g,{i:0,look:'r',mood:'calm'}); person(286,g,{i:1,look:'r',mood:'sad'}); person(234,g,{i:2,look:'r',mood:'sad'}); person(182,g,{i:3,look:'r',mood:'angry'}); bhola(76,g,{look:'r',pose:'shrug',mood:'doubt',say:'But it is\n20% free!'});
```

::: why
A machine can only work on what is there. If nobody comes for a second, that second is lost: it cannot be saved up for later. If three come in the next second, two must wait, although on average there was enough time for all. So as soon as arrivals are **irregular**, free time and waiting exist side by side in the same machine. The fuller the machine, the fewer free gaps are left to catch up in, and the longer each bunch lives on.
:::

::: talk
bhola: The server is busy 80% of the time. So I may sell 20% more!
juhi: The answers take five times as long as the work.
bhola shock: Who is wasting my time?
juhi happy: Nobody. They are standing in line.
:::

## How many are inside | Little's law | inside = arrivals × time each one stays

A small restaurant: 40 guests come in an hour, each stays half an hour. How many chairs? 40 × ½ = 20. You have used **Little's law**:

> people inside = arrivals per second × seconds each one stays, or **L = λ × W**

It is one of the friendliest laws in computing. John Little proved it in 1961, and it asks for almost nothing: no matter how irregular the arrivals are, how the work varies, or in which order people are served. Only these must be true: you use averages over a long time, and what goes in comes out again, so the line does not grow for ever.

It connects three numbers of which you know two:

- 1,000 orders a second, each takes 0.2 s: **200 orders are in progress** at any moment. If one server can hold 50, you need at least four.
- 50 database connections, each used for 5 ms: at most 50 ÷ 0.005 = **10,000 questions a second**, whatever you do elsewhere.
- 300 requests are inside and 100 leave every second: a request takes **3 s**, even if the log claims 50 ms. The rest is waiting that nobody measured.

::: predict The database becomes slow: each question takes 50 ms and no longer 5. The orders keep coming at the same speed. What happens to the number of connections in use?
---
Ten times as many, since L = λ × W and W grew tenfold. If the pool was one fifth full, it would now need twice what it has. No connection is free, and every request stands in line for a connection, also those that wanted something quick. Slowness in one place turns into **crowding** in the place before it. That is the way in which failures travel through a system, from right to left.
:::

## Why there is a line at all | irregular | bunches make lines, not the average

Here is a clerk who needs exactly one minute for each guest. In both rows eight guests come in ten minutes, so the clerk is 80% busy in both.

```time unit=min max=11 alt="With regular arrivals each guest is served at once with small gaps between. With irregular arrivals, three guests arrive together; two wait, and later the clerk stands idle."
"Regular: clerk" 0..1 "A" g
1.25..2.25 "B" g
2.5..3.5 "C" g
3.75..4.75 "D" g
5..6 "E" g
6.25..7.25 "F" g
7.5..8.5 "G" g
8.75..9.75 "H" g
"Irregular: clerk" 0..1 "A" g
1..2 "B" g
2..3 "C" g
4.6..5.6 "D" g
5.6..6.6 "E" g
6.6..7.6 "F" g
7.6..8.6 "G" g
9..10 "H" g
"waiting: B" 0.1..1 "" r
"waiting: C" 0.2..2 "" r
"waiting: E" 4.7..5.6 "" r
"waiting: F" 4.9..6.6 "" r
"waiting: G" 5.1..7.6 "" r
```

Above, nobody waits. Below, five of eight do, and the clerk is *also* idle between C and D. Same work, same clerk, same average. The only difference is the bunches. If you could bring everybody at a fixed time, you could run a machine nearly full. A [queue](@queues) in front of slow work, which you can empty at a steady pace, is a way to do exactly that.

## The curve | 1 ÷ (1 − busy) | 80% busy: five times, 90%: ten times

When requests arrive independently of each other, and most are short but some are long, the average time inside has a simple form. (The books call this case **M/M/1**.) Here *busy* is the utilisation, a number from 0 to 1:

> time inside = work ÷ (1 − busy)

```chart x="busy, %" y="time inside, as a multiple of the work" alt="The curve stays low until 60 percent, reaches 5 at 80 percent, 10 at 90 percent and rises steeply towards 100 percent." h=300 max=21
fn y 0..95.2: 100/(100-x) "one server"
at x 50 "50%: 2"
at x 80 "80%: 5"
at y 10 "10 at 90%"
```

Do not believe the formula, let a line of people check it. This model throws 200,000 guests at one server:

```py run as=line hl="start = max || free_at = start + work"
import random


def time_inside(busy: float, guests: int = 200_000) -> float:
    """Average seconds from arrival to leaving, if the work takes 1 s."""
    random.seed(42)
    now = free_at = total = 0.0
    for _ in range(guests):
        now += random.expovariate(busy)  # the next guest arrives
        start = max(now, free_at)  # and waits until the server is free
        work = random.expovariate(1.0)
        free_at = start + work
        total += free_at - now
    return total / guests


for busy in (0.5, 0.8, 0.9, 0.95):
    print(f"{busy:.0%} busy: {time_inside(busy):5.1f} s   ", end="")
    print(f"formula {1 / (1 - busy):5.1f} s")
```

The heart is one line: `start = max(now, free_at)`. That *max* is the whole queue. Notice also the shape of the danger. From 50% to 80%, the time goes from 2 to 5. From 90% to 95%, one small step, it goes from 10 to 20. A system near the edge looks fine on Tuesday and is dead on Friday, with only 5% more guests.

::: sim queueing Fill it up
Move the busy share and watch the line. Find the point where you would be ashamed to be the owner. Then keep the busy share and add servers that share the line.
:::

## One line, many counters | pooling | share the line, and gaps get used

Ten servers, ten lines: you stand behind the person with the complicated question while the next clerk yawns. Ten servers, **one** line: nobody yawns while somebody waits.

```arch alt="Left: three separate lines, each with its own server; one line is long and one server is idle. Right: one shared line feeding three servers." gx=60
group "Own lines" : q1 q2 q3 a1 a2 a3
q1: queue "4 waiting" @0,0 {hot}
q2: queue "empty" @0,1
q3: queue "1 waiting" @0,2
a1: app "Hands 1" @1,0
a2: app "Hands 2" "idle" @1,1
a3: app "Hands 3" @1,2
q1 -> a1
q2 -> a2
q3 -> a3
group "One line" : q b1 b2 b3
q: queue "Patience" "2 waiting" @2.4,1 {dx=20}
b1: app "Hands 1" @4,0
b2: app "Hands 2" @4,1
b3: app "Hands 3" @4,2
q -> b1
q -> b2
q -> b3
```

How much is it worth? For servers that share a line there is a formula as well, by A. K. Erlang, who counted telephone calls. It is short enough to run:

```py run as=erlang
def waiting(servers: int, busy: float) -> float:
    """Average wait before the work starts, if the work takes 1 s."""
    load, blocked = servers * busy, 1.0
    for n in range(1, servers + 1):
        blocked = load * blocked / (n + load * blocked)
    must_wait = blocked / (1 - busy * (1 - blocked))
    return must_wait / (servers * (1 - busy))


for servers in (1, 2, 10, 100):
    waits = [waiting(servers, busy) for busy in (0.5, 0.8, 0.9, 0.95)]
    print(f"{servers:3} servers:", "  ".join(f"{w:7.3f}" for w in waits))
```

The columns are 50, 80, 90 and 95% busy. One server at 80% makes you wait 4 seconds for 1 second of work. Ten servers with one line, *equally busy*: a fifth of a second. A hundred: nothing you could feel. So the answer to "how full may it be?" depends on how many share the line. A single database primary should stay far from full. A large group of equal servers can go higher, if work can reach any free one.

::: bhola Send one cook home
"I have ten cooks, and each is idle 20% of the time. That is two whole cooks! I will send one home." An order takes a cook 10 minutes, and all share one list. What happens to the waiting time?
---
```py run after=erlang
for cooks in (10, 9, 8):
    busy = 8 / cooks
    if busy >= 1:
        print(f"{cooks} cooks: 100% busy, the line grows without end")
    else:
        minutes = 10 * waiting(cooks, busy)
        print(f"{cooks} cooks: {busy:.0%} busy, wait {minutes:.1f} minutes")
```
With nine cooks the wait is about three times as long. With eight the arithmetic of averages says "exactly enough", and the line never ends. The idle time was not waste. It was what kept the line short. Bhola still may send the cook home, but he should know what he sells.
:::

## Over the edge | saturation | more comes than leaves: the line only grows

Above 100% there is no average any more. Suppose 11 orders a second arrive and 10 can leave. After ten minutes 600 are in line, and the last one will wait a minute. The customer has gone, or worse, has pressed the button again. The server now works hard on answers that nobody will read.

It also does not end when the rush ends. If the arrivals fall to 8 a second, the line shrinks by only 2 a second, and it takes **five more minutes** to clear.

::: trap A longer line is not more capacity
When requests are refused because the line is full, the first idea is to allow a longer line. That helps for a short bunch. Against a steady overload it only turns a quick "no" into a slow "no". Limit the line by *time*: if the last in line would wait longer than the customer is willing to, say no at once. How to say it well is the subject of [backpressure](@backpressure).
:::

::: gadbad One office orders 200 lunches
One clerk, 50% busy, most jobs take a second. I send a single job that takes five minutes. No machine fails, no error is written. What happens?
---
Everybody behind it waits up to five minutes. In that time 150 others arrive, and the line is gone only about five minutes after the big job has ended. The *average* load hardly moved. This is called **head-of-line blocking**. Cures: cut big jobs into small pieces that let others pass, or give them their own line and their own server. A supermarket does it with the counter for five items.
:::

::: deep What if the work varies more, or less?
For one server, any kind of work and independent arrivals there is an exact formula (Pollaczek and Khinchin). The wait before the work is

> work × busy ÷ (1 − busy) × (1 + v) ÷ 2

where *v* is the variance of the work divided by the square of its average. If all jobs are equally long, *v* is 0 and the wait is **half** of what the curve above says. If they vary as in M/M/1, *v* is 1. If a few jobs are huge, *v* may be 20 and the wait is more than ten times as long, with the same average load. So there are three ways to a shorter line, and only one of them costs machines: be less busy, make the arrivals smoother, make the jobs more alike.
:::

::: draw Where can it wait?
A customer's order goes to Gate, then to one of three order servers with 50 worker threads each, then through a pool of 20 connections to Ledger. Draw it, and draw a small line of people at every place where a request can stand and wait. How many places are there?
---
```arch alt="Requests can wait in front of the gate, in front of the worker threads of a server, in front of the connection pool, and inside the database in front of its disk." 
c: client "Customers" @0,0
g: gate "Gate" @1,0
a*3: app "Order server" "50 threads" @2,0
p: tool "Pool" "20 connections" @3,0
d: db "Ledger" "locks, disk" @4,0
q1: queue "1" "open connections" @1,1
q2: queue "2" "all threads busy" @2,1
q3: queue "3" "no connection free" @3,1
q4: queue "4" "lock or disk" @4,1
c -> g
g -> a
a -> p
p -> d
q1 ~> g
q2 ~> a
q3 ~> p
q4 ~> d
```
Four. In most drawings none of them is shown, and most of them have no number on any screen. If a request is slow and every part swears it was quick, look for the line that nobody measures.
:::

::: quiz A server is 90% busy and answers in 10 times its work time. You add a second equal server, and both share one line. What happens?
- [ ] The time halves, to 5 times the work
- [x] It falls much more, to a little over the work itself
- [ ] Nothing, because the servers are equally fast
---
Each is now 45% busy, which is on the flat part of the curve, and two servers use each other's gaps. The formula for two servers gives about 1.25 times the work. Near the edge, a little more capacity buys a lot of time.
:::
