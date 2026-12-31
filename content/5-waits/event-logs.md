---
title: "Event logs: a diary that many can read"
key: Event log
lead: "A queue forgets a message when one worker has finished it. A log keeps every message, in order, for days or for ever, and each reader has its own bookmark. So ten services can read the same news, and one of them can read last week again."
hook: "New lines go only at the end of the diary, and nobody tears one out. Each reader has a bookmark. One is up to date, one is far behind, and neither disturbs the other."
links: "queues: the other kind of waiting, where done means gone; outbox: how the news gets into the log without gaps; sharding: partitions are shards of a log; delivery: when to move the bookmark, and what a crash does then; streams: programs that never stop reading; lsm-trees: another store that only writes at the end"
terms: "event = a note that something happened, such as order B7 was paid; append-only log = a list to which one can add at the end and in which nothing is changed; topic = a named log, for example orders; partition = one of the pieces of a topic, in order in itself; offset = the number of a line in a partition; consumer group = readers that share the work of one reading; lag = how far a reader is behind the end; rebalance = sharing out the partitions again when a reader comes or goes; retention = how long lines are kept; log compaction = keeping only the newest line of each key"
docs: "Design, Apache Kafka 4.4 documentation | https://kafka.apache.org/44/design/design/; Topic configs, Apache Kafka 4.2 documentation | https://kafka.apache.org/42/configuration/topic-configs/; The Log: what every software engineer should know, LinkedIn Engineering 2013 | https://engineering.linkedin.com/distributed-systems/log-what-every-software-engineer-should-know-about-real-time-datas-unifying"
---
```scene alt="A long strip of eight numbered pages hangs across the picture. Below it stand three readers. Hands points at page 7, a person at page 5, and a sleepy Sticky at page 2."
const g=night({moon:0}); for(let i=0;i<8;i++) box(34+i*46,52,44,40,String(i),{fill:i===7?'v':'paper',size:18,r:3}); box(406,52,44,40,'',{dash:1,r:3}); arrow([468,30],[430,48],{c:'v',bend:.2}); text(398,30,'only at the end',{size:15,hand:1,c:'v'}); sticky(148,g,{look:'r',mood:'sleep'}); arrow([148,g-88],[148,98],{c:'y'}); person(286,g,{i:1,look:'r',mood:'calm',k:.8}); arrow([286,g-106],[286,98],{c:'b'}); hands(378,g,{n:1,look:'l',mood:'happy'}); arrow([378,g-76],[378,98],{c:'g'}); text(148,g+20,'at page 2',{size:14,c:'soft'}); text(286,g+20,'at page 5',{size:14,c:'soft'}); text(378,g+20,'at page 7',{size:14,c:'soft'});
```

::: why
In a queue, reading and removing belong together. That is right for **work**: an invoice needs to be made once. It is wrong for **news**: that order B7 was paid interests the kitchen, the points, the statistics and a service that somebody will write next year. If the reader removes the news, the next reader finds nothing. So separate the two. The store only appends and never cares who has read what. Each reader remembers one number, the place it has reached. Remembering one number is so cheap that you can have as many readers as you like.
:::

::: talk
bhola: The kitchen wants to know. The points team, too. And the accountant.
patience worried: I have one message. Whom shall I give it to?
juhi think: Then nobody takes it. It stays, and they all read it.
gadbad grin: And who throws the old ones away?
:::

## Write at the end, never change | append-only log | the log keeps the lines, the reader keeps a number

A **log** is a file that grows at one end. Each line gets the next number, its **offset**. An event is written in the past tense, because it has happened: *order B7 paid*. Nobody can change it. If it was wrong, a new line says so.

```cells alt="A log with eight lines, numbered 0 to 7. The kitchen reads next at 7, the points service at 5, and a new service at 0."
offset | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7
event | B5 new | B6 new | B5 paid | B7 new | B6 paid | B5 out | B7 paid | B8 new {v}
next | reports {y} | _ | _ | _ | _ | points {b} | _ | kitchen {g}
> three readers, three numbers; the log knows nothing of their work
```

The reader **asks** ("give me everything from 5") and is not pushed. A slow reader falls behind and catches up later, and no other reader notices. It can also set its number back and read again. With a queue that is impossible.

This is quick for a physical reason. Writing at the end and reading in a row are the two things that disks and operating systems do best, as you saw with [LSM trees](@lsm-trees). LinkedIn, where Kafka was built, wrote in 2013 that more than 60 billion different messages a day went through it.

```py run as=log hl="partition.append || self.at[group, p] = len(lines)"
import zlib
from collections import defaultdict


class Log:
    def __init__(self, partitions: int) -> None:
        self.parts: list[list[str]] = [[] for _ in range(partitions)]
        self.at: dict[tuple[str, int], int] = defaultdict(int)

    def where(self, key: str) -> int:
        return zlib.crc32(key.encode()) % len(self.parts)

    def append(self, key: str, event: str) -> None:
        partition = self.parts[self.where(key)]
        partition.append(f"{key} {event}")

    def read(self, group: str, p: int) -> list[str]:
        lines = self.parts[p]
        new = lines[self.at[group, p] :]
        self.at[group, p] = len(lines)
        return new


log = Log(partitions=3)
for order in ("B5", "B6", "B7"):
    log.append(order, "new")
for order in ("B7", "B5", "B6"):
    log.append(order, "paid")
for p in range(3):
    print("kitchen, partition", p, log.read("kitchen", p))
log.append("B7", "packed")
print("kitchen again ", [log.read("kitchen", p) for p in range(3)])
print("points, first ", [log.read("points", p) for p in range(3)])
```

## Cut it into strips | partition | same key, same strip, and only there in order

One log on one machine has an end somewhere. So a **topic** is cut into **partitions**, each a log of its own, on different machines. The key of the event decides which: `hash(key) mod number of partitions`. Look at the output above. All lines about B5 are in one partition, in the right order. Between two partitions there is **no** order, and nobody promises one.

So the key is a design decision. Ask: *which events must never overtake each other?*

- Key = order number: "paid" can never be read before "new" of the same order. The load is spread well.
- Key = kitchen: all orders of a kitchen in order, but a very large kitchen makes one [hot partition](@hot-keys).
- No key: spread evenly, no order at all. Good for measurements.

How many partitions? As many as you need readers side by side. In ten cities Dabba has 1,000 orders a second at the peak, and an order makes about 5 events: 5,000 a second. If one reader can handle 400 a second (measure this), it takes 5,000 / 400 = 12.5, so 13 readers. Take 24, to have room to grow.

::: gadbad I add a few partitions
Bhola grows, and somebody raises the number of partitions from 3 to 4, in the middle of the day. Orders B1 to B9 have written "new" already, and will write "paid" in a minute. What have I done to you?
---
```py run after=log
before, after = Log(3), Log(4)
for n in range(1, 10):
    old, new = before.where(f"B{n}"), after.where(f"B{n}")
    print(f"B{n}: {old} to {new}", "moved" if old != new else "")
```
The hash is the same, but `mod 4` gives another place than `mod 3`. For most orders "new" lies in one partition and "paid" in another, and two different readers handle them. "Paid" may be read first. The old lines are not moved. So choose the number generously at the beginning. If you must grow, start a new topic with more partitions and lead the writers over, or let the readers accept a wrong order for a while.
:::

## Readers in groups | consumer group | one strip, one reader in each group

A **consumer group** is one *purpose*: the kitchen, the points, the reports. Inside a group the partitions are shared out, each to exactly one reader. Between groups nothing is shared: each group has its own bookmarks.

```arch gx=80 alt="Step one: a topic with three partitions is read by one kitchen reader. Step two: three readers in the kitchen group, one partition each. Step three: a second group for points reads the same partitions with one reader."
step "Three partitions and one reader for the kitchen. It reads all three, and it is getting slow."
group "Topic: orders" : p0 p1 p2
s: app "Order service" @0,1
p0: log "Partition 0" @1.3,0
p1: log "Partition 1" @1.3,1
p2: log "Partition 2" @1.3,2
s -> p0
s -> p1
s -> p2
k: worker "Kitchen 1" @2.8,1 {till=1}
p0 -> k {till=1}
p1 -> k {till=1}
p2 -> k {till=1}
step "Two more readers join the group. The partitions are shared out again: one for each. A fourth reader would have nothing to do."
group "Group: kitchen" : k0 k1 k2
k0: worker "Kitchen 1" @2.8,0
k1: worker "Kitchen 2" @2.8,1
k2: worker "Kitchen 3" @2.8,2
p0 -> k0
p1 -> k1
p2 -> k2
step "The points team starts a second group. It has its own bookmarks, reads the same lines, and the kitchen does not notice."
group "Group: points" : m
m: worker "Points 1" @2.8,3.2
p0 ~> m {c=b}
p1 ~> m {c=b}
p2 ~> m {c=b}
```

If a reader dies, the group notices the silence and shares its partitions among the others. This is a **rebalance**. The new owner begins at the last *saved* bookmark, so the last few lines may be read twice. [The next lesson](@delivery) is about exactly this moment.

The number to watch is the **lag**: how far the bookmark is from the end. Best in time, not in lines: "the kitchen is 4 seconds behind".

::: predict The reports service is down for one hour. 5,000 events a second arrive. When it is back, it can read 15,000 a second. How long until it is up to date?
---
It is 5,000 × 3,600 = 18 million lines behind. Each second it reads 15,000 and 5,000 new ones arrive, so it gains 10,000. 18,000,000 / 10,000 = 1,800 seconds, **half an hour**. If it could read only 6,000 a second, it would take five hours. The speed above the normal flow is what brings you back, so plan for it.
:::

## How long is it kept? | retention | by age, by size, or the last line of each key

A diary that is never thrown away fills the house. There are two ways to clean it.

**By age or size.** Kafka deletes lines after seven days unless you say otherwise, whether somebody has read them or not. For Dabba: 4,000,000 orders × 5 events × 1 kB × 7 days × 3 copies = 420 GB. That is one disk, and it buys a week in which every mistake of a reader can be repaired by reading again.

**By key.** If a line says how something *is* ("price of thali: 140"), only the newest line for each key matters. **Compaction** removes the older ones. The numbers stay as they were, with gaps.

```cells alt="Before compaction the log has seven lines, with three for thali and two for dosa. After it, four lines are left: the newest for each key."
offset | 0 | 1 | 2 | 3 | 4 | 5 | 6
before | thali 120 {r} | dosa 60 {r} | idli 40 {r} | thali 130 {r} | dosa 70 {g} | idli gone {g} | thali 140 {g}
after | _ | _ | _ | _ | dosa 70 {g} | idli gone {g} | thali 140 {g}
> "idli gone" is a line without a value, a tombstone: it deletes, and is itself removed later
```

A compacted log is a complete table in the form of news. A new service reads it once from the start, knows all prices, goes on listening, and never asks the price service anything.

::: trap The reader that slept too long
Retention does not wait for you. If a reader is broken for eight days and lines are kept for seven, a whole day of events is gone, and no error is written in the log: it did what it was told. So compare the two numbers, and ring the bell when the lag passes a small part of the retention, for example a day.
:::

::: bhola Points for last month
"From today, ten lunches give one free. And count the lunches of last month too!" The points service did not exist last month. Can the log help?
---
If it kept a month: yes, and with no work for anybody else. The new group starts at offset 0 and reads everything in the same way as fresh news. If lines are kept for seven days, only a week is there, and the rest must come from Ledger by a separate [batch job](@batch). So before you set the retention, ask what a reader that does not exist yet would want to know. Many teams also copy old lines into cheap [blob storage](@blob-storage).
:::

## Log or queue? | the choice | news for many: log. Work for one: queue

::: trade Which one for this?
- Queue | "done" for each message, a slow job blocks nobody else, more workers at any time | gone after reading, one purpose only | work: invoices, SMS, picture resizing
- Log | many readers, in order for each key, read again after a mistake | one bad line stops its whole partition, readers limited by the partitions | news: orders, payments, clicks, changes of data
- Log, and a queue for each purpose behind it | the news is kept, the work has retries and dead letters | two systems to run | larger companies, where one event starts slow work
:::

The line between them is getting thinner. Newer versions of Kafka have **share groups**: several readers may take lines from the same partition, each line is lent for 30 seconds by default, and each is acknowledged alone. That is the behaviour of a queue, and the price is the usual one: no strict order any more.

::: draw One event, four readers
"Order B7 was paid." The kitchen must cook, the customer gets an SMS, points are added, and the search page wants to know which dishes are popular. Draw the topic with its key, the groups, and mark who works from the log directly and who puts a queue in between.
---
```arch gx=66 alt="The outbox feeds a topic orders with the key order number. Four groups read it. The SMS group puts work into a queue, from which SMS workers send."
d: db "Ledger" "outbox" @0,1.5
t: log "Topic: orders" "key: order number" @1,1.5
k: worker "Kitchen" "group 1" @2,0
s: worker "SMS planner" "group 2" @2,1
p: worker "Points" "group 3" @2,2
r: worker "Popularity" "group 4" @2,3
q: queue "SMS queue" @3,1
w*3: worker "SMS senders" @4,1
d -> t
t -> k
t -> s
t -> p
t -> r
s -> q
q -> w
```
The SMS company is slow and sometimes fails. If the reader of the partition waited for it, all orders behind would wait too. So it only moves the task into a queue, where each message can fail alone.
:::

::: quiz A topic has 6 partitions. The kitchen group has 8 readers. What happens?
- [ ] Each partition is read by one or two readers, so all are busy
- [x] Six readers have one partition each, and two have nothing to do
- [ ] Kafka adds two partitions
---
Inside a classic consumer group a partition has exactly one reader, because that is what keeps the order. The two idle ones are useful all the same: they take over at once if another reader dies.
:::
