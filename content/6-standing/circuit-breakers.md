---
title: "Circuit breakers: one sick box, not ten"
key: Circuit breaker
lead: "When a neighbour is ill, the healthy boxes that wait for it fall ill too. Three devices stop the spread: a switch that ends the asking, walls that limit how many may wait, and something honest to show in the meantime."
hook: "The box on the right is dizzy, and nobody can help it by asking again. So the switch is open. The box on the left has both hands free, and lunch goes on without the stars."
links: "timeouts-retries: the limits for one call, which come first; queueing: why waiting fills a server; cache-trouble: a cache that dies is the classic start of a cascade; backpressure: how the overloaded side defends itself; state: how such a machine is built from classes"
terms: "cascading failure = one part fails, its work or its slowness moves on to others, and they fail too; circuit breaker = a switch in front of a neighbour that stops the calls when too many fail; half-open = the state in which a few trial calls find out whether the neighbour is well again; bulkhead = a wall inside a system, so that one leak cannot fill the whole ship; fallback = what you do or show when the real answer is not to be had; metastable failure = a failure that stays after its cause has gone, because it feeds itself; load shedding = refusing some requests on purpose, so that the others succeed"
docs: "CircuitBreaker, Martin Fowler, 2014 | https://www.martinfowler.com/bliki/CircuitBreaker.html; Addressing Cascading Failures, Google SRE book | https://sre.google/sre-book/addressing-cascading-failures/; Avoiding fallback in distributed systems, Amazon Builders' Library | https://builder.aws.com/content/3EuS9Sakq7L3VLQIF3qzfMfke1Y/avoiding-fallback-in-distributed-systems; Metastable Failures in the Wild, USENIX, 2022 | https://www.usenix.org/publications/loginonline/metastable-failures-wild"
---
```scene alt="At night, a green server on the left smiles. A cable runs to a wall switch in the middle whose lever is up, so the line is interrupted. On the right a second server sits dizzy."
const g=night({moon:420}); hands(86,g,{n:1,k:1.25,look:'r',mood:'happy'}); box(196,g-112,88,84,'',{fill:'steel',r:8}); circle(214,g-52,6,{fill:'dark'}); circle(266,g-52,6,{fill:'dark'}); path(`M214 ${g-52}L252 ${g-94}`,{c:'r',w:8}); circle(252,g-94,6,{fill:'r'}); cable([122,g-34],[208,g-50],{sag:16}); cable([272,g-50],[362,g-34],{sag:16}); text(240,g-122,'open',{size:17,b:1}); hands(398,g,{n:5,k:1.25,look:'l',mood:'dizzy'}); text(398,g-100,'ratings',{size:14,c:'soft'});
```

::: why
A server that calls a neighbour keeps something for each call until the answer comes: a thread, some memory, a connection. It has a fixed number of these. A neighbour that **fails quickly** gives them back at once and does little harm. A neighbour that is **slow** keeps them all, and then the server cannot do anything else either, not even work that never needed the neighbour. To its own callers it now looks slow. So illness travels **against the arrows**, from the one who is called to the one who calls, up to the customer.

No box can cure its neighbour. But each box can decide how much of itself it is willing to lose.
:::

::: talk
bhola angry: Nobody can order! Is the order book broken?
hands dizzy: No. I asked for the star ratings. I am still waiting.
bhola shock: For the STARS?
juhi think: All sixty-four of its hands are waiting for the stars.
:::

## How illness travels | cascade | slow is worse than dead: it keeps all your hands

Dabba's page server has 64 threads and gets 100 requests a second. One request in five also asks the ratings service for its stars. The ratings service stops answering, without closing the connection. The timeout is 30 seconds, because nobody ever changed it.

::: predict How long does it take until this server cannot serve anyone, not even the four in five who want no stars?
---
20 requests a second get stuck and nobody lets go, so the 64 threads are gone after 64 ÷ 20 = **3.2 seconds**. By [Little's law](@queueing) this kind of request would need 20 × 30 = 600 threads. The other 80 requests a second now stand in line for a thread, and to everybody outside the page server is dead. One small, optional box has taken down the page, and the page will take down whoever waits for *it*.
:::

```arch alt="Four boxes in a row from customer to ratings. The ratings service is ill. In step two the page service is full, in step three the gate too." gx=60
step "The ratings service hangs. That is one ill box, and an unimportant one."
u: client "Customers" @0,0
g: gate "Gate" @1,0 {till=2}
p*3: app "Page service" "64 threads each" @2,0 {till=1}
o: db "Ledger" "menus, orders" @3,-0.6
r: app "Ratings" "hangs" @3,0.6 {hot}
u -> g {till=2}
g -> p {till=1}
p -> o {till=1}
p -> r {c=r till=1}
step "Three seconds later all threads of the page service are waiting for stars. Ledger is healthy, and nobody asks it."
p2*3: app "Page service" "0 threads free" @2,0 {hot}
g -> p2 {till=2}
p2 -> r {c=r}
step "Now the requests pile up at Gate, and customers press again. Healthy boxes are dying from the back to the front."
g2: gate "Gate" "full of waiting" @1,0 {hot}
u -> g2 {c=r}
g2 -> p2 {c=r}
```

There is a second way to spread, through **load**. Five servers share the work, each at 85%. One dies. The other four now get 85 × 5 ÷ 4 = 106% each, so the next one falls, and then the last three have 142%. Google's SRE book calls both a **cascading failure**: a failure that grows because each loss makes the next one more likely.

The first defence you know already: [short timeouts and few retries](@timeouts-retries). With 0.3 seconds, 20 × 0.3 = 6 threads are lost and the page lives. But each of those customers still waits 0.3 seconds for nothing, and the ill service still gets every single call. We can do better.

## A switch in the line | breaker | closed: ask; open: do not ask; half-open: try one

The name comes from the fuse box at home, and so do the odd words. **Closed** means that the current flows. **Open** means that it does not.

```state alt="Three states. Closed goes to open when too many calls fail. Open goes to half-open when the pause is over. Half-open goes to closed when a trial call works, and back to open when it fails."
[*] @0,0
c: state "Closed" "calls go through" @1,0
o: bad "Open" "no at once" @3,0
h: state "Half-open" "one trial call" @2,1.3 {c=y}
[*] -> c
c -> o "too many fail"
o -> h "pause is over" {from=b to=r}
h -> c "trial works" {from=l to=b}
h -> o "trial fails" {from=t to=l}
```

Drive it yourself, and say aloud what the customer sees in each state. In *open* the answer comes at once: "no stars today". That is good for three people. The customer does not wait. The caller keeps its threads. And the ill service gets some peace, which it may need to stand up again.

```py run type as=breaker hl="now < self.until || self.bad >= self.limit"
from collections.abc import Callable


class Open(Exception):
    """We did not even ask."""


class Breaker:
    def __init__(self, limit: int, pause: float) -> None:
        self.limit, self.pause = limit, pause
        self.bad, self.until = 0, 0.0

    def call[T](self, ask: Callable[[], T], now: float) -> T:
        if now < self.until:
            raise Open
        try:
            answer = ask()
        except Exception:
            self.bad += 1
            if self.bad >= self.limit:
                self.until = now + self.pause
            raise
        self.bad = 0
        return answer
```

Where is *half-open*? It hides between two lines. When the pause is over, `until` has passed but `bad` is still at the limit. So the next call goes through as a trial, and one more failure opens the switch again.

```py run after=breaker
def ratings(now: float) -> str:
    if 10 <= now < 40:
        raise TimeoutError
    return "4.6 stars"


line, breaker = "", Breaker(limit=3, pause=10)
for second in range(60):
    try:
        breaker.call(lambda: ratings(second), now=second)
        line += "."
    except Open:
        line += "o"
    except TimeoutError:
        line += "X"
print(line)
print("waited in vain:", line.count("X"))
print("got a quick no:", line.count("o"))
```

Read the line from left to right: calls work, three fail, then quick noes with a single trial every ten seconds. And look at its end: the service was well at second 40, and the breaker noticed only at 42, with its next trial. A long pause protects better and notices later.

::: trap Three failures in a row
This small class counts failures in a row, and it is good for learning. In a real service with 1,000 calls a second and a normal error rate of 1%, there will be three in a row by pure chance, about once every 17 minutes (0.01³ × 1,000 a second). Real breakers look at a **share** over a window, for example "more than half of the last 100 calls, and at least 20 calls". And they let only *one* thread make the trial call, or a thousand threads will all try at the same moment.

Count only what tells you about the neighbour's health. A "404 not found" or a "400 bad request" is a correct answer from a healthy service.
:::

## Walls inside the ship | bulkhead | each neighbour may take a few hands, never all

A ship has walls below deck, so that one hole fills one chamber and not the ship. These walls are called **bulkheads**. In a server, they are limits: *for this neighbour, at most ten calls at the same time*. The eleventh does not wait. It gets a no at once.

```cells alt="Above: sixty-four threads in one shared pool, all taken by ratings. Below: ten places for ratings, all taken, twenty for payment and thirty-four others still free."
one pool | ratings {r} {w=8} | _ | _
with walls | ratings 10 {r} {w=2} | payment 20 {g} {w=3} | menus, orders 34 {g} {w=5}
> the same 64 threads, and the same ill neighbour
```

A wall works even in the seconds before a breaker has noticed anything, and it needs no guess about what "ill" means. In code it is a counter, or a semaphore:

```py run
from threading import Semaphore

places = Semaphore(10)


def stars() -> str:
    if not places.acquire(blocking=False):
        return "no stars today"
    try:
        return "4.6 stars"  # here is the call that may hang
    finally:
        places.release()


print(stars())
for _ in range(10):
    places.acquire()  # ten calls hang
print(stars())
```

How many places? As many as the neighbour needs when it is *well*, with some room. 20 calls a second × 0.05 s = 1 on average, so ten is generous. The idea also works in the large: a database pool of its own for the reports, a group of servers of its own for the big office customers, or whole copies of the system, each for a part of the customers. Those are called [cells](@regions).

::: trade Which protection?
- Timeout | limits the harm of each call | each one still waits its full time, and the ill one is still asked | always, it is the ground floor
- Bulkhead | works from the first second, needs no judgement | you must choose a number, and unused places stand idle | every neighbour that can hang
- Circuit breaker | no waiting at all, and peace for the ill one | a setting for "ill", a new state to watch, and it can open when only *some* of the calls are bad | many calls to one neighbour, and there is something to show without it
- Refuse work at your own door | protects you from everybody | some customers get a no | you are the one who is overloaded
:::

## Something honest to show | fallback | better a page without stars than no page

The breaker says no in a millisecond. What does the customer see?

| Missing | Show | Do not |
| --- | --- | --- |
| Ratings | the page without stars | a page with "0 stars" |
| Menu, when Ledger is ill | the last copy, with its age | an old price that is then charged |
| Delivery time | "about 40 minutes" from a table | an exact minute that nobody calculated |
| Payment | "we will charge later", as in [availability](@availability) | "paid" |

Two rules come out of this table. Say what you do not know. And **never invent** a number that somebody will rely on.

::: trap The fallback that nobody ever ran
Amazon tells a story from about 2001. Its shop pages asked a cache for shipping times, and if the cache failed, they asked the database directly. A sensible fallback, for months. Then all caches failed together. All web servers fell back at once, the database locked up, and not only the shop stood still: the warehouses, which needed the same database, stopped too. The fallback had turned a small failure into a large one.

A fallback runs rarely, so it is tested rarely, and it runs at the worst moment. So make it do *less* work than the normal way, never more. And use it regularly: serve one page in a thousand without stars, every day, on purpose.
:::

::: sim bench Watch it spread
Turn on Sticky and Patience, set 100 orders a second and 8 servers. All is well. Now press "Send in Gadbad" until it kills **Sticky**. Orders never ask Sticky for anything. Watch what happens to the orders, and look which box is full.
:::

You saw a cascade in four steps: Sticky dies, all menu questions fall on Ledger, Hands wait for Ledger, and the orders find no free hands. (More servers do not cure it. Try it: they only bring more people to Ledger's door.)

## When the cause is gone and the failure stays | metastable | it feeds itself: take away load, then let in slowly

The worst kind of outage is the one where you repair the cause, and nothing gets better. In 2021 researchers gave it a name, a **metastable failure**, and a year later they collected real cases. It needs three things: a system near its limit, a *trigger* that pushes it over, and a *loop* that keeps it there.

```chart x="requests that arrive, share of capacity in %" y="good answers, %" xmax=150 max=110 alt="Healthy line: good answers grow with the load up to one hundred percent. Stuck line: between sixty and one hundred and fifty percent load there is a second, low line of good answers near ten percent. A mark at 80 percent shows that both are possible at the same load." h=280
line g: 0,0 100,100 "healthy"
line r: 40,40 48,14 60,10 150,6 "stuck"
at x 80 "same load, two worlds"
```

The drawing shows an idea, not a measurement. At 80% load, the system can live on the green line for months. One push, and it is on the red one, *at the same load*. To get back, you must go far to the left.

What feeds the loop? [Retries](@timeouts-retries): slow answers make more questions. A cold cache: an overloaded database cannot answer in time to fill it. A server that is restarted by its health check because it is busy, and gives its load to the others. In 21 such incidents from public reports, retries were part of more than half, and engineers caused about 45% of the triggers with a change of their own. Those whose length is known lasted between 1.5 and 73 hours.

Amazon [described such a case](https://aws.amazon.com/message/101925/) from October 2025. A race between two programs had deleted the address of a database, and this was repaired in under three hours. But then a helper system had to renew its contracts with all its machines at once. The work took so long that contracts ran out before it was finished, and it began again. What helped was to **throttle the incoming work and restart**, and starting new machines was fully back only about 14 hours after the beginning.

So the way out is always the same: *break the loop*. Refuse most requests, even for people you would like to serve. Google's book suggests letting in as little as 1% at first. Let the lines empty and the caches fill, then open the door slowly.

::: gadbad The helpful health check
Each server answers a health check every five seconds, within one second. Three failures, and it is restarted with an empty cache. I send twice the usual load for one minute. What does the system look like an hour later?
---
Busy servers answer the check too late, so they are restarted **because they are busy**. Their work goes to the others, which are now busier and fail their checks as well. Each restarted server comes back with a cold cache, so it is slower than before. The rush was over after a minute, and the restarts go on: restart, more load, restart.

Three cures. A server that is busy but alive must not be restarted, only sent less work. Never take out more than a small share at once: when most look ill, the check is probably wrong ([load balancing](@load-balancing)). And a cold server gets a trickle first.
:::

::: draw Put in the devices
Draw Dabba's order page: page service, Ledger for menus and orders, a ratings service, a payment company and a delivery-time service. Mark for each arrow: must it work, or can we live without it? Then write a timeout, a number of places and a fallback on each arrow that we can live without.
---
```arch alt="The page service in the middle. Ledger is needed, no fallback. Ratings: 100 milliseconds, 10 places, no stars. Delivery time: 200 milliseconds, 10 places, a fixed table. Payment: 3 seconds, 20 places, charge later." gx=130
p*3: app "Page service" "64 threads" @1,1
d: db "Ledger" "needed" @1,2.5
r: app "Ratings" "without: no stars" @2.4,0
t: app "Delivery time" "without: a fixed table" @2.4,1
b: ext "Payment company" "without: charge later" @2.4,2
u: client "Customer" @0,1
u -> p
p -> d "1 s, no fallback" {straight}
p ~> r "100 ms, 10 places" {from=t to=l}
p ~> t "200 ms,\n10 places"
p ~> b "3 s, 20 places" {from=r to=l lx=20}
```
The solid arrow is the one that must be protected by other means: [a second Ledger](@replication), a cache, a limit at the door. The three dashed ones get a breaker. If all three neighbours are ill at once, 10 + 10 + 20 = 40 threads are stuck, and 24 still sell lunch.
:::

::: quiz A breaker is open. The neighbour has recovered. What happens?
- [ ] The neighbour tells the breaker, which closes
- [ ] The breaker stays open until somebody closes it by hand
- [x] After the pause a trial call goes through, and if it works the breaker closes
---
The breaker learns only from calls. That is the purpose of half-open: to risk one call and not a thousand. (The first version that Fowler shows had to be reset from outside. The trial call was added to do without that.)
:::
