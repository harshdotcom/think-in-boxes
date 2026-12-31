---
title: "Choose a store: ask first, then pick"
key: Choosing a store
lead: "There is no best database. Each kind keeps its data in one order, which makes some questions fast and others slow. Write down your questions, and the store nearly picks itself."
hook: "Three ways to keep food, all good. Which one is best? You cannot say until you know what Bhola will reach for, and how often."
links: "data-model: once the store is chosen, its shape follows from the same questions; tradeoffs: this lesson is that method, used on databases; search-index: the inside of the store for words; outbox: how to keep a second store in step with the first; analytics-store: the store for questions that add up everything"
terms: "relational database = a store of tables that can be joined, with a language for any question; key-value store = a store that gives back one value for one key; document store = a store that keeps one whole nested object under one key; wide-column store = a store that keeps many small rows sorted under one key; access pattern = one question the system asks, with how often it asks it"
docs: "Dynamo: Amazon's Highly Available Key-value Store, SOSP 2007 | https://www.allthingsdistributed.com/2007/10/amazons_dynamo.html; Bigtable: A Distributed Storage System for Structured Data, OSDI 2006 | https://static.googleusercontent.com/media/research.google.com/en//archive/bigtable-osdi06.pdf; NoSQL design for DynamoDB, AWS documentation | https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-general-nosql-design.html; Beringei, a time series storage engine, Facebook Engineering 2017 | https://engineering.fb.com/core-data/beringei-a-high-performance-time-series-storage-engine/"
---
```scene alt="At night in front of the kitchen, three containers stand on a table: a spice box, a rice sack and a fridge. Bhola on the left asks which one is best. Juhi on the right asks back what he will reach for."
const g=night({moon:250}); bhola(70,g,{look:'r',mood:'doubt',pose:'shrug',say:'Which is best?'}); const t=table(150,g,180,{h:44}); box(158,t-34,58,34,'spices',{fill:'y',size:13.5}); box(222,t-50,46,50,'rice',{fill:'paper',size:13.5}); box(274,t-74,48,74,'fridge',{fill:'steel',size:13}); juhi(405,g,{look:'l',mood:'think',pose:'think',say:'To reach\nfor what?'});
```

::: why
A disk is one long row of bytes, and so is memory. Whatever you keep there lies in **one order**. A question is fast when its answer lies together and you can jump to its beginning. It is slow when you have to walk past everything else.

You can keep the same data twice in two orders, and then every change must be written twice. So no store can be fast for all questions and cheap for all writes. Each kind of database is an answer to: *which order, and what lies side by side?*
:::

::: talk
bhola proud: My cousin uses the fastest database in the world!
juhi: Fast at what?
bhola doubt: ...at being fast?
ledger calm: I can answer anything. Some answers take me until evening.
:::

## Write the questions first | questions | the questions come first, the tables come last

A question with its frequency is called an **access pattern**. Here is Dabba's list, for the lunch peak of ten cities.

| Question | How often | Reached by | Size of the answer |
| --- | --- | --- | --- |
| The menu of kitchen 7 | up to 50,000 a second | its id | one object with lists inside |
| Order 812 | a few thousand a second | its id | one row |
| My last ten orders | hundreds a second | customer, newest first | ten rows |
| Where was rider 12 in the last hour? | rarely read, written all the time | rider and time | a run of points |
| Paneer near me | hundreds a second | words | a ranked list |
| Sales for each kitchen today | once a day | nothing: it adds up everything | one line per kitchen |

The menu line is from Dabba's numbers. The other rates are my assumptions, and that is normal: write a guess down, so that somebody can correct it.

::: predict 100,000 riders are at work, and each phone sends its position every 5 seconds. How does that compare with the orders?
---
100,000 / 5 = **20,000 writes a second**, against 1,000 orders a second at the peak. The least important data in the company makes twenty times more writes than the most important. And nobody will miss one lost point. Such data deserves a store of its own long before the orders do.
:::

## Side by side | order | what lies together is fast together

The same three orders, kept in three ways:

```cells alt="The same orders kept three ways: by order id, sorted by customer and time, and by dish with a list of order numbers."
by id | 811: Asha, dosa | 812: Ravi, idli {y} | 813: Asha, idli
by customer | Asha 12:01 dosa {g} | Asha 12:09 idli {g} | Ravi 12:04 idli
by dish | dosa: 811 | idli: 812, 813 {b} | _
> yellow: order 812.   green: all of Asha's.   blue: everything with idli.
```

Each row answers one question in one jump, and is of no help for the other two. Let us count that.

```py run hl="self.groups[row[field]].append(row) || return len(self.groups[value]) || return self.size"
from collections import defaultdict
from random import Random

type Order = dict[str, str]
rnd = Random(7)
orders: list[Order] = [
    {
        "id": f"o{n}",
        "customer": f"c{rnd.randrange(2_000)}",
        "dish": f"d{rnd.randrange(400)}",
    }
    for n in range(50_000)
]


class Shelf:
    """Keeps all orders in one order: grouped by one field."""

    def __init__(self, field: str) -> None:
        self.field, self.size = field, len(orders)
        self.groups: dict[str, list[Order]] = defaultdict(list)
        for row in orders:
            self.groups[row[field]].append(row)

    def touched(self, field: str, value: str) -> int:
        if field == self.field:
            return len(self.groups[value])
        return self.size  # wrong order: walk past everything


asked = {"id": "o812", "customer": "c12", "dish": "d9"}
print("orders touched   ", *(f"{"by " + q:>12}" for q in asked))
for kept in asked:
    shelf = Shelf(kept)
    counts = [shelf.touched(q, v) for q, v in asked.items()]
    print(f"kept by {kept:9}", *(f"{n:12,}" for n in counts))
```

Look at the diagonal. A store is quick on its diagonal and slow everywhere else. An [index](@indexes) is a second shelf that the database fills for you, and you pay for it at every write.

## Seven shapes | seven kinds | each kind gave something up

::: trade Which kind of store?
- **Relational** (PostgreSQL, MySQL) | joins, any question, transactions over many rows | one machine takes the writes, unless you do the splitting | money, orders, anything whose questions will change
- **Key-value** (Redis, DynamoDB) | one key, one jump, easy to spread over many machines | no question except "give me this key" | sessions, carts, link tables
- **Document** (MongoDB, Firestore) | a whole nested object in one read | a fact that is copied into many documents must be changed in all of them | menus, profiles, things read as one piece
- **Wide-column** (Bigtable, Cassandra, HBase) | very many writes, and runs of rows sorted under one key | no joins, and you must know the key | messages of a chat, events of a device
- **Graph** (Neo4j) | hops from neighbour to neighbour without searching | hard to split, because every cut goes through friendships | fraud rings, who knows whom
- **Time series** (Prometheus, InfluxDB) | points with a time, packed tightly, old ones thrown out as a block | changing an old point is slow or forbidden | measurements, positions, prices
- **Search** (Elasticsearch, OpenSearch) | words, typing mistakes, a ranked list | new data is visible a little later, and it should not be the only copy | dishes, documents, logs
:::

The lines are softer than the names. DynamoDB keeps documents too, and can sort rows under a key. Ask what a product does with *your* question, not which family it belongs to.

Three papers show that the price was paid on purpose:

- Amazon saw that many of its services, such as the shopping cart, only ever ask by primary key. **Dynamo** (2007) therefore offers two calls, `get` and `put`. It changes one key at a time and gives no isolation. In return it stays writable when machines fail.
- Google's **Bigtable** (2006) is one huge *sorted* map. Rows with neighbouring keys lie together, so a short range is cheap. A transaction covers one row, never two.
- Facebook's **Beringei** (2017) stores the *difference* between one measurement and the next, because clocks tick evenly and values change little. It reports at least 90% less space.

::: deep Why do the stores that spread out refuse to join?
A join puts rows together that belong together. On one machine that is a walk through memory. On a hundred machines the matching rows may be anywhere, so one question can become a hundred messages, and it is as slow as the slowest answer. The stores that were built to spread out leave such questions out of the language, so that you notice the price while you design and not at lunch.

There are also **distributed SQL** databases that keep joins and transactions across machines. They pay with messages between machines at a commit. More in [sharding](@sharding).
:::

## From question to store | the path | known key, words, time, sums, or anything

```flow alt="A decision path from top to bottom. If the questions will change or many rows change in one transaction, choose relational. If people type words, choose search. If the key comes with a range of time, choose wide-column or time series. Otherwise choose key-value or document." gy=34
a: ask "New questions, or many\nrows in one transaction?" @0,0
r: ok "Relational" "the first choice" @1,0
b: ask "Do people type words?" @0,1
w: ok "Search index" "next to the real store" @1,1
c: ask "One key and\na range of time?" @0,2
t: ok "Wide-column, or time series" "runs of rows under a key" @1,2
k: ok "Key-value, or document" "always by its key" @0,3
a -> r "yes"
a -> b "no"
b -> w "yes"
b -> c "no"
c -> t "yes"
c -> k "no"
```

Use it once for each line of your list, not once for the company.

::: trap "It does not scale"
People leave the relational database because a talk said that it does not scale. Do the sum first. Dabba at ten cities takes 4,000,000 orders a day. With 1 kB for each, that is 4 GB a day, about 1.5 TB in a year. The peak is 1,000 orders a second. That is well within what one good database machine takes, and [copies for reading](@replication) help with the rest. What will hurt first is the stream of rider positions, and that is one table, not the company.
:::

## One store until it hurts | the default | every extra store is a second truth to keep in step

A modern relational database can play several of the parts well enough to begin with. Here one PostgreSQL is a document store, a search engine and a small graph:

```sql run
CREATE TABLE menus (kitchen int PRIMARY KEY, doc jsonb NOT NULL);
INSERT INTO menus VALUES
  (7, '{"name": "Bhola",
        "dishes": [{"name": "Paneer thali", "price": 140}]}'),
  (8, '{"name": "Mira",
        "dishes": [{"name": "Masala dosa", "price": 90}]}');
CREATE TABLE invited (who text, friend text);
INSERT INTO invited VALUES
  ('Asha', 'Ravi'), ('Ravi', 'Tara'), ('Tara', 'Imran');

-- a document: read one field from the middle
SELECT doc->>'name' AS kitchen, doc->'dishes'->0->>'price' AS price
FROM menus WHERE kitchen = 7;

-- words: "dosas" finds "dosa"
SELECT doc->>'name' AS kitchen FROM menus
WHERE to_tsvector('english', doc->'dishes'->0->>'name')
      @@ to_tsquery('english', 'dosas');

-- a graph: everybody Asha brought in, and over how many hops
WITH RECURSIVE brought(who, hops) AS (
  SELECT friend, 1 FROM invited WHERE who = 'Asha'
  UNION ALL
  SELECT i.friend, hops + 1
  FROM brought b JOIN invited i ON i.who = b.who)
SELECT * FROM brought;
```

Each new store costs more than its licence: another backup, another upgrade, another thing that wakes you at night, and above all another **copy** that can disagree with the first. So the question is not "is there a better store for this?" There nearly always is. The question is "which number says that the one we have is not enough?"

::: gadbad Two stores, one cable
Dabba adds a search engine. When Bhola changes a dish, the service writes to Ledger, then to the search engine. Gadbad pulls the cable between the two writes. What do customers see, and does it help to swap the two writes?
---
Ledger has the new dish, the search does not, and it stays so until somebody changes that dish again, because no part of the system knows that something is missing. Swapping only swaps the fault: then the search shows a dish that does not exist. Writing to two stores from one place is called a **dual write**, and no order of the two makes it safe.

The cure: decide which store is **the source of truth**. Write only there, and fill the other one from its list of changes, again and again until it worked. That is the [outbox](@outbox), and you will see it at work in [the search index](@search-index).
:::

::: bhola Who has stopped ordering?
Your colleague put all orders into a key-value store, with the order id as the key. Now Bhola says: "Give me everybody who ordered paneer last month but not this month. I will send them a coupon. Before lunch!" What do you tell him?
---
The store can only answer "give me order 812". So you must read all orders of two months, up to 240 million, and filter them in your own program. In a relational database this is one query of five lines that nobody had planned for.

This is what "gave up any question" means. If you do use a key-value store, send a copy of the data to [a store for analysis](@analytics-store) from the first day, because a Bhola always comes.
:::

::: draw Dabba's stores at ten cities
Take the table with the six questions. Draw a box for each store you would really run, and write into it which questions it answers. Mark the source of truth. Use as few boxes as you dare.
---
```arch alt="The services write orders and menus to a relational database, the source of truth. Search and analysis are filled from it later. Rider positions go to their own time series store."
a*3: app "Services" @0,0.5
d: db "Ledger" "orders, menus,\nmy last ten: the truth" @1,0
t: store "Time series" "rider positions" @1,1
s: search "Search" "paneer near me" @2,-0.6
b: store "Analysis" "sales per kitchen" @2,0.6
a -> d
a -> t "20,000 a second"
d ~> s "changes, later" {from=t to=l}
d ~> b "changes, later"
```
Four stores, and only one of them may never be wrong. The 50,000 menu reads do not need a fifth store, they need [a cache](@caching). If you drew one box only, you are right for one city: 10 orders a second need nothing more.
:::

::: quiz A team wants to keep chat messages. The only question is "the last 50 messages of this chat", there are 200,000 new messages a second, and nothing is joined. Which gift of a store do they need most?
- [ ] A language that can answer any question
- [x] Many writes, and rows kept sorted under one key
- [ ] Hops between neighbours without searching
---
The chat is the key, the time is the order, and the answer is one short run of rows. This is what a wide-column store is made for. A relational table could answer it too, but one machine would have to take all 200,000 writes, unless the team splits the table itself.
:::
