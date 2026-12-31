---
title: "Caching: keep the answer near"
key: Cache
lead: Most questions have been asked before. A cache keeps recent answers close to the person who asks, and pays for that speed with one risk: the answer may be old.
hook: "Sticky answers from a note on the wall. Ledger has to walk to the shelf. The note is quick, and nobody promised it is still true."
links: "latency: the numbers that make a cache worth it; cache-trouble: what goes wrong when many people ask at the same moment; replication: a copy that is kept up to date by its owner; cdn: the same idea, one street from the customer; proxy: the class design of a cache in front of something slow"
terms: "cache = a small, fast place that keeps copies of answers; hit = the answer was in the cache; miss = it was not, and the real store had to work; hit ratio = hits divided by all questions; TTL = time to live, how long a copy may be used; eviction = throwing a copy out to make room"
docs: "Caching challenges and strategies, Amazon Builders' Library | https://aws.amazon.com/builders-library/caching-challenges-and-strategies/; Scaling Memcache at Facebook, NSDI 2013 | https://www.usenix.org/system/files/conference/nsdi13/nsdi13-final170_update.pdf; Key eviction, Redis documentation | https://redis.io/docs/latest/develop/reference/eviction/"
---
```scene alt="At night in the city, a customer asks for the menu. Sticky, a yellow note with a face, holds out the menu at once. Ledger, a round database with glasses, is still walking with a book far behind."
const g=night({moon:430}); person(60,g,{i:0,look:'r',pose:'point',say:"Today's menu?"}); sticky(205,g,{look:'l',fast:1,pose:'give',mood:'happy',hold:'menu'}); ledger(385,g,{look:'l',mood:'worried',pose:'carry',say:'Coming...'});
```

::: why
Two facts make a cache possible. First, **distance costs time**: reading from the memory of the machine you are on is thousands of times faster than asking another machine and its disk. Second, **people ask for the same things**: at lunch, half the city looks at the same twenty menus. So a small, near, fast place that keeps only the popular answers can carry most of the load.

One more fact makes it dangerous. A copy does not know when the original changes.
:::

::: talk
bhola proud: Nine hundred people opened the menu this minute!
ledger dizzy: And I fetched the same page nine hundred times.
juhi: Sticky, could you remember it?
sticky happy: Already did. Ask me anything. Ask me twice!
gadbad grin: Ask it whether the paneer is sold out.
:::

## Look near first | look aside | cache first, store on a miss, then save a copy

The most common way is called **cache-aside**. The application looks in the cache. On a hit it is finished. On a miss it asks the store, and leaves a copy for the next person.

```seq alt="A sequence of messages. First request: the app asks the cache, misses, reads the database, saves a copy and answers. Second request: the cache answers directly."
actors: c "Customer" client, app "Menu service" app, s "Sticky" cache, db "Ledger" db
c -> app: GET /menus/7
app -> s: menu:7?
s --> app: nothing here
app -> db: select ... where id = 7
db --> app: the menu
app -> s: keep menu:7 for 60 s
app --> c: the menu, 24 ms
... somebody else asks
c -> app: GET /menus/7
app -> s: menu:7?
s --> app: the menu
app --> c: the menu, 2 ms
```

```py run as=aside hl="saved = || if saved || return saved || fresh = || cache[kitchen] = || return fresh"
class Ledger:
    reads = 0

    def menu(self, kitchen: int) -> str:
        Ledger.reads += 1
        return f"menu of kitchen {kitchen}"


cache: dict[int, tuple[str, float]] = {}
TTL = 60.0


def menu(db: Ledger, kitchen: int, now: float) -> str:
    saved = cache.get(kitchen)
    if saved and saved[1] > now:
        return saved[0]
    fresh = db.menu(kitchen)
    cache[kitchen] = (fresh, now + TTL)
    return fresh


db = Ledger()
for second in range(120):
    menu(db, kitchen=7, now=float(second))
print("120 questions,", Ledger.reads, "walks to the shelf")
```

The clock is passed in, so that the example can jump through two minutes. Real code would use `time.monotonic()`.

## What a hit is worth | hit ratio | share of questions that never reach the store

The number to watch is the **hit ratio**. With a hit costing 1 ms and a miss costing 21 ms, this is the average:

```chart x="hit ratio, %" y="average answer time, ms" alt="A straight line falls from 21 milliseconds at a hit ratio of zero to 1 millisecond at one hundred percent." h=260
fn y 0..100: (x*1 + (100-x)*21)/100 "average"
at x 90 "90%: 3 ms"
```

Look at the store instead of the customer, and the last few percent matter most. Going from 90% to 95% looks small, yet it **halves** what the store has to do: from 10 questions in a hundred to 5. It works the other way round too. If a cache that catches 95% falls away, the store suddenly gets twenty times its usual traffic.

::: sim cache How big does a cache have to be?
Dabba has 1,000 kitchens, and a few of them are very popular. Change the size of the cache and see how many questions it catches.
:::

## Old answers | TTL | every copy needs a last day

When Bhola changes a price, the copy is wrong until it goes away. There are three usual answers, and most systems use the first together with one of the others.

::: trade When does a copy leave the cache?
- Let it expire (TTL) | nothing to build, and every mistake heals by itself | the answer can be old for the whole TTL | a minute of old menu hurts nobody
- Delete it on every write | the next reader gets the new value | every place that writes must remember to delete | prices, stock, permissions
- Write through the cache | the cache is filled, and as fresh as the last write | each write waits for two places, and you keep things nobody reads | the thing just written is read at once
:::

Why delete the copy, and not put the new value in? Because two writers can overtake each other, and then the older value may stay in the cache for good. Deleting has no such order: the next reader fetches what is true now. Facebook gives this reason in its paper on Memcache: a delete can be repeated safely.

::: gadbad Two at the same moment
A reader misses and reads the old price, 120, from Ledger. Before it can save the copy, Bhola writes 140 and deletes the cached entry. Then the slow reader saves its 120. What does the cache say now, and for how long?
---
```seq alt="The reader reads the old price, the writer updates and deletes, then the reader saves the old price." still
actors: r "Reader" app, s "Sticky" cache, db "Ledger" db, w "Writer" app
r -> s: price?
s --> r: nothing
r -> db: read
db --> r: 120
w -> db: set 140
w -> s: delete price
r -> s: save 120
note s: wrong, until the TTL ends
```
It says 120, although the delete was done correctly. Without a TTL it would say so **for ever**. That is why a TTL belongs on every entry, even when you delete on writes. Facebook closes the gap with a *lease*: on a miss the cache hands out a token, a delete makes the token worthless, and a save without a good token is refused.
:::

## Making room | eviction | full cache: somebody has to leave

A cache is small on purpose, so it is soon full. The usual rule is **LRU**: throw out what was used longest ago. It works because what was asked for a minute ago is likely to be asked for again.

```cells alt="A cache with four places. Menu 4 was used longest ago and leaves when menu 9 comes in."
before | 7 {y} | 2 {y} | 5 {y} | 4 {r}
after | 9 {g} | 7 {y} | 2 {y} | 5 {y}
> most recently used on the left; menu 4 had to go
```

Redis does not keep the exact order, because that would cost memory for every key. It looks at a few keys taken at random and throws out the one used longest ago, which comes close. You will build the exact version yourself in [the LRU cache design](@o-lru).

::: trap A cache that must not be empty
If the system only works when the cache is warm, the cache is no longer an extra. It has become a second database that forgets. Ask before you add one: *can the store survive a morning on which the cache starts empty?* If not, you need more store, or a way to [let people in slowly](@backpressure).
:::

::: draw The menu page
Draw the boxes for Dabba's menu page: the customer's phone, the load balancer, the servers, a cache and the database. Then mark with a number the order in which they are asked, once for a hit and once for a miss.
---
```arch alt="The customer app reaches the load balancer, then the menu service. The service asks the cache first and the database only on a miss."
c: client "Customer app" @0,0
g: gate "Gate" "load balancer" @1,0
a*3: app "Menu service" @2,0
s: cache "Sticky" "menus, 60 s" @3,-0.6
d: db "Ledger" "menus" @3,0.6
c -> g "1"
g -> a "2"
a -> s "3: every time"
a -> d "4: only on a miss"
```
The arrow to the database is the one to keep thin. Notice what is missing: Sticky has no arrow to Ledger. In cache-aside the two never talk, and the application is the one who keeps them in step.
:::

::: exercise Count hits and misses
Write a class `Counter` that wraps a `load` function, keeps at most `size` answers, throws out the least recently used one, and can tell its hit ratio.
---
```py run
from collections import OrderedDict
from collections.abc import Callable


class Counter:
    def __init__(self, load: Callable[[str], str], size: int) -> None:
        self._load, self._size = load, size
        self._kept: OrderedDict[str, str] = OrderedDict()
        self.hits = self.asked = 0

    def get(self, key: str) -> str:
        self.asked += 1
        if key in self._kept:
            self.hits += 1
            self._kept.move_to_end(key)
            return self._kept[key]
        value = self._kept[key] = self._load(key)
        if len(self._kept) > self._size:
            self._kept.popitem(last=False)
        return value

    @property
    def ratio(self) -> float:
        return self.hits / self.asked


menus = Counter(load=str.upper, size=2)
for name in ["idli", "dosa", "idli", "vada", "dosa", "idli"]:
    menus.get(name)
print(f"{menus.hits} of {menus.asked} were hits: {menus.ratio:.0%}")
```
Only the second *idli* is a hit. With `size=3` there would be three hits, and nothing would ever be thrown out: the cache is as large as the menu.
:::

::: quiz A cache catches 90% of the questions. You improve it to 95%. What happens to the database?
- [ ] It gets about 5% less work
- [x] It gets half as much work as before
- [ ] Nothing, because the cache does the work
---
The database sees only the misses. They fall from 10 in a hundred to 5 in a hundred, and that is half.
:::
