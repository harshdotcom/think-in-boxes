---
title: "Design a rate limiter library"
key: Limiter library
lead: "Three lines for the caller, two ways of counting behind them, and a clock that a test can turn by hand. You know what a rate limit is for. Here you build the part that other people import, and that must be right when forty threads ask at once."
hook: "In the shop the clock runs by itself. In the test Juhi turns it with her finger, and a minute takes as long as she likes. The limiter can't tell the difference."
links: "rate-limiting: the same idea for a whole system, with the picture of the bucket; strategy: two rules behind one interface; testable: why the clock is handed in; o-lru: another shared tool with a lock; lsp: one test for every rule"
terms: "contract test = one test that every class behind an interface must pass; GCRA = generic cell rate algorithm, a token bucket that stores only one moment in time; monotonic clock = a clock that never goes backwards, only good for measuring how long something took; to throttle = to slow down on purpose"
docs: "rate, the limiter of the Go project, package documentation | https://pkg.go.dev/golang.org/x/time/rate; Rate limiting, cells, and GCRA, Brandur Leach, 2015 | https://brandur.org/rate-limiting; time.monotonic, Python documentation | https://docs.python.org/3/library/time.html#time.monotonic"
---
```scene alt="A large clock hangs on the wall. Juhi stands on a box and pushes its hand forward with one finger. On the left Gate, the guard, says: next one in seven seconds."
const g=room({lamp:0}); clock(262,104,58); box(330,g-40,86,40,'TEST',{fill:'o',size:18}); juhi(372,g-40,{look:'l',mood:'happy',pose:'point',hr:[292,86]}); gate(92,g,{look:'r',mood:'doubt',say:'Next one\nin 7 s'}); arrow([226,38],[300,40],{bend:-.3,c:'y',w:4});
```

::: why
A limiter is asked on **every** request, by many threads, and it answers one question: *may this one pass now?* The answer depends on what happened before, so the limiter must remember something for each customer, and it depends on the time. Memory, threads and time: three things that are hard to test. A library that gets them right once, behind a small door, saves every other team from getting them wrong again.
:::

::: talk
bhola: You have explained buckets to me. Now make one that everyone can use.
juhi: Everyone means threads, tests, and people who don't read the manual.
gadbad happy: And somebody with a million names.
:::

## Design the door first | the door | the caller learns how long to wait, not only no

Write down how you want to **use** it, before you know how it works:

```py plain
limiter = Limiter(lambda: TokenBucket(every=SECOND // 5, rim=20))

if wait := limiter.ask(customer_id):
    return too_many_requests(retry_after=wait)
```

| Decision | Why |
| --- | --- |
| The answer is a **time**, 0 means *go* | a plain *no* leads to blind retries, and the web answer has a field `Retry-After` (in whole seconds, so round **up**) |
| The key is a text, chosen by the caller | customer, address, partner: the library need not know |
| The rule is handed in as a recipe | each key needs a rule object of its own |
| `ask` never sleeps | whoever wants to wait can do so, outside |
| Time in whole nanoseconds | you will see in a moment what decimals do |
| **Left out** | sharing between servers. That is [another storey](@rate-limiting) |

The limiter in the Go project offers all three behaviours by name: `Allow` answers at once, `Wait` sleeps until it is your turn, and `Reserve` books a place and tells you how long to wait. Ours tells you the time and books nothing. From that you can build the first two.

```class alt="Limiter holds a rule for each key, a clock and a lock. Rule is an interface with wait, take and idle. TokenBucket and SlidingLog implement it." gx=100
class Limiter @0,0
- rules: dict[str, Rule]
- make: makes a Rule
- clock: nanoseconds
- lock: Lock
+ ask(key) -> int
+ forget() -> int
interface Rule @1.5,0
+ wait(now) -> int
+ take(now)
+ idle(now) -> bool
class TokenBucket @1,1
- every: int
- rim: int
- full_at: int
class SlidingLog @2,1
- window: int
- times: deque[int]
Limiter o-- Rule "one for each key" {a=1 b=0..*}
TokenBucket ..|> Rule
SlidingLog ..|> Rule
```

`wait` **only looks**, `take` **changes**. It would be shorter to have one method that does both. Keep the question in mind until Bhola comes.

## Two rules, very little memory | the rules | a bucket is one moment, a log is the last n moments

You know the [token bucket](@rate-limiting) as a number of tokens and the time of the last look. There is a form that needs only **one** number. Do not ask how full the bucket is. Ask **when it will be full again**. Each visitor moves that moment into the future by the time of one token.

```time unit=s max=14 alt="One token every 2 seconds, rim 3. At second 1 three visitors come, and the bucket will be full at 3, 5 and then 7. A fourth would move it to 9, more than 6 seconds ahead, so it must wait until 3."
"visitors" 1..1.6 "3" g
3..3.6 "1" g
"full again at" 1..3 "+2" y
3..5 "+2" y
5..7 "+2" y
7..9 "the 4th" r
at 1 "now"
```

Three tokens fit in, one comes every 2 seconds. Three visitors at second 1 move the moment to 7. A fourth would move it to 9, which is 8 seconds ahead, but an empty bucket is full after 6. So it has to wait 2 seconds. This form is called **GCRA**, the generic cell rate algorithm. It comes from ATM, a network of the telephone companies, where it measured the traffic of each connection.

```py run as=rules type hl="self._full_at - now - self._rush || self._times[0] + self._window - now"
from collections import deque
from typing import Protocol

SECOND = 1_000_000_000  # we count whole nanoseconds


class Rule(Protocol):
    def wait(self, now: int) -> int: ...  # 0: may pass now
    def take(self, now: int) -> None: ...  # somebody passes
    def idle(self, now: int) -> bool: ...  # may be forgotten


class TokenBucket:
    def __init__(self, every: int, rim: int) -> None:
        self._every, self._rush = every, every * (rim - 1)
        self._full_at = 0

    def wait(self, now: int) -> int:
        return max(0, self._full_at - now - self._rush)

    def take(self, now: int) -> None:
        self._full_at = max(self._full_at, now) + self._every

    def idle(self, now: int) -> bool:
        return self._full_at <= now


class SlidingLog:
    def __init__(self, limit: int, window: int) -> None:
        self._window = window
        self._times = deque[int](maxlen=limit)

    def wait(self, now: int) -> int:
        if len(self._times) < (self._times.maxlen or 0):
            return 0
        return max(0, self._times[0] + self._window - now)

    def take(self, now: int) -> None:
        self._times.append(now)  # the oldest one falls out by itself

    def idle(self, now: int) -> bool:
        return not self._times or self._times[-1] + self._window <= now


def passes(rule: Rule, seconds: int) -> int:
    """How many can a greedy client get through?"""
    now = count = 0
    while (now := now + rule.wait(now)) < seconds * SECOND:
        rule.take(now)
        count += 1
    return count


for name, rule in (
    ("bucket", TokenBucket(every=SECOND, rim=60)),
    ("log", SlidingLog(limit=60, window=60 * SECOND)),
):
    print(f"{name:7} first minute {passes(rule, 60)}")
```

The log is as short: if the *60th last* visit is more than a minute old, there is room. A `deque` with a maximum length keeps exactly those 60.

Now look at the two numbers. Both rules were described as "60 a minute", and in the first minute the bucket lets almost twice as many through, because it starts full **and** fills up again. Nobody lied. The bucket promises an *average over a long time*, the log promises a *maximum in any minute*. If your partner's contract says "never more than 60 in any minute", only the log keeps it.

## One test for all rules | the contract | wait exactly that long, and you are in

What does the interface promise? Not the names of the methods, but this: **if you are told to wait w and nobody else comes, then after w you may pass, and one nanosecond earlier you may not.** Each rule must keep it, today's and those that will be written next year. So write *one* test and run it on all of them. Here is a third candidate, the bucket as most people write it, with decimals:

```py run after=rules hl="class Decimals || rule.wait(now + wait) == 0"
import math
import random
from collections.abc import Callable


class Decimals:
    def __init__(self, every: int, rim: int) -> None:
        self._every, self._rim = every, rim
        self._tokens, self._seen = float(rim), 0

    def _now(self, now: int) -> float:
        grown = (now - self._seen) / self._every
        return min(self._rim, self._tokens + grown)

    def wait(self, now: int) -> int:
        return max(0, math.ceil((1 - self._now(now)) * self._every))

    def take(self, now: int) -> None:
        self._tokens, self._seen = self._now(now) - 1, now

    def idle(self, now: int) -> bool:
        return self._now(now) >= self._rim


def broken_promises(make: Callable[[], Rule], rounds: int = 20_000) -> int:
    chance, rule, now, broken = random.Random(2), make(), 0, 0
    for _ in range(rounds):
        now += chance.randrange(SECOND // 2)
        if wait := rule.wait(now):
            open_now = rule.wait(now + wait) == 0
            shut_before = rule.wait(now + wait - 1) > 0
            broken += not (open_now and shut_before)
        else:
            rule.take(now)
    return broken


third = SECOND // 3
print("bucket   ", broken_promises(lambda: TokenBucket(third, 5)))
print("log      ", broken_promises(lambda: SlidingLog(5, SECOND)))
print("decimals ", broken_promises(lambda: Decimals(third, 5)))
```

The version with decimals does not count wrongly by much. It is a nanosecond off now and then, since 0.1 + 0.2 is not 0.3 for a computer. But a client that waits **exactly** as long as it was told and is sent away again will rightly complain. With whole numbers the promise is exact.

## Many keys, many threads | the limiter | look and take under one lock, forget what is idle

```py run as=limiter after=rules hl="with self._lock: || now = self._clock() || if rule.idle(now)"
import time
from collections.abc import Callable
from threading import Lock


class Limiter:
    def __init__(
        self,
        make: Callable[[], Rule],
        clock: Callable[[], int] = time.monotonic_ns,
    ) -> None:
        self._make, self._clock = make, clock
        self._rules: dict[str, Rule] = {}
        self._lock = Lock()

    def ask(self, key: str) -> int:
        with self._lock:
            now = self._clock()
            if key not in self._rules:
                self._rules[key] = self._make()
            rule = self._rules[key]
            wait = rule.wait(now)
            if wait == 0:
                rule.take(now)
            return wait

    def forget(self) -> int:
        """Drop all keys that no longer matter. Returns how many stay."""
        with self._lock:
            now = self._clock()
            for key, rule in list(self._rules.items()):
                if rule.idle(now):
                    del self._rules[key]
            return len(self._rules)


class HandClock:
    now = 0

    def __call__(self) -> int:
        return self.now


clock = HandClock()
limiter = Limiter(lambda: TokenBucket(every=10 * SECOND, rim=2), clock)
print([limiter.ask("Asha") // SECOND for _ in range(4)])
print("Ravi", limiter.ask("Ravi"))
clock.now += 12 * SECOND
print("after 12 s:", [limiter.ask("Asha") // SECOND for _ in range(2)])
print("keys:", limiter.forget())
```

Three details carry this class.

- **The clock is `monotonic`.** The ordinary clock can be set back, by a person or by the network. A limiter that believes it is an hour earlier locks everybody out for an hour. A monotonic clock never goes back.
- **The clock is read inside the lock.** Read outside, a slow thread could arrive with an old time after a quick one with a new time.
- **Forgetting loses nothing.** A full bucket and a new bucket behave the same, so an idle key can go. Each rule says by itself when that is so.

::: gadbad A million names
Gadbad sends requests with a new made-up key each time. No single key is over its limit. What happens to your server, and does `forget` save you?
---
Every key gets a rule object, so the memory grows with each request. `forget` helps only against keys that have become idle, and it holds the lock while it walks through all of them. The real cure is **outside**: use only keys that you have checked, so a customer number *after* the login, and the network address before it. As a net, set a largest number of keys and treat what is beyond it like one shared key, or throw out the oldest as an [LRU cache](@o-lru) does. A library cannot choose this for the caller, but its manual has to say it.
:::

::: draw Two threads, one token
One token is left for Asha. Two threads call `ask("Asha")` at the same moment. Draw the sequence with both threads, the limiter and the rule, first **without** the lock, then with it. Where exactly does it go wrong?
---
```seq alt="With a lock: thread one enters, the rule says wait 0, it takes. Thread two is held at the door. Then it enters, the rule says wait 10 seconds, and nothing is taken." gx=40
actors: a "Thread 1" client, l "Limiter" gate, r "Asha's rule" keep, b "Thread 2" client
a -> l: ask("Asha")
busy l
b -> l: ask("Asha")
note l,b: thread 2 stands before the lock
l -> r: wait(now)
r --> l: 0
l -> r: take(now)
l --> a: 0, go
free l
busy l
l -> r: wait(now)
r --> l: 10 s
l --> b: 10 s
free l
```
Without the lock, both calls of `wait` come before both calls of `take`. Both get 0 and both pass. It is [look, then leap](@races), and the split into two methods makes the gap visible.
:::

Believe it only when you have seen it fail:

```py run vary after=limiter hl="sleep(0.005) || limiter._lock = "
from concurrent.futures import ThreadPoolExecutor
from contextlib import nullcontext
from time import sleep
from typing import Any


class SlowBucket(TokenBucket):
    def wait(self, now: int) -> int:
        answer = super().wait(now)
        sleep(0.005)  # the others look now
        return answer


def rush(lock: Any) -> int:
    limiter = Limiter(lambda: SlowBucket(SECOND, rim=3), clock=lambda: 0)
    limiter._lock = lock
    limiter.ask("Asha")  # her rule exists, two tokens are left
    with ThreadPoolExecutor(8) as threads:
        return list(threads.map(limiter.ask, ["Asha"] * 8)).count(0)


print("two tokens left, no lock:", rush(nullcontext()), "pass")
print("two tokens left, lock:   ", rush(Lock()), "pass")
```

::: bhola Ten a second, but not more than five hundred a day
"The partner may be quick, but not all day long! Ten a second **and** 500 a day." Two limits for one key. What do you add?
---
A rule made of rules. And here the split into *look* and *take* pays off:

```py run after=limiter hl="return max( || for rule in self._rules"
class AllOf:
    def __init__(self, *rules: Rule) -> None:
        self._rules = rules

    def wait(self, now: int) -> int:
        return max(rule.wait(now) for rule in self._rules)

    def take(self, now: int) -> None:
        for rule in self._rules:
            rule.take(now)

    def idle(self, now: int) -> bool:
        return all(rule.idle(now) for rule in self._rules)


DAY = 24 * 3600 * SECOND
clock = HandClock()
partner = Limiter(
    lambda: AllOf(TokenBucket(SECOND // 10, 10), SlidingLog(500, DAY)), clock
)
passed = 0
for _ in range(2_000):
    passed += partner.ask("tower") == 0
    clock.now += SECOND // 20
print("passed", passed, "in 100 s, next in", partner.ask("tower") // SECOND)
```

One new class, and `Limiter` did not notice. If the rules had a single method `try_take`, the first rule would already have taken its token when the second one says no, and somebody would have to give it back. (A rule that contains rules is a [Composite](@composite).)
:::

## What they may ask next | defend | waiting inside, one lock for all, and ten servers

::: ask I want a call that waits until it is my turn. Where do you put the sleep?
Outside the lock, in a function around `ask`: ask, and if the answer is not 0, sleep that long and ask again. If you sleep **inside** the lock, one customer who is too fast stops all the others. With many sleepers on one key, all wake at the same moment and only one gets through. Then it is fairer to book places, as Go's `Reserve` does: take the token **now**, although it lies in the future, and sleep until it is there.
:::

::: ask One lock for all keys. Isn't that a bottleneck?
Under the lock there are a dict lookup, a comparison and an addition, a few microseconds at most. Assume 5: with 1,000 requests a second the lock is busy for 0.5% of the time. If you measure that it hurts, split the keys by hash into 16 limiters with a lock each. One lock **for each key** has a catch: you need another lock to create and to forget them.
:::

::: ask And with ten servers?
Then the memory must be in one place that all of them reach. The rules stay the same, and GCRA is good for it because there is only **one number** for each key to read, compare and write in one step. The interface stays too, but `ask` can now *fail*, because a network is in between. So the caller must say what happens then: let everybody in, or nobody.
:::

::: quiz A test of the limiter needs one minute to pass. What is the best way?
- [ ] `sleep(60)`, because only real time proves that it works
- [ ] A limit of one per millisecond, so that a short sleep is enough
- [x] A clock that is handed in, and moved forward by the test
---
A real sleep makes the test slow, and a short one makes it fail when the computer is busy. With a clock in your hand you can also stand one nanosecond before the edge, which no sleep can do.
:::
