---
title: "Deploys: new version, old customers, no gap"
key: Deploy
lead: "Most failures are made by us, on purpose, with a new version. So the question is not how to avoid mistakes. It is how few customers meet a mistake, and how quickly you are back."
hook: "Miners took a small bird with them, because it felt bad air before they did. Your first one percent of customers are the bird. Watch them, and have your hand on the way back."
links: "migrations: the half of the deploy that cannot be undone in a minute; load-balancing: the door that moves traffic from old to new; observability: without numbers for each version, a canary tells you nothing; availability: the error budget says how much you may try; experiments: the same splitting of customers, to learn and not to protect; circuit-breakers: a switch that turns itself"
terms: "deploy = to put a new version on the machines; release = to let customers use it; rolling update = replacing the servers a few at a time; blue-green = two complete sets of servers, and the traffic is switched from one to the other; canary = a small share of the traffic that gets the new version first; control = an equal share on the old version, measured at the same time; feature flag = a switch in the running program that turns a feature on or off, also called toggle; kill switch = a flag that turns something off in an emergency; rollback = going back to the version before; draining = letting a server finish its work before it stops"
docs: "Canarying Releases, Google SRE workbook | https://sre.google/workbook/canarying-releases/; SEC order against Knight Capital, 2013 | https://contracts.justia.com/companies/kcg-holdings-inc-18985/contract/555902; Feature Toggles, Pete Hodgson | https://www.martinfowler.com/articles/feature-toggles.html; Update a Deployment, Kubernetes | https://kubernetes.io/docs/tasks/run-application/update-deployment-rolling/"
---
```scene alt="Gate stands in the middle and points with one hand at three green Hands with the sign version 1, and with the other at one small Hands under the sign version 2. A yellow bird sits on the sign of version 2. Gadbad looks out from behind."
const g=night({moon:240}); sign(92,g,'version 1',{h:118,fill:'g',size:16}); hands(92,g,{n:3,look:'r',mood:'happy'}); gate(236,g,{look:'r',mood:'calm',pose:'point',label:''}); text(172,96,'99%',{size:18,c:'g',b:1}); text(306,96,'1%',{size:18,c:'y',b:1}); sign(382,g,'version 2',{h:118,fill:'y',size:16}); hands(382,g,{n:1,look:'l',mood:'doubt'}); circle(420,68,10,{fill:'y'}); circle(429,58,6.5,{fill:'y'}); line(435,58,441,59,{c:'o'}); line(410,70,398,76,{c:'y'}); circle(431,57,1.4,{fill:'ink'}); gadbad(450,g,{look:'l',mood:'grin',k:.75});
```

::: why
A program that ran well yesterday will probably run well tomorrow, *if nobody touches it*. Changing it is the most common way to break it. You could change it rarely. But then each change is large, nobody knows which of the 200 things was the bad one, and going back takes away 199 good ones.

So the way out is the other direction: small and often. For that, a deploy must be boring. Damage is **how bad × how many customers × how long**. You cannot make the first one zero. The other two are yours to choose: let few people meet the new version, and be back in a minute.
:::

::: talk
bhola: Why don't you test it before, and then switch it on?
juhi: I did test it. With twelve orders and three kitchens.
gadbad grin: And tomorrow I come with 40,000 orders, and a kitchen whose name has an emoji in it.
juhi: That is why you will only get one percent, Gadbad.
:::

## A few at a time | rolling update | out of the line, new version, healthy, next

The standard way: take a server out of [the load balancer](@load-balancing), let it finish its work (**draining**), start the new version, wait until it says *ready*, put it back. Then the next.

```time unit=min max=16 alt="Four servers. One after the other each drains, starts the new version and comes back. Between minute 1 and minute 13 old and new versions work at the same time."
"Server 1" 0..1 "v1" g
1..2 "drain" n
2..4 "start" v
4..16 "v2" y
"Server 2" 0..4 "v1" g
4..5 "drain" n
5..7 "start" v
7..16 "v2" y
"Server 3" 0..7 "v1" g
7..8 "drain" n
8..10 "start" v
10..16 "v2" y
"Server 4" 0..10 "v1" g
10..11 "drain" n
11..13 "start" v
13..16 "v2" y
at 4 "both run"
at 13 "only v2"
```

It needs no extra machines, and every tool can do it. Kubernetes lets you say how many servers may be missing and how many extra ones may run, 25% each if you say nothing. Two things to notice:

- For nine minutes here, **both versions run**. The same customer may get v2 for the first click and v1 for the second. Each version must understand what the other has written: in the database, in the cache, in the queue.
- "Ready" must mean ready: connected, warm, able to answer. If a server says yes too early, you replace all your good ones by servers that cannot work yet, one after the other, politely.

::: predict 40 servers are 70% busy at lunch. You deploy, and up to 25% of them may be missing. How busy are the others? And what follows?
---
40 × 0.7 = 28 servers' worth of work, on 30 servers: **93%**. From [the curve of waiting](@queueing) you know what that means: the waiting time is several times as long. So either allow *extra* servers and none missing, or do not deploy at noon. Many teams have a rule against deploys at the peak. It is a good rule, but a team that can *only* deploy at night has a problem that the rule hides.
:::

## Two houses | blue-green | switch the door, and keep the old house warm

Build a complete second set of servers with the new version, called *green*. Look at it in peace. Then switch the door. If something is wrong, switch it back: seconds, not minutes.

```arch alt="In three steps: all customers go to blue. Green is built beside it with version 2 and tested by staff only. Then the gate switches all customers to green, and blue stays warm for an hour." gx=84 gy=36
step "Blue works. Nobody notices that a second house is being built."
c: client "Customers" @0,1
g: gate "Gate" @1,1
b*3: app "Blue, v1" @2,0.3
d: db "Ledger" "one, for both" @3,1
c -> g
g -> b {till=2}
b -> d
step "Green is ready, with version 2. Only our own people reach it, through a special address."
n*3: app "Green, v2" @2,1.7 {c=y}
t: person "Our staff" @1,2
t -> n
n -> d
step "The door is switched. Blue is kept warm for an hour, as the way back."
g -> n "all" {c=y}
```

The price: for an hour or a day, you pay for twice as many servers. And look at the right side of the drawing: there is **one** database. Switching the servers back does not switch the data back. Also, *all* customers meet the new version in the same second. It is quick to undo, but nobody is spared.

## One percent first | canary | a small share gets it, and you compare with the rest

A **canary** gets a small share of the real traffic. If the new version breaks a fifth of all requests and gets 5% of the traffic, only 1% of all requests fail, and you stop there. Then you raise the share in steps.

```state alt="A deploy as states: 1 percent, 10 percent, 50 percent and everybody. From each of the first three, bad numbers lead to rolled back." gx=74 gy=70
[*] @0,0
a: state "1%" @1,0
b: state "10%" @2,0
c: state "50%" @3,0
d: final "Everybody" @4,0
r: bad "Rolled back" @2,1.2
[*] -> a "deploy"
a -> b "good"
b -> c "good"
c -> d "good"
a -> r "bad" {from=b to=l}
b -> r "bad"
c -> r "bad" {from=b to=r}
```

What is "good"? Do **not** compare with an hour ago. An hour ago was before lunch. Compare the canary with a **control**: the old version, *at the same time*, with the same kind of customers. And do not judge too early, because rare errors need many requests before you can see them.

```py run hl="canary - control || 3 * spread"
from math import sqrt


def judge(bad_c: int, all_c: int, bad_o: int, all_o: int) -> str:
    canary, control = bad_c / all_c, bad_o / all_o
    both = (bad_c + bad_o) / (all_c + all_o)
    spread = sqrt(both * (1 - both) * (1 / all_c + 1 / all_o))
    if canary - control > 3 * spread:
        return "worse: roll back"
    return "no difference to be seen"


# errors go from 0.1% to 0.3%; 500 requests a second, 1% to the canary
for minutes in (1, 10, 60):
    n = 500 * 60 * minutes // 100
    bad_canary, bad_control = round(n * 0.003), round(n * 0.001)
    print(f"{minutes:>2} min, {n:>6,} each:", end=" ")
    print(bad_canary, "against", bad_control, end="  ")
    print(judge(bad_canary, n, bad_control, n))
```

After ten minutes you have seen a handful of errors, and it might still be chance. "It ran for five minutes and looked fine" says little on a small site. So wait long enough, or take a larger share, and look at **all four signals**: errors, time, traffic, and how full the machines are. A memory leak shows itself after hours.

::: deep The same customer, the same side
If each request is thrown by dice, a customer hops between the versions, and sees a button appear and disappear. Decide by a hash of the customer's number: `hash(customer) mod 100 < 1`. The same people stay on the new side, and when you raise the share to 10, the first ones stay in. You will meet the same trick in [experiments](@experiments).
:::

## The code is there, asleep | feature flags | deploy on Tuesday, release on Friday

Until now, *deploying* and *releasing* were one act. A **feature flag** separates them: the new code is on all servers, behind an `if`, and switched off. You switch it on for your staff, for one city, for everybody. No new version is needed for that, and switching off takes seconds.

::: trade Which way for which change?
- Rolling | no extra machines, all tools know it | going back takes as long as going forward, all customers meet it within minutes | the daily small change, with good tests
- Blue-green | back in seconds, test in the real place | twice the machines, everybody at once | large steps: a new runtime, a new framework
- Canary | few people are hurt, and you learn from real traffic | takes hours, needs good numbers for each version, too little traffic tells nothing | anything risky, once you have enough traffic
- Flag | on and off without a deploy, for each city or customer | an `if` in the code, twice the paths to test, and somebody must remove it | features, and a **kill switch** for expensive extras
:::

They go together: a rolling update that begins with a canary, with the feature itself behind a flag. A flag is a loan. Hodgson's advice for release flags is a week or two of life, so write the date of removal beside it. What happens to those that nobody removes is the next story.

::: gadbad The eighth server
1 August 2012, New York. Knight Capital, a trading firm, has put new code on its servers in the days before. There are eight servers. The person who did it copied the code to **seven** of them, and nobody checked. The new feature was switched on by a flag, and the name of that flag had been used before, years ago, for a function that nobody needed any more. Its code was still there. What happens at 9:30, when the market opens?
---
Seven servers understand the flag in the new way. The eighth has the old code, and the flag wakes the *old* function. It sends orders, and more orders, and never notices that they are filled. Within 45 minutes, more than 4 million orders went out for 212 real ones. In the end the loss was more than 460 million dollars.

```strip alt="Three panels: seven servers with v2 and one with v1. The flag is switched on, and the eighth server wakes an old function. In a hurry the team puts v1 back on the seven, and now all eight are wrong."
cap: Seven of eight. Nobody looked.
const g=night({y:200,moon:0}); for(let i=0;i<8;i++) box(20+(i%4)*66,64+Math.floor(i/4)*62,58,46,i===7?'v1':'v2',{fill:i===7?'r':'g',size:17});
---
cap: The flag goes on. The eighth understands it differently.
const g=night({y:200,moon:0}); box(24,86,96,56,'flag: ON',{fill:'y',size:16}); arrow([124,114],[166,114]); gadbad(222,g,{look:'l',mood:'grin',pose:'cheer',k:1.1,say:'I remember\nthat one!'});
---
cap: In a hurry: back to v1, everywhere. Now all eight.
const g=night({y:200,moon:0}); for(let i=0;i<8;i++) box(20+(i%4)*66,64+Math.floor(i/4)*62,58,46,'v1',{fill:'r',size:17});
```

Look at the last panel. The team went *back* to the old version on the seven good servers, while the flag was still on. That made it worse. The lessons are all in this lesson: let a machine copy to machines, and let it **check that all have the same version**. Never use the name of a flag twice. Remove dead code. Have one switch that stops everything. And know what your rollback does before you need it. (Before the opening, 97 mails had already warned of an error. They were not built as alarms, and nobody acted on them.)
:::

## The database goes first | order | every version must work with the shape before and after

Servers can go back in a minute. A dropped column cannot. So the two are never one step, and the order depends on the direction:

| Change | First | Then | Because |
| --- | --- | --- | --- |
| Something is **added** | the database | the code that uses it | old code does not see the new column |
| Something is **removed** | the code that used it | the database, some days later | the old version may have to come back |
| Something **changes** | make it an addition and a removal | | [expand and contract](@migrations) |

One rule contains all three: *at any time, the present shape of the data must fit the present version and the one before it*. Then a rollback is always possible. The same holds for messages in [a queue](@queues) and for entries in the cache. A version that goes back will read what its successor wrote.

::: bhola Everybody at twelve sharp
"The Diwali box! On television I say: *from twelve o'clock*. At twelve, all four million customers must see it. Not one percent. All!" How do you do that without holding your breath?
---
Deploy and release are two things. **Days before**: the code goes out, asleep, by a canary as always. **The day before**: flag on for the staff and one small town. They order real boxes. **The hour before**: pull the pages through the cache, start [additional servers by the clock](@autoscaling). **At twelve**: the flag goes on. Nothing is deployed at that moment, only a value changes.

And agree on two things with Bhola before: who may press the kill switch, and what he says on television if it is pressed. One question remains, and it is worth a test: does every server hear of the flag within seconds, and what does a server do when it cannot reach the flag service? It should keep the last value it knows.
:::

::: draw From a finished change to everybody
Draw the way of a small change from Juhi's laptop to all customers. Put in every place where it can be stopped, and write on each how long it takes to go back from there.
---
```flow alt="The way of a change: tests, then the database addition, then a 1 percent canary for an hour, then a rolling update, then the flag for one city and for all. Bad numbers lead back at each point." gy=26 gx=60
a: start "A small change" @0,0
b: step "Tests, build once" "the same file for all stages" @0,1
c: step "Database: add only" @0,2
d: ask "Canary 1%,\none hour: good?" @0,3
e: step "Rolling, to all" "feature still asleep" @0,4
f: ask "Flag on in one\ncity: good?" @0,5
h: ok "Flag on for all" "remove it in two weeks" @0,6
r1: err "Send 1% to v1 again" "seconds" @1.5,3
r2: err "Flag off" "seconds" @1.5,5
a -> b
b -> c
c -> d
d -> e "yes"
d -> r1 "no"
e -> f
f -> h "yes"
f -> r2 "no"
```
"Build once" matters: if each stage builds its own file, you have tested something else than what you ship. The database step has no way back, and needs none: an additional column does no harm.
:::

::: quiz The canary has twice as many errors as the servers had this morning. What do you do first?
- [ ] Roll back, the new version is bad
- [x] Look at the servers with the old version at this same moment
- [ ] Wait until it has 100% of the traffic, then the numbers are better
---
Perhaps the payment service is having a bad noon, and the old version suffers as well. Only a control at the same time tells the change from the hour. If you cannot tell, go back: that is cheap, and thinking is easier afterwards.
:::
