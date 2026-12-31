---
title: "Rate limiting: enough for everyone"
key: Rate limiting
lead: "One customer with a broken program can take the lunch of all others. A rate limiter counts what each one asks for, lets short rushes through, and says \"later\" before the kitchen falls over."
hook: "Every request costs a token. The bucket fills slowly, up to its rim. Who saved some may run for a moment, who has none waits for the next drop."
links: "queueing: near the limit a little more traffic makes everything slow, for everyone; gateway: where the counting usually stands; backpressure: the same thought for work in line; timeouts-retries: how a good client behaves after a no; d-rate-limiter: the whole system designed; o-limiter: the same bucket as a class"
terms: "rate limit = the most that one caller may ask in a given time; quota = a limit over a long time, like a day; fixed window = count per calendar minute and begin again at zero; sliding window = count over the last sixty seconds, seen from now; token bucket = tokens drip in, each request takes one, a full bucket allows a short rush; leaky bucket = requests wait in a bucket that lets them out at a steady pace; load shedding = refusing less important work when the whole system is full; fail open = let everybody through when the limiter is broken"
docs: "Scaling your API with rate limiters, Stripe 2017 | https://stripe.com/blog/rate-limiters; Counting things, a lot of different things, Cloudflare 2017 | https://blog.cloudflare.com/counting-things-a-lot-of-different-things/; 429 Too Many Requests, RFC 6585 | https://rfc-editor.org/rfc/rfc6585.html; RateLimit header fields, IETF draft | https://datatracker.ietf.org/doc/draft-ietf-httpapi-ratelimit-headers/"
---
```scene alt="Gate stands beside a bucket with a few yellow tokens in it. A new token falls into the bucket from above. A customer gets one and passes. Behind waits Gadbad with a huge pile of requests."
const g=night({moon:440}); path('M206 150 L216 212 H264 L274 150 Z',{fill:'steel'}); [[226,204],[240,204],[254,204],[233,192],[247,192]].forEach(([x,y])=>circle(x,y,7,{fill:'y'})); circle(240,112,7,{fill:'y'}); line(240,64,240,96,{c:'y',dash:1}); text(240,52,'one a second',{size:14,c:'y'}); gate(150,g,{look:'r',mood:'calm',pose:'point'}); person(56,g,{i:2,look:'l',mood:'happy',pose:'cheer'}); [0,1,2,3,4,5].forEach(i=>box(396-(i%2)*4,g-16-i*15,64,14,'',{fill:'paper',r:2})); gadbad(336,g,{look:'l',mood:'grin',say:'400, please!',sx:10});
```

::: why
Every machine has an end. You know from the [waiting line](@queueing) that shortly before this end things do not get a little slower, but very much slower, **and for everyone**. The one who asks 10,000 times does not feel it more than the one who asks once.

So a system without limits hands its fate to its most careless customer. Most of the time that is not an attacker. It is an honest program with a loop and no pause. You must decide *before* you are full who gets how much, because in the middle of the rush there is no machine left to decide.
:::

::: talk
hands dizzy: 4,000 requests a second! Is it a festival?
juhi: 3,900 come from one partner. Their program tries again when it fails.
gadbad laugh: And it fails because it tries again!
bhola angry: And my other customers are hungry?
:::

## Whom do you count? | the key | per customer first, per address only as a fence

A limit is always "so many **per something**". The something decides whether it is fair.

- **Per customer or API key**: the right one, wherever there is a login. Partners can pay for more.
- **Per IP address**: the only choice before the login. Dangerous, as you see below.
- **Per action**: five password tries a minute, but a hundred menu views. An expensive search may cost ten tokens and a menu one.
- **For all together**: the last fence. It protects the system when many honest people come at once.

::: trap A thousand people behind one address
You allow 60 requests a minute for each IP address. At noon a large office with 1,000 people opens the app, all behind one address. Or a mobile network that puts thousands of phones behind a few. You have locked out your best customers, while a real attacker uses 5,000 addresses with 10 requests each. So make limits by address generous, count by customer as soon as you know them, and never answer an address with a ban of a day.
:::

## Count in windows | windows | the calendar minute has a hole at its edge

The first idea: one counter for each customer and minute. At the full minute it starts at zero. One number, one addition. This is the **fixed window**, and it has a hole.

```time unit=s max=120 alt="A customer sends 100 requests in the last second of the first minute and 100 in the first second of the next. Both windows are within the limit of 100, but 200 came within two seconds."
"Counter" 0..60 "first minute: 100 of 100" g
60..120 "next minute: 100 of 100" g
"Requests" 59..60 "" r
60..61 "" r
at 60 "200 within two seconds"
```

The limit was "100 a minute", and 200 came through in two seconds. The cure is to look back from **now**, not from the last full minute. There are two ways.

A **sliding log** keeps the time of each request and counts those of the last 60 seconds. It is exact, and it needs memory for every request. The **sliding counter** keeps only two numbers, this minute and the last one, and assumes that the last one was spread evenly:

```py run hl="weight = 1 - (now % WINDOW) / WINDOW"
from collections import Counter

LIMIT, WINDOW = 100, 60


def fixed(times: list[int]) -> int:
    seen: Counter[int] = Counter()
    passed = 0
    for now in times:
        if seen[now // WINDOW] < LIMIT:
            seen[now // WINDOW] += 1
            passed += 1
    return passed


def sliding(times: list[int]) -> int:
    seen: Counter[int] = Counter()
    passed = 0
    for now in times:
        this = now // WINDOW
        weight = 1 - (now % WINDOW) / WINDOW
        if seen[this - 1] * weight + seen[this] < LIMIT:
            seen[this] += 1
            passed += 1
    return passed


rush = [59] * 100 + [60] * 100
calm = [second for second in range(0, 120) for _ in range(2)]
for name, times in ("rush at the edge", rush), ("2 a second", calm):
    print(f"{name:17} sent {len(times)}")
    print(f"  fixed window   {fixed(times)} passed")
    print(f"  sliding window {sliding(times)} passed")
```

Is the assumption "spread evenly" good enough? Cloudflare used this method and measured it in 2017 on 400 million requests: 0.003% were let through or stopped wrongly. Two numbers for each customer, and almost exact.

## Buckets that forgive | buckets | tokens allow a rush, a leak makes it steady

Real people do not come evenly. An app that opens sends eight requests at once and is then silent for a minute. A good limit forgives the rush and holds the **average**. That is the **token bucket**: tokens drip in at a fixed rate, up to the rim. Each request takes one. If there is none, the answer is no.

```chart x="seconds" y="tokens in the bucket" max=12 xmax=24 alt="The bucket is full with 10 tokens. A rush at second 2 empties it. It fills by one a second. At second 7 a small rush takes 4 of 5. Then it fills up to 10 and stays there." h=250
line y: 0,10 2,10 2.05,0 7,5 7.05,1 16,10 24,10 "tokens"
at x 2 "rush of 10: all pass"
at y 10 "the rim" g
```

You do not need a clock that adds tokens. Store two values, how many there were and when, and compute the rest when somebody comes:

```py run type hl="self.tokens + (now - self.seen) * self.rate"
class TokenBucket:
    def __init__(self, rate: float, rim: float) -> None:
        self.rate, self.rim = rate, rim
        self.tokens, self.seen = rim, 0.0

    def allow(self, now: float, cost: float = 1) -> bool:
        grown = self.tokens + (now - self.seen) * self.rate
        self.tokens, self.seen = min(self.rim, grown), now
        if self.tokens < cost:
            return False
        self.tokens -= cost
        return True


bucket = TokenBucket(rate=1, rim=10)
print("rush of 15:", sum(bucket.allow(2.0) for _ in range(15)), "pass")
print("5 s later, 8 more:", sum(bucket.allow(7.0) for _ in range(8)), "pass")
print("after a long rest:", sum(bucket.allow(99.0) for _ in range(15)), "pass")
```

The two settings have clear meanings. The **rate** is what you can bear for a long time. The **rim** is the rush you forgive. If the rim is 1, no rush is allowed at all.

The **leaky bucket** turns it round. Requests go *into* the bucket and drip out at a steady pace. Who finds it full is refused. What comes out behind it is perfectly even, and for that the requests **wait**.

::: trade Which way of counting?
- Fixed window | one number, understood by everyone | twice the limit at the edge | quotas for a day or a month
- Sliding log | exact | memory for every request | few, precious actions, such as password tries
- Sliding counter | two numbers, almost exact | a small error, and no separate setting for rushes | large numbers of customers
- Token bucket | two numbers, forgives short rushes, requests may cost different amounts | two settings to explain | public APIs, the usual choice
- Leaky bucket | steady flow for a weak system behind it | adds waiting | calling a partner who allows 5 a second
:::

::: sim bucket Fill it, empty it
Send a rush, let time pass, and change the rate and the rim (the room in the bucket). Below, the same requests meet a fixed window. Try the trick at the edge on both.
:::

## A no that helps | 429 | say no early, cheaply, and say when to come back

```http
HTTP/1.1 429 Too Many Requests
Retry-After: 7
Content-Type: application/problem+json

{
  "type": "https://dabba.example/problems/too-fast",
  "title": "Too many requests",
  "detail": "You may send 60 a minute. Try again in 7 seconds."
}
```

**429** means *you* are too fast. When the whole system is full, the honest answer is **503**: it is us. `Retry-After` says when to come back. For telling a client what is left *before* it hits the wall, a standard is being written at the IETF (`RateLimit` and `RateLimit-Policy`). In December 2026 it is still a draft, and many APIs use headers of their own such as `X-RateLimit-Remaining`.

Three things make a no useful:

- **Cheap.** Saying no must cost far less than saying yes, so it stands at the very front, before the database. In a real attack even a 429 is too expensive, and the standard explicitly allows you to drop the connection.
- **Not in step.** If you tell 5,000 clients "in 7 seconds", they all come in 7 seconds. Clients should add [a random bit](@timeouts-retries).
- **Tried in silence first.** Let a new limit only *write down* whom it would have stopped. Stripe calls it a dark launch. In the list you will find your largest customer.

## Ten servers, one count | several servers | one shared number, changed in one step

A limit of 100, counted in the memory of each of ten servers, is a limit of up to 1,000. So the number must be in one place that all of them reach. And now the old trouble of two hands on one number begins:

```seq alt="Two servers read 99 from the shared counter at the same moment. Both think there is room, both write 100. Two requests passed and only one was counted." still
actors: a "Server 1" app, r "Shared count" cache, b "Server 2" app
a -> r: how many?
r --> a: 99
b -> r: how many?
r --> b: 99
note a,b: both see room for one more
a -> r: set 100
b -> r: set 100
note r: 101 passed, 100 counted
```

*Read, think, write* is three steps, and somebody fits in between. Let the store do it **in one step**: "add one and tell me the result", or a small script that computes the token bucket inside Redis, where nobody can come between.

::: trade How do ten servers share a limit?
- One shared store, asked every time | exact | a trip for each request, and a box that can fail | strict limits: money, password tries
- Each server gets a tenth | no trip, nothing to fail | wrong as soon as the balancer or the number of servers is uneven | rough protection
- Count locally, exchange numbers every second | fast, and nearly right | for a moment too many get through | very high traffic, a fence and not a bill
- Always the same server for the same customer ([by hash](@consistent-hashing)) | exact and fast | a [hot customer](@hot-keys) burdens one server | limiters as a service of their own
:::

::: gadbad The guard faints
Every request asks the shared counter in Redis. Gadbad pulls its cable. Your code waits for the answer, gets an error, and ... then? Decide for (a) reading menus, (b) trying passwords, (c) placing orders.
---
Two answers are possible. **Fail open**: let everybody through. **Fail closed**: let nobody through.

- (a) Open. The limiter protects the menus. It must not be the reason why they are gone. Stripe writes the same about its limiters: an error in them must never stop the API.
- (b) Closed, or a strict count in each server's own memory. Without a limit an attacker tries millions of passwords in this hour.
- (c) Open, with a rough limit in each server as a net.

And in every case: a short time limit on the question itself, say 10 ms. A slow guard is worse than none, because now **every** request waits for it.
:::

::: bhola The partner who orders for everyone at noon
"The office tower sends 200 orders at exactly 12:00, once a day. Your limit of 60 a minute has thrown out 140 of them! But I do not want them to be able to send 200 *every* minute." What do you set?
---
This is what the rim is for. Rate 10 a minute, rim 250: they may send 200 at once, and it takes 200 / 10 = 20 minutes until they could do it again. The average stays small. Still better, talk to them: a call `POST /order-batches` with 200 orders in one request costs you one login check, one trip, and lets you put the orders into a [queue](@queues) in peace.
:::

::: draw Fences all around
Draw the way of a request to Dabba and put in every place where you would count. For each: per what, how many, and what happens when it is too many. Think of a robot, a broken partner, a password thief, and a festival.
---
```arch alt="Limits in layers: the edge counts per address, the gateway per customer with a token bucket, the login per account, the order service limits how many run at the same time." gx=50
c: client "Everyone" @0,0.5
e: cdn "Edge" "per address:\n1,000 a minute" @1,0.5
g: gate "Gate" "per customer:\n60 a minute, rim 30" @2,0.5
r: cache "Shared count" "one step" @2,-0.7
l: auth "Login" "per account:\n5 tries, then slower" @3,-0.3
o: app "Order service" "at most 200\nat a time" @3,1.3
c -> e
e -> g
g <-> r
g -> l
g -> o
```
The robot stops at the edge, the partner at the gate, the thief at the login. And the festival, when everybody is honest and there are more of them than ever? For that there is the last one: a limit on how many requests run **at the same time**. It asks nobody who they are. It keeps the kitchen alive.
:::

::: quiz The limit is 100 a minute, counted per calendar minute. How many can one customer get through within two seconds?
- [ ] 100
- [x] 200
- [ ] As many as they like
---
100 in the last second of one minute and 100 in the first second of the next. Both counters are within the limit. A sliding window or a token bucket with a small rim closes the hole.
:::
