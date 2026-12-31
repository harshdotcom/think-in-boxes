---
title: "Hot keys: when everybody wants the same one"
key: Hot key
lead: "Sharding spreads the keys. It cannot spread one key. When a single menu, counter or film star gets most of the attention, one machine burns while the others sleep, and more machines do not help."
hook: "Four Ledgers, a fair share of the names for each. And today the whole city asks for one name."
links: "sharding: even parts are only half of the work; caching: a second small cache in front of the first; cache-trouble: single flight, used again here; sketches: how to count millions of keys in a few kilobytes; fan-out: the same trouble with the followers of a star; d-tickets: a sale in which everybody wants the same seats"
terms: "hot key = one key that gets far more traffic than its machine can take; hot partition = a shard that is overloaded because of what lives on it; Zipf's law = in many lists of popularity, the second gets half as much as the first and the third gets a third; salting = adding a small number to a key, so that one key becomes several; local cache = a small cache inside each server, also called L1 or near cache; heavy hitter = a key that makes up a large share of all traffic"
docs: "How Discord stores trillions of messages, 2023 | https://discord.com/blog/how-discord-stores-trillions-of-messages; Partition keys and their limits, DynamoDB | https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-partition-key-design.html; Write sharding, DynamoDB | https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-partition-key-sharding.html; Client-side caching, Redis | https://redis.io/docs/latest/develop/reference/client-side-caching/"
---
```scene alt="Four databases stand in a row. Six people crowd around the second one, which is dizzy. The other three are asleep or bored."
const g=night({moon:30}); ledger(50,g,{mood:'sleep',k:.8}); ledger(370,g,{mood:'sleep',k:.8}); ledger(442,g,{mood:'calm',look:'l',k:.8}); for(const [x,i,l] of [[112,0,'r'],[146,1,'r'],[284,2,'l'],[318,3,'l']]) person(x,g,{i,look:l,k:.82,pose:'point',mood:'happy'}); ledger(215,g,{mood:'dizzy',k:1.05,say:'All of you\nfor menu 7?'});
```

::: why
A [shard key](@sharding) or a [ring](@consistent-hashing) decides where a key lives, and it lives in one place. That is the whole point: everybody finds it without asking. But people do not love all things equally. In lists of popularity the first is often far ahead of the tenth, and the tenth far ahead of the thousandth.

So the *keys* can be spread perfectly while the *work* is not. And since a single key cannot be cut by the rule that places keys, you must change something about the key itself: make copies of it, cut it into pieces by hand, or stop the questions before they arrive.
:::

::: talk
bhola: The menu server is slow. Buy ten more!
juhi think: Then we have ninety-nine that sleep, and one that is slow.
sticky dizzy: It is me. I have menu 7.
:::

## How uneven is it? | Zipf | the first alone can be a tenth of everything

A rough rule for popularity is **Zipf's law**: the second is asked for half as often as the first, the third a third as often, and so on. Real lists differ, but the shape comes back again and again.

```chart x="place in the list of popularity" y="share of all questions, %" ylog h=250 alt="On a scale that grows by tens, the share falls from almost 10 percent for the first menu to 1 percent for the tenth and 0.1 percent for the hundredth." cap="Zipf's law for 20,000 menus. The scale on the left grows tenfold with each step."
fn y 1..100: 9.54/x "share of one menu"
at x 10 "place 10: 1%"
```

::: predict 20,000 menus follow this law. At ten cities people ask 50,000 times a second, and 100 cache machines share the menus fairly. How many questions does an average machine get? And the one that has the most loved menu?
---
```py run
shares = [1 / place for place in range(1, 20_001)]
total = sum(shares)
first = shares[0] / total
print(f"the first menu: {first:.1%} of all questions")
print(f"an average machine: {50_000 / 100:,.0f} a second")
print(f"the machine of menu 1: {50_000 * first:,.0f}, and its other menus")
print(f"with 200 machines:     {50_000 * first:,.0f}, and its other menus")
```
The unlucky machine has about ten times the average. With twice as many machines, the average halves, and the hot one stays as hot as it was.
:::

Every store has a limit for one place. DynamoDB writes its limits down: a partition can do **3,000** reads of up to 4 kB (twice as many if they may be slightly old) and **1,000** writes of up to 1 kB a second. Ten thousand partitions do not change that for a single key.

## See it first | find it | one machine red, and which key? count with few counters

The sign is always the same: the *average* of all machines looks calm, and **one** machine is at its limit. So look at the highest one, never only at the average. Then you need the name of the key. To count every key would need as much memory as the keys themselves. There is a beautiful trick with a fixed number of counters:

```py run type hl="self.count[key] += 1 || elif len(self.count) < self.size || self.count[k] -= 1"
import random
from collections import Counter


class Loudest:
    """Finds every key with more than 1/(size+1) of the traffic."""

    def __init__(self, size: int) -> None:
        self.size, self.count = size, Counter[int]()

    def see(self, key: int) -> None:
        if key in self.count:
            self.count[key] += 1
        elif len(self.count) < self.size:
            self.count[key] = 1
        else:  # nobody has room: everybody loses one
            for k in list(self.count):
                self.count[k] -= 1
                if self.count[k] == 0:
                    del self.count[k]


random.seed(7)
weights = [1 / place for place in range(1, 20_001)]
stream = random.choices(range(1, 20_001), weights, k=200_000)
loud = Loudest(size=50)
for menu in stream:
    loud.see(menu)
print("found with 50 counters:", loud.count.most_common(5))
print("true counts:           ", Counter(stream).most_common(5))
```

The counts it keeps are too low, because everybody loses one now and then. A quiet key can also be on the list by luck, so check the names. But no loud key is missing. Why? Each time everybody loses one, 51 votes disappear together: one from each of the 50, and the new one. That can happen at most `n / 51` times. A key with more votes than that must be left over. (This is the algorithm of Misra and Gries, from 1982.)

You often do not have to build it. DynamoDB can report the keys that are used or slowed down most, and Redis has a command, `HOTKEYS`, since version 8.6. For everything else, write down one request in a hundred. A loud key is loud in the sample too.

## Hot to read | read | copies nearer to the reader

Many people read the same thing: a menu, a profile, a match result. Reading is the kinder half, because a value can be copied. Follow the questions for menu 7 on the day of a festival:

```arch alt="In three steps: 40,000 questions a second hit one cache machine. Then each of 40 servers keeps the menu for one second, so about 40 a second reach the cache. The other way: the menu is stored under five names on five machines." gx=100
step "40,000 questions a second for menu 7. All go to the one cache machine that owns it, and it can do 20,000."
u: client "40,000 a second" @0,1
a*3: app "40 servers" @1,1 {till=1}
s1: cache "Cache 3" "menu 7: too much" @2,1 {hot till=1}
u -> a {till=1}
a -> s1 "40,000" {till=1}
step "Each server keeps menu 7 in its own memory for one second. Now each server asks at most about once a second."
b*3: app "40 servers" "menu 7, for 1 s" @1,1 {c=y till=2}
s2: cache "Cache 3" "menu 7: bored" @2,1 {till=2}
u -> b {till=2}
b -> s2 "about 40" {till=2}
step "The other way, if even one second is too old: store it under five names. Each question takes one of them at random."
d*3: app "40 servers" "keep nothing" @1,1
c1: cache "menu:7#1" "8,000 a second" @2,0
c2: cache "menu:7#2" "8,000 a second" @2,1
c3: cache "menu:7#5" "8,000 a second" @2,2
u -> d
d -> c1
d -> c2
d -> c3
```

**A cache inside each server.** From 40,000 to about 40, if each server lets only one question go at a time. No other cure is nearly as strong, because the *same* server asks for the *same* key a thousand times a second. The price is a value that is up to a second old, and different servers may show different prices for that second. Keep only the loud keys, or the memory fills with quiet ones. Redis can also send a message to the servers when a key changes. Its manual asks you to empty the local cache whenever that connection is lost, since you do not know what you have missed.

**Several names.** `menu:7#1` to `menu:7#5` lie on different machines, because their hashes differ. A reader takes one at random. A writer must change all five.

**One goes, the others wait.** You know [single flight](@cache-trouble). It becomes much stronger if all questions for one key arrive at the *same* server. Discord does this in front of its message store. When a large server announces something to everyone, thousands open the same channel in the same second.

```seq alt="Three people open the same channel. The router sends all three to the same data service by the hash of the channel. The service asks the database once and answers all three."
actors: u "Three people" client, d "Data service" app, db "Database" db
u -> d: channel 81?
d -> db: channel 81?
u -> d: channel 81?
u -> d: channel 81?
note d: two more wait for the same answer
db --> d: the messages
d --> u: three answers, one query
```

They wrote in 2023 that before this, a hot partition often made their **whole** cluster slow. That is typical: everybody waits for the one, and the waiting ones hold connections.

## Hot to write | write | cut the key into pieces, and add them up

Now everybody **changes** the same thing: a counter of likes, a stock, the number of orders today. A local copy does not help, since every change must be kept. And changes to one row stand in a line. If each one holds the row for 2 ms, until its commit is safe, then 1 / 0.002 = **500** changes a second is the end, on any machine. The cure is called **salting** or *write sharding*: cut the counter into pieces.

```cells alt="The counter likes of video 9 is cut into four rows with 251, 248, 263 and 240. A write changes one of them, a read adds all four: 1002." cw=112
one row | n = 1002 {r}
four rows | #0 = 251 {y} | #1 = 248 {y} | #2 = 263 {y} | #3 = 240 {y}
> a like goes to one of the four by chance.   to show the number, add all four: 1002
```

```sql run
CREATE TABLE likes (video int, piece int, n int NOT NULL,
                    PRIMARY KEY (video, piece));
INSERT INTO likes SELECT 9, p, 0 FROM generate_series(0, 15) p;

-- a like: one of 16 rows, so 16 writers can work side by side
UPDATE likes SET n = n + 1
WHERE video = 9 AND piece = (hashtext('customer 5') & 15);

SELECT sum(n) AS likes, count(*) AS rows_read
FROM likes WHERE video = 9;
```

Sixteen pieces: up to sixteen times the writes, and sixteen rows to read for each look. Usually you store the sum somewhere every few seconds and show that. The manual of DynamoDB gives an example with **200** pieces for one date. It also shows the better half of the trick: if the piece is *calculated* from the order number, you can still find a single order without asking all 200.

::: exercise Collect first, write once
There is a second cure, often the better one: each server **collects** likes in its memory for a second and then writes one line, "+347". Write a class with `like()` and `flush()`, and count the writes that reach the store for 100,000 likes on 20 servers in 5 seconds.
---
```py run
import random
from collections import Counter

store, writes = Counter[str](), 0


class Collector:
    def __init__(self) -> None:
        self.waiting = Counter[str]()

    def like(self, video: str) -> None:
        self.waiting[video] += 1

    def flush(self) -> None:
        global writes
        for video, n in self.waiting.items():
            store[video] += n
            writes += 1
        self.waiting.clear()


random.seed(1)
servers = [Collector() for _ in range(20)]
for _second in range(5):
    for _ in range(20_000):
        random.choice(servers).like("video 9")
    for server in servers:
        server.flush()
print(store["video 9"], "likes with", writes, "writes")
```
100,000 likes, 100 writes. The price: if a server dies, up to one second of its likes is gone. For likes, nobody cries. For money, never. (A [log](@event-logs) in front keeps both: every like is written down, and somebody adds them up later.)
:::

::: gadbad "The first 100 lunches are free!"
Bhola promises 100 free lunches at noon. 30,000 people press the button in the same second. One row, `free = 100`, and all want it. Juhi cuts it into 10 drawers with 10 lunches each. Gadbad grins. What goes wrong now?
---
Let the people come, each to a drawer by chance:

```py run
import random


def first_refusal(drawers: int, lunches: int = 100) -> int:
    left = [lunches // drawers] * drawers
    while True:
        i = random.randrange(drawers)
        if left[i] == 0:
            return sum(left)  # refused, but how many are left elsewhere?
        left[i] -= 1


random.seed(3)
for drawers in (1, 10, 50):
    left = [first_refusal(drawers) for _ in range(2_000)]
    print(f"{drawers:2} drawers: {sum(left) / 2_000:4.1f} lunches left")
```
With 10 drawers, somebody hears "sold out" while about a third of the lunches still lie in the others. A **sum** can be cut without harm. A **limit** can not, because whether something is left depends on all pieces together. If a drawer is empty, look into the others before you say no: rare at first, costly at the end.

Better, keep most people away from the row. After the first 30,000 clicks, 29,900 answers will be "sorry" in any case. Let a counter in memory pass only the first 300, tell the others at once, and let these 300 meet the true row, one after the other.
:::

## A few are different | separate path | treat the ten loudest unlike the rest

Sometimes it is not one counter but one **customer** that is too large: a chain with 3,000 kitchens, a chat group with a million members, a star with 30 million followers. For these few, the design for everybody is the wrong design. That is no shame. Build a second path and send only the loud ones there:

- **A place of its own.** A [directory](@sharding) can put the one large customer on a machine alone.
- **A longer key.** For the large group only, the shard key becomes `(group, day)` in place of `(group)`. Discord cuts each channel by windows of time for this reason: no partition can grow for ever.
- **Another way of working.** Normally a message is carried to each follower's list. For a star, that is 30 million writes for one sentence. So the star's messages are kept in one place and mixed in when somebody reads. More in [fan-out](@fan-out).

::: trap Solving it for everybody
Cut every counter into 200 pieces, and every quiet video costs 200 rows and 200 reads. Keep every key in every server, and the memory holds only rubbish. The cures cost something, so give them only to keys that are hot **now**. That is why finding them comes first: a small list of loud keys, renewed every few seconds, that all servers know.
:::

::: bhola A live cooking show
"Tonight I cook live. Two million people watch. I want everyone to see the exact number of viewers and the exact number of hearts, live!" What do you offer?
---
Ask what "exact" is for. Two million people who each send a heart every few seconds are hundreds of thousands of writes a second to one number. And while the number travels to the phone, it is already wrong.

Offer him: each server collects for a second and passes its sum on, one place adds up the sums and sends *one* number back every two seconds, and the phone lets it count up smoothly in between. Nobody can tell the difference. The hearts are also written into a log, so tomorrow he can have the exact number for his wall.
:::

::: trade What do you do with a hot key?
- Local cache, 1 second | thousands of questions become one for each server | a second of old values, different on each server | reads of anything public
- Several names for one value | spreads the reads without old values in the servers | each write has to change all of them | read often, written rarely
- Cut into pieces | writers work side by side | readers must add up, and a limit is hard to keep | counters, logs of a day
- Collect, then write | far fewer writes | a crash loses what was collected | likes, views, measurements
- A path of its own | the rest of the system stays simple and quick | two designs to look after | very few, very large customers
:::

::: draw The price that everybody watches
During a festival, Bhola changes the price of one thali every minute, and 60,000 phones a second ask for it. An old price may live for two seconds, not longer. There are 60 servers. Draw the path, and write the number of questions a second on each arrow.
---
```arch alt="60,000 questions a second reach 60 servers. Each keeps the price for one second, so about 60 a second reach the cache, and about one a second reaches the database." gx=74
u: client "Phones" @0,0
a*3: app "60 servers" "price, kept 1 s" @1,0 {c=y}
s: cache "Sticky" "price, kept 1 s" @2,0
d: db "Ledger" "the true price" @3,0
b: person "Bhola" @3,1
u -> a "60,000"
a -> s "about 60"
s -> d "about 1"
b -> d "1 a minute"
```
Two lives of one second, one after the other: in the worst case the price is about two seconds old. That is the limit he gave. Notice that the lives **add up**, for each cache on the way.
:::

::: quiz One counter gets 5,000 writes a second, and a machine can do 1,000 to one row. Which change helps?
- [ ] Five followers for the database
- [ ] Five times as many shards
- [x] Five or more rows for this counter, added up when it is read
---
Followers repeat every write, so they carry the same load. More shards spread other keys, and this one still lies on a single machine. Only cutting the key itself makes five lines of waiting out of one.
:::
