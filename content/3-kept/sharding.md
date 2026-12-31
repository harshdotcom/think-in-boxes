---
title: "Sharding: cut the data into parts"
key: Sharding
lead: "When one machine cannot hold all the data, or cannot write it fast enough, each machine gets a part. One question decides nearly everything: by which column do you cut?"
hook: "The book was too heavy, so it was cut into four. Now each Ledger is light. But somebody must know which one to ask, and nobody can see the whole book any more."
links: "replication: copies of everything, this is parts of everything, and big systems use both; consistent-hashing: how to place parts when machines come and go; hot-keys: when one part is loved more than the others; sagas: a business step that touches two shards; data-model: a good shard key is one that many tables share"
terms: "sharding = dividing the rows of a store over several machines, also called partitioning; shard = one part, with a machine that is responsible for it; shard key = the column that decides which shard a row belongs to; scatter-gather = asking all shards and putting the answers together; logical shard = a small part that moves as a whole, many of them live on one machine; resharding = changing which machine has which part, while people are working; lookup table = a table that tells for another column in which shard to look"
docs: "Herding elephants, sharding Postgres at Notion, 2021 | https://notion.com/blog/sharding-postgres-at-notion; The Great Re-shard, Notion 2023 | https://www.notion.com/blog/the-great-re-shard; Cross-Shard Queries and Lookup Tables, Square 2018 | https://developer.squareup.com/blog/cross-shard-queries-lookup-tables/; Sharding, Vitess documentation | https://vitess.io/docs/reference/features/sharding/"
---
```scene alt="Four small databases stand side by side, each with one quarter of a book: A to F, G to M, N to S, T to Z. In front of them Juhi holds an order for Ravi and points to the third one."
const g=night({moon:30}); juhi(62,g,{look:'r',pose:'point',mood:'happy',say:'Ravi? Third door.',sx:34}); for(const [x,t,c] of [[178,'A-F'],[262,'G-M'],[346,'N-S','y'],[430,'T-Z']]) { ledger(x,g,{look:'l',mood:c?'happy':'calm',k:.74}); box(x-31,g-112,62,28,t,{fill:c??'paper',size:16}); }
```

::: why
[Copies](@replication) divide the reading, but every copy must do **every write** and hold **all** the data. So there are two walls that copies never move: the disk of one machine, and the number of changes one machine can write down.

The way past these walls is division. If four machines each hold a quarter of the rows, each one gets about a quarter of the writes. But it is a cut through your data, and a cut has two sides. What lies on the same side can be asked and changed together, as before. What lies on different sides has become strangers, with a network between them.
:::

::: talk
bhola: Four databases, four times as fast!
juhi: If each question needs only one of them.
bhola: Which of my questions needs all four?
gadbad grin: The one on the screen in your office.
:::

## First ask whether | the sum | disk, writes, and what is left to try before

::: predict A good machine writes 20,000 small rows a second and is comfortable with 4 TB (assumptions). Which of Dabba's tables need sharding at ten cities: orders (1,000 a second, 1 kB each, 4 million a day), or rider positions (100,000 riders, one position every 5 seconds, 100 bytes, kept for 30 days)?
---
```py run
DAY = 24 * 3600
working = 8 * 3600  # a rider rides eight hours a day
orders_tb = 4_000_000 * 365 * 1_000 / 1e12
points = 100_000 / 5
points_tb = points * working * 30 * 100 / 1e12
print(f"orders    {1_000:6,} a second, {orders_tb:4.1f} TB after a year")
print(f"positions {points:6,.0f} a second, {points_tb:4.1f} TB in 30 days")
```
Orders fit on one machine for more than two years, and old ones can be moved away. Positions do not fit: 20,000 a second is all that one machine can write, with nothing left for questions or for a bad day. So cut *that table*, and leave the rest in one piece.
:::

Before you cut, look for something cheaper: a better index, a larger machine, a [cache](@caching), followers for reading, old rows moved away, or one loud table moved to a database of its own. Each of these can be undone in a week. A shard key can not.

## Three ways to cut | range, hash, list | sorted and lumpy, or even and unsorted

```cells alt="Two ways to place the same six names. By range, Asha, Bina and Mira are on shard 1 and Ravi, Tara and Zoya on shard 2. By hash, the names are mixed over both shards." cw=130
range, shard 1 | Asha {b} | Bina {b} | Mira {b}
range, shard 2 | Ravi {g} | Tara {g} | Zoya {g}
hash, shard 1 | Bina {b} | Ravi {g} | Zoya {g}
hash, shard 2 | Asha {b} | Mira {b} | Tara {g}
> by range, neighbours stay together.   by hash, they are scattered, and the parts become even
```

**By range**: names A to M here, N to Z there. Neighbours stay together, so "all orders of last week" touches one place. But life is not even. If the key is the *time*, everything that happens **now** goes to one shard, and the others keep the past.

**By hash**: calculate a number from the key that looks random, and cut the numbers into equal ranges. The parts get even, whatever the names look like. The price: neighbours are scattered, and a question for a range must go everywhere.

**By directory**: a table says for each key where it lives. You can put Mumbai alone on the strongest machine and forty small towns together on another. The price: everybody must ask this table first, so it must be quick and must not die. In practice each server keeps a copy.

```py run
from collections import Counter
from hashlib import md5

lunch = [f"2027-01-05 12:{i // 60:02}:{i % 60:02}" for i in range(3600)]


def by_day(when: str) -> int:
    return int(when[8:10]) % 4  # each shard has some days


def by_hash(key: str) -> int:
    return int(md5(key.encode()).hexdigest(), 16) % 4


print("cut by day:  ", sorted(Counter(map(by_day, lunch)).items()))
print("cut by hash: ", sorted(Counter(map(by_hash, lunch)).items()))
```

One shard does the whole lunch hour while three sleep. This is the most common mistake of a first design. (And do not use Python's `hash()` for this: for strings it gives other numbers in each process, and all servers must calculate the same. MD5 is fine here, nobody attacks it.)

::: deep Can you have even parts *and* neighbours?
Yes, with a key of two parts. The first part is hashed and chooses the shard, the second is kept sorted inside it: `(rider, time)`. All positions of one rider then lie together in order, and the riders are spread evenly. "Where was rider 77 between 12:00 and 13:00?" touches one shard and one run of rows. Cassandra and DynamoDB are built this way, as you saw in [choosing a store](@choose-store). "Where was *everybody* at 12:30?" still goes everywhere.
:::

## Choose the key | shard key | what is asked together must live together

List your questions, as for [choosing a store](@choose-store), and write next to each one how many shards it touches. Dabba has a hundred cities now, and the orders must be cut:

| Question | cut by order | by customer | by kitchen | by city |
| --- | --- | --- | --- | --- |
| Show this order | 1 | 1, if the id tells the customer | 1, if it tells the kitchen | 1, if it tells the city |
| My last ten orders | **all** | 1 | **all** | 1, if I never travel |
| What must this kitchen cook now? | **all** | **all** | 1 | 1 |
| Are the parts even? | yes | yes | mostly | **no**: Mumbai is huge |
| How many shards can there be? | any number | many | many | at most 100 |

No column is all good. A useful key has three qualities: the frequent questions **know** it, it has **many** different values, and no value is much **heavier** than the rest. For Dabba, the city looks tempting, and it fails on the last two. A usual way out is a *home* for the data that is written, and a second copy for the other question. See Bhola's wish below.

It also helps when many tables carry the same key. Notion cut its database in 2021 by **workspace**, and put everything that belongs to a workspace in the same shard. Nearly all questions stay inside one workspace, so joins and transactions go on working there.

```er alt="Workspaces own pages and comments. Pages and comments both carry the workspace id as part of their key, so they live in the same shard as their workspace."
table workspaces @0,0
workspace_id uuid PK
name text
table pages @1,0
workspace_id uuid PK
page_id uuid PK
title text
table comments @2,0
workspace_id uuid PK
comment_id uuid PK
page_id uuid FK
workspaces 1--0..* pages "same shard"
pages 1--0..* comments "same shard"
```

## Questions that cross | scatter-gather | as slow as the slowest, as dear as all

"All orders above ₹1,000 today" does not know the shard key. So it goes to **every** shard, and somebody collects the answers. This has two prices.

```chart x="shards asked" y="questions that meet a slow one, %" max=100 h=250 alt="The share of slow answers rises steeply with the number of shards: 10 percent at 10 shards, 40 at 50, 63 at 100, 87 at 200." cap="If each shard is slow once in a hundred times, independently of the others."
fn r 1..200: 100*(1-exp(-0.01005*x)) "at least one is slow"
at x 10 "10%"
at x 100 "63%"
```

The first price is **time**: you wait for the slowest. The second is **work**. Square wrote in 2018 about the database behind its Cash App: a scattered query gives each shard the same work that one database had before. If 10,000 of them arrive a second, each new shard also gets 10,000 a second. A quarter of all their queries were of this kind, and so splitting did not bring the relief they expected.

What helps:

- **A lookup table**: `phone number to customer`, itself cut by phone number. Two questions to two shards, and not to all. It is written *first*: if the second write then fails, there is an entry that leads nowhere, which costs one useless look and can be cleaned up. The other way round, the customer would exist and not be found.
- **Copy small tables to every shard**, for example the list of cities, so that joins stay at home.
- **Send everything to [a store for analysis](@analytics-store)** for the questions of the office. They do not belong here.

And writing? Asha's purse is on shard 1, Ravi's on shard 3, and she sends him ₹100. No single [transaction](@transactions) reaches both. There are protocols for it, and they are slow or need care: you will meet them in [sagas](@sagas). The better answer is mostly to choose the key so that this is rare.

::: trap A unique number for each shard
Each shard counts its own `order_id`: 1, 2, 3. Now there are four orders with the number 1. A unique key is checked **inside** one shard, never across all. So a number that must be unique everywhere has to be made in a way that cannot collide, and that is [a lesson of its own](@unique-ids).
:::

## Many small parts | resharding | make many parts early, move whole parts later

Four shards become too small. If a row belongs to shard `hash % 4` and you now calculate `hash % 5`, nearly every row has to move. The next lesson shows how bad that is. There is a calm way: never tie the rows to machines. Tie them to many small **logical shards**, a fixed number, and put several of those on each machine. To grow, move whole parts.

```arch alt="In three steps, twelve logical shards live on two machines. A third machine arrives, four parts are copied to it while the old ones go on working, and then the table that says where each part lives is changed." gx=90
step "Twelve small parts on two machines. A row's part never changes: hash % 12. A small table says which machine has which part."
r: tool "Where is part 9?" "part to machine" @0,1 {c=y}
a: db "Machine A" "parts 0 to 5" @1,0 {till=2}
b: db "Machine B" "parts 6 to 11" @1,2 {till=2}
r -> a {till=2 hv}
r -> b {till=2 hv}
step "Machine C is new. It copies parts 4, 5, 10 and 11, and then follows their logs. Nobody notices."
c: db "Machine C" "4, 5, 10, 11: copying" @2.2,1 {till=2}
a ~> c {till=2 hv}
b ~> c {till=2 hv}
step "When C is level, those four parts stop for a moment, the table changes, and writes go on at C."
a2: db "Machine A" "parts 0 to 3" @1,0
b2: db "Machine B" "parts 6 to 9" @1,2
c2: db "Machine C" "4, 5, 10, 11" @2.2,1
r -> a2 {hv}
r -> b2 {hv}
r -> c2
```

Notion chose **480** logical shards on 32 machines, 15 on each. Why 480 and not 512? Because 480 can be divided evenly by 32, 40, 48, 60, 80, 96 and more, while 512 allows only doubling. In 2023 it paid off: they moved from 32 to 96 machines, 5 parts on each. The copying ran through PostgreSQL's own replication. At the worst moment, a user saw a "saving" sign for about a second.

The move itself has the same five steps everywhere: **copy** the old rows, **follow** the changes, **compare** both sides, **switch** the readers and then the writers, and **keep the way back open** for a while, by letting the old side follow the new one.

::: gadbad One of 32 machines dies
Gadbad pulls out machine 7. It had 15 of the 480 parts and no copy. How many customers are hit? And is a system of 32 machines safer or more fragile than one?
---
About one customer in 32 cannot order, and the others notice nothing. That is the good part: the damage stays small. But count how often it happens. If one machine fails once in three years, then among 32 one fails about every five weeks (3 × 52 / 32).

So sharding makes trouble **smaller and more frequent**, and it does not make data safe. Each shard needs followers of its own:

```arch alt="Three shards. Each one has a leader and a follower, and the leaders are spread over three machines, so that each machine leads one part and follows another." gx=60 gy=46
group "Machine 1" : a1 c2
group "Machine 2" : b1 a2
group "Machine 3" : c1 b2
a1: db "Part A" "leader" @0,0 {c=b}
c2: db "Part C" "follower" @0,1 {c=o}
b1: db "Part B" "leader" @1,0 {c=g}
a2: db "Part A" "follower" @1,1 {c=b}
c1: db "Part C" "leader" @2,0 {c=o}
b2: db "Part B" "follower" @2,1 {c=g}
a1 ~> a2 {straight}
b1 ~> b2 {straight}
```
Leaders and followers are mixed on purpose. If machine 1 dies, machine 2 becomes the leader of A, and no machine was ever idle. (Part C also sends to its follower on machine 1. The arrow is left out for the eye.)
:::

::: bhola "And each kitchen sees its own orders"
You cut the orders by customer, because "my last ten orders" is asked most. Now Bhola wants a screen in each of 20,000 kitchens, refreshed every 10 seconds: *what must I cook now?* What do you do?
---
By customer, each screen would ask **all** shards: 2,000 questions a second, times the number of shards. Do not send these. Keep a **second table**, cut by kitchen, with only the open orders and only the columns the cook needs. The order service writes the order once, to its home. A worker reads the changes and carries them into the second table, a second later at most on a normal day. (How to do that without losing one is the lesson on the [outbox](@outbox).)

The order has one home, where it is true, and one copy that is arranged for another question. You know this from [the data model](@data-model): copy on purpose, and name the owner.
:::

::: trade How do you place the rows?
- Range | questions for a range touch few shards | the newest or most loved range gets hot, and must be split by hand or by the store | reading in order matters, and the key does not grow with time
- Hash | even parts without care | every range question goes everywhere | you always ask by the full key
- Directory | any part can be moved alone, big customers get their own place | one more thing to ask and to protect | few, very different customers
- Do not shard | joins, transactions and sleep | a wall somewhere ahead | as long as the sum says so
:::

::: draw A chat, cut in pieces
A chat app keeps messages. Questions: *show the last 50 messages of this conversation* (very often), *search my messages* (rarely), *write a message* (very often). Choose the shard key and the order inside a shard, and draw the way of the first question. Which question suffers?
---
```arch alt="The chat service calculates the shard from the conversation id and asks only one of three shards. The search goes to a separate search index." gx=80
u: client "Open chat 81" @0,1
s*3: app "Chat service" "hash(81) = part 2" @1,1
a: db "Part 1" @2.2,0
b: db "Part 2" "chat 81, by time" @2.2,1 {c=y}
c: db "Part 3" @2.2,2
i: search "Search index" "cut by person" @1,2.2
u -> s
s -> b "last 50"
s ~> i "a copy"
```
Cut by **conversation**, sorted by **time** inside. Opening a chat and writing a message each touch one shard. Searching over all my conversations would go everywhere, so it gets a copy that is cut by person. A weak point remains: one group with a million members is one key, and it cannot be cut by this rule. That is the next problem but one, [hot keys](@hot-keys).
:::

::: quiz A table is cut into 16 shards by hash of `customer_id`. Which question touches only one shard?
- [ ] All orders of the last hour
- [ ] The order with number 77123, and nothing else is known
- [x] The orders of customer 5 above ₹500
---
Only this one names the shard key. The rest of the condition is then checked inside one shard. For the order number you need a lookup table, or an order number that contains the customer or the shard.
:::
