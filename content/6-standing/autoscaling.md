---
title: "Autoscaling: servers that come and go"
key: Autoscaling
lead: "A program watches the load and starts or stops servers. It saves money every night and nerves on most days. But a new server needs minutes, and a lunch rush does not wait, so knowing the future beats reacting to it."
hook: "The rush is here, and the new hands are still putting on their shoes. Whoever knows that lunch is at twelve calls them at a quarter to."
links: "stateless: only servers that remember nothing can come and go; queueing: why 60% busy is a good aim and 95% is not; load-balancing: who gives work to the new ones and drains the old; cost: what the empty hours cost; llm-serving: machines that take many minutes to start; circuit-breakers: what else to do in the minutes before help arrives"
terms: "autoscaling = adding and removing machines by a rule, without a person; scale out = more machines of the same kind; scale up = a larger machine; signal = the number that the autoscaler watches; warm-up = the time from starting a machine until it works at full speed; scheduled scaling = changing the number of machines by the clock; predictive scaling = the same, with a forecast in place of a fixed timetable; stabilisation window = how long the load must stay low before machines go; flapping = adding and removing in quick turns; static stability = a system that survives a failure with what is already running"
docs: "Horizontal Pod Autoscaling, Kubernetes documentation | https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale; How predictive scaling works, Amazon EC2 Auto Scaling | https://docs.aws.amazon.com/autoscaling/ec2/userguide/predictive-scaling-policy-overview.html; Static stability using Availability Zones, Amazon Builders' Library | https://builder.aws.com/content/3K9SiqiJ369TGkkGzqPM95BuYWI/static-stability-using-availability-zones"
---
```scene alt="At night three hungry people stand before one dizzy server. A clock shows noon. On the right two new servers are still sleeping."
const g=night({moon:0}); person(40,g,{i:0,look:'r',pose:'up',mood:'angry'}); person(92,g,{i:3,look:'r',pose:'up',mood:'angry',say:'Hungry!'}); person(144,g,{i:1,look:'r',pose:'up',mood:'worried'}); hands(222,g,{n:1,look:'l',mood:'dizzy'}); clock(300,58,28,-90,-90); hands(350,g,{n:2,mood:'sleep'}); hands(424,g,{n:3,mood:'sleep',think:'5 more\nminutes'});
```

::: why
Lunch is short. A city orders for two hours and is quiet for twenty-two. If you own enough servers for noon, most of them stand idle most of the day, and you pay for each hour. If you own enough for the average, noon breaks. Rented machines, paid by the second or hour, open a third way: own as many as you need *now*.

But a machine is not a light bulb. Somebody must notice, decide, start it, load the program and warm it up. So the number of servers always follows the load **with a delay**. All the art of this lesson is in that delay.
:::

## The loop | feedback | measure, compare with the aim, correct, wait, again

An autoscaler works like the thermostat of an oven. It has an aim, looks at the real value, and corrects.

```flow alt="A loop: measure the signal, compare it with the aim, compute the number of servers, keep it between minimum and maximum, start or stop servers, and back to measuring." gx=46
m: io "Measure\nthe signal" @0,0
c: step "Compute how\nmany we need" @1,0
l: step "Keep between\nmin and max" @2,0 {c=y}
a: sub "Start or stop\nservers" @3,0
w: note "Minutes pass here" @3,1
a -- w {dash}
m -> c
c -> l
l -> a
a -> m "again" {from=t to=t mid=-34}
```

The rule in the middle is one line. Kubernetes documents it for its Horizontal Pod Autoscaler, and others work alike:

> servers needed = servers now × signal now ÷ aim, rounded up

Four servers are 90% busy, and the aim is 60%: 4 × 90 ÷ 60 = 6. Two more. In Kubernetes the loop looks every 15 seconds and does nothing while the result is within 10% of the present state, so that it does not run after every little wave.

Why aim at 60% and not at 95%? For two reasons. You know the first: [near 100% the lines explode](@queueing). The second is new: the free 40% must carry the growth **until the new servers are there**.

## Which number to watch | signal | goes up with the load, and down when you add servers

Take the wrong number, and the loop turns the wrong way. Two tests: does it rise when more work comes? And does it fall when you add a server?

| Signal | Good for | Careful |
| --- | --- | --- |
| How busy the processor is | work that computes | a server that waits for a database looks lazy, although it is full |
| Requests for each server | web servers with requests of similar size | must be measured again when the program changes |
| Requests in progress for each server | servers that wait for others | rises too when a *neighbour* is slow, and more servers make that worse |
| **Age** of the oldest message | workers behind a [queue](@queues) | a poison message at the front looks like a rush |
| Memory in use | almost nothing | many programs never give memory back, so nothing is ever removed |
| How long the answers take | an alarm, not a rule | gets worse for a hundred reasons that no new server cures |

::: gadbad The harder it fails, the smaller it gets
The autoscaler watches the processor. I give the menu service a wrong database password. Every request now fails after one millisecond. What does the autoscaler do?
---
An error is very cheap work. The processors fall from 60% to 5%, and the autoscaler sees *a quiet night*. It removes servers, in the middle of lunch, down to the minimum. When somebody repairs the password, the full load falls on two servers.

So set the minimum higher during the hours that matter, and stop removing servers while the share of errors is high. An autoscaler does not see whether things are well. It sees one number.
:::

## The minutes in between | lag | the rush is quicker than a new server

```time unit=s max=330 alt="From the start of the rush: 60 seconds until the measurement is averaged, 15 until the decision, 90 to start the machine, 45 to load the program, 90 to warm up." cap="Assumed times for a machine in the cloud. A container on a machine that already runs saves the longest bar."
"Notice" 0..60 "measure" b
60..75 "" y
"Start" 75..165 "machine" o
165..210 "program" g
"Warm up" 210..300 "cold cache, first calls" v
at 210 "gets requests"
at 300 "full speed"
```

Is that bad? Let us try it. One city goes from 100 to 500 page views a second within five minutes. A server can do 50. The aim is 60%.

```py run
from collections import deque
from math import ceil

STEP, EACH, GOAL = 15, 50, 0.6


def load(minute: float) -> float:
    return 100 + 400 * min(1, max(0, (minute - 10) / 5))


def lunch(start: int, floor_at: float = 99) -> str:
    ready, coming, lost, asked = 4, deque[int](), 0.0, 0.0
    for t in range(0, 30 * 60, STEP):
        while coming and coming[0] <= t:
            coming.popleft()
            ready += 1
        now, power = load(t / 60), ready * EACH
        asked += now
        lost += max(0, now - power)
        busy = min(1, now / power)  # nobody is more than 100% busy
        want = ceil(ready * busy / GOAL)
        if t / 60 >= floor_at:
            want = max(want, 17)
        for _ in range(want - ready - len(coming)):
            coming.append(t + start)
    return f"{lost / asked:5.1%} turned away, {ready} servers"


for minutes in (1, 2, 3, 5):
    print(f"new server after {minutes} min:", lunch(minutes * 60))
print("5 min, but called at 4:  ", lunch(300, floor_at=4))
```

```chart x="minute" y="views/s" max=900 xmax=26 h=290 alt="The load climbs from 100 to 500 between minute 10 and 15. The reactive capacity stays at 200 until minute 13 and passes the load only at minute 17. The scheduled capacity is at 850 from minute 7."
line r: 0,100 10,100 15,500 26,500 "asked for"
line b: 0,200 13,200 14,300 15,350 16,350 17,500 18,600 19,600 20,850 26,850 "reacting, 3 min to start"
line g: 0,200 6,200 7,850 26,850 "called at minute 4"
```

Look at the space between red and blue: those people see an error page. Then look at the steps of the blue line. The rule climbs in small steps, because a processor is never more than 100% busy: at the aim of 60% it can ask for at most 1 ÷ 0.6 = 1.67 times as many at once, however large the rush is. A signal like *requests for each server* knows no such ceiling.

What helps in the gap: more free room (a lower aim), quicker starts (the program ready in an image, small and with few things to load), a [queue](@queues) for all that can wait, and a [polite no](@rate-limiting) for a few in place of slowness for all.

## Lunch is no surprise | schedule | what you know from the clock, do by the clock

The green line is the best one, and there is no cleverness in it. Somebody wrote: *from 11:45 on, at least 17 servers.* The reacting loop stays on beneath it, for the days that are different.

```time unit=h max=24 alt="A day: at least 2 servers in the night, at least 6 from eight o'clock, at least 17 from 11:45 to 14:00, 6 in the afternoon, 10 for dinner, then 2." cap="The minimum for each hour. The loop may always add more."
"By the clock" 0..8 "min 2" b
8..11.75 "min 6" b
11.75..14 "min 17" y
14..19 "min 6" b
19..22 "min 10" y
22..24 "2" b
```

Some clouds offer to write this timetable for you. Amazon's **predictive scaling**, for example, learns from up to 14 days of measurements, makes a forecast for each hour of the next 48 hours, and can start machines some minutes early. Two details from its manual show how carefully this is built. It only ever *adds*: to remove machines you need a reacting rule besides it. And you can let it forecast without acting, until you trust it.

::: bhola The film star again
"On Friday at 13:10 she will show our dosa on television. The machine has learned from the last two weeks, so it knows, right?"
---
It knows two Fridays without a film star. No forecast from old days contains an event that never happened before. You know something that the machine does not, so tell it: a minimum of, say, 60 servers from 12:50 to 14:30, typed in by hand on Thursday. Also warm the cache with that menu, and ask whether *Ledger* can take the rush, since nobody will start a second one of those within minutes. After it, take the minimum out again. A forgotten one is a gift to your cloud company.
:::

## Down slowly, and with walls | limits | up at once, down after minutes, never without a maximum

Adding too much costs a few rupees. Removing too much costs customers. So the two directions get different speeds. Kubernetes adds at once, but removes only what has been too much *for the last five minutes* (its default). Without such a **stabilisation window** the number would jump up and down with each little wave. That is called **flapping**.

A server that must go should not fall over. It is taken off the list of the load balancer, finishes what it has begun, and then stops: [draining](@load-balancing). That works only if it [keeps nothing](@stateless) that others would miss.

And the walls:

- **Minimum.** Not one, but as many as you need if some die. With three [zones](@regions) and one burning, the other two must carry everything. So each zone gets half of the full load: 3 × 50% = 150%. Amazon writes that it does exactly this, and calls it **static stability**: survive with what already runs. In October 2025 the reason could be seen. For half a day, in one of its regions, [new machines could hardly be started](https://aws.amazon.com/message/101925/), while those already running went on. Whoever had counted on starting some had to wait.
- **Maximum.** Against a mistake in a loop, an attack that would otherwise be answered with money, and for the sake of whoever stands *behind* the servers.

::: trap More servers, less database
Each page server opens 20 connections to Ledger. With 17 servers that is 340. The rush comes, the autoscaler does its duty and starts 60 more: 1,540 connections, and Ledger allows 500. The new servers cannot work, and the old ones wait. The autoscaler sees busy servers and adds more.

Everything that grows by itself leans on something that does not. Find it, do the division, 500 ÷ 20 = 25 servers, and write *that* number as the maximum, or put a [pool for connections](@connections) in between.
:::

::: trade How do you follow the load?
- Always enough for the peak | nothing to build, and nothing can lag | you pay for noon at midnight | small systems, and things that start slowly, like databases
- By the clock | ready before the rush | wrong on unusual days, and somebody must care for the timetable | the day has a shape, like lunch
- By reaction | works on days that nobody foresaw | late by minutes, and blind in one eye | slow waves, workers behind a queue
- Clock below, reaction above | covers both | two sets of rules to understand at three in the morning | most systems with daily peaks
- Let the cloud run each request ([functions](@services)) | no servers to count, and nothing to pay at night | a cold start now and then, a higher price for each request, limits in time and memory | rare or very uneven work
:::

::: draw The workers' rule
500 invoices a minute come in at the peak, and a worker makes 60 a minute. Bhola wants each invoice within five minutes. Draw queue, workers and autoscaler, and write on the drawing: which signal, which aim, which minimum and maximum. A worker needs two minutes to start.
---
```arch alt="Orders go into the queue, workers take from it. The autoscaler reads the age of the oldest message from the queue and changes the number of workers." gy=70
o: app "Order service" @0,0
q: queue "Invoices" "at most 5 min old" @1,0
w*3: worker "Workers" "2 to 20" @2,0
s: monitor "Autoscaler" "aim: 60 s old" @1.5,1
p: ext "Printer company" "300 a minute?" @3,0
o -> q
q -> w
w -> p
q ~> s "age of the oldest" {from=b to=l}
s ~> w "how many" {from=r to=b}
```
Signal: the **age** of the oldest message, since age is what Bhola was promised. (Length ÷ speed is a fine forecast of it.) Needed at the peak: 500 ÷ 60 = 8.3, so nine, and a few more to eat up what has piled up. If the aim is an age of 60 seconds, two minutes to start still leave room before five. Maximum 20, but look to the right: if the printer company takes only 300 a minute, the sixth worker is already useless.
:::

::: quiz A service gets slow because its database is overloaded. The autoscaler watches the requests in progress for each server. What happens?
- [ ] New servers share the load, and it gets quicker
- [x] New servers bring more connections to the database, and it gets slower
- [ ] Nothing, because the processors are not busy
---
Slow answers mean more requests in progress, so the signal rises and the rule adds servers. But the servers were not the narrow place. First ask what is full, then make *that* larger.
:::
