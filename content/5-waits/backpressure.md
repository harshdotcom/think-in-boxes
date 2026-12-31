---
title: "Backpressure: when more comes than can leave"
key: Backpressure
lead: "For a short bunch, a longer line helps. For a lasting overload it only hides the problem until everybody waits for nothing. Then a system must do one of three things: slow the sender down, refuse some of the work, or let people in slowly."
hook: "The kitchen can feed fifty at a time, so Gate lets in fifty. Those outside know that they wait. Those inside get a warm lunch, and nobody faints at the stove."
links: "queueing: why a line grows so quickly near the edge; timeouts-retries: angry callers make an overload worse; rate-limiting: a limit for each caller, here it is a limit for the whole house; caching: a cold cache is the most common reason to let people in slowly; circuit-breakers: the caller stops by itself; llm-serving: the same limits on a machine that is dear"
terms: "overload = more work arrives than can be finished, for longer than a bunch; bounded queue = a line with a fixed maximum length; backpressure = a full part makes the part before it go slower; load shedding = refusing some work so that the rest is done well; goodput = the answers that were right and came in time, counted per second; admission control = deciding at the door who may enter; queue age = how long the oldest message has waited; graceful degradation = giving a simpler answer under pressure"
docs: "Using load shedding to avoid overload, Amazon Builders' Library | https://builder.aws.com/content/3Eun1EEyX6p2e3VYNyRLSJzLuMV/using-load-shedding-to-avoid-overload; Avoiding insurmountable queue backlogs, Amazon Builders' Library | https://builder.aws.com/content/3EuRcgkTP1MI0c7zM8W6HL3WIqA/avoiding-insurmountable-queue-backlogs; Handling Overload, Google SRE book | https://sre.google/sre-book/handling-overload/; Netflix prioritized load shedding, InfoQ 2024 | https://www.infoq.com/news/2024/11/netflix-load-shedding/; How Waiting Room queues, Cloudflare 2023 | https://blog.cloudflare.com/how-waiting-room-queues"
---
```scene alt="At night, Gate stands before an open door with a sign that says 50 of 50 inside. Two people wait outside. Inside, to the right of the door, a small server works calmly."
const g=night({moon:0}); person(50,g,{i:1,look:'r',mood:'calm'}); person(116,g,{i:3,look:'r',mood:'doubt'}); gate(212,g,{look:'l',mood:'calm',say:'Two more in\na minute.'}); door(306,g,{open:1}); sign(392,g,'inside: 50 of 50',{fill:'y',h:112,size:15}); hands(430,g,{n:1,look:'l',mood:'happy',k:.9});
```

::: why
A machine finishes a fixed amount of work in a second, whatever is waiting in front of it. If more arrives, the difference has to go somewhere, and there are only three places: it waits, it is refused, or it never comes. Waiting is free at first, so systems do it by default. But people do not wait for ever. When the line is longer than their patience, the machine works at full speed on answers that nobody reads any more. It is then **busiest when it is useless**. To prevent this, somebody has to decide *before* the line is that long.
:::

::: talk
bhola proud: Never refuse a customer! Put them all in the line.
patience worried: I have 40,000 in here. The first one has gone home.
bhola: Then he will come back.
gadbad laugh: He is back. He stands at the end. Twice.
:::

## Every line needs an end | bounded queue | longest line = patience × speed

The server can answer 1,000 requests a second. A customer waits at most two seconds. So the last place in the line that still makes sense is number 2,000. Everybody behind it gets a "yes" today and an answer too late. Give the line a maximum, and say no at once to number 2,001.

What does this rule do? Here 1,200 requests a second arrive at that server, 20% too many, for a minute.

```py run hl="line.popleft() || line.pop() if newest else || len(line) < limit"
from collections import deque

PATIENCE = 200  # one step is 10 ms, so two seconds


def run(limit: int = 10**9, newest: bool = False) -> str:
    line: deque[int] = deque()
    good = [0] * 60
    for now in range(6_000):
        for _ in range(12):
            if len(line) < limit:
                line.append(now)
        for _ in range(10):
            if line:
                came = line.pop() if newest else line.popleft()
                good[now // 100] += now - came <= PATIENCE
    seconds = (1, 5, 11, 30, 59)
    return "".join(f"{good[second]:7}" for second in seconds)


print("good answers in second   1      5     11     30     59")
print("endless line        ", run())
print("at most 1,500       ", run(limit=1_500))
print("newest first        ", run(newest=True))
```

Look at the first row. For ten seconds all is well. Then the line is longer than two seconds, and from there on the server produces **nothing of value**, at 100% load. The useful answers have a name of their own: **goodput**. The second row refuses one in six and serves the others perfectly.

The third row is a surprise. If you serve the newest first, the goodput is full, without any limit. Those who are served are happy, those at the bottom are lost, and nobody tells them so. It is used for requests of people who have probably left, never where order matters.

::: predict Bhola says: "Then buy a server that is 20% faster, and leave the line endless." What happens on the day when 1,250 requests a second arrive?
---
The same again, only later. The line grows by 50 a second, so after 48 seconds 2,400 are waiting, two seconds of work, and then the goodput falls to nearly nothing. A larger machine moves the cliff. Only a limit takes the cliff away, and turns it into a slope.
:::

## Pass the pressure back | backpressure | full here means slower there

If the receiver is full, the best thing is that the **sender** goes slower. This is **backpressure**: the pressure runs against the flow, from the last box to the first.

```seq alt="The importer sends blocks of rows to the resizer. The resizer gives a credit of two blocks. After two blocks the importer must wait until the resizer has finished one and gives a new credit."
actors: a "Reader of the file" worker, q "Line, 2 places" queue, b "Picture resizer" worker
a -> q: picture 1
a -> q: picture 2
note a: full: I stop reading
b -> q: give me one
q --> b: picture 1
q --> a: one place free
a -> q: picture 3
note a: full again
b -> b: 400 ms for each picture
```

You have used it already. TCP tells the other side how many bytes it may still send. A worker that **pulls** from a queue never gets more than it asks for. A program that writes to a full line and has to wait is slowed down by the wait itself.

But follow the chain to its beginning. If the beginning is a file or a nightly job, all is well: it waits. If the beginning is **a million people**, they do not slow down. They press again. At the edge to the world, backpressure ends, and there you must refuse. So the rule is: *press back inside, refuse at the door*.

```arch gx=48 gy=70 alt="Customers reach the gate, which can refuse. Behind it the order service, a bounded queue, workers and the database. Pressure arrows run from the database back to the gate."
c: client "Customers" "cannot be slowed" @0,0
g: gate "Gate" "refuses here" @1,0 {hot}
a: app "Order service" "at most 200 inside" @2,0
q: queue "Line" "at most 1,500" @3,0
w: worker "Workers" "take when ready" @4,0
c -> g
g -> a
a -> q
q -> w
w ~> q "full" {from=b to=b c=v}
q ~> a "full" {from=b to=b c=v}
a ~> g "full" {from=b to=b c=v}
g ~> c "503, later" {from=b to=b c=r}
```

## If you must refuse, choose | load shedding | the least important first, and say no cheaply

**Load shedding** means to refuse a part so that the rest is done well. Which part? Not a random one. Google's services mark each request with one of four levels of importance, and drop from the bottom. For Dabba:

```layers alt="Four levels of importance from top to bottom: pay and place an order; show the menu and track the rider; suggestions and reviews; reports and tests, which are dropped first."
"Pay, place an order" "refuse only when all else is gone" g
"Menu, where is my rider" "refuse late" b
"Suggestions, reviews" "refuse early: the page works without them" y
"Reports, preloading, tests" "refuse first: they can come back at night" r
```

Netflix does it inside one service. The app asks for some films because a person pressed play, and for others only in advance. In 2024 it reported what happened in an outage: the second kind fell to as low as 20% success, and the first stayed above 99.4%.

A refusal must be **cheap**, since you will say it often, and it is never free. If a "no" costs a twentieth of a "yes", a server at three times its load still gives 89% of its good answers. If a "no" costs half as much as a "yes", because it comes only after the login and two queries, nothing is left at twice the load.

```chart x="load, as a multiple of what the server can do" y="good answers, %" xmax=3 max=110 alt="Up to a load of 1 the good answers rise to one hundred percent. With a cheap refusal they fall slowly to 89 percent at three times the load. With a dear refusal they fall to zero at twice the load." h=270
fn g 0..3: min(100*x, max(0, 100*(1-0.05*x)/0.95)) "a no costs 1/20 of a yes"
fn r 0..3: min(100*x, max(0, 100*(1-0.5*x)/0.5)) "a no costs 1/2"
```

::: trap Refusing the health check
The load balancer asks "are you well?", and the overloaded server refuses that question like any other. The balancer concludes that it is dead and sends its load to its neighbours, who are now overloaded too. One by one, all go dark, though none was broken. Amazon calls the balancer's ping the most important request a server gets. Answer it first, always.
:::

::: note Less instead of nothing
Between "yes" and "no" there is "yes, but simpler": the menu without pictures, delivery "in 60 to 90 minutes", yesterday's suggestions. This is **graceful degradation**. It needs a switch that was built and tried on a quiet day.
:::

## Look at the age | queue age | how long has the oldest one waited?

"40,000 messages in the queue" says nothing. For the statistics it is two seconds of work, for the bank's reports a whole day. Watch the **age** of the oldest message, because this is what somebody feels, and because it can be compared with a promise: "kitchen: under 5 seconds".

::: gadbad Twenty minutes of silence
At the peak, 1,000 orders a second go through a queue to the kitchens. I stop the workers for 20 minutes. Then they run again, all of them, and can do 1,500 a second. When is the system well again, and what does a customer feel who orders *after* the repair?
---
1,000 × 1,200 s = 1.2 million orders are waiting. The workers gain 500 a second, so it takes 2,400 s = **40 minutes** to empty the line. And whoever orders after the repair stands behind 1.2 million others: 1,200,000 / 1,500 = 800 s, over 13 minutes for an order that is brand new. The system is repaired, and the customers still suffer.

The cure is to put the old ones **aside**. Move everything older than, say, 2 minutes into a second queue. New orders are cooked at once with 1,000 of the 1,500 places, and the other 500 work on the old ones, most of which must be asked first: "do you still want it?" Amazon's teams do the same and call it *sidelining*.
:::

## Open the door by steps | admission control | as many as the inside can bear, then more

Sometimes the danger is not the size of the crowd but the **moment**. After a restart the cache is empty, and each request goes to Ledger. Say 50,000 menus a second are asked, Ledger can bear 5,000, and the cache normally catches 95%. Then Ledger sees 2,500, which is fine. With an empty cache it would see 50,000 and fall over, so the cache never gets filled. The system cannot start.

So let in only what Ledger can bear. With a hit ratio *h* that is 5,000 ÷ (1 − h).

```chart x="hit ratio of the cache, %" y="requests let in, per second" max=60000 xmax=100 alt="With an empty cache, 5,000 requests a second may enter. The number rises slowly to 10,000 at a hit ratio of 50 percent and steeply to 50,000 at 90 percent." h=270
fn y 0..91: 5000/(1-x/100) "what the store can bear"
at y 50000 "everybody" g
at x 90 "90%"
```

Start with one request in ten and watch the hit ratio. The popular menus are in the cache within seconds, so the door can open wider and wider. For the others, use a page of your own that costs nothing, from the [CDN](@cdn).

For a sale that begins at ten o'clock, the same door gets a **waiting room**. Everybody gets a ticket, and at a steady pace the next numbers are let in. Cloudflare's product of this name has two settings, which tell you what matters: how many may be inside at once, and how many may enter per minute.

::: bhola Never say no
"I do not want an error page. Not one. A customer who sees 'try later' orders at my cousin's." What do you offer him?
---
Agree with the goal, and show that the no exists already: today it is a page that loads for 30 seconds. Then offer a ladder. First a simpler page. Then an honest "yes, in 90 minutes": the order is accepted into a queue whose length you know, which is a fine answer for a kitchen. Then a waiting room with a number, which people accept surprisingly well when they see it move. Only then a no, quickly, for the requests that nobody misses. He chooses the order of the steps. That there is a last step, he does not choose.
:::

::: trade More comes than can leave. What now?
- A longer line | short bunches disappear | a lasting overload becomes a long wait for all | the bunch is shorter than people's patience
- Press back on the sender | nothing is lost | only works if the sender can wait | inside your system: files, jobs, workers
- Refuse a part | the rest is served well | somebody hears no, and you must choose who | at the edge, when people are waiting
- Add machines | everybody is served | takes minutes, and the next limit is the database | growth that lasts, see [autoscaling](@autoscaling)
:::

::: draw Festival at noon
On Diwali five times the usual crowd comes to Dabba. Draw customers, CDN, Gate, order service, the queue to the kitchens, workers and Ledger. Give each part a number that limits it, and write what happens when it is reached.
---
```arch gx=50 alt="Customers go through a CDN with a waiting page, then a gate with a rate and a waiting room, then an order service with a limit of requests inside, then a queue with a maximum age, workers and the database with a small connection pool."
c: client "Customers" @0,0
e: cdn "CDN" "menus, waiting page" @1,0
g: gate "Gate" "1,200 orders/s" @2,0
o*3: app "Order service" "200 inside each" @3,0
d: db "Ledger" "20 connections" @4,0
q: queue "Kitchens" "older than 2 min:\naside" @3,1.1
w*2: worker "Workers" @4,1.1
s: queue "Old orders" "ask first" @2,1.1
c -> e
e -> g
g -> o
o -> d "full: 503"
o ~> q
q ~> w
q ~> s
g ~> e "full: ticket" {from=b to=b c=v}
```
Every box has a number. A box without one has a limit all the same. You will learn it on the festival, together with everybody else.
:::

::: quiz Requests arrive 20% faster than a server can answer, for an hour. The line has no maximum. What do customers see after some minutes?
- [ ] Everybody waits about 20% longer
- [ ] One in six gets an error, the others are fine
- [x] Nearly nobody gets an answer in time, although the server works at full speed
---
The line grows without end, and each request waits behind all earlier ones. Soon every answer is too late. With a limit, one in six would be refused at once, and the others would be fine.
:::
