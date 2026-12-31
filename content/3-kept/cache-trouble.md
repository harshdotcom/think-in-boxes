---
title: "Cache trouble: when everybody misses at once"
key: Cache trouble
lead: "A cache hides the real load from the database. When many copies end at the same moment, the database suddenly sees all of it. Three ways this happens, and how to stop each one."
hook: "The note has fallen off the wall. Yesterday one person in a hundred walked to Ledger. Now all hundred do, for the same page, at the same time."
links: "caching: read this first, the basics are there; backpressure: how to let people in slowly; circuit-breakers: protecting a store that is already down; queueing: why a busy store does not get a little slower but very slow; hot-keys: when one key is too popular even for the cache"
terms: "cache stampede = many requests miss the same key together and all rebuild it; single flight = only one request does the work, the others wait for its result; jitter = a random part added to a time, so that things do not happen together; stale-while-revalidate = give the old answer at once and fetch the new one in the background; cache avalanche = very many keys end together, or the whole cache is gone; cache penetration = questions for things that do not exist, which pass an ordinary cache every time; negative caching = remembering that something does not exist"
docs: "Scaling Memcache at Facebook, NSDI 2013 | https://www.usenix.org/system/files/conference/nsdi13/nsdi13-final170_update.pdf; Optimal Probabilistic Cache Stampede Prevention, VLDB 2015 | http://cseweb.ucsd.edu/~avattani/papers/cache_stampede.pdf; Caching challenges and strategies, Amazon Builders' Library | https://builder.aws.com/content/3K9TeXp6strMiJ4vhakpRD7BQWO/caching-challenges-and-strategies; Stale content in HTTP caches, RFC 5861 | https://rfc-editor.org/rfc/rfc5861.html"
---
```scene alt="Sticky, the yellow note, lies asleep on the left with an empty shelf above it. Four people run past it to the right, where Ledger stands with a shocked face."
const g=night({moon:240}); shelf(20,110,[null,null,null],{w:34,h:30}); sticky(70,g,{look:'l',mood:'sleep'}); for(let i=0;i<4;i++) person(160+i*50,g,{i:i%5,look:'r',pose:'point',mood:i%2?'worried':'doubt',k:.92}); ledger(425,g,{look:'l',mood:'shock',say:'All of you?'});
```

::: why
You bought a database that can carry the **misses**, not the questions. With 95% hits it sees one question in twenty, and it was chosen for that. The other nineteen are still there. They are held back by copies, and copies end.

As long as they end one by one, nobody notices. The trouble begins when something makes many of them end **together**: a clock, a restart, one very popular key. Then the database meets its real load for the first time, in one second, without practice.
:::

| Trouble | What happens | The first cure |
| --- | --- | --- |
| **Stampede** (also *dogpile*, *thundering herd*) | one popular key ends, and thousands rebuild it | one goes, the others wait |
| **Avalanche** | very many keys end together, or the cache is gone | spread the ends, let people in slowly |
| **Penetration** | questions for things that do not exist | remember the *no*, too |

## One key, a thousand walks | stampede | rate times rebuild time = how many run off together

At noon the start page is asked for 5,000 times a second. Building it takes 0.2 seconds, and it is kept for 60. What happens in second 60?

```time unit=ms max=1000 alt="The copy ends at 200. From 200 to 400, a thousand requests each run the same query. In truth it takes longer, because the store is overloaded." cap="The kind picture. A thousand equal queries at once make the store slow, so the first answer does not come after 200 ms, and more requests join the crowd."
"copy" 0..200 "good" y
"copy" 400..1000 "good again" y
"request 1" 200..400 "builds" r
"request 2" 205..405 "builds the same" r
"request 1,000" 395..595 "still builds it" r
at 200 "the copy ends"
```

Everybody who arrives before the first answer is ready finds nothing. That is 5,000 × 0.2 = **1,000** requests, and each of them does the same work.

## One goes, the others wait | single flight | the first miss does the work for all

```py run as=flight type hl="self.flying[key] = Future() || flight.set_result(work()) || return flight.result()"
import time
from collections.abc import Callable
from concurrent.futures import Future, ThreadPoolExecutor
from threading import Lock


class SingleFlight:
    def __init__(self) -> None:
        self.lock = Lock()
        self.flying: dict[str, Future[str]] = {}

    def do(self, key: str, work: Callable[[], str]) -> str:
        with self.lock:
            first = key not in self.flying
            if first:
                self.flying[key] = Future()
            flight = self.flying[key]
        if first:
            try:
                flight.set_result(work())
            except Exception as problem:
                flight.set_exception(problem)
            finally:
                with self.lock:
                    del self.flying[key]
        return flight.result()
```

```py run after=flight
walks = 0


def build_page() -> str:
    global walks
    walks += 1
    time.sleep(0.3)
    return "start page"


group = SingleFlight()
with ThreadPoolExecutor(50) as crowd:
    pages = [
        crowd.submit(group.do, "start", build_page) for _ in range(50)
    ]
print({p.result() for p in pages}, "for 50 people,", walks, "walk")
```

The error goes to everybody as well. Forget that line, and one failure leaves 49 requests waiting for ever.

This works inside one server. With 40 servers you have 40 walks instead of 1,000, and often that is good enough. If it is not, the cache itself must choose the one who goes. Facebook's Memcache does that: on a miss it hands out a **lease**, for each key at most once in 10 seconds, and tells everybody else to come back in a moment. In their 2013 paper, the peak on the database for a set of difficult keys fell from 17,000 queries a second to 1,300.

## Old bread is better | serve stale | give the old copy, fetch the new one behind it

Waiting is still waiting. If a copy that is a few seconds too old does no harm, nobody has to wait. Give each entry **two** ends: a *soft* one, after which it should be renewed, and a *hard* one, after which it must not be used.

```seq alt="A customer asks after the soft end. The cache gives the old page at once, and one worker fetches a new one from the database in the background."
actors: c "Customer" client, s "Sticky" cache, w "One worker" worker, d "Ledger" db
c -> s: start page?
note s: past the soft end, before the hard end
s --> c: the old page, 2 ms
s ->> w: please renew
w -> d: build it
d --> w: new page, 200 ms
w ->> s: keep it
c -> s: start page?
s --> c: the new page, 2 ms
```

On the web this has a name and a header. `Cache-Control: max-age=60, stale-while-revalidate=30` says: good for 60 seconds, and for 30 more you may show it *while* you fetch a new one. Its brother `stale-if-error` allows the old copy when the store is down. A page from ten minutes ago is better than an error, if it is a menu. It is not, if it is a bank balance.

::: deep Renew early, by throwing dice
There is a way without locks and without a second time limit. Each reader throws dice and *sometimes* renews a copy that is still good. The closer the end, the likelier. A paper of 2015 proves that one rule is the best of its kind. Renew if

`now - cost × beta × ln(random)` is later than the end,

where `cost` is how long building takes, and `beta` is 1. The chance to renew with `t` seconds left is then e to the power of `-t / cost`:

```chart x="seconds left" y="chance that one reader renews, %" h=240 max=100 alt="For a page that takes 0.2 seconds to build, the chance falls steeply to almost zero at one second before the end. For a page that takes 2 seconds, it is spread over the last eight seconds."
fn r 0..10: 100*exp(-x/0.2) "takes 0.2 s"
fn b 0..10: 100*exp(-x/2) "takes 2 s"
```

A page that is dear to build is renewed earlier. A key that nobody reads is never renewed. And one lucky reader pays the time, while the others still get the good copy.
:::

## All at once | avalanche | never let a thousand clocks strike together

::: predict A job fills the cache with 10,000 menus at 11:00, each with a life of ten minutes. What does the database see at 11:10? And what if each life is ten minutes *plus or minus 10%, by chance*?
---
```py run
from collections import Counter
from random import Random

dice = Random(1)
menus = range(10_000)
same = Counter(600 for _ in menus)
spread = Counter(int(600 * dice.uniform(0.9, 1.1)) for _ in menus)
print("worst second, same life:  ", max(same.values()), "rebuilds")
print("worst second, with jitter:", max(spread.values()), "rebuilds")
```
One line of code, and the wall becomes a ripple. This random part is called **jitter**. Use it wherever many machines have the same clock: lives of copies, nightly jobs, [repeated attempts](@timeouts-retries).
:::

::: gadbad It is 12:30, and the cache is new
Gadbad restarts the cache at the lunch peak. It comes back healthy, fast and **empty**. Of 50,000 reads a second, the database normally sees 2,500 and can carry 8,000. What happens, and why does it not get better by itself?
---
All 50,000 go to Ledger. It cannot finish them, so they time out, the pages are never built, and nothing is ever put into the cache. The cache stays empty *because* the store is overloaded, and the store is overloaded *because* the cache is empty. Such a state feeds itself, and removing the first cause does not end it.

```arch alt="Of 50,000 reads a second, a gate in front of the store lets 6,000 through. The rest gets an old copy or a polite answer. A second cache helps to fill the first one." gx=60
a*3: app "Services" "50,000 a second" @0,0.5
s: cache "Sticky" "empty" @1,0
v: shield "Limit" "6,000 a second" @1,1
d: db "Ledger" "can do 8,000" @2,1
o: cache "Second Sticky" "still warm" @2,0
a -> s "1"
a -> v "2: on a miss"
v -> d
s ~> o "3: ask the neighbour"
```
What saves you: a **limit** in front of the store, so that it can finish what it accepts, and each finished page is one miss less. A quick, polite "try again in a minute" for the rest. And better, do not start empty: fill the most popular keys *before* the cache gets traffic (**warm-up**), or let the new cache copy from a neighbour that is still warm. Facebook did this with a whole new cluster, and was back at full strength in hours and not in days.
:::

## Questions without an answer | penetration | a missing thing must be cached as missing

`GET /menus/99999999`. There is no such kitchen. The cache holds nothing, the database finds nothing, nothing is stored, and the next one asks again. A broken app or a nosy script can send thousands of these, and *each one* passes the cache.

```flow alt="A number is checked in three stages. If it cannot be a valid number, answer 400. If the cache says that it does not exist, answer 404. If the Bloom filter says certainly not, answer 404. Only then ask the database." gy=30
a: ask "Can this be\na real number?" @0,0
b: ask "Does the cache\nsay anything?" @0,1
c: ask "Does the filter say\n\"perhaps\"?" @0,2
d: ok "Ask Ledger" "and keep the answer, also a no" @0,3
x: err "400" "not a number of ours" @1,0
y: end "The answer, or 404" @1,1
z: err "404" "certainly not there" @1,2
a -> x "no"
a -> b "yes"
b -> y "yes"
b -> c "no"
c -> z "no"
c -> d "yes"
```

**Negative caching** keeps the *no* as an entry of its own, with a short life. Short, because kitchen 1001 may open in five minutes. If somebody asks for a different made-up number each time, this only fills your cache with rubbish. Then a [Bloom filter](@lsm-trees) of all real ids is better. For 20,000 kitchens at ten bits each it is 25 kB, and it knows for certain what does *not* exist. (It must hear of each new kitchen, or it will deny it.)

::: trade Which cure for which pain?
- Jitter | one line, and no more walls | some copies live a little shorter or longer than planned | always
- Single flight | the store sees one question for each key and server | the others wait, and fail together | a few popular keys that take long to build
- Serve stale | nobody waits, and it survives a broken store | old answers | almost everything except money and permissions
- Never expire, a job renews | the reader never misses | a job that must not stop, and work for keys nobody reads | a small known set: start page, top 100
- Limit in front of the store | the store survives anything | some people are sent away | always, as the last wall
:::

::: bhola New menu at twelve sharp
"On Friday at 12:00:00 the festival menu starts. In **all** kitchens. Not a minute later!" Your colleague wants to delete all 20,000 cached menus at noon. What do you say?
---
That is an avalanche with an invitation. At ten cities, noon is the moment with 50,000 reads a second.

Put the change into the *data* and not into the clock: each cached menu holds both versions, `until 12:00` and `from 12:00`, and the reader takes the right one by looking at the time. The copies are renewed during the morning, one by one, and at noon nothing happens at all. Nothing is what you want to happen at noon.
:::

::: draw The five walls
From memory: draw the way of one request from the customer to Ledger, and mark every place where you can stop it from being the thousandth equal question.
---
```arch alt="Browser with its own copy, CDN, the service with single flight, the cache with jitter and old copies, and a limit before the database." gy=50
c: client "Browser" "own copy" @0,0
n: cdn "CDN" "may show old" @1,0
a*3: app "Service" "single flight" @2,0
s: cache "Sticky" "jitter, old copies,\nthe no's" @3,0
v: shield "Limit" "so many at a time" @2,1
d: db "Ledger" @3,1
c -> n
n -> a
a -> s
a -> v "still a miss"
v -> d
```
Did you have the browser? The cheapest question is the one that never leaves the phone.
:::

::: quiz A page is asked for 2,000 times a second and takes half a second to build. Its copy ends. How many requests build it, with no protection, if the store does not even slow down?
- [ ] 1
- [ ] 500
- [x] 1,000
---
Everybody who arrives in the half second before the first result is ready: 2,000 × 0.5. With single flight it would be one for each server.
:::
