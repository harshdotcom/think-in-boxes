---
title: "Design a rate limiter for many servers"
key: Shared limiter
lead: "A thousand servers let requests in, and together they must keep one promise: this customer gets 100 a second, not more. The hard part is not counting. It is counting together without making every request wait."
hook: "Four doors, one hall. Each door sees only its own guests, so nobody at a door knows how full the hall is. Somebody must know the sum, and nobody has time to ask."
links: "rate-limiting: the ways to count, which are used here as parts; hot-keys: one loud customer is a hot key in the counter store; clocks: whose time decides when a minute is over; o-limiter: the same bucket as a class; d-metrics: the other system that counts everything all the time"
terms: "lease = a small part of the budget that a server takes home and spends without asking; deny cache = a server remembers that a customer is over the limit until a certain moment; shadow mode = a new rule is computed and logged but refuses nobody; overshoot = how much more than the limit got through"
docs: "A sharded, replicated rate limiter in Redis, GitHub 2021 | https://github.blog/engineering/how-we-scaled-github-api-sharded-replicated-rate-limiter-redis/; High performance rate limiting, Databricks 2025 | https://www.databricks.com/de/blog/high-performance-ratelimiting-databricks; Amazon DynamoDB, USENIX ATC 2022 | https://usenix.org/system/files/atc22-elhemali.pdf; Counting things, a lot of different things, Cloudflare 2017 | https://blog.cloudflare.com/counting-things-a-lot-of-different-things/"
---
```scene alt="A long hall with four doors. At each door stands a small gate figure and lets people in. Above the hall a sign says: 100, not more. Juhi asks how many are inside, and every gate says a different number."
const g=night({moon:0}); box(150,58,312,34,'together: 100, not more',{fill:'y',size:17}); [[186,'31'],[266,'12'],[346,'44'],[426,'29']].forEach(([x,t],i)=>{ gate(x,g,{look:'l',mood:i===3?'worried':'calm',k:.68}); box(x-20,g-108,40,26,t,{fill:i===3?'r':'steel',size:16}); }); juhi(66,g,{look:'r',mood:'doubt',pose:'point',say:'How many\nare inside?'});
```

::: why
A limit is a promise about a **sum**. But the requests of one customer arrive at many servers, and each sees only its own part. To know the sum, news must travel, and news takes time: half a millisecond inside a building, much more between cities. In that time new requests come in.

So you can have the exact sum and wait for it at every request. Or you can answer at once and be a little wrong. No design escapes this. You can choose *how* wrong, *for how long*, and *in whose favour*.
:::

::: talk
juhi: The counting itself is ten lines. I wrote it last week.
gadbad grin: On one server.
juhi think: Then I ask one shared counter at every request?
hands worried: *Every* request? We have half a million a second!
:::

## Ask before you draw | ask | who is counted, how exact, what if it is broken

The product: a public API for maps and addresses. Many companies build on it. They pay by plan, and each plan has a limit.

| Question | Answer | What follows |
| --- | --- | --- |
| How many requests at the peak? | 500,000 a second, on 500 servers | the check runs on the busiest path we have |
| How much time may the check take? | 1 ms, 99 times in 100 | not more than one trip inside the building |
| How exact? | 5% too many for a second is fine, 5% too many for a day is not | small errors yes, lasting errors no |
| What if the limiter is down? | the API goes on | it [fails open](@rate-limiting) with a rough net |
| How fast must a new rule work? | 10 seconds | rules are sent out, not built in |
| One building or many? | three regions, each customer mostly in one | count per region, settle later |

The third answer is the one that makes a fast design possible. If they had said "never one too many" (tickets, money), it would be a different system, and it would belong into the [database transaction](@transactions) itself.

## Do the sums | count | a million checks a second, but only 400 MB

```py run
PEAK, RULES = 500_000, 2  # per customer and per kind of request
ACTIVE = 4_000_000  # counters used in the last hour (assumed)
ENTRY = 100  # bytes in the store, with overhead (assumed)
ONE_STORE = 100_000  # small scripts a second on one shard (assumed)

checks = PEAK * RULES
print(f"checks          {checks:>9,} a second")
print(f"memory          {ACTIVE * ENTRY / 1e6:>9,.0f} MB")
print(f"shards at 60%   {checks / (ONE_STORE * 0.6):>9.0f}")
print(f"one loud one    {PEAK // 50:>9,} a second, with 2% of all")
trips = 500 * 10  # each server reports ten times a second
print(f"with reports    {trips:>9,} messages a second to each shard")
```

The memory is small, the **traffic** is large. We do not split this store because the data does not fit. We split it because one machine cannot answer that often. And the last line promises something better: if servers *report* instead of *ask*, the number of messages no longer grows with the number of requests.

## The contract and the data | contract | what the customer sees, and one row per key

```http
GET /v1/geocode?q=Linking+Road HTTP/1.1
Authorization: Bearer cust_81...

HTTP/1.1 429 Too Many Requests
Retry-After: 2
Content-Type: application/json

{"error": "rate_limited", "rule": "geocode-per-second", "limit": 100}
```

The customer learns *which* rule, and *when* to come back. Inside, the limiter has one call: `check(rule, key, cost) -> allow | deny until`. A heavy request may cost 10, a light one 1.

```cells alt="Rows in the counter store. The key consists of rule, customer and region. The value holds the tokens left, the time of the last change, and an expiry." cw=108
key | tokens | last change | expires
geo:cust_81:in {b} | 63.5 | 12:00:07.120 | 12:00:09
geo:cust_07:in {b} | -12 {r} | 12:00:07.300 | 12:00:10
day:cust_81:in {b} | 81 204 {y} | 12:00:07.120 | tomorrow
> two numbers for each key are a token bucket.   A row that has not been touched until its bucket is full again may be forgotten
```

That last note saves the store. A full bucket is the same as no row, so every row may carry an expiry, and customers who are silent cost nothing. The **rules** live elsewhere, in an ordinary database, because people edit them, and each server holds a copy in memory.

## Let it grow | boxes | from one shared counter to counting at home

```arch gx=76 alt="The design grows in five steps: servers asking one counter store, then a sharded store, then a deny cache in every server, then batches reported to counter servers, then rules sent from a rules service."
step "Every server asks one shared counter, which adds and answers in one step. Correct, and good enough for most companies in the world."
c: client "Customers" @0,1
s*3: gate "API servers" "500 of them" @1,1
r: cache "Counter" "one machine" @3,1 {till=1}
o: app "The API" @1,2.3
c -> s
s -> o "if allowed"
s -> r "ask, each time" {till=1}
step "One machine cannot answer a million times a second. Split by a hash of the key: all questions about one customer still meet at one place."
r1: cache "Shard 1" @3,0 {till=3}
r2: cache "Shard 2" @3,1 {till=3}
r3: cache "Shard 3" "and so on" @3,2 {till=3}
s -> r1 {till=3}
s -> r2 {till=3}
s -> r3 {till=3}
step "A customer in a wild loop asks 10,000 times, and gets 10,000 trips and 10,000 times no. So a server that heard 'no until 12:00:09' remembers it."
d: cache "Own memory" "deny list, rules" @1,-0.2
s <-> d
step "Now turn it round. Servers decide at home and report ten times a second what they let through. The counters answer: these customers are over."
k1: app "Counter 1" "in memory" @3,0
k2: app "Counter 2" "in memory" @3,1
k3: app "Counter 3" "in memory" @3,2
s ~> k1 "every 100 ms"
s ~> k2
s ~> k3
step "Rules change every day. A small service checks them, keeps their history and sends them to all servers."
b: db "Rules" @2,-1.2
w: app "Rule service" @1,-1.2
b -> w
w ~> d "new version" {from=b to=t}
```

Step 1 is not a toy. Databricks wrote in 2025 that it went the whole way: from one Redis behind a rate limit service, to counters in the memory of sharded servers with a report about every 100 ms. The check became a look into local memory, and the slowest answers became up to ten times faster.

## How wrong, for how long | overshoot | ask always, take some home, or report later

Three ways to share one budget. The program sends 2,000 requests a second from one customer whose limit is 100 a second, with a rim of 100, through 20 servers, for ten seconds.

```py run as=share hl="self.tokens -= n"
import random


class Bucket:  # the one place that knows the sum
    def __init__(self, rate: float, rim: float) -> None:
        self.rate, self.rim = rate, rim
        self.tokens, self.seen, self.trips = rim, 0.0, 0

    def _drip(self, now: float) -> None:
        grown = self.tokens + (now - self.seen) * self.rate
        self.tokens, self.seen = min(self.rim, grown), now

    def take(self, now: float, want: int) -> int:
        self.trips += 1
        self._drip(now)
        n = max(0, min(want, int(self.tokens)))
        self.tokens -= n
        return n

    def report(self, now: float, n: int) -> float:
        self.trips += 1
        self._drip(now)
        self.tokens -= n  # may go below zero: a debt
        return now + max(0.0, (1 - self.tokens) / self.rate)


random.seed(4)
SERVERS, ideal = 20, 100 + 100 * 10
hits = [
    (i / 2000, random.randrange(SERVERS)) for i in range(20_000)
]
print(f"ideal: {ideal} pass")
```

```py run after=share hl="home[s] = b.take(t, 5) || over = b.report(t, n)"
b = Bucket(100, 100)
passed = sum(b.take(t, 1) for t, _ in hits)
print(f"ask always     {passed:5} pass  {b.trips:6,} trips")

b, passed = Bucket(100, 100), 0
home, wait = [0] * SERVERS, [0.0] * SERVERS
for t, s in hits:  # take five home, spend them alone
    if home[s] == 0 and t >= wait[s]:
        home[s] = b.take(t, 5)
        wait[s] = t + 0.05
    if home[s]:
        home[s] -= 1
        passed += 1
print(f"take 5 home    {passed:5} pass  {b.trips:6,} trips")

b, passed = Bucket(100, 100), 0
count, until, due = [0] * SERVERS, [0.0] * SERVERS, 0.1
for t, s in hits:  # let through, report every 100 ms
    if t >= due:
        for i, n in enumerate(count):
            if n:
                over = b.report(t, n)
                until = [max(u, over) for u in until]
        count, due = [0] * SERVERS, due + 0.1
    if t >= until[s]:
        count[s] += 1
        passed += 1
print(f"report later   {passed:5} pass  {b.trips:6,} trips")
```

::: predict Look at the third way. In the first tenth of a second nobody knows anything, and 200 requests pass instead of about 100. Why is the total after ten seconds still close to the ideal?
---
Because the bucket may go **below zero**. The 100 too many are written down as a debt. Nobody passes until the debt has dripped away, so the customer pays for the rush with a longer pause. The error is a *burst*, not a *leak*. Set the bucket to 0 instead of to -100, and the customer gets such a present again and again: a small error for a second becomes a large one for a day.
:::

How large can a burst be, beyond the rim? Everything the customer can send in one report interval, minus what was allowed in it:

```chart x="milliseconds between two reports" y="requests too many in the first burst" max=2000 xmax=1000 alt="Straight lines through zero. For a customer who sends 2,000 a second with a limit of 100, 100 milliseconds give about 190 too many, one second gives 1,900. For one who sends 300 a second the line is flat." h=250
fn r 0..1000: x*(2000-100)/1000 "sends 2,000 a second"
fn g 0..1000: x*(300-100)/1000 "sends 300 a second"
at x 100 "ten reports a second"
```

::: trade How do the servers share the budget?
- Ask at every request | exact, one place to understand | a trip for each request, and the counter must survive the full load | up to some ten thousand requests a second, or when one too many is really bad
- **Lease**: take some tokens home | never more than the limit, far fewer trips | tokens lie unused on quiet servers, so a small customer is refused too early | limits that are large compared with the number of servers
- Report later, with debt | no waiting at all, messages do not grow with traffic | a burst passes before anybody knows | very high traffic, limits that protect and do not bill
:::

DynamoDB uses the lease. Its paper from 2022 describes a central service that knows the table's whole budget, and routers that fill their own small buckets from it every few seconds. Behind them each storage node keeps its own bucket as a last defence.

::: trap A lease for a tiny limit
500 servers and a limit of 10 a minute. If each server takes one token home, ten servers have everything, and 490 say no to a customer who has used nothing. Small limits need one place that answers. So good limiters use two ways side by side: ask for small limits, report for large ones. The rule itself can say which.
:::

## Whose clock is it | clock and copies | one clock decides, and a copy may lag

Two errors that GitHub found in its own limiter and described in 2021 are worth more than ten correct drawings. Its limits lived in Redis, with one machine for writes and several copies for reads.

```seq alt="A new window has begun. The API asks a copy, which still shows the old, full window and leads to a refusal. The API then adds one at the primary, which has already forgotten the old window, and gets 1. The customer sees 429 together with a full quota." still
actors: a "API server" app, c "Copy" cache, p "Primary" cache
note a,p: 12:00:00, the old window has ended
a -> c: how many?
c --> a: 5,000 of 5,000
note c: still shows the old window
a -> a: too many: refuse
a -> p: add one
p --> a: 1 of 5,000
note a: the customer gets "429" and a nearly full quota
```

- **The copy lagged.** It waits for the primary to tell it that a key has expired. The cure was to store the end of the window *in* the value and compare it, and not to trust that the row is gone.
- **The reset time wobbled.** The store said "2 seconds left", and the server added that to its own clock, a moment later. Sometimes the result fell into the next second, and clients saw the time jump. The cure: compute the moment **once**, store the moment, and never add a duration to a different [clock](@clocks).

The same rule holds for the token bucket. Let one clock decide, that of the counter. If every server sends its own time, a server whose clock runs two seconds ahead makes tokens out of nothing.

::: gadbad The counters are gone
Gadbad pulls the plug on counter 2 of 20. It held a twentieth of all customers in its memory. What happens (a) to requests in the next second, (b) to the counts, (c) if instead the *network* to all counters is slow, 2 seconds for each answer?
---
**(a)** Nothing waits, because nobody asks on the way. Servers go on with what they know: the deny list, and their own local count.

**(b)** The numbers are lost. A new counter takes over the part of the ring and starts with full buckets. Each customer there gets at most one rim as a present, 100 requests. That is why nobody copies these numbers carefully: they heal by themselves in seconds. The *daily* quota does not heal, so it is saved to a real store every few seconds.

**(c)** With "ask always", slow is worse than dead: every request waits 2 seconds, and the guard brings down the house. So the question gets a time limit of a few milliseconds, then each server uses a **local** limit, for example the customer's limit divided by the number of servers, times four. And a [breaker](@circuit-breakers) stops asking for a while. Test this once a month on purpose, because it never happens on a quiet afternoon.
:::

::: bhola One more thing: by country, by Friday
"From Friday the new plan: per customer *and* per street search *and* not more than 20% of our capacity for free users. And please do not throw out my best customers by mistake." What does the design need?
---
Rules as **data**: `match`, `key`, `limit`, `rim`, `mode`. A request may match several, and it passes if all agree. Take the tokens only when all have said yes, or a refusal by the third rule still costs tokens at the first.

The last wish is the important one. `mode: shadow` computes the new rule and writes "would have refused" into the [metrics](@observability), and refuses nobody. After two days you look: is there a big customer on the list? Then turn it on for 1%, 10%, all. A rate limiter is a machine that turns customers away. Treat each new rule like a [deploy](@deploys).
:::

## What they may ask next | defend | exactness, regions, and who may skip the line

::: ask A customer uses all three regions. How do you hold one worldwide limit?
A trip between continents takes 100 ms and more, so nobody asks another region on the way. Either split the limit (60% here, 20%, 20%) and move the shares every few seconds to where the traffic is. Or let regions report to each other once a second and accept a larger burst. Cloudflare went further and wrote in 2017 that each of its locations counts alone, because the network normally brings one address to one location. For billing, count exactly, but afterwards, from the logs.
:::

::: ask Where do you put it: in the gateway, in a library, in a service of its own?
The decision runs in the [gateway](@gateway) or in a small helper beside it, so that a refused request costs nothing behind it. The counting is a service, so that all gateways share it.
:::

::: ask All are within their limits, and the system is still full. What now?
Then limits per customer cannot help: the sum of all promises is larger than the machine. You need load shedding, which looks at the *system* and not at the customer: refuse free users first, then background jobs, and keep room for payments. Limits are for fairness, shedding for survival.
:::

::: draw Follow one refused request
Take paper. A customer sends the 101st request in this second, to a server that knows nothing about the first 100. Draw what happens in the design with reports, until the moment when *all* servers refuse. Where could it have been stopped earlier, and at what price?
---
```time unit=ms max=260 alt="The customer sends evenly from many servers. Server 7 lets request 101 through at 20 milliseconds. Reports arrive at 100 milliseconds. The counter sees the sum and answers at 101. From then on all servers refuse until the debt is paid."
"Customer sends" 0..260 "2,000 a second" b
"Server 7" 0..101 "lets all through" g
101..260 "refuses from its own list" r
"Counter" 100..104 "" y
at 50 "request 101"
at 100 "first reports: the sum is 200"
```
It passes, and so do about a hundred more, until the first reports are added up. Asking at each request would have stopped number 101 itself, and cost a trip for all the honest customers too. With leases it would have been stopped when the last tokens were handed out.
:::

::: quiz The counter lets a bucket fall to minus 90. What is that good for?
- [ ] It punishes the customer for rude behaviour
- [x] What passed too early is paid back, so the average stays right
- [ ] It makes the counter faster, because nothing must be compared
---
With delayed news you cannot prevent the burst. You can write it down. The debt means that errors do not add up over the day.
:::
