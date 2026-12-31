---
title: "Timeouts and retries: how long to wait, how often to ask again"
key: Retries
lead: "A timeout limits how long silence can hurt you. A retry repairs small faults that pass by themselves. Used without limits, the two together can turn a short hiccup into an outage that never ends."
hook: "The kitchen stumbled for two seconds. Now everyone who was waiting shouts again, at the same moment. It is the shouting that keeps it on the floor."
links: "partial-failure: why silence is all you get; idempotency: the condition for asking twice; queueing: why a busy server falls behind so suddenly; backpressure: the same problem seen from the server; llm-serving: calls that take seconds make every number here larger"
terms: "timeout = the longest time a caller waits for an answer; deadline = the moment at which the answer becomes useless, the same for everybody who helps with it; backoff = waiting longer before each new try; jitter = a random part in the waiting time, so that callers do not move in step; retry budget = a limit on retries as a share of all calls; retry storm = retries that cause the overload that causes the retries"
docs: "Timeouts, retries, and backoff with jitter, Amazon Builders' Library | https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter; Addressing Cascading Failures, Google SRE book | https://sre.google/sre-book/addressing-cascading-failures/; Handling Overload, Google SRE book | https://sre.google/sre-book/handling-overload/; Deadlines, gRPC documentation | https://grpc.io/docs/guides/deadlines/"
---
```scene alt="Three customers stand on the left and all shout again at the same moment. On the right the kitchen server sits dizzy under a pile of paper orders. Gadbad grins behind it."
const g=night({moon:0}); person(48,g,{i:0,look:'r',pose:'up',mood:'angry',say:'Again!'}); person(130,g,{i:3,look:'r',pose:'up',mood:'angry',say:'Again!',sy:-4}); person(212,g,{i:1,look:'r',pose:'up',mood:'angry',say:'Again!'}); hands(350,g,{n:1,look:'l',mood:'dizzy'}); for(const [x,y,r] of [[322,132,-8],[338,118,5],[326,103,-4]]) paper(x,y,50,20,1,{rot:r}); gadbad(436,g,{look:'l',mood:'grin',k:.9});
```

::: why
A caller that waits holds something: a thread, memory, a connection, a customer's patience. How much it holds is the number of calls per second times the time each one waits. So waiting without a limit lets one slow machine fill up all its callers, and then *their* callers. That is why every call across a network needs an end.

Asking again rests on another fact: many faults are short and local. One packet was lost, one server was restarting. A second try finds a healthy path. But a second try is also **more work for the other side**, exactly at the moment when it may have too much already.
:::

## How long to wait | timeout | from measured slow answers, never from hope

Do not choose a round number. Ask how the service answers **when it is well**, and look at its slow end. Then decide how many healthy calls you are ready to give up on.

```py run
import random
from statistics import quantiles

random.seed(4)
healthy = [random.lognormvariate(3.4, 0.55) for _ in range(200_000)]
cuts = quantiles(healthy, n=1000)
for name, at in (("p50", 499), ("p99", 989), ("p99.9", 998)):
    print(f"{name:6} {cuts[at]:4.0f} ms")
for timeout in (100, 200, 500):
    lost = sum(ms > timeout for ms in healthy) / len(healthy)
    print(f"timeout {timeout} ms gives up on {lost:.3%} of healthy calls")
```

The times are invented, the method is not. Amazon describes the same one: accept a rate of false timeouts, for example 0.1%, and read the matching percentile, here p99.9. Then add a little room, because a cable may be replaced by a longer one. If p99.9 is very close to p50, add more: a tiny slowdown would otherwise make all calls fail together.

Now the price of a timeout that is too long. Suppose 100 calls a second go to a service that has stopped answering. With a limit of 30 seconds, 100 × 30 = **3,000 callers** are stuck at once. With 0.5 seconds it is 50.

::: trap The timeout that nobody set
Many libraries wait very long or for ever unless you tell them otherwise. gRPC, for example, sets no deadline by default. And read what the number covers: some clients count only the time after the connection is open, and leave out the search for the address and the handshake of the encryption. Amazon tells of a timeout of 20 ms that worked until each new release, when all connections had to be opened again and the handshake alone took longer.
:::

## One deadline for everybody | deadline | pass on the time that is left

A customer gives up after one second. Behind the page, three services call each other, and each has its own limit of one second. What does the last one do when it starts late?

```time alt="Customer waits until 1000 milliseconds. Order service starts at 0, kitchen service at 400 and works until 1400, payment service at 800 and works until 1700. Everything after 1000 is marked as wasted." unit=ms max=1800
"Customer" 0..1000 "waits" n
1000..1800 "gone" r
"Order service" 0..1000 "own limit 1 s" g
"Kitchen service" 400..1000 "own limit 1 s" g
1000..1400 "for nobody" r
"Payment service" 800..1000 "" g
1000..1700 "for nobody" r
at 1000 "the answer is worthless from here"
```

The red bars are real work: threads, database time, money. The cure is to send a **deadline** along, a single moment that is the same for the whole tree of calls. Each service checks it before it starts something, and passes it on. In practice the message carries *the time that is left*, not a clock time, because clocks on two machines differ. gRPC does this conversion itself.

A server that takes a request out of its waiting line should look first: has the deadline passed? If so, throw it away. You will see in a moment how much that one line of code is worth.

## Wait longer, and not in step | backoff and jitter | double the pause, then pick a random part of it

If a call fails, wait before the next one, and wait longer each time: 100 ms, 200 ms, 400 ms, up to a cap. This is **exponential backoff**. It has a flaw. If a thousand callers failed at the same moment, they all return at the same moment, too. So pick a random time between zero and the pause. That is **full jitter**.

```py run
import random
from collections import Counter

random.seed(1)
CLIENTS, BASE, CAP = 1_000, 100, 2_000


def pause(attempt: int, jitter: bool) -> float:
    longest = min(CAP, BASE * 2**attempt)
    return random.uniform(0, longest) if jitter else longest


for jitter in (False, True):
    calls: Counter[tuple[int, int]] = Counter()
    for _ in range(CLIENTS):
        clock = 0.0
        for attempt in range(4):
            clock += pause(attempt, jitter)
            calls[attempt, int(clock // 50)] += 1
    peaks = [max(n for (a, _), n in calls.items() if a == k) for k in range(4)]
    print(f"jitter={jitter!s:5} busiest 50 ms of retry 1, 2, 3, 4: {peaks}")
```

The number of calls is the same. Only their shape in time is different, and the shape decides whether the server can stand up again.

::: sim retries Make them shout together, then apart
200 phones fail together. Let them ask again at once and see how tall the wave is. Then let the pauses double, and look for the later waves. Then use the dice. Last, change the number of tries, and find out who gives up.
:::

## Retries multiply | retry storm | three tries on each of three floors make 27

Each service is careful and tries three times. The page calls the order service, which calls the kitchen service, which calls Ledger. Ledger is ill.

```tree alt="A tree. One tap leads to three calls to the order service, each leads to three calls to the kitchen service, and each of those to three calls to the database, twenty-seven in all."
one tap {n}
  order, try 1 {g}
    kitchen {g} : 3 queries
    kitchen {g} : 3 queries
    kitchen {g} : 3 queries
  order, try 2 {g}
    kitchen {g} : 3 queries
    kitchen {g} : 3 queries
    kitchen {g} : 3 queries
  order, try 3 {g}
    kitchen {g} : 3 queries
    kitchen {g} : 3 queries
    kitchen {g} : 3 queries
```

One tap, **27 queries** on a database that was already in trouble. With five floors it would be 3⁵ = 243, the example that Amazon uses. The rule that follows: **retry on one floor only**, the one that knows the most about the request. The others report the failure upwards at once.

::: predict A server can answer 1,000 calls a second and gets 700. From second 5 to second 7 it stands still, then it works at full speed again. Callers wait one second and try up to three times. How many good answers a second does it give at second 50?
---
**None.** Look at the second line of the output below. While it stood still, a line of waiting calls built up. When it starts again, the call at the front is already older than a second, so its caller has gone. The server answers it anyway, for nobody. Meanwhile each caller sends a second and a third try, so 2,100 calls arrive each second instead of 700, and the line never gets shorter.
:::

```py run
from collections import deque
from dataclasses import dataclass


@dataclass
class Call:
    sent: int
    attempt: int
    answered: bool = False


def run(tries: int = 1, budget: float = 9, drop_old: bool = False) -> str:
    line: deque[Call] = deque()  # waiting at the server
    timers: deque[Call] = deque()  # what the callers wait for
    good, tokens = [0] * 60, 0.0
    for t in range(6_000):  # one step is 10 ms
        new = [Call(t, 1) for _ in range(7)]
        tokens = min(100, tokens + 7 * budget)
        while timers and timers[0].sent + 100 <= t:
            call = timers.popleft()
            if not call.answered and call.attempt < tries and tokens >= 1:
                tokens -= 1
                new.append(Call(t, call.attempt + 1))
        line.extend(new)
        timers.extend(new)
        power = 0 if 500 <= t < 700 else 10
        while line and power:
            call = line.popleft()
            in_time = t < call.sent + 100
            if in_time or not drop_old:
                power -= 1
            call.answered = in_time
            good[t // 100] += in_time
    return "".join(f"{good[second]:6}" for second in (4, 6, 8, 10, 20, 50))


print("good answers in second     4     6     8    10    20    50")
print("one try only          ", run())
print("three tries           ", run(tries=3))
print("three, budget 10%     ", run(tries=3, budget=0.1))
print("three, drop old calls ", run(tries=3, drop_old=True))
```

The first fault was over after two seconds. The second fault, the storm, feeds itself: this is called a **metastable failure**, and restarting the server does not cure it while the callers keep shouting. Three things do, and the model shows two of them: fewer retries, and a server that throws away calls that nobody waits for. The third is to let people in slowly.

## A limit on asking again | retry budget | at most one retry for every ten calls

"Three tries" is a limit for one call. What protects the server is a limit for **all calls together**. Count your calls, and allow retries only up to a share of them, say 10%. On a good day a few calls fail and all of them get their second try. On a bad day everything fails, and the budget is used up at once.

```chart x="share of calls that fail, %" y="calls sent, as a multiple" max=3.2 alt="Without a budget the load rises from one to three times as the share of failing calls goes to one hundred percent. With a budget of ten percent it stays at 1.1." h=270
fn r 0..100: 1+x/100+(x/100)*(x/100) "three tries"
fn g 0..100: min(1.1, 1+x/100+(x/100)*(x/100)) "with a budget of 10%"
```

Google's book on running large services describes this pair: at most three tries for a request, and at most 10% retries for a client. In its worst case the load then grows to 1.1 times, not to nearly 3. Amazon puts the same idea into a **token bucket**: every retry takes a token, and tokens come back at a fixed, slow rate.

## When a retry can help | worth asking again? | only short faults, only safe calls

```flow alt="A decision flow: is there time left, is the fault of a kind that passes, is it safe to do twice, is there budget. Only then wait with jitter and ask again."
f: start "A call failed" @0,0
t: ask "Time left before\nthe deadline?" @1,0
k: ask "Can the fault\npass by itself?" @2,0
i: ask "Safe to do\ntwice?" @2,1
b: ask "Budget left?" @1,1
r: ok "Wait with jitter,\nask again" @0,1
e: err "Report the failure" @1,2
f -> t
t -> k "yes"
k -> i "yes"
i -> b "yes"
b -> r "yes"
b -> e "no"
```

- **Can it pass?** A lost connection, "503 Service Unavailable", or "429 Too Many Requests" after the pause that the server names: yes. "400 Bad Request", "404", "wrong password": no. The answer will be the same a second later.
- **Safe to do twice?** Reading is. "Take ₹250 from the account" is not, unless the receiver can recognise a repeated request. That is [the next lesson](@idempotency).

A "no" at any of these questions leads to the same place: report it, and let the page show something honest.

::: trade Who should ask again?
- The app on the phone | sees the whole trip, also its own weak radio link | cannot be corrected quickly: old versions live for years | the fault is between customer and city
- One service near the edge | one place with one budget, and it knows the deadline | faults far inside cost a whole new trip through the tree | most systems, most calls
- The service right above the fault | a retry is cheap and quick | multiplies if any floor above does it too | the call is tiny, and all others have retries off
:::

::: gadbad The order of the limits
Gate gives up on a request after 1 second. The order service behind it calls the kitchen with a timeout of 1 second and three tries. Kitchen server 5 hangs. What does the customer see, and what is the work of the second and third try worth?
---
The first try uses up the whole second. Gate has sent an error page before the second try even starts, so tries two and three are for nobody. The customer **never** benefits from the retry, and the kitchen pays for all of it. Inner limits must be smaller than outer ones: with 1 second at Gate, give the kitchen call 300 ms, and one retry, to a *different* server if there is one.
:::

::: draw Spend one second wisely
A customer waits at most 1,000 ms for the checkout page. It needs the order service, which asks the kitchen (p99.9 is 150 ms) and then the payment service (p99.9 is 400 ms). Draw a time line with a timeout for each, and find room for one retry. Where do you put it?
---
```time alt="Kitchen gets 200 milliseconds and one retry of 200, after a pause up to 50. Payment gets 450. One hundred milliseconds are left over." unit=ms max=1000
"Kitchen" 0..200 "try 1" g
250..450 "try 2" g
"Payment" 450..900 "one try only" o
"Left over" 900..1000 "answer" y
```
Even if both kitchen tries are needed, everything fits. Payment gets one long try, because it is the slow one and the dangerous one. If its time runs out, the page says "we are checking", and a worker asks the bank later. Other splits are fine too, as long as the sum stays below the outer limit.
:::

::: quiz All your callers use exponential backoff without jitter. A server fails for one second. What do you see afterwards?
- [ ] A steady, slowly falling load
- [x] Waves: everybody returns at the same moments
- [ ] No retries, because backoff stops them
---
Backoff makes the pauses longer but keeps the callers in step, because they all failed together. Only a random part spreads them out.
:::
