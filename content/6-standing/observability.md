---
title: "Observability: see what is wrong, then why"
key: Observability
lead: "A running system is a closed box. Metrics tell you that something is wrong, traces show where, logs say what happened. And a good alarm rings when customers suffer, not when a machine is busy."
hook: "Three witnesses, one accident. One counted how many, one followed a single box through the city, one wrote down every word. You need all three, and not all for the same question."
links: "availability: the error budget that the alarm below watches; latency: why the slowest hundredth matters more than the average; partial-failure: when the monitor says well and the customer says ill; deploys: most alarms ring after a release; d-metrics: the design of the store behind the graphs; llm-evals: how to watch a box that answers fluently and wrongly"
terms: "observability = how well you can tell from outside what goes on inside; metric = a number over time, cheap and without detail; log = a line about one event, with all its detail; trace = the path of one request through all services; span = one piece of work in a trace, with a beginning and an end; golden signals = latency, traffic, errors, saturation; saturation = how full the fullest part is; cardinality = how many different values a label can have, and so how many series there are; burn rate = how many times faster than allowed the error budget is spent; sampling = keeping only a part of the traces"
docs: "Monitoring Distributed Systems, Google SRE book | https://sre.google/sre-book/monitoring-distributed-systems/; Alerting on SLOs, The Site Reliability Workbook | https://sre.google/workbook/alerting-on-slos/; Dapper, Google's tracing system, 2010 | https://research.google/pubs/dapper-a-large-scale-distributed-systems-tracing-infrastructure/; Sampling, OpenTelemetry | https://opentelemetry.io/docs/concepts/sampling/"
---
```scene alt="Three witnesses at night. The first holds a paper with the number 12 percent. The second holds a string that runs through three small boxes. The third holds a long written roll of paper."
const g=night({moon:240}); person(60,g,{i:0,look:'r',pose:'hold',hold:'12% fail',mood:'worried'}); text(60,g-140,'metric',{size:16,b:1,c:'b'}); person(196,g,{i:3,look:'r',pose:'point',mood:'calm'}); text(196,g-140,'trace',{size:16,b:1,c:'g'}); path(`M232 ${g-70}L262 ${g-92}L292 ${g-58}L322 ${g-84}`,{c:'g',w:3}); for(const [x,y] of [[262,-92],[292,-58],[322,-84]]) box(x-9,g+y-9,18,18,'',{fill:'g',r:4}); person(396,g,{i:4,look:'r',pose:'hold',mood:'calm'}); paper(406,g-92,54,84,6); text(396,g-140,'log',{size:16,b:1,c:'o'});
```

::: why
You cannot stop a running system and look inside, as you would on your own desk. A thousand orders pass each second through thirty services, and the one that failed is gone. What you did not write down while it happened, you will never know. But you cannot write down everything either: that would be more data than the orders themselves. So the question is always the same: *what do we keep now, so that we can answer questions that nobody has asked yet?*
:::

::: talk
bhola: A customer says ordering is slow. Is it?
ledger calm: I am at 40%. Quite relaxed.
hands calm: 55%. No complaints here.
juhi doubt: Everybody is fine, and the customer waits. So we are asking the wrong ones.
:::

## Three kinds of witness | metric, trace, log | that something is wrong, where, and what

Order 90417 took nine seconds. Here is what each witness says:

```json
{"metric": "http_seconds", "route": "/orders", "over_2s": 1204, "all": 60112}

{"trace": "4bf92f35", "span": "charge card", "took_ms": 8400}

{"log": "bank answered 503, try 3 of 3", "order": 90417, "bank": "north",
 "trace": "4bf92f35", "at": "12:41:07.311"}
```

| | Metric | Trace | Log |
| --- | --- | --- | --- |
| Answers | is something wrong, since when, how much? | in which box is the time lost? | what exactly happened? |
| Costs | the same at 10 and at 10,000 requests a second | grows with the traffic | grows with the traffic and with every chatty line |
| Cannot | tell you *who* | tell you *how many* | give an overview |

You go through them from left to right, like a doctor: fever, then an X-ray, then the laboratory. That works only if they are tied together. Each log line carries the number of the trace, and a metric can point to one example trace. Write logs as **fields**, not as sentences, or you cannot search them by order or by bank.

## Few numbers, well chosen | four signals | latency, traffic, errors, saturation

What do you put on the first screen? Google's SRE book names four **golden signals**:

```layers alt="Four layers: latency, how long it takes; traffic, how much is asked; errors, how many fail; saturation, how full the fullest part is."
"Latency" "how long good and bad answers take, each on its own" b
"Traffic" "how much is asked: orders a second" g
"Errors" "how many fail, also those that say 200 and are wrong" r
"Saturation" "how full is the fullest part" y
```

Two shorter lists are in use too. **RED** (rate, errors, duration) is for each *service*, and shows how the callers feel. **USE** (utilisation, saturation, errors) is for each *resource*: processor, disk, network, connection pool. If RED looks bad, walk through USE to find the resource that is full.

::: trap The average, and the average of averages
"Answers take 120 ms on average" can mean that one in fifty takes five seconds. So look at [percentiles](@latency). And never average *those*: a p99 of 100 ms on one server and one of 1,600 ms on another do not make 850 ms.

```py run hl="merged = [a + b"
EDGES = [50, 100, 200, 400, 800, 1600]  # upper ends, in ms


def p99(counts: list[int]) -> int:
    seen = 0
    for edge, n in zip(EDGES, counts, strict=True):
        seen += n
        if seen >= 0.99 * sum(counts):
            return edge
    return EDGES[-1]


quick = [90_000, 9_500, 500, 0, 0, 0]
slow = [200, 100, 200, 300, 150, 50]
merged = [a + b for a, b in zip(quick, slow, strict=True)]
print("each server: ", p99(quick), "and", p99(slow))
print("averaged:    ", (p99(quick) + p99(slow)) / 2)
print("both together:", p99(merged))
```

The slow server handles only one request in a hundred, and an average of two servers does not know that. The cure: each server keeps a **histogram**, a count for each range of times. Counts can be added, over servers and over minutes. (The answer is then only as exact as the ranges.)
:::

## One request, all the way | trace | a number at the door, passed on with every call

Gate gives each request a random number, and every service passes it on with each call and each message. The W3C has made the header a standard:

```http
traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
```

Version, number of the trace, number of the calling span, and a flag that says whether this one is being kept. Each service reports its pieces of work, the **spans**, and somebody puts them together:

```time unit=ms max=9200 alt="A trace of an order: the order service from 0 to 9000 milliseconds, inside it the menu check until 180, the save until 320, the charge from 340 to 8740 with three tries at the bank of 2.7 seconds each, then the message to the kitchen."
"order service" 0..9000 "POST /orders" g
"check menu" 0..180 "" y
"save order" 180..320 "" o
"charge card" 340..8740 "payment service" b
"bank, try 1" 360..3060 "503" r
"bank, try 2" 3160..5860 "503" r
"bank, try 3" 5960..8660 "503" r
"tell kitchen" 8760..8900 "" v
```

Nine seconds, and one look is enough: three tries at a bank that is ill. No processor was busy. That is why everybody in the talk above felt fine.

**Keep how many?** Say 1,000 orders a second with 20 spans of 500 bytes: 1,000 × 20 × 500 × 86,400 = 864 GB a day, for orders alone. Most of them are equally boring. So one **samples**:

::: trade Which traces do you keep?
- All of them | every question has an answer | store and network for terabytes | small systems
- Decide at the door (head sampling), for example 1% | cheap, and no service must remember anything | of ten rare errors, you probably keep none | you want to see the usual path
- Decide at the end (tail sampling): all errors, all slow ones, 1% of the rest | you keep what you will ask for | something must hold all spans of a trace until the last has come | large systems, once it is worth a team's time
:::

"Probably none": 0.99¹⁰ = 90%. Google's Dapper, the system from which much of today's tracing comes, named sampling as one of the choices that made it cheap enough to be always on.

## Labels multiply | cardinality | every new label multiplies the number of series

A metric with labels is not one series of numbers, but one for each combination.

```py run
from math import prod

labels = {"route": 20, "status": 6, "server": 40, "city": 10}
print(f"{'':14}{prod(labels.values()):>16,}")
more = {"bank": 8, "kitchen": 20_000, "customer": 5_000_000}
for name, values in more.items():
    print(f"and {name:10}{prod(labels.values()) * values:>16,}")
```

48,000 series are fine. With the kitchen it is about a billion, and the store falls over, usually during the outage in which you need it. The Prometheus manual says it plainly: keep most metrics below ten combinations, and think again above a hundred. (That counts for each server that reports.) So *who* belongs in the log and the trace, where a customer's number costs one field, and not in the metric.

::: exercise "How many orders of kitchen 4711 failed today?"
Bhola asks this once a week. Not as a metric label, as you have seen. How do you answer it?
---
Search the logs for `kitchen = 4711` and `event = order_failed`, and count. That takes seconds instead of a millisecond, and for one question a week that is right. If he asks it every hour for all kitchens, it is no longer monitoring but business data: send the events to the [analytics store](@analytics-store), where twenty thousand kitchens are twenty thousand rows and not a billion series.
:::

## When to wake somebody | burn rate | ring for customers in pain, not for busy machines

First rule: alarm on **symptoms**, not on causes. "Ledger is at 90%" may be harmless, and then you wake a person for nothing. "4% of orders fail" is never harmless, whatever the cause. Google's book adds that each page to a human must need a human *now*. If the answer is always the same command, let a program type it.

Second rule: how many failures are worth a phone call? You have [an error budget](@availability). With a goal of 99.9% over 30 days, 0.1% may fail. The **burn rate** says how many times faster than allowed it is being spent. At 1 it lasts exactly the 30 days.

```py run
GOAL, DAYS = 0.999, 30


def burn(failed: float) -> float:
    return failed / (1 - GOAL)


for failed in (0.001, 0.006, 0.0144, 0.10, 1.0):
    rate = burn(failed)
    left = DAYS * 24 / rate
    print(f"{failed:7.2%} fail: burn {rate:7,.1f}, gone in {left:5.1f} h")
```

```chart x="hours" y="error budget left, %" xmax=72 max=100 h=260 alt="Four falling lines. Burn rate 1 has lost ten percent after 72 hours. Burn rate 6 is at forty percent. Burn rate 14.4 is empty after fifty hours, burn rate 100 after seven."
fn g 0..72: 100-x*100/720 "burn 1: a ticket"
fn y 0..72: 100-6*x*100/720 "6: page"
fn o 0..50: 100-14.4*x*100/720 "14.4: page"
fn r 0..7.2: 100-100*x*100/720 "100"
```

Google's workbook recommends three alarms for such a goal, each with a long and a short window, and both must be over the limit:

| Burn rate | Over | and still over the last | Budget spent by then | What happens |
| --- | --- | --- | --- | --- |
| 14.4 | 1 hour | 5 minutes | 2% | the phone rings |
| 6 | 6 hours | 30 minutes | 5% | the phone rings |
| 1 | 3 days | 6 hours | 10% | a ticket for the morning |

The long window makes sure that it *matters*. The short one makes sure that it is *still going on*, so that the alarm stops soon after the repair. A big fire rings within minutes, since with a burn rate of 1,000 the hour's average crosses 14.4 in under one minute. A slow leak becomes a ticket.

::: predict It is 4 in the morning. In one hour, 10 orders come in, and one of them fails because a customer's bank has closed. The goal is 99.9%. What does the alarm do?
---
One in ten is 10%, a burn rate of **100**, and somebody is woken for a single lunch. Rates mean little when there are few requests. The workbook names ways out: add artificial test orders, watch several small services together, or make a single failure harmless with a retry. A minimum also helps: no phone call for fewer than, say, 20 failed orders.
:::

::: gadbad The graph that shows nothing
I switch off the sending of metrics on the page servers, all of them. Orders fail, because the network behind them is broken too. Which alarm rings?
---
None. No data means no errors: zero failures out of zero requests. A flat, friendly line. So three alarms belong to each system that are not about errors at all: *the data has stopped coming*, *the traffic is far below what is usual at this hour*, and a small program outside your own network that places a test order every minute, as a customer would. The last is called a **black-box** check. It catches everything that you did not think of, and it knows nothing about causes.
:::

::: draw Follow the witnesses
Draw where the three kinds of data come from and where they go: Gate, order service, payment service, Ledger. Then the stores for metrics, traces and logs, and the person with the phone. Which arrow may never make an order slower?
---
```arch alt="Three services send to a collector on their machine without waiting. The collector passes on metrics, traces and logs to three stores. The metric store feeds the alarm, which calls a person. An outside checker places test orders at Gate." gy=64
x: ext "Test order" "every minute, outside" @0,0
g: gate "Gate" "gives the trace number" @1,0
o: app "Order service" @2,0
p: app "Payment service" @3,0
c: worker "Collector" "gathers, samples" @2,1
m: db "Metrics" "13 months, coarse" @1,2
t: blob "Traces" "7 days" @2,2
l: search "Logs" "30 days" @3,2
a: monitor "Alarm" "burn rate" @0,2
h: person "On call" @0,1
x -> g
g -> o
o -> p
g ~> c {from=b to=l}
o ~> c
p ~> c {from=b to=r}
c -> m {from=b to=t}
c -> t
c -> l {from=b to=t}
m -> a
a -> h
```
None of the dashed arrows may. If the collector is slow, the services drop their data and carry on: a lost line of log is better than a lost order. (An exception is the [audit log](@threats), which must not lose anything and therefore goes with the order itself.) The times to keep are examples. Note how they follow from the questions: last year's lunch rush is a question to the metrics, last year's single request is a question to nobody.
:::

::: quiz Which alarm should ring at night?
- [ ] The processor of a database is at 92%
- [x] 3% of orders have failed over the last hour, and they still do
- [ ] One server of forty has restarted
---
Only this one says that customers are suffering, and that it goes on: with a goal of 99.9% it is a burn rate of 30. The other two may be the cause of something or of nothing. Put them on a screen, where you look *after* the phone has rung.
:::
