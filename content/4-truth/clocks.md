---
title: "Clocks: which came first?"
key: Clocks
lead: "Every machine has its own clock, and no two agree. So comparing times from two machines can give the wrong order. Counting instead of measuring gives an order that is always true to cause and effect."
hook: "Three clocks, three times. Juhi asks which order came first, and the honest answer is: the clocks do not know. The messages know."
links: "consistency: causal order needs these counters; quorums: last write wins trusts the clock, and here is what that costs; unique-ids: time inside an id; locks: a lease must be judged by one clock only; crdts: version vectors are used for merging"
terms: "clock skew = the difference between two clocks at one moment; drift = how fast a clock runs wrong; NTP = the protocol by which machines set their clocks over the network; monotonic clock = a clock that only runs forward, good for measuring how long something took; happened before = A could have influenced B, by order in one machine or by a message; Lamport clock = a counter that respects happened-before; vector clock = one counter for each machine, which also shows when two events are independent; hybrid logical clock = a clock time plus a counter; TrueTime = a clock that answers with an interval and guarantees that the truth is inside"
docs: "Time, Clocks, and the Ordering of Events in a Distributed System, Lamport 1978 | https://www.cs.princeton.edu/courses/archive/fall15/cos518/papers/time-clocks.pdf; Logical Physical Clocks (hybrid logical clocks), 2014 | https://www.cse.buffalo.edu//~demirbas/publications/hlc.pdf; Spanner: Google's Globally-Distributed Database, OSDI 2012 | https://www.cs.princeton.edu/courses/archive/fall15/cos518/papers/spanner.pdf; How and why the leap second affected Cloudflare DNS | https://blog.cloudflare.com/how-and-why-the-leap-second-affected-cloudflare-dns/"
---
```scene alt="On the wall hang three clocks for Mumbai, Delhi and Pune, each showing a different time. Juhi looks at two order papers and asks which one came first. Gadbad turns the hand of the last clock."
const g=night({moon:0}); clock(190,72,27,-60,30); clock(270,72,27,-20,40); clock(350,72,27,100,10); text(190,118,'Mumbai',{size:14,c:'soft'}); text(270,118,'Delhi',{size:14,c:'soft'}); text(350,118,'Pune',{size:14,c:'soft'}); juhi(70,g,{look:'r',mood:'doubt',pose:'think',say:'Which order\ncame first?'}); paper(180,154,74,52,'12:00:03\nMumbai',{size:13}); paper(272,154,74,52,'12:00:01\nPune',{size:13}); gadbad(420,g,{look:'l',mood:'grin',hr:[372,84],hl:[388,g-24]});
```

::: why
A computer clock is a small piece of quartz that swings, and a counter. Heat, age and luck make each piece swing at a slightly different speed. So two clocks that were equal this morning differ this evening. They can be set again over the network, but the message that carries the time needs time itself, and nobody knows exactly how much. The error can be made small. It can never be made zero, and a machine cannot feel how large it is. Yet programs keep asking a question that depends on it: which of these two things happened first?
:::

## Two clocks in every computer | two clocks | one tells the date, the other only measures how long

The **wall clock** answers "what time is it?". It is corrected now and then, so it can jump, also **backwards**. The **monotonic clock** answers only "how long since a moment ago?". Its number means nothing to anyone else, but it never goes back.

```py run vary
import time

wall, steady = time.time(), time.monotonic()
time.sleep(0.05)
print(f"wall clock:      {time.time():.3f} seconds since 1970")
print(f"monotonic clock: {time.monotonic() - steady:.3f} seconds have passed")
```

Use the monotonic clock for every timeout, every measurement and every lease on your own machine. Cloudflare learned why on New Year's night of 2017. An extra second was added to the world's clocks, and for some of its servers time went back a little. A program subtracted two wall-clock times, got a **negative** duration, passed it to a random number function, and that one stopped with an error. For some hours a part of the DNS answers failed, at the worst moment about 0.2% of them. The code had assumed, in the words of the report, that time cannot go backwards.

## How wrong are they? | skew | some milliseconds on a good day, seconds on a bad one

Machines set their clocks with **NTP**, the Network Time Protocol. The idea fits in four numbers.

```seq alt="A machine sends a question at 100 by its own clock. The time server receives it at 172 by its clock and answers at 173. The machine gets the answer at 121 by its own clock." still
actors: m "Our server" app, t "Time server" ext
m -> t: what time is it? (my clock says 100)
note t: received at 172, answered at 173
t --> m: 172, 173
note m: my clock says 121
```

```py run hl="offset = "
sent, received, answered, back = 100, 172, 173, 121

travel = (back - sent) - (answered - received)
offset = ((received - sent) + (answered - back)) / 2
print(f"{travel} ms on the road, our clock is {offset} ms behind")
print(f"the error of this answer is at most {travel / 2} ms")
```

The formula assumes that the way there took as long as the way back. If not, the result is wrong, and nobody notices. The authors of the hybrid clocks below give these sizes: tens of milliseconds over the public internet, about one millisecond in a good local network, and 100 ms or more when routes are uneven or crowded. And if NTP fails silently on one machine, its clock drifts away by some seconds a day.

::: gadbad Last write wins, and the wrong one won
Two copies of the menu. The clock in Mumbai is 200 ms ahead. In Mumbai, Bhola sets the price to 140. In Delhi, 100 ms **later**, he corrects it to 130. The copies keep the value with the later time. What does the menu say?
---
```time alt="Mumbai writes 140 at real time 0 but stamps it with 200. Delhi writes 130 at real time 100 and stamps it with 100. The stamp of Mumbai is larger, so 140 wins although it is older." unit=ms max=320
"Real time" 0..6 "140" o
100..106 "130, the correction" g
"Stamps" 100..106 "130" g
200..206 "140 wins" r
```
It says 140. The correction was accepted, confirmed, and thrown away. Worse: for the next moments, **every** write in Delhi loses against the stamp from the future. A clock that is ahead by one hour, once, can block a key for an hour. That is the price of "last write wins", and why stores that use it tell you to watch NTP.
:::

## Count instead of measure | Lamport clock | after a message, continue from the larger number

Leslie Lamport asked in 1978 what "before" can mean without clocks. His answer: event A **happened before** event B, if a chain leads from A to B, made of steps inside one machine and of messages from one machine to another. Only then could A have had an influence on B. If there is no chain in either direction, they are **concurrent**, and no one inside the system can tell which was first.

A counter respects this order with two rules: count up at every event, and when a message arrives, first jump to the larger of the two numbers.

```seq alt="Mumbai counts one, two and sends a message with two. Delhi stands at one, receives, jumps to three. Delhi sends a message with four. Pune, which stood at one, jumps to five."
actors: m "Mumbai" app, d "Delhi" app, p "Pune" app
m -> m: order placed: 1
d -> d: menu changed: 1
m -> d: cook it (2)
note d: larger of 1 and 2, plus 1: 3
d -> p: send a rider (4)
note p: larger of 0 and 4, plus 1: 5
p -> p: rider leaves: 6
```

```py run type hl="max(self.now, stamp) + 1"
from dataclasses import dataclass


@dataclass
class LamportClock:
    now: int = 0

    def event(self) -> int:
        self.now += 1
        return self.now

    def receive(self, stamp: int) -> int:
        self.now = max(self.now, stamp) + 1
        return self.now


mumbai, delhi, pune = LamportClock(), LamportClock(), LamportClock()
mumbai.event(), delhi.event()
cook = mumbai.event()
print("Delhi receives:", delhi.receive(cook))
rider = delhi.event()
print("Pune receives:", pune.receive(rider))
```

If A happened before B, then A has the smaller number. With the name of the machine to break ties, all machines can sort all events in the same way. But the reverse is **not** true: a smaller number does not mean earlier. "Order placed: 1" and "menu changed: 1" have nothing to do with each other.

## Who knew what | vector clock | one counter for each machine shows what is independent

To see also that two events are *independent*, keep one counter **for each machine**. A stamp then says: "I knew this much from Mumbai, this much from Delhi".

```py run hl="a_first = || b_first = "
type Stamp = dict[str, int]


def compare(a: Stamp, b: Stamp) -> str:
    places = a.keys() | b.keys()
    a_first = all(a.get(p, 0) <= b.get(p, 0) for p in places)
    b_first = all(b.get(p, 0) <= a.get(p, 0) for p in places)
    if a_first and b_first:
        return "the same"
    if a_first:
        return "the second is newer, it knew the first"
    if b_first:
        return "the first is newer, it knew the second"
    return "independent: a conflict"


basket = {"Mumbai": 2}
print(compare(basket, {"Mumbai": 2, "Delhi": 1}))
print(compare({"Mumbai": 3}, {"Mumbai": 2, "Delhi": 1}))
```

In the second line, one customer changed the basket on the phone and on the laptop, and neither knew of the other. A store with vector clocks can **keep both** and let somebody merge them, where last write wins would lose one in silence. The price is size: one number for each machine that writes. With thousands of phones as writers, that is too much, so usually only the servers count.

## Half clock, half counter | hybrid | close to real time, and still true to cause and effect

Counters have a weakness of their own: nobody can ask them for "all orders before noon". A **hybrid logical clock** joins both. A stamp is a pair: the largest clock time seen so far, and a small counter for events within the same moment. If a message arrives from the future, the clock part jumps forward like a Lamport clock. It fits into 64 bits, stays close to real time as long as NTP works, and never contradicts a message. CockroachDB and YugabyteDB order events in this way.

Google chose another road for Spanner: better clocks, and honesty about their error. **TrueTime** answers with an **interval**: "it is between 12:00:00.001 and 12:00:00.009". Atomic clocks and satellite receivers in every data centre keep the uncertainty small, in the paper of 2012 between 1 and 7 ms, mostly 4 ms. Before a transaction is confirmed, the machine **waits** until its stamp is in the past for everyone.

```time alt="A transaction in Mumbai takes the stamp 8, the latest possible time. It waits until even the slowest clock has passed 8, at real time 12, and only then answers. A second transaction that starts later gets a larger stamp for certain." unit=ms max=26
"Clock says" 0..8 "between 0 and 8" y
"Transaction 1" 4..12 "stamp 8, waits" b
"Transaction 2" 14..22 "stamp 18, surely later" g
at 12 "now 8 has passed everywhere" g
```

So the order of the stamps is the order of the real world, also for two people who only talk by telephone. The cost: some milliseconds of waiting for each write, and very special clocks.

::: trade How do you order events of several machines?
- Wall clock | everyone can read it, fits logs and reports | wrong order within the skew, and jumps | people read it, or seconds do not matter
- Counter given out by one place (a database sequence, a leader) | an exact order, simple to reason about | everybody waits for this one place | it goes through one leader anyway
- Lamport or hybrid clock | true to cause and effect, no waiting | cannot tell "independent" from "later" | ordering events in one distributed database
- Vector clock | finds conflicts | grows with the number of writers | several copies that accept writes
- Interval clock with waiting | the order of the real world | special clocks, and waiting | Google, and clouds that sell exact time
:::

::: trap Sorting a log by time
You collect the logs of ten services and sort them by time. The answer stands above the question, and you look for a bug that does not exist. Give every request a number that travels along, and let each step name the step that called it. This is called tracing, and it is part of [observability](@observability). The time then only helps you to find the place.
:::

::: draw Give them numbers
Three machines. Kitchen: cooks (a), sends "ready" to the rider (b). Rider: starts the scooter (c), receives "ready" (d), sends "on my way" to the customer (e). Customer: opens the app (f), receives "on my way" (g). Draw three vertical lines, the messages, and a Lamport number for each event. Then name two events that are concurrent.
---
```seq alt="Kitchen: a is 1, b is 2. Rider: c is 1, d is 3, e is 4. Customer: f is 1, g is 5." still
actors: k "Kitchen" app, r "Rider" client, c "Customer" client
k -> k: a: 1
r -> r: c: 1
c -> c: f: 1
k -> r: b: 2, ready
note r: d: 3
r -> c: e: 4, on my way
note c: g: 5
```
Concurrent are, for example, a and c, or b and f: no chain of messages leads from one to the other. Note that f has the number 1 and b has 2, and still nobody knows which was first. The customer may have opened the app long after the lunch was ready.
:::

::: quiz Event A has the Lamport number 5, event B has 9. What do you know?
- [ ] A happened before B
- [x] B did not happen before A
- [ ] A and B are independent
- [ ] Four events lie between them
---
If B had happened before A, B would have the smaller number. So that is excluded. Whether A came first or the two are independent, a single number cannot say.
:::
