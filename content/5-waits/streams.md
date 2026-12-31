---
title: "Streams: counting what never ends"
key: Stream
lead: "A report over yesterday can wait until yesterday is over. A stream never ends, and its news arrives late and out of order. So a program that counts it needs a rule for when to stop waiting."
hook: "The letter was written at 13:02. The clock on the wall says 13:20. Into which hour of the book does it go? And how long do you keep that page open for more?"
links: "event-logs: where the stream comes from, and what makes a second reading possible; clocks: the phone's clock is a stranger's clock; batch: the same question, asked when the day is over; delivery: why a count can be doubled after a crash; d-metrics: a whole system made of windows; features: fresh numbers for a model"
terms: "stream processing = a program that handles events one after the other, without an end; event time = when something happened; processing time = when your machine heard of it; window = a piece of time for which you calculate one result; tumbling window = windows side by side without overlap; sliding window = windows that overlap; session window = a window that ends after a pause; watermark = a mark in the stream that says no older events are expected; late event = an event that comes after the watermark has passed its time; state = what a program must remember between events; checkpoint = a saved copy of all state together with the bookmarks"
docs: "The Dataflow Model, Google, VLDB 2015 | https://research.google/pubs/the-dataflow-model-a-practical-approach-to-balancing-correctness-latency-and-cost-in-massive-scale-unbounded-out-of-order-data-processing/; Timely stream processing, Apache Flink | https://ci.apache.org/projects/flink/flink-docs-master/docs/concepts/time/; Stateful stream processing, Apache Flink | https://ci.apache.org/projects/flink/flink-docs-master/docs/concepts/stateful-stream-processing/; Streaming 102, Tyler Akidau, 2016 | https://oreilly.com/ideas/the-world-beyond-batch-streaming-102"
---
```scene alt="Patience holds a letter on which stands 13:02. A sign on the wall says that it is now 13:20. Ledger looks at an open book with one page for each quarter of an hour and does not know where to write."
const g=night({moon:0}); sign(238,g,'now: 13:20',{fill:'dark',size:17,h:120}); patience(86,g,{look:'r',mood:'worried',items:[],slots:4}); box(40,g-122,92,44,'written\nat 13:02',{fill:'paper',size:15}); arrow([140,g-98],[318,g-74],{bend:.25,c:'y'}); ledger(420,g,{look:'l',mood:'doubt',pose:'think',say:'Which page?'}); box(296,g-66,44,52,'13:00',{fill:'paper',size:13,r:2}); box(342,g-66,44,52,'13:15',{fill:'paper',size:13,r:2});
```

::: why
Things happen at one time and are *heard* at another. Between the two lie a phone without a network, a full queue, a service that restarted. So the news arrives late, by milliseconds mostly and by hours sometimes, and not in order.

A sum needs a last item. In a file there is one. In a stream you never see it: you can wait one more second, and one more order may still come. **Nobody can know that all of 13:02 has arrived.** You can only decide how long you wait, and what you do with those who come after. Google's paper on this says it plainly: build your system on the assumption that you will never know.
:::

::: talk
bhola: How many orders do we have in this minute? I want it on the big screen.
hands happy: Forty-one!
gadbad grin: Rider Asha was in a tunnel. Here are three more. From *two* minutes ago.
juhi think: Then the number of that minute was wrong. Or was it only early?
:::

## Two clocks | event time | count by when it happened, not by when you heard

**Event time** stands in the event: *ordered at 13:02:10*. **Processing time** is the clock of the machine that reads it. Counting by processing time needs no thought: whatever comes in this minute belongs to this minute. But then a jam in the network looks like a quiet lunch, followed by a rush that never was. And if you read yesterday's log again, all of yesterday happened "now".

```chart x="when it happened, minutes after 13:00" y="when we heard of it" xmax=20 max=26 h=300 alt="A diagonal line is what we would hear without delay. The real line runs a little above it, jumps up at minute 8 when the network fails, and slowly comes back to the diagonal."
fn g 0..20: x "no delay"
line b: 0,1 2,2.6 4,5 6,7 8,16 10,16.5 12,17 14,17.5 16,18 18,19 20,21 "what really came"
at x 8 "network gone"
```

The distance between the two lines is the delay. It is never zero, and it is not constant. So take event time for everything about the *world* (sales, trips, alarms for customers), and processing time only for questions about your own machine ("how much work came in?").

## Cut the endless into pieces | windows | side by side, overlapping, or until a pause

```time unit=min max=30 alt="Four rows. Tumbling windows of ten minutes lie side by side. Sliding windows of ten minutes begin every five minutes and overlap. Session windows of one customer end when nothing happens for five minutes."
"Events" 1..1.6 "" y
3..3.6 "" y
4.5..5.1 "" y
12..12.6 "" y
14..14.6 "" y
25..25.6 "" y
27..27.6 "" y
"Tumbling" 0..9.8 "0 to 10" b
10..19.8 "10 to 20" b
20..29.8 "20 to 30" b
"Sliding" 0..9.8 "0 to 10" g
10..19.8 "10 to 20" g
20..29.8 "20 to 30" g
"(every 5)" 5..14.8 "5 to 15" g
15..24.8 "15 to 25" g
"Session" 1..10 "visit 1" v
12..19.6 "visit 2" v
25..30 "visit 3" v
```

- **Tumbling**: each event belongs to exactly one window. For bills and reports: orders for each hour.
- **Sliding**: "the last ten minutes, renewed every five". Each event counts in several windows, and costs memory in each. For alarms.
- **Session**: as long as somebody does something, plus a pause of, say, five minutes. Each customer has their own windows, and a late event can glue two of them together. For visits and trips.

## When is it finished? | watermark | a mark that says: nothing older is expected

The program needs a clock that runs on *event* time. It cannot look at the wall. So it takes what it has seen: "the newest event is from 13:07:00, and most are at most 30 seconds late, so I do not expect anything from before 13:06:30". This is a **watermark**. When it passes the end of a window, the window is closed and its result goes out.

```cells alt="A stream of events in order of arrival with their event times. After 13:01:05 comes 13:00:50, which is still in time. After 13:01:35 the watermark reaches 13:01:05 and the first minute is closed. Then 13:00:40 arrives, too late."
arrives | 13:00:20 | 13:01:05 | 13:00:50 {y} | 13:01:35 | 13:00:40 {r}
watermark | 12:59:50 | 13:00:35 | 13:00:35 | 13:01:05 {g} | 13:01:05
minute 13:00 | 1 | 1 | 2 {y} | out: 2 {g} | too late {r}
> watermark = newest event minus 30 seconds; it never goes back
```

```py run as=windows type hl="self.newest - self.slack || if start + WIDTH <= self.mark || self.mark >= s + WIDTH"
from dataclasses import dataclass, field

WIDTH = 60  # seconds


@dataclass
class PerMinute:
    slack: int  # how long we wait for the slow ones
    newest: int = 0
    open: dict[int, int] = field(default_factory=dict)

    @property
    def mark(self) -> int:
        return self.newest - self.slack

    def see(self, at: int) -> str:
        start = at // WIDTH * WIDTH
        if start + WIDTH <= self.mark:
            return "too late"
        self.open[start] = self.open.get(start, 0) + 1
        self.newest = max(self.newest, at)
        done = [s for s in sorted(self.open) if self.mark >= s + WIDTH]
        return " ".join(f"minute {s // 60}: {self.open.pop(s)}" for s in done)
```

```py run after=windows
stream = [20, 65, 50, 95, 40, 130, 118, 125, 220]
for slack in (0, 30):
    counter = PerMinute(slack)
    print(f"{slack} seconds of patience")
    for at in stream:
        if said := counter.see(at):
            print(f"  second {at:>3}: {said}")
```

With no patience the first minute was reported as soon as the second began, and three events came too late. With 30 seconds, one is. The price is on the other side: each result comes 30 seconds later. **You trade completeness for freshness, and no setting gives you both.**

::: gadbad The silent partition
Your stream has three [partitions](@event-logs). The watermark of the whole is the *smallest* of the three, because a slow one may still hold old events. Now Gadbad finds a partition in which nothing happens: a small town, at night. What do you see on Bhola's screen?
---
**Nothing.** No new result, although two partitions are busy. The silent one has shown no event since 22:10, so its watermark stands at 22:10, and it holds back everybody. No window can close. No error appears, and the memory slowly fills with open windows.

```seq still alt="Partitions 1 and 2 report watermarks of 23:40, partition 3 stands at 22:10. The counter takes the smallest and closes nothing."
actors: a "Partition 1" log, b "Partition 2" log, c "Partition 3" log, w "Counter" worker
a -> w: I am at 23:40
b -> w: I am at 23:41
c -> w: I am at 22:10
note c: no orders since then
w -> w: smallest is 22:10, wait
```
The cure: a partition without news for, say, a minute is marked **idle** and does not count until it speaks again. Or every source sends a small "still here, it is 23:40" from time to time. And watch the *age of the watermark* as you watch the lag of a queue.
:::

## Those who come after | late events | drop, correct, or put aside: choose before it happens

::: trade What do you do with a late event?
- Drop it, and count the dropped | no memory, one result for each window | small errors for ever, so watch that they stay small | screens, trends
- Keep the window open longer, and send a **correction** | right in the end | every reader must be able to replace a number, and memory for the old windows | tables that others read by key
- Put it aside, and let [the nightly job](@batch) count again | exact by tomorrow | two programs that must agree | money
:::

A correction is only harmless if the reader **replaces** the old number. Say "minute 13:00 is now 44" and not "add 3". Then a message that arrives twice does no damage either. You know this thought from [idempotency](@idempotency).

::: bhola I want it now!
"Your screen shows the lunch rush two minutes after it happened. When I wait for the slow ones, my rice burns." How can he have both?
---
Give several results for the same window. Every five seconds an **early** one: "so far 212". At the watermark the **on-time** one: "240". After that a **correction** for each late event: "241". Paint the number grey while it is early. What decides when a window speaks is called a **trigger**. Notice what has changed: the watermark no longer decides when Bhola sees *something*. It decides when you may say *this is the number*. Every reader behind it must now accept that a number can change.
:::

## Memory that survives | state, checkpoint | save the counts and the bookmarks as one

Between two events the counter must remember its open windows. That is its **state**, and it can be large: a session for each of a million customers. If the machine dies, a count in memory is gone. You could read the log from the beginning again. After a year, that takes days.

So from time to time you save a **checkpoint**. The rule is the one from [the lesson on delivery](@delivery): *state and bookmark must be saved together*. A count of 41 with the bookmark after event 41. After a crash, go back to both, and read on.

```py run after=windows hl="deepcopy || counter, at = saved"
from copy import deepcopy

stream = [20, 65, 50, 95, 40, 130, 118, 125, 220]


def run(crash_before: int | None) -> dict[str, None]:
    counter, at = PerMinute(slack=30), 0
    saved = deepcopy((counter, at))
    results: dict[str, None] = {}  # each line once, like rows with a key
    while at < len(stream):
        if at == crash_before:
            crash_before = None
            counter, at = saved  # both go back, together
            continue
        if said := counter.see(stream[at]):
            results[said] = None
        at += 1
        if at % 3 == 0:
            saved = deepcopy((counter, at))
    return results


print("quiet day:", *run(None), sep="  ")
print("crash:    ", *run(crash_before=5), sep="  ")
print("the same? ", run(None) == run(crash_before=5))
```

But a stream program is not one machine. Ten readers and ten counters work at the same time, and you cannot shout "stop, everybody, a photograph!" A trick of Flink solves this: the sources put a **barrier** into the stream, a line that says "checkpoint 7 is here". It flows along with the events. Whoever meets it saves the state as it is at this line, and passes it on. When all have done so, checkpoint 7 is a picture in which everything fits together, though no two parts of it were taken at the same moment.

```arch alt="In three steps a barrier moves through a stream program. The source saves its bookmark, then the counters save their windows, then the store has everything for checkpoint 7." gx=74 gy=40
step "A barrier enters the stream. The source writes down its bookmarks for checkpoint 7 and lets the line flow on."
s: log "Source" "bookmark 4,120" @0,0.5
a: worker "Counter 1" "Mumbai, Delhi" @1,0
b: worker "Counter 2" "Pune, Chennai" @1,1
o: store "Results" "by minute and city" @2,0.5
s -> a
s -> b
a -> o
b -> o
k: blob "Checkpoint 7" @1,2.2
s ~> k "bookmarks" {from=b to=l}
step "Each counter works until it meets the line. Then it saves its open windows and passes the line on."
b ~> k "open windows"
a ~> k {from=r to=r}
step "All have answered, so checkpoint 7 is complete. After a crash, everybody returns to it, and the source reads again from 4,120."
n: note "Complete.\nCheckpoint 6 may go." @2.1,2.2
```

Exact inside, yes. But what has already left for the outside, a text message or a row in a foreign table, does not come back when you return to checkpoint 7. It is sent a second time. So the last step needs a key and a "replace", as always.

::: predict Orders for each minute and each of 20,000 kitchens, with ten minutes of patience for late ones. How many counters are open at once? And how many with a sliding window of one hour, renewed every minute?
---
Tumbling: about 11 open minutes × 20,000 = **220,000** counters. A few megabytes. Sliding: each event belongs to 60 windows, and about 70 are open: **1.4 million**, and every order must touch 60 of them. The usual way out is to count tumbling minutes only, and add up the last 60 when somebody asks. Small pieces, added late.
:::

::: draw The big screen
Bhola wants a screen with the orders of the current minute for each city, and a table with the final number for each hour. Draw everything from the order service to both. Write down the window, the patience, and what happens with late events, for each of the two.
---
```arch alt="Orders flow from the order service into a log. One stream program counts minutes with ten seconds of patience for the screen. The same raw events go to files, from which a nightly job makes the final hours." gy=54
a: app "Order service" @0,0
l: log "orders" "key: city" @1,0
w: worker "Counter" "1 minute,\n10 s patience" @2,0
s: store "Live" "early, then on time" @3,0
b: monitor "Big screen" @4,0
r: blob "Raw events" @1,1
j: cron "Nightly job" "counts the hours" @2,1
h: store "Hours" "final" @3,1
a -> l
l -> w
w -> s "replace"
b -> s "every 5 s"
l ~> r
r -> j
j -> h "replace"
```
The screen may drop late ones: nobody corrects a minute that has passed from the screen. The table of hours must be right, so it is calculated again at night from everything that arrived. If both must come from one program, give it a long patience and corrections, and compare the two from time to time.
:::

::: quiz A phone was offline and sends an order from 13:02 at 13:20. You count by *processing* time. Where does it show up?
- [ ] In the minute 13:02, but late
- [x] In the minute 13:20, where nothing happened
- [ ] Nowhere, it is dropped
---
Processing time knows only when the machine heard of it. It makes a small false peak at 13:20 and a hole at 13:02, and a second run over the same log would give a third picture.
:::
