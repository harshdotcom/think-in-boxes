---
title: "Consistent hashing: move little when machines come and go"
key: Consistent hashing
lead: "A rule that tells everybody, without asking, which machine owns a key. When a machine joins or dies, only its own share of the keys changes hands, and everything else stays where it is."
hook: "Three machines sit around a round table. A key lands somewhere on the edge and belongs to the next one clockwise. If one stands up and leaves, only its own keys look for a new neighbour."
links: "sharding: the other calm way, a fixed number of parts that move as a whole; cache-trouble: what happens to the store when most copies are suddenly in the wrong place; quorums: the next machines on the ring hold the copies; load-balancing: the same rule sends a customer always to the same server; hot-keys: no ring can split a single key"
terms: "consistent hashing = a way to assign keys to machines in which a change of machines moves only about one share of the keys; hash ring = the numbers of a hash laid out as a circle; virtual node = one of many places that a machine has on the ring, also called token; rendezvous hashing = every machine gets a score for the key and the highest score owns it; bounded load = a full machine passes the key on to the next one"
docs: "Consistent Hashing and Random Trees, Karger et al., STOC 1997 | https://people.csail.mit.edu/karger/Papers/web.pdf; Dynamo, SOSP 2007 | https://www.cs.princeton.edu/courses/archive/fall15/cos518/papers/dynamo.pdf; Using Name-Based Mappings to Increase Hit Rates (rendezvous hashing), 1998 | https://www.cs.ucr.edu/~ravi/Papers/Jrnl/HRW98.pdf; Consistent Hashing with Bounded Loads, Google Research 2017 | https://research.google/blog/consistent-hashing-with-bounded-loads/"
---
```scene alt="Three yellow caches named A, B and C stand around a large ring. A lunch box with the label menu 7 sits on the edge of the ring, and an arrow leads clockwise to cache B. Juhi points at it."
const g=night({moon:0}); circle(285,136,92,{c:'y'}); circle(285,136,78,{c:'soft'}); sticky(285,80,{look:'r',k:.72,label:0}); text(285,26,'A',{size:17,b:1}); sticky(374,204,{look:'l',k:.72}); text(414,190,'B',{size:17,b:1}); sticky(196,204,{look:'r',k:.72}); text(156,190,'C',{size:17,b:1}); dabba(368,110,{k:.95,code:'7',c:'g'}); arrow([392,100],[394,146],{bend:-.25,c:'g'}); juhi(66,g,{look:'r',pose:'point',mood:'happy',say:'7 belongs\nto B.'});
```

::: why
With several caches or stores, everybody must know which machine has which key. Asking a central list costs a message each time. A **calculation** costs nothing: take a hash of the key and turn it into a machine. All servers calculate the same, so they agree without speaking.

The trouble is that the number of machines is part of the calculation. When it changes, the answer changes, and for nearly all keys. So we want a calculation in which the *other* machines hardly matter: if one goes, only its keys should notice.
:::

::: talk
juhi: Hash the key, modulo 4. Four caches, everybody has a quarter.
sticky proud: I know where everything is!
gadbad grin: *(takes one away)*
sticky dizzy: I know where nothing is.
:::

## Why "modulo" breaks | hash % n | with n + 1 machines, nearly every key moves

```cells alt="Twelve keys with hash values 0 to 11. Modulo 4 and modulo 5 give the same machine only for the first four and for no other shown key." cw=38
hash | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11
% 4 | 0 {g} | 1 {g} | 2 {g} | 3 {g} | 0 {r} | 1 {r} | 2 {r} | 3 {r} | 0 {r} | 1 {r} | 2 {r} | 3 {r}
% 5 | 0 {g} | 1 {g} | 2 {g} | 3 {g} | 4 {r} | 0 {r} | 1 {r} | 2 {r} | 3 {r} | 4 {r} | 0 {r} | 1 {r}
> green: the key stays where it was.   In every 20 hash values, only the first 4 stay
```

Going from `n` to `n + 1` machines, only one key in `n + 1` stays. The best possible would be the opposite: only one in `n + 1` *moves*, namely what the new machine should get.

::: predict Ten caches answer 50,000 reads a second and catch 95% of them. One cache dies. How many reads a second reach the database, with modulo, and with a rule that moves only the dead machine's keys? (In [cache trouble](@cache-trouble), Ledger could do 8,000.)
---
```py run
READS, HIT = 50_000, 0.95


def on_store(lost: float) -> float:
    return READS * (1 - HIT * (1 - lost))


print(f"before            {on_store(0):8,.0f}")
print(f"modulo 9          {on_store(0.9):8,.0f}")
print(f"only one in ten   {on_store(0.1):8,.0f}")
```
From 10 to 9 machines, nine keys in ten are looked for in the wrong place. **One** dead cache then looks like **nine** dead caches, and the database drowns. With the better rule it has a hard minute and survives.
:::

## The ring | clockwise | a key belongs to the next machine clockwise

David Karger and his colleagues solved this at MIT in 1997, for caches of web pages. Take all values of the hash as a circle: after the largest number comes 0 again. Put the **machines** on it, each at the hash of its name. Put the **keys** on it as well. A key belongs to the first machine you meet when you walk clockwise.

```ring alt="A ring with machines A at 60, B at 170 and C at 290 degrees. Each owns the arc before it. Menu 7 at 110 degrees belongs to B, menu 2 at 330 and menu 9 at 20 belong to A, menu 4 at 230 belongs to C."
arc 290 420 b "A's keys"
arc 60 170 g "B's keys"
arc 170 290 o "C's keys"
node "A" 60 b
node "B" 170 g
node "C" 290 o
key "menu 9" 20
key "menu 7" 110
key "menu 4" 230
key "menu 2" 330
```

Now machine D joins, between A and B. It takes over the piece of the arc in front of it, and that piece came from **one** machine, B. No key moves between A, B and C. If D dies later, exactly these keys go back.

```ring alt="The same ring with D at 130 degrees. D owns the arc from A to D, which belonged to B before. Menu 7 at 110 degrees moved to D. All other keys stayed."
arc 290 420 b
arc 60 130 y "now D's"
arc 130 170 g
arc 170 290 o
node "A" 60 b
node "D" 130 y
node "B" 170 g
node "C" 290 o
key "menu 9" 20
key "menu 7" 110
key "menu 4" 230
key "menu 2" 330
```

In code it is a sorted list and a [binary search](@indexes):

```py run as=ring type hl="self.places = sorted( || i = bisect_right || self.places[i % len(self.places)]"
from bisect import bisect_right
from hashlib import md5


def spot(text: str) -> int:
    return int(md5(text.encode()).hexdigest()[:16], 16)


class Ring:
    def __init__(self, machines: list[str], places: int) -> None:
        self.places = sorted(
            (spot(f"{m}/{i}"), m) for m in machines for i in range(places)
        )
        self.spots = [s for s, _ in self.places]

    def owner(self, key: str) -> str:
        i = bisect_right(self.spots, spot(key))
        return self.places[i % len(self.places)][1]
```

The `%` in the last line closes the circle: behind the last machine comes the first. What is `places`? That is the next section.

## Many places for each machine | virtual nodes | more places: even parts, and many helpers when one dies

Three points thrown at a circle by chance rarely cut it into equal pieces. And there is something worse: when a machine dies, **one** neighbour gets all of its load. The cure for both is to put each machine on the ring many times, at the hashes of `A/0`, `A/1`, `A/2` and so on. These places are called **virtual nodes**.

```py run after=ring
from collections import Counter

keys = [f"menu:{i}" for i in range(5_000)]
print("places  fullest  moved to an 11th   (average of 20 rings)")
for places in (1, 10, 100, 500):
    full = moved = 0.0
    for r in range(20):
        eleven = [f"ring{r}-cache{i}" for i in range(11)]
        old, new = Ring(eleven[:10], places), Ring(eleven, places)
        has = Counter(map(old.owner, keys))
        full += max(has.values()) / 500 / 20
        moved += sum(old.owner(k) != new.owner(k) for k in keys) / 100_000
    print(f"{places:6} {full:7.2f}x {moved:12.1%}")
```

With one place each, the fullest of ten machines has about three times its fair share. With 100 places it comes close to fair. An eleventh machine should get 1/11, which is 9.1%. With one place, luck decides how much it takes. With many places, it takes about that.

```chart x="places on the ring for each machine" y="typical distance from a fair share, %" h=250 max=100 alt="The typical distance from a fair share falls from 100 percent at one place to 10 percent at 100 places and changes little after that." cap="About 1 divided by the square root of the number of places, when there are many machines."
fn b 1..200: 100/sqrt(x) "luck of the places"
at x 100 "10%"
```

::: sim ring Add a machine, take one away
Begin with one place for each machine and look at the shares. Then give each one 100 places. Now let Gadbad take one, and compare the two numbers it reports: what moved on the ring, and what "hash modulo" would have moved.
:::

::: gadbad The falling row
Ten caches, each with **one** place on the ring, each busy to 60%. Gadbad stops cache 3. Follow the load. What happens after ten seconds, and after twenty?
---
All of cache 3's keys go to the next one clockwise, cache 8. It now has 60 + 60 = 120% to do, so it falls over. Its keys *and* those of cache 3 go on to the next one: 180%. That one falls faster. The ring collapses like a row of dominoes, although nine healthy machines could have shared the load easily: 60% × 10 / 9 = 67% each.

```strip alt="Two panels. First, one cache takes the whole load of its dead neighbour and is dizzy. Second, the load of the dead one is shared by three others, who stay calm."
cap: One place each: a single neighbour gets it all.
const g=night({y:200,moon:0}); box(28,g-62,60,62,'',{fill:'dark'}); cross(58,g-30); arrow([92,g-56],[128,g-70],{c:'r'}); sticky(166,g,{mood:'dizzy',look:'l'}); text(166,g-92,'120%',{size:20,c:'r',b:1}); sticky(250,g,{mood:'worried',look:'l',k:.9});
---
cap: Many places: everybody gets a little of it.
const g=night({y:200,moon:0}); box(20,g-56,50,56,'',{fill:'dark'}); cross(45,g-28); for(const x of [118,190,262]) { sticky(x,g,{mood:'calm',look:'l',k:.86}); text(x,g+21,'67%',{size:17,c:'g',b:1}); arrow([46,g-62],[x,g-80],{bend:-.22,c:'soft'}); }
```
With many places, the neighbours of cache 3's hundred places are all the others, in turn.
:::

::: bhola "The new machines are twice as large"
"I bought four new ones, with double the memory. The old ones are still good. But please, no half-empty new machines!"
---
Give each new machine **twice as many places** on the ring. It then owns about twice as many keys. That is all, and it is why the number of places belongs to the machine and is not one constant for the system. Amazon names this as a reason for virtual nodes in the [Dynamo](@choose-store) paper. You can also use it to bring in a new machine slowly: 10 places today, 100 tomorrow.
:::

::: deep Why not a million places?
Every server keeps the list of all places in memory and searches it, that is still cheap. The real price appears when the ring holds **copies**. A store with three copies puts each key on the next three *different* machines clockwise. With one place each, a machine shares its data with few others. With 256 places, it shares something with *every* other machine. Then whichever two machines die together, some keys have lost two of their three copies.

So stores choose small numbers, and place them with care and not by chance. The Cassandra manual describes 4 places as a healthy mix for clusters that will grow beyond 30 machines, and warns about 16 above 50. For a cache, where nothing is lost, hundreds are fine. Dynamo went one step further and in the end cut its ring into **equal, fixed** pieces, which the machines share among them. Look closely: that is the same as the [logical shards](@sharding) of the last lesson.
:::

## Without a ring | rendezvous | every machine gets a score, the highest one wins

There is another idea from the same years, and it is even shorter. For each key, let every machine throw a die that is **always the same** for this pair: the hash of key and name together. The highest number owns the key.

```chart y="score for menu 7" alt="Five bars with scores for the key menu 7. Cache C has the highest score with 91, so it owns the key. Cache A is second with 77." h=230 max=100 cap="C owns menu 7. If C dies, A is next. No other score has changed, so no other key moves."
bar "cache A" 77 b "77, second"
bar "cache B" 12 n "12"
bar "cache C" 91 y "91, owner"
bar "cache D" 45 n "45"
bar "cache E" 60 n "60"
```

If a machine that did *not* win goes away, nothing changes for this key. If the winner goes, the second one takes over, and for other keys it is another second. So the load of a dead machine is spread evenly, without any virtual nodes. David Thaler and Chinya Ravishankar published this in the 1990s as **highest random weight**. Today it is mostly called **rendezvous hashing**.

::: exercise Write it in four lines
Write `owner(key, machines)` with rendezvous hashing. Then check with 20,000 keys that taking away one of ten machines moves only its own keys, and see how many each of the others gets.
---
```py run after=ring
from collections import Counter


def best(key: str, machines: list[str]) -> str:
    return max(machines, key=lambda m: spot(f"{m}|{key}"))


ten = [f"cache-{i}" for i in range(10)]
nine = [m for m in ten if m != "cache-3"]
moved: list[tuple[str, str]] = []
for i in range(20_000):
    old, new = best(f"menu:{i}", ten), best(f"menu:{i}", nine)
    if old != new:
        moved.append((old, new))
print("moved from:", dict(Counter(a for a, _ in moved)))
print("moved to:  ", sorted(Counter(b for _, b in moved).values()))
```
The price is in the word `max`: it calculates a hash for **every** machine at every question. For 10 or 50 machines nobody notices. For 5,000 you want the ring, with its binary search.
:::

::: trade Which rule finds the machine?
- Hash modulo n | one line, very even | nearly everything moves when n changes | n never changes, as with a fixed number of logical shards
- Ring with virtual nodes | little moves, sizes can differ, the next ones hold the copies | a list to keep, never quite even | caches and stores in which machines come and go
- Rendezvous | almost no code, even, the load of a dead one is spread | work grows with the number of machines | up to some hundreds of machines
- Jump hash (Google, 2014) | five lines, no memory, very even | machines are only numbers, and only the **last** one can leave | shards that are numbered and have followers of their own
- A table of parts | you decide everything by hand | somebody must keep and hand out the table | databases, see [sharding](@sharding)
:::

::: trap Two servers with two different lists
The rule needs no messages, but it needs one thing: **the same list of machines everywhere**. For some seconds after a change, server 1 knows about cache D and server 2 does not. Server 1 saves the new price at D. Server 2 reads the old one at B. In a cache, a [short life](@caching) heals this. In a store it would be a lost write, so there the list itself is kept with great care, by [consensus](@consensus) or by messages between the machines.
:::

## Full is full | bounded load | if it is full, go on to the next

A ring shares the **keys** out evenly, not the **questions**. If menu 7 is loved by everybody, its owner has a bad day. In 2016 researchers at Google added one rule: no machine may have more than, say, 1.25 times the average load. If the owner is full, the key goes on to the next machine clockwise that has room. Vimeo put this into the load balancer HAProxy and reported that it cut the bandwidth of its caches by a factor of almost 8.

It works where every machine **can** answer, such as caches. In a store, the next machine does not have the data. What to do there is the next lesson: [hot keys](@hot-keys).

::: draw Three copies on the ring
Draw a ring with machines A, B, C, D and E, one place each. The store keeps **three** copies of each key, on the owner and the next ones. Mark a key between A and B, and where its copies are. Now B dies: who answers, and who needs a new copy?
---
```ring alt="A ring with five machines. The key lies between A and B, so B is the owner and C and D hold the other copies."
arc 20 92 r
node "A" 20 n
node "B" 92 r "copy 1"
node "C" 164 g "copy 2"
node "D" 236 g "copy 3"
node "E" 308 y
key "order 77" 55
```
B, C and D have it. When B is gone, C and D can still answer. The rule now says "C, D, E", so **E** gets a new copy, and it can fetch it from C or D. Nobody had to be told a new address: everybody who knows that B is dead calculates the same three names.
:::

::: quiz Four stores use a ring with many virtual nodes. A fifth one joins. What happens to the keys?
- [ ] About four fifths move, as with modulo
- [x] About a fifth moves, all of it to the new store
- [ ] About a fifth moves, from everybody to everybody
---
A key changes its owner only if the new machine has slipped in between the key and its old owner. So the new machine can only take, and between the old ones nothing moves.
:::
