---
title: "Latency: where the time goes"
key: Latency
lead: "Latency is the time from the question to the answer. Learn a dozen numbers by their power of ten, look at the slow requests and not at the average, and you can tell from a drawing whether it can be fast."
hook: "Three lunches are here, the fourth is late, and nobody starts to eat. A page that needs answers from many machines waits the same way: for the slowest one."
links: "estimates: the other half of the napkin; queueing: why the same request takes longer at noon; caching: how to skip the far, slow step; regions: the only cure for distance; llm-numbers: a box where one answer takes seconds"
terms: "latency = the time from a question to its answer; round trip = there and back once over the network; percentile = p99 = 300 ms means that 99 of 100 requests took at most 300 ms; median = p50, half were faster and half slower; tail latency = the times of the slowest few requests; fan-out = one request that asks many machines; hedged request = the same question sent to a second machine when the first is slow"
docs: "The Tail at Scale, Dean and Barroso, 2013 | https://www.andrew.cmu.edu/user/gaurij/18-847F-Readings/tail_at_scale.pdf; Napkin math, measured numbers, Simon Eskildsen | https://github.com/sirupsen/napkin-math; Service Level Objectives, Google SRE book | https://sre.google/sre-book/service-level-objectives/"
---
```scene alt="At night three hungry people stand with closed lunch boxes next to a clock. Far to the right Gadbad holds on to the scooter that brings the fourth box."
const g=night({moon:0}); person(36,g,{i:0,look:'r',mood:'sad',pose:'hold',dabba:'1'}); person(106,g,{i:1,look:'r',mood:'worried',pose:'hold',dabba:'2'}); person(176,g,{i:3,look:'r',mood:'sad',pose:'hold',dabba:'3',say:'We wait for\nnumber 4'}); clock(276,66,24,-90,30); scooter(332,g,{code:'4'}); gadbad(422,g,{look:'l',mood:'grin',pose:'push'});
```

::: why
Nothing travels faster than light, and in a glass fibre a signal makes about 200,000 km a second, two thirds of that. Inside a chip it needs no time worth mentioning. To another continent and back it needs a tenth of a second, whatever you pay. So **where a thing is kept decides how fast it can be**, and no clever program changes it.

And a computer is rarely alone. A request passes many machines, each busy with others, each now and then late. The customer feels none of the average. The customer feels *this* request.
:::

## The numbers | powers of ten | memory, disk, next machine, next continent

These come from Simon Eskildsen's *napkin math* project, measured on rented cloud servers in October to December 2026 and rounded so that you can remember them. The author says to trust the power of ten more than the digit. So should you.

| Do this once | It takes | If memory took 1 second |
| --- | --- | --- |
| Read a few bytes the processor used a moment ago (L1 cache) | 2 ns | a blink |
| Read 64 bytes somewhere in memory | 150 ns | 1 second |
| Read 8 KB somewhere on an SSD | 200 µs | 22 minutes |
| To another machine in the same zone and back | 250 µs | 28 minutes |
| Ask a database there for one row by its key | 290 µs | 32 minutes |
| To another zone and back | 1 ms | nearly 2 hours |
| Read 256 KB somewhere on a spinning disk | 25 ms | 2 days |
| From the USA to Singapore and back | 200 ms | 15 days |

A **region** is the place of a cloud, say Mumbai. A **zone** is one of its separate buildings or groups of buildings.

```chart alt="Bars on a logarithmic scale for the latencies, from 2 nanoseconds to 200 milliseconds, spread over eight powers of ten." y="time, powers of ten" ylog h=280 cap="Each step to the right is ten times more. On an ordinary scale you would see only the last two bars."
bar "L1 cache" 2 y "2 ns"
bar "Memory" 150 y "150 ns"
bar "SSD" 200000 o "200 µs"
bar "Same zone" 250000 b "250 µs"
bar "Other zone" 1000000 b "1 ms"
bar "Spinning disk" 25000000 o "25 ms"
bar "USA to Singapore" 200000000 r "200 ms"
```

Three rules come out of this table, and they are worth more than the numbers. **Memory is nearly free, compared with everything else.** **A trip to the machine next door costs about as much as one read from an SSD**, so your neighbour's memory beats your own spinning disk by a hundred times. And **a trip to another continent usually costs more than all your other work together**.

::: predict To show one menu, the server asks the database once for the menu and then once for each of its 40 dishes. One question costs 0.3 ms with the trip. How long does this take, and how much of it is needed?
---
41 × 0.3 ms = 12.3 ms, one after the other. All 40 dishes in a single question would make it 2 questions, 0.6 ms, plus a little for the longer answer. This mistake is so frequent that it has a name: the **N+1 problem**. In the drawing it looks like one innocent arrow. Write on each arrow *how many times*.
:::

## Distance | light | 1 ms for every 100 km there and back

Light in fibre does 200 km in a millisecond. There **and back** that is 100 km for each millisecond. Remember that one sentence and you can check any claim about distance.

```py run
from math import asin, cos, radians, sin, sqrt


def km(a: tuple[float, float], b: tuple[float, float]) -> float:
    (la, lo), (lb, lp) = [(radians(x), radians(y)) for x, y in (a, b)]
    h = sin((lb - la) / 2) ** 2
    h += cos(la) * cos(lb) * sin((lp - lo) / 2) ** 2
    return 2 * 6371 * asin(sqrt(h))


mumbai = (19.1, 72.9)
places = {
    "Pune": (18.5, 73.9),
    "Singapore": (1.35, 103.8),
    "London": (51.5, -0.1),
}
for name, place in places.items():
    d = km(mumbai, place)
    print(f"Mumbai to {name:9} {d:6,.0f} km   at least {d / 100:5.1f} ms")
```

That is the floor, for a cable in a straight line. Real cables bend around coasts, so expect more. And a new, encrypted connection needs two or three such trips before the first useful byte, as you will see in [connections](@connections).

There is a second quantity which people mix up with the first. **Bandwidth** is how *much* arrives each second. A lorry full of disks has a gigantic bandwidth and a terrible latency. For a small answer latency is all that counts, for a film bandwidth is. Adding lanes to a road does not make the first car arrive sooner.

## Percentiles | p99 | nobody is average

Here are 10,000 invented requests. Most are quick. Two in a hundred meet something slow: a full queue, a cleaning job, a disk that thinks.

```py run as=sample hl="def percentile"
import random

random.seed(1)
ms = [random.gauss(50, 8) for _ in range(9_800)]
ms += [random.uniform(400, 1_500) for _ in range(200)]


def percentile(values: list[float], p: float) -> float:
    ordered = sorted(values)
    return ordered[min(len(ordered) - 1, int(len(ordered) * p / 100))]


print(f"average {sum(ms) / len(ms):6.0f} ms")
for p in (50, 95, 98.5, 99, 99.9):
    print(f"p{p:<6} {percentile(ms, p):6.0f} ms")
```

Look at the average. It is above the p95, so it describes *nobody*: most people waited about 50 ms, and a few waited a second. An average hides exactly the people who are angry. So we speak in **percentiles**. "p99 is one second" means that 1 request in 100 is slower than that. The **median**, p50, says how it feels usually. p99 says how it feels when it feels bad.

"One in a hundred" sounds rare. A customer who opens 20 pages in a visit meets at least one such page in 18 of 100 visits (1 − 0.99²⁰). And those who order most open the most pages.

::: trap Percentiles cannot be averaged
Machine A has a p99 of 100 ms, machine B of 900 ms. The p99 of both together is **not** the middle, 500 ms. It lies somewhere between the two, often near 900, and it depends on how many requests each one had. To combine them, combine the *times*, or counts of times in fixed ranges (a histogram), and then take the percentile. Many a pretty dashboard gets this wrong.
:::

## The tail grows with the crowd | fan-out | ask 100 machines, wait for the slowest

Now a page that asks many machines at the same time, and is ready when the last one has answered. Each is slow only once in a hundred times.

```chart x="machines asked for one page" y="pages that are slow, %" alt="A curve that rises from 1 percent with one machine to 10 percent with ten and 63 percent with one hundred machines." h=270 max=90
fn y 1..200: 100*(1-0.99**x) "each machine slow 1 time in 100"
fn g 1..200: 100*(1-0.999**x) "each slow 1 time in 1,000"
at x 100 "100 machines: 63%"
```

With 100 machines, **63% of all pages** are slow (1 − 0.99¹⁰⁰), although every machine is fine 99% of the time. Dean and Barroso of Google described this in *The Tail at Scale* (2013), with numbers from a real service: a single machine answered within 10 ms in 99 of 100 cases. For *all* machines of one request to be ready, the same measure was 140 ms.

So in a large system the rare case is the normal case, and being fast on average is not enough. What can one do?

::: trade How do you cut the tail?
- Ask fewer machines | fewer chances to be unlucky | data must be stored so that one question stays in one place | you still choose how to split the data
- Ask again elsewhere when it is late (**hedged request**) | the slow machine no longer matters | a little extra work, and the question must be safe to ask twice | the same answer is on several machines
- Answer without the late one | always on time | sometimes a part is missing | a page of suggestions, never a bill
- Move slow work aside | nobody waits for it | the result comes later | mails, counting, pictures
:::

The hedge is surprisingly cheap if you wait a moment before you ask twice. In the same paper, a read of 1,000 values from 100 machines took 1,800 ms at the 99.9th percentile. Asking again after 10 ms brought it to **74 ms**, for 2% more requests.

```time unit=ms max=130 alt="Without a hedge the answer from machine A takes until 120 milliseconds. With a hedge, a second question goes to machine B after 20 ms, which answers at 45." 
"Machine A" 0..120 "busy with a cleaning job" r
"Machine B, asked at 20" 20..45 "answers" g
at 20 "ask B too"
at 45 "done"
```

::: gadbad One of twenty
I made one of your twenty servers slow. Not dead, only slow: each answer takes 2 seconds instead of 50 ms. The load balancer sends every server the same number of requests. What do you see on the screen with the averages, and what do the customers see?
---
The average climbs from 50 to 0.95 × 50 + 0.05 × 2,000 ≈ **148 ms**. "A bit slow today", says the screen. But 1 request in 20 takes two seconds, and a page that needs ten requests is hit in 40 of 100 cases (1 − 0.95¹⁰). The p50 does not move at all. The p99 jumps to 2,000 ms and shouts. A dead server is easy to notice. A *slow* one still says "I am here", so watch p99 for **each machine**, and take out the odd one. More in [observability](@observability).
:::

## A budget for time | budget | write milliseconds on every arrow

A promise like "the menu in 300 ms" is a sum of money that the parts of the path share. Give each arrow its share *before* you build. What can be done at the same time costs only the longest of the group.

```time unit=ms max=320 alt="The time for a menu page of 300 milliseconds: network 60, load balancer 5, then three questions at the same time of which the slowest takes 40, building the page 15, network back 60, drawing on the phone 100."
"Phone to Dabba" 0..60 "60" b
"Gate" 60..65 "" b
"Menu" 65..90 "25" o
"Prices" 65..105 "40" o
"Is it open?" 65..80 "15" y
"Build the answer" 105..120 "15" g
"Back to the phone" 120..180 "60" b
"Draw the screen" 180..280 "100" n
at 300 "promise"
```

(The numbers are assumptions for a phone on a mobile network in the same city.) Notice who spends most: the network and the phone. If you make the database twice as fast, you win 20 of 280 ms. That is why you measure before you make something faster.

::: bhola My cousin in London
"My cousin opens the page in London, and it is slow. Buy a faster server!" The phone needs four trips to Mumbai, one after the other, until something is on the screen. What do you say?
---
London is 7,200 km away, so one trip costs at least 72 ms, and four cost 288 ms. With an infinitely fast server it would still be 288 ms. Two things help: **fewer trips** (ask for everything at once, keep the connection open) and **shorter trips** (keep copies of the pictures and the page in London, a [CDN](@cdn)). A faster server is the one thing that does not.
:::

::: draw Your own morning
Draw a time chart of an order button: the phone sends the order (60 ms), the order service checks the customer (10 ms) and the kitchen's opening hours (15 ms), charges the card at an outside company (700 ms), saves the order (10 ms), sends a mail (200 ms), and answers (60 ms). First as told, then as fast as you dare.
---
```time unit=ms max=1100 alt="First version: all steps one after the other, 1055 milliseconds. Second version: the two checks at the same time and the mail after the answer, 845 milliseconds."
"As told" 0..60 "" b
60..85 "" y
85..785 "card 700" r
785..795 "" o
795..995 "mail 200" v
995..1055 "" b
"Better" 0..60 "" b
60..75 "" y
75..775 "card 700" r
775..785 "" o
785..845 "" b
"Mail, later" 850..1050 "mail 200" v
```
The two checks at the same time save 10 ms, and hardly matter. The mail *after* the answer saves 200. What remains is the card company, 700 of 845 ms, and it is not your machine. You could answer "we are checking your payment" and tell the result later. That is no longer a question of speed, but of what you promise, so ask Bhola.
:::

::: quiz A page asks 10 machines at the same time. Each is slow in 1 of 100 cases. How many pages are slow?
- [ ] 1 in 100
- [x] About 10 in 100
- [ ] 1 in 1,000, because ten machines share the work
---
1 − 0.99¹⁰ = 9.6%. The page is fast only if *all ten* are. More machines share the work, but they also share the bad luck.
:::
