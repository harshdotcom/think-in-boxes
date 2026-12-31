---
title: "Partial failure: one part dies, the others do not know"
key: Partial failure
lead: "In one computer, everything works or everything stops. In a system of many machines, one piece breaks while the rest goes on, and the only sign is silence. This lesson is about reading silence correctly."
hook: "The lunch was cooked. The word \"done\" was cut on the way back. Juhi hears nothing, and nothing is exactly what she would hear if the kitchen had burned down."
links: "timeouts-retries: how long to listen to silence, and what to do next; idempotency: what makes it safe to ask again; availability: how often parts break, in numbers; circuit-breakers: stop calling somebody who does not answer; durable-agents: an AI agent meets the same silence halfway through its work"
terms: "partial failure = some parts of a system are broken while others work, and the working ones cannot be sure which; crash-stop = a machine stops and never comes back; crash-recovery = a machine stops, forgets its memory, keeps its disk and returns; gray failure = a machine looks healthy to its monitor and broken to its users; heartbeat = a short regular message that says I am alive; failure detector = the part that decides from missing heartbeats who is suspected dead"
docs: "Gray Failure: The Achilles' Heel of Cloud-Scale Systems, HotOS 2017 | https://www.microsoft.com/en-us/research/publication/gray-failure-achilles-heel-cloud-scale-systems/; The Network is Reliable, the survey on the site of one of its authors | https://aphyr.com/posts/288-the-network-is-reliable; The phi Accrual Failure Detector, 2004 | https://dspace02.jaist.ac.jp/dspace/bitstream/10119/4784/1/IS-RR-2004-010.pdf"
---
```scene alt="At night, Juhi waits with a thinking bubble: dead, slow, or the cable? On the other side a small server cheers and says done. Between them Gadbad has cut the cable."
const g=night({moon:440}); juhi(80,g,{look:'r',pose:'think',mood:'doubt',think:'Dead? Slow?\nOr the cable?'}); cable([112,g-28],[352,g-28],{cut:1,sag:10}); gadbad(236,g,{look:'r',mood:'grin',cut:1}); hands(390,g,{n:1,look:'l',mood:'happy',say:'B7 is done!'}); dabba(442,g,{code:'B7',n:2,k:.8});
```

::: why
Inside one computer, parts share their fate. If the processor stops, your function does not wonder about it, because your function has stopped too. Between two computers there is only a cable, and messages on it. A message can be lost, and a machine can stop, **without anything telling the other side**. The other side receives one kind of evidence for all of these: no message. So a machine can never see that another one is dead. It can only notice that it has heard nothing for some time, and guess.
:::

::: talk
bhola: Is kitchen 12 working or not? Yes or no!
juhi think: It has not answered for two seconds.
bhola: So, no?
juhi: So, I don't know. That is a third answer, and we have to plan for it.
gadbad grin: My favourite one.
:::

## Three silences | silence | lost question, lost answer, slow machine: they look alike

The order service asks the kitchen service to cook lunch B7. No answer comes. Here are three worlds in which this happens.

```strip alt="Three panels. One: the request paper is lost on the way and nothing is cooked. Two: the lunch is cooked, and the answer is lost. Three: the kitchen server is asleep and will cook later."
cap: The question was lost. Nothing was cooked.
const g=night({y:200,moon:0}); hands(48,g,{n:1,look:'r',mood:'worried'}); hands(250,g,{n:2,look:'l',mood:'calm'}); paper(120,96,60,30,'cook B7',{size:13}); arrow([80,140],[132,140],{c:'r'}); cross(156,140);
---
cap: The answer was lost. Lunch B7 is cooked.
const g=night({y:200,moon:0}); hands(48,g,{n:1,look:'r',mood:'worried'}); hands(236,g,{n:2,look:'l',mood:'happy'}); dabba(280,g,{code:'B7',n:2,k:.7}); paper(124,96,52,30,'done',{size:13}); arrow([206,140],[166,140],{c:'r'}); cross(142,140);
---
cap: The kitchen is slow. It will cook, but later.
const g=night({y:200,moon:0}); hands(48,g,{n:1,look:'r',mood:'worried'}); hands(250,g,{n:2,look:'l',mood:'sleep'}); paper(196,96,60,30,'cook B7',{size:13}); clock(140,130,22); 
```

In the first world you should ask again. In the second, asking again may cook a second lunch. In the third, asking again gives more work to a machine that is already behind. **The caller sees the same thing in all three**, so no amount of cleverness in the caller can choose the right reaction every time.

A remote call therefore has three results, not two: **success, failure, unknown**. A function call in one program has only the first two. Most bugs in this part of the course come from code that treats "unknown" as "failure".

::: predict The payment service does not answer within two seconds. The code shows the customer "Payment failed, please try again". What can go wrong?
---
The bank may have taken the money. Then the message is false, the customer pays a second time, and Bhola has a very angry caller. An honest text is "We are checking your payment", and behind it the service asks the bank what happened, with the number of the payment. How to ask again without paying twice is the subject of [idempotency](@idempotency).
:::

## It happens every day | count | many parts, so something is always broken

One machine rarely breaks. Many machines break all the time, because the chances add up.

```py run
machines = 1_000
days_between_failures = 3 * 365
print(f"{machines / days_between_failures:.1f} machines fail every day")

ok = 0.9999
for calls in (1, 10, 50):
    print(f"a page that needs {calls:2} calls: {1 - ok**calls:.2%} go wrong")
```

The three years and the 99.99% are assumptions, but real buildings look alike. A study of Microsoft's data centres, quoted in the survey *The Network is Reliable* (2014), counted on average 5.2 devices and 40.8 links failing **per day**. The same survey tells how GitHub lost its network for 90 seconds in 2012: pairs of file servers each believed the other was dead and switched each other off. Bringing them back took five hours. The broken network was short. The wrong guess about it was long.

## How a machine can fail | failure models | from clean stop to telling lies

When you say "the design survives a failure", say **which** kind. Engineers use four models, each harder than the one before.

```layers alt="Four layers from easiest to hardest: crash-stop, crash-recovery, gray or slow, and byzantine."
"Crash-stop" "stops, and never returns" g
"Crash-recovery" "stops, loses its memory, returns with its disk" y
"Gray: slow, or half broken" "answers some, late or not at all" o
"Byzantine" "sends wrong or lying messages" r
```

- **Crash-stop** is the model of textbooks: clean, and rare in real life, because machines are restarted.
- **Crash-recovery** is the usual assumption for databases. What was only in memory is gone. What was forced to disk is back. A machine that promised something must have written the promise down first.
- **Gray failure** is the one that ruins weekends. A failing disk that needs four seconds, a network card that drops every hundredth packet, a process that pauses to clean its memory and then continues as if no time had passed.
- **Byzantine** machines say wrong things. Inside one company most systems do not defend against it, except with checksums. Public blockchains must.

The third group deserves respect because a dead machine is quickly noticed and avoided, while a slow one keeps receiving work and holds up everybody who waits for it.

## The doctor and the patient disagree | gray failure | the monitor says well, the customer says ill

A paper from Microsoft (2017) gave this problem its name. In a gray failure two observers see different things, which the authors call **differential observability**: the health check says "fine", and at least one user says "broken". One of their examples: virtual machines had lost their outside network, but the health check never used that network, so nothing was repaired until a customer complained.

```arch alt="The monitor asks the order service whether it is alive over the inner network and hears yes. Customers reach the same service through a gateway, and their requests fail because its connection to the database is broken."
m: monitor "Monitor" "all green" @0,0
c: client "Customers" "nothing works" @0,1
g: gate "Gate" @1,1
a: app "Order service" "process is running" @2,0.5
d: db "Ledger" @3,0.5
m -> a "are you alive? yes" {hv}
c -> g
g -> a "order" {hv}
a -x d "times out"
```

The monitor asks a question that the broken part does not have to answer. The cure is to **measure where the customer stands**: count errors and slow answers at the gateway and in the callers, and let a caller vote with what it sees. A health check should exercise the path that customers use.

::: trap A deep health check that kills everybody
So let the health check of each server also ask the database? Careful. If Ledger is slow for ten seconds, **all** servers report "ill" at once, the load balancer takes all of them away, and a slow page becomes no page. A server should be taken away for a fault of its own, not for a fault that all its neighbours share. Many load balancers therefore ignore health checks when almost everybody fails.
:::

## Heartbeats and guesses | failure detector | quick and wrong, or slow and right

A **failure detector** turns silence into a decision. Each machine sends a heartbeat every second. If none arrives for longer than a timeout, the machine is *suspected*.

```time alt="Heartbeats arrive each second until second three. The machine stops at 3.4. With a timeout of three seconds it is suspected at second six." unit=s max=8
"Heartbeats" 0..0.12 "" g
0.98..1.1 "" g
2..2.12 "" g
3.02..3.14 "last one" g
"Machine" 0..3.4 "alive" g
3.4..8 "dead" r
"Detector says" 0..6.1 "alive" y
6.1..8 "suspected" r
at 6.1 "timeout: 3 s of silence" o
```

Between 3.4 and 6.1 the detector is wrong in one direction: it trusts a dead machine. With a shorter timeout it would be wrong in the other direction: it would bury machines that are only late. Let us count both. The delays below are invented: usually about 50 ms, and once in 5,000 heartbeats a pause of up to four seconds.

```py run
import random

random.seed(7)
DAY = 24 * 60 * 60


def arrivals() -> list[float]:
    times, latest = [], 0.0
    for sent in range(DAY):
        delay = random.expovariate(1 / 0.05)
        if random.random() < 1 / 5_000:
            delay += random.uniform(0.5, 4)
        latest = max(latest, sent + delay)
        times.append(latest)
    return times


seen = arrivals()
gaps = [b - a for a, b in zip(seen, seen[1:])]
print("timeout   dead machine found after   false alarms a day")
for timeout in (1.2, 2, 3, 5):
    wrong = sum(gap > timeout for gap in gaps)
    print(f"{timeout:5} s {timeout - 1:12.1f} to {timeout:.1f} s {wrong:18}")
```

No row is free of cost. You choose by asking what a wrong guess **does**. If "suspected" means "send new requests elsewhere", a false alarm is cheap, so be quick. If it means "copy two terabytes to a new machine" or "choose a new leader", be slow.

::: trade How do you decide that a machine is dead?
- Short fixed timeout | broken machines are avoided within a second | false alarms whenever the network hiccups | the reaction is cheap and can be taken back
- Long fixed timeout | almost no false alarms | customers wait on a dead machine | the reaction is dear, such as moving data
- Suspicion as a number (phi accrual) | adapts to how regular the heartbeats were, and each user picks a limit | one more thing to understand and tune | many machines on networks of different quality. Cassandra uses a variant
:::

::: deep Suspicion as a number
Instead of "dead" or "alive", the *phi accrual* detector gives a number that grows with silence. It looks at the gaps between past heartbeats and asks: how likely is it that the next one is **still** to come? Then phi is minus the logarithm (base 10) of that chance. Phi 1 means a 10% risk of being wrong if you suspect now, phi 2 means 1%, phi 3 means 0.1%. The sketch assumes that gaps follow a bell curve.

```py run
from math import log10
from statistics import NormalDist

steady, shaky = NormalDist(1.0, 0.1), NormalDist(1.0, 0.4)
for silence in (1.0, 1.2, 1.5):
    a, b = (-log10(1 - gap.cdf(silence)) for gap in (steady, shaky))
    print(f"{silence} s of silence: steady {a:.1f}, shaky {b:.1f}")
```
The same 1.5 seconds are alarming on a steady network and unremarkable on a shaky one.
:::

::: gadbad The machine that came back from the dead
Kitchen server K is silent for ten seconds. The detector declares it dead, and its work goes to L. But K was never dead. It was paused while its language runtime cleaned up memory. Now it wakes up. What does K believe, and what happens next?
---
K believes that **no time has passed**. In its mind it is still in charge, and its next instruction may be "write to the database". Now two machines do the same work. So a detector can tell the others to move on, but it cannot stop the machine that it gave up on. For that, the *storage* must refuse K. That idea is called a fencing token, and you will build it in [locks](@locks).
:::

::: draw Find the gray one
Dabba has 20 order servers behind Gate. One of them drops every tenth request because of a bad network card. Its health check passes nine times out of ten, and Gate needs three failures in a row before it acts. Draw a design that finds this server within a minute.
---
```arch alt="Gate sends requests to the servers and counts the results of each one. The counts go to a comparer, which takes the worst server out of Gate's list if it is far from the others."
g: gate "Gate" "counts errors\nfor each server" @0,1
a*3: app "19 servers" "0.1% errors" @1.6,0.5
b: app "Server 7" "10% errors" @1.6,1.5 {hot}
w: worker "Compare" "who is far from\nthe others?" @0,2.4
g -> a
g -> b
g ~> w "counts,\nevery 10 s" {from=b to=t fo=-30 to2=-30}
w ~> g "take 7 out" {from=t to=b fo=30 to2=30}
```
Three failures in a row have a chance of 0.1 × 0.1 × 0.1, so with a check every five seconds this happens about once in an hour and a half, and a few good checks later the server is back. Real traffic does. Compare each server **with its neighbours**: if all are bad, the cause is shared, and taking servers away would only hurt. This is called outlier detection. Limit how many servers it may remove at once.
:::

::: quiz You called another service and the timeout has passed. What do you know?
- [ ] The other machine is down
- [ ] The work was not done
- [x] Only that no answer arrived in this time
- [ ] The network is broken
---
Each of the other three may be true, and so may "everything worked and the answer is one millisecond away". Good designs do not depend on knowing which.
:::
