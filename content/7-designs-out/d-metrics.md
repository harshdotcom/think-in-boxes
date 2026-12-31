---
title: "Design a store for metrics and alarms"
key: Metrics store
lead: "Ten thousand machines each say 500 numbers every ten seconds. Keep them, draw them, and wake somebody at the right moment. The trick is that most of these numbers are nearly the same as ten seconds ago."
hook: "A thousand little gauges, and one person who looks at the wall. Most needles do not move. That is boring for a visitor, and it is a gift for whoever has to store it all."
links: "observability: what to measure and when to ring, before you build the store; lsm-trees: memory, log, sealed files, merging, all here again; streams: roll-ups are windows over a stream; analytics-store: columns compress well for the same reason; sketches: how to add up percentiles; drift: metrics that watch a model"
terms: "time series = one measured thing over time, named by its labels; sample = one point, a time and a value; label = a name and a value that describe a series, such as city=pune; delta of delta = how much the step between two times has changed; roll-up = one summary for many points, for example for each hour; retention = how long something is kept; standing query = a question that is asked again and again by a program; pull and push = the store fetches the numbers, or the machine sends them"
docs: "Gorilla, a fast in-memory time series database, Facebook 2015 | https://vldb.org/pvldb/vol8/p1816-teller.pdf; Monarch, Google's planet-scale time series database, 2020 | https://www.vldb.org/pvldb/vol13/p3181-adams.pdf; Storage, Prometheus documentation | https://prometheus.io/docs/operating/storage"
---
```scene alt="A dark wall with fifteen round gauges, all needles pointing the same way except one red one. Juhi stands in front of the wall and points at them. On the left a phone says ring."
const g=night({moon:0}); for(let r=0;r<3;r++) for(let c=0;c<5;c++){ const x=110+c*62, y=44+r*50, bad=(r==1&&c==3); circle(x,y,20,{fill:bad?'r':'steel'}); line(x,y,x+(bad?13:-10),y+(bad?-9:-11),{c:'b'}); } juhi(424,g,{look:'l',pose:'point',mood:'worried'}); phone(52,g,'ring!');
```

::: why
A running system changes every second, and a memory of it exists only if somebody writes it down. The numbers themselves are tiny: a time and a value. But they never stop, and nobody knows today which of them will matter tomorrow. So we get a stream that is **written always and read almost never**, except for the last few minutes, and except on the one bad day when everything depends on it. And that is a day on which other things are broken. A store for metrics has to be the last one standing.
:::

::: talk
bhola: Put them into our database. A table with time and value!
ledger worried: 500,000 rows a second? For numbers that did not change?
sticky happy: I could keep the last hours in memory.
gadbad grin: And when the database breaks, how will you see that the database is broken?
:::

## Ask, then count | ask and count | 500,000 samples a second, and programs ask most

| Question | Answer (assumed) | What follows |
| --- | --- | --- |
| What is measured? | 10,000 machines, 500 series each, every 10 s | 5 million series |
| Who reads? | 5,000 alarm rules every 30 s, some hundred graphs | mostly programs, mostly the last hour |
| How quickly must an alarm ring? | within a minute | the fresh data must be in memory |
| How long is it kept? | fine for days, coarse for years | roll-ups |
| May a sample be lost? | a few, yes. All of them, never | copies, but no waiting for each write |

```py run
series = 10_000 * 500
samples = series / 10
DAY = 86_400


def tb(points: float, size: float) -> float:
    return points * size / 1e12


print(f"samples     {samples:9,.0f} a second")
print(f"plain       {tb(samples * DAY, 16):9.2f} TB a day, 16 bytes each")
print(f"squeezed    {tb(samples * DAY, 1.4):9.2f} TB a day, 1.4 bytes each")
print("kept for two years:")
print(f"  all       {tb(samples * DAY * 730, 1.4):9.1f} TB")
fine = tb(samples * DAY * 7, 1.4)
minutes = tb(series * 1440 * 60, 5)
hours = tb(series * 24 * 730, 20)
print(f"  7 days fine, 60 days by minute, all by hour: "
      f"{fine:.1f} + {minutes:.1f} + {hours:.1f} TB")
```

Two levers make this cheap, and they multiply: **squeeze** each sample to a tenth, and **roll up** what is old. The 1.4 bytes are not a dream. Facebook reported 1.37 bytes for each sample in 2015, and the Prometheus manual says one to two. (The sizes of a roll-up, 5 and 20 bytes, are my assumption.)

## A name, and a line of numbers | series | the labels are the name, and each new value is a new series

```text
errors_total{service="orders", city="pune", machine="p17", code="500"}
  12:00:00  81204
  12:00:10  81204
  12:00:20  81209
  12:00:30  81209
```

The whole first line is the **name** of one series. Below it come pairs of time and value. A question names some labels and leaves others open: *all series with service=orders and code=500, whatever the city*. For that there is an [inverted index](@search-index): each label value has a sorted list of the series that carry it, and the lists are cut with each other.

```cells alt="Three lists of series numbers. service=orders has 3, 7, 12, 15, 21, 30. code=500 has 2, 7, 9, 15, 30, 44. The cut of both is 7, 15, 30." cw=70
service=orders | 3 | 7 {y} | 12 | 15 {y} | 21 | 30 {y}
code=500 | 2 | 7 {y} | 9 | 15 {y} | 30 {y} | 44
in both | 7 {g} | 15 {g} | 30 {g}
> three series to read, out of five million
```

Notice the word `total`. A good counter never says "5 errors in the last ten seconds". It says "81,209 since I was started", and the store calculates the difference. If a sample is lost on the way, you lose a little detail, but not one error. (When the machine restarts, the number falls to zero, and the store takes any fall as a restart.)

::: trade Who starts the conversation?
- Pull: the store visits each machine | the store sees at once who does not answer, and it sets the pace | it must know and reach every machine, and jobs that live for ten seconds are missed | one company, one network. Prometheus works like this
- Push: each machine sends | works from anywhere, short jobs too | silence is ambiguous: dead, or cut off? And a mistake in the sender can flood the store | many networks, very large systems. Monarch works like this
:::

## Squeeze | compression | store only what surprised you

Look at the times in the example: always ten seconds. So store the step. Better: store how much the step has **changed**. That is zero nearly always, and zero costs one bit. In Facebook's Gorilla, 96% of the times took a single bit.

For the values: write the number as 64 bits and compare it with the one before, bit by bit (XOR). If nothing changed, all bits are 0, and one bit says so. If something changed, usually only a few bits in the middle are different, and only those are written.

```py run hl="step - last_step || new ^ old"
import math
import random
import struct


COSTS = [(0, 1), (64, 9), (256, 12), (2048, 16), (2**31, 36)]


def raw(x: float) -> int:
    return int.from_bytes(struct.pack(">d", x))


def bits(samples: list[tuple[int, float]]) -> float:
    """Average size of a sample, by the rules of Gorilla."""
    (last, value), *rest = samples
    old, last_step, lead, tail, total = raw(value), 10, 65, 65, 128
    for at, value in rest:
        step = at - last
        change = step - last_step
        for limit, cost in COSTS:
            if abs(change) <= limit:
                total += cost
                break
        last, last_step = at, step
        new = raw(value)
        x = new ^ old
        old = new
        if x == 0:
            total += 1
            continue
        zeros, end = 64 - x.bit_length(), (x & -x).bit_length() - 1
        if zeros >= lead and end >= tail:  # fits into the last window
            total += 2 + 64 - lead - tail
        else:
            lead, tail = min(zeros, 31), end
            total += 2 + 5 + 6 + 64 - lead - tail
    return total / len(samples)


random.seed(1)
times = [n * 10 + (random.random() < 0.04) for n in range(720)]  # two hours
walk = [math.sin(n / 90) for n in range(720)]
for name, values in {
    "never changes": [16.0] * 720,
    "whole numbers": [float(50 + round(9 * w)) for w in walk],
    "full decimals": [50 + 9 * w + random.random() for w in walk],
}.items():
    size = bits(list(zip(times, values)))
    print(f"{name}  {size:5.1f} bits = {size / 8:4.1f} bytes, plain is 16")
```

The lesson is in the last two lines. The same curve, rounded to whole numbers, needs a small part of the space. **Nobody needs the processor load with fifteen digits.** Round where it is measured, and your store becomes several times cheaper.

The price: a block of squeezed samples can only be read from its beginning, and only be added to at its end. So cut the time into blocks. Two hours are a common choice.

## Let it grow | boxes | the fresh hours in memory, sealed blocks in cheap storage

```cells alt="A line of time. Old blocks of a day by the hour and by the minute, then sealed blocks of two hours, then the open block in memory, protected by a log." cw=80
where | object store {o w=5} | memory {y}
block | last year {w=2} | last week {w=2} | 10 to 12 | 12 to now {y}
one point each | hour {w=2} | minute {w=2} | 10 s | 10 s
state | sealed {w=5} | open
> a question for "the last hour" never leaves the yellow box
```

You have met this shape: memory, a log against crashes, sealed files, merging in the background. It is the [LSM tree](@lsm-trees), sorted by time. And deleting what is too old is the cheapest thing in the world here: throw away whole blocks.

```arch alt="The design grows in five steps: agents write to one store and a graph reads it; then a distributor spreads series over several stores in memory with copies; then sealed blocks go to an object store; then a query service joins both; then rolling up and alarms with their own path." gx=66
step "One store, a hundred machines. A single Prometheus does exactly this, and for many companies it is enough for ever."
a*3: app "Machines" "an agent on each" @0,0
o: cache "One store" @2,0 {till=1}
c: client "Graphs" @4,0
a -> o {till=1}
o -> c {till=1}
step "Too many series for one memory. A distributor sends each series to three stores, chosen by the hash of its labels."
g: gate "Distributor" "hash of the labels" @1,0
m*3: cache "Fresh" "2 hours, in memory" @2,0
a -> g
g -> m
m -> c {till=3}
step "Every two hours a block is sealed and moves to cheap storage. Memory stays small."
s: store "Blocks" "sealed" @2,1.4
m ~> s "each 2 hours"
step "A question may need both. The query service knows where each hour lies, and joins the pieces."
q: app "Query" "splits and joins" @3,0
m -> q
s -> q {from=r to=b}
q -> c
step "A worker makes minutes and hours out of old seconds. And the alarms ask the fresh stores directly, on a path of their own."
w: worker "Roller" "minutes, hours" @1,1.4
s <-> w
e: cron "Alarms" "every 30 s" @2,-1.2
p: person "On call" @4,-1.2
m -> e
e -> p "rings"
```

::: predict A graph shows one machine over a whole year. It is 1,200 pixels wide. How many samples does the store read if it only has the raw ones? And with roll-ups by the hour?
---
A year has 31.5 million seconds, so 3.15 million samples, for 1,200 pixels. 2,600 samples would share one pixel. By the hour it is 8,760 numbers. With 50 machines in the graph, that is 158 million samples against 438,000. The query service chooses the coarsest roll-up that still fills the pixels.
:::

What does a roll-up keep for each hour? Not the average alone. **Count, sum, smallest, largest**: from these you can build the same four for a day, and the average is sum by count. [Averages of averages are wrong](@observability), and so are averages of percentiles. For those, store a small **histogram** for each hour: how many requests took up to 10 ms, up to 20, up to 50. Histograms can be added up, over time and over machines.

::: gadbad The cable is back
I cut the line between Pune and the store for forty minutes. The agents were clever and kept their samples. Now I plug the cable in again. Two thousand machines send forty minutes, all at once. What happens to your store, and to your alarms?
---
Forty minutes are 240 rounds: if they come within ten seconds, it is 240 times the usual load of Pune. The store falls over at the moment when you want to look at it. So the agents send the **newest first**, and the old ones slowly, with a [random delay](@timeouts-retries). Second, the old samples come *behind* newer ones, and a squeezed block takes samples only at its end. So late samples go into a small extra buffer, and are merged when the block is sealed. What is older than that is refused, and the graph honestly shows a hole. Third, the alarms. For forty minutes the rule "errors above 1%" saw nothing and stayed quiet. Silence is not health: a second rule must say "no samples from Pune for two minutes". And because our counters only count up, the total of errors after the hole is right to the last one.
:::

## The rule that asks for ever | alarm | first suspicious, then ringing, and once only

An alarm rule is a question that a program asks every 30 seconds: a **standing query**. Google wrote in 2020 that 95% of all questions to Monarch were of this kind. Graphs are the exception. That is why the freshest data lies in memory, and why the alarms do not go through the same busy query service as somebody's year of graphs.

```state gx=96 alt="An alarm is quiet. When the condition is true it becomes suspicious. If the condition is false again, it is quiet. If it stays true for five minutes, it rings. When it is false for five minutes, it is quiet again and says solved."
[*] @0,0
a: state "Quiet" @1,0
b: state "Suspicious" "since 12:41" @2.6,0 {c=y}
c: bad "Ringing" "sent once" @4.4,0
[*] -> a
a -> b "too high"
b -> a "fine again" {from=b to=b}
b -> c "for 5 min"
c -> a "fine for 5 min" {from=t to=t}
```

The state *suspicious* keeps short peaks from waking people. It also means that the evaluator has a memory (since when?), so it writes that down, for the case that it is restarted. Run two evaluators, in two places. Both will find the same alarm, so the sender of messages recognises them by rule and labels and rings **once**. And if fifty rules fire because one cable is cut, it puts them into one message.

::: trap Watching the house from inside the house
The store of the metrics keeps its blocks in our object store, asks our DNS, and sends alarms through our mail service. On the day when one of the three is down, you are blind *because* it is down. The Monarch paper gives this as the reason for keeping its data in memory and not depending on Google's own databases. Write down everything your alarm path needs, and cut what you can. Then turn the last question round: an alarm that **always** fires, "I am alive", goes every minute to a small service in another house. When it *stops*, that service calls you.
:::

::: bhola "Keep it all, every second, for ever!"
"Disks are cheap! I want each second of each machine, for ten years. Who knows what I will ask." Do the sum for him.
---
Every second is ten times as many samples: 5 million a second, at 1.4 bytes about 0.6 TB a day, and 2,200 TB in ten years, before copies. With [erasure coding](@blob-storage) that is still over 3,000 TB. Then ask what he would do with the second 12:41:07 of a Tuesday nine years ago. Mostly people want two things from old data: trends (hours are enough) and *that one incident*. So offer him a button: "keep this hour in full", for the days that mattered. And tell him that the number of **series** costs more than the seconds do. A label with the customer's number would make millions of new ones.
:::

## What they may ask next | defend | overload, percentiles, and other people's data

::: ask One team adds a label with the order number. What saves you?
The distributor counts the live series of each team, and refuses *new* ones above a limit, with a message that names the label. Old series go on working, so their alarms stay alive. Without this limit, one line of code in one team takes the memory from all. The number of an order belongs into a [log or a trace](@observability).
:::

::: ask How do you calculate the 99th percentile over 10,000 machines?
Each machine sends a histogram: counters for ranges of time. Add the counters over all machines, and find the range in which the 99th of a hundred lies. The answer is as exact as the ranges are narrow. Ranges that grow by a fixed factor, say 10%, keep the error below 10% everywhere. [Sketches](@sketches) do the same with fewer numbers.
:::

::: ask Do you wait until all three copies have written a sample?
No, two of three are enough, and for a few seconds even one would do. A lost sample is a missing dot. A blocked agent is worse, since it blocks the machine it watches. When reading, ask all copies and merge: a gap in one is filled by another. Compare this with a [ledger](@d-payments), where the opposite is right. Same boxes, other promise.
:::

::: draw A question that goes everywhere
"Errors of the order service in all cities, for the last 30 days, one line for each city." Draw the path through the boxes. Which blocks are read, at which width, and where is it added up, so that as little as possible travels?
---
```flow alt="The query service splits 30 days. The last two hours come from the fresh stores, the rest from blocks by the minute or hour. Each side finds the series by labels, adds up by city there, and sends one line for each city. The query service puts the pieces together."
q: io "30 days,\nby city" @0,1
s: step "Split by time" @1,1
f: sub "Fresh stores:\nlast 2 hours" @2,0
b: sub "Blocks by hour:\nall before" @2,2
x: step "Labels to series,\nadd up by city" @3,0
y: step "Labels to series,\nadd up by city" @3,2
j: step "Join the ends" @4,1
e: end "Ten lines" @5,1
q -> s
s -> f {from=t to=l}
s -> b {from=b to=l}
f -> x
b -> y
x -> j {from=r to=t}
y -> j {from=r to=b}
j -> e
```
The adding is done **where the data lies**. From each store come ten lines, one for each city, and not ten thousand, one for each machine. For counters, first take the increase of each series, and then add. The other way round, one restarted machine would look like a fall in the whole city.
:::

::: quiz Why is a squeezed time series so small?
- [ ] Because old samples are thrown away
- [ ] Because times are stored only to the minute
- [x] Because each sample is stored as the difference to what one would have expected
---
The next time is expected ten seconds later, and the next value to be the same as the last. When this is true, two bits are enough. All good compression works like this: predict, and write down only the surprise. Throwing away old samples is the other lever, and it comes on top.
:::
