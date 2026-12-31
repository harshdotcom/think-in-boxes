---
title: "Batch: the night shift"
key: Batch job
lead: "Some work is best done all at once, when the day is over: the bills, the reports, the training of a model. How to split it over a hundred machines, and how to build it so that a second run does no harm."
hook: "At night the kitchens are dark, and the whole crew sorts the slips of the day: first everybody their own pile, then by kitchen, then one sum for each."
links: "analytics-store: where these jobs read and write; streams: the same sums while the day is still running; idempotency: why a job may run twice; consistent-hashing: who gets which key in the shuffle; training-data: a model eats what a batch job cooked; latency: the slowest of a hundred workers decides"
terms: "batch job = a program that reads a fixed amount of data, writes a result and ends; map = the step in which every worker looks at its own piece alone; shuffle = sending all lines with the same key to the same worker; reduce = the step that puts all lines of one key together; combiner = a small sum before the shuffle, so that less is sent; straggler = a worker that is much slower than the others; broadcast join = giving the whole small table to every worker; skew = one key has far more lines than the others; orchestrator = a program that starts jobs in the right order and repeats failed ones; DAG = directed acyclic graph, steps and arrows without a circle; backfill = running a job again for past days"
docs: "MapReduce, Dean and Ghemawat, Google, 2004 | https://storage.googleapis.com/gweb-research2023-media/pubtools/4449.pdf; Dag Runs, Apache Airflow | https://airflow.apache.org/docs/apache-airflow/3.1.1/core-concepts/dag-run.html; Performance tuning, Apache Spark | https://spark.apache.org/docs/3.5.6/sql-performance-tuning.html"
---
```scene alt="Late at night, three Hands each stand at a small pile of slips. Arrows cross over from the piles to three boxes with the letters A, B and C. The moon is high and a sign says 2:00."
const g=night({moon:430,k:.7}); const xs=[84,216,348]; xs.forEach((x,i)=>{hands(x-24,g,{n:1,look:'r',mood:i===2?'sleep':'happy'}); for(let k=0;k<4;k++) box(x+8,g-12-k*11,34,10,'',{fill:['y','b','g'][(k+i)%3],r:2}); }); xs.forEach((x,i)=>{box(x-24,28,60,40,'ABC'[i],{fill:['y','b','g'][i],size:19});}); xs.forEach((x,i)=>xs.forEach((q,j)=>arrow([x+22,g-64],[q+6,74],{c:['y','b','g'][j],bend:0})));  text(440,96,'2:00',{size:17,c:'soft'});
```

::: why
Work that touches everything is slow for a simple reason: a disk or a network card moves a few hundred megabytes a second, and 300 GB need twenty minutes at that speed, however clever the program is. The only way to be faster is to read in **many places at once**.

Most sums allow it. The orders of Mumbai can be added without knowing those of Delhi. Trouble starts only where lines that belong together lie on different machines, and must travel. So every large job has the same shape: *work alone, exchange once, finish*. And because it runs at night on many machines, something will break in the middle. It must be safe to press the button again.
:::

::: talk
bhola: Every kitchen gets its money tonight. 20,000 bills, from 4 million orders.
hands happy: We can each take a pile!
gadbad grin: And if one of you faints at half past two, with half of the bills sent?
juhi: Then we start again. The question is what "again" does.
:::

## Alone, exchange, finish | map, shuffle, reduce | work on your own pile, swap once, then add up

Google gave this shape its names in 2004. **Map**: each worker reads its own piece, for example 64 MB, and writes *key and value* for each line. **Shuffle**: all lines with the same key travel to the same worker. **Reduce**: that worker adds them up. The programmer writes two small functions. The system does the rest: cutting, sending, and starting again when a machine dies.

```arch alt="In three steps: three map workers read their pieces of the orders. Then each sends lines to both reduce workers by the hash of the kitchen. Then each reduce worker writes its own file." gx=86 gy=26
step "Map. Each worker reads its own piece and needs nobody. A hundred workers are a hundred times as fast."
i1: blob "Orders 1" @0,0
i2: blob "Orders 2" @0,1
i3: blob "Orders 3" @0,2
m1: worker "Map 1" @1,0
m2: worker "Map 2" @1,1
m3: worker "Map 3" @1,2
i1 -> m1
i2 -> m2
i3 -> m3
step "Shuffle. Hash of the kitchen, modulo 2: all lines of one kitchen meet at one worker. Everybody talks to everybody."
r1: worker "Reduce 1" "kitchens 7, 12, ..." @2.2,0.4
r2: worker "Reduce 2" "kitchens 3, 9, ..." @2.2,1.6
m1 -> r1 {c=y straight}
m2 -> r1 {c=y straight}
m3 -> r1 {c=y straight}
m1 -> r2 {c=v straight}
m2 -> r2 {c=v straight}
m3 -> r2 {c=v straight}
step "Reduce. Each worker adds up its kitchens and writes one file of its own."
o1: blob "Bills 1" @3.5,0.4
o2: blob "Bills 2" @3.5,1.6
r1 -> o1
r2 -> o2
```

```py run as=mr type hl="small[kitchen] += rupees || boxes[crc32"
import random
from collections import Counter
from zlib import crc32

type Line = tuple[str, int]  # kitchen, rupees


def map_piece(piece: list[Line], reducers: int) -> list[Counter[str]]:
    small = Counter[str]()  # the combiner: add up at home first
    for kitchen, rupees in piece:
        small[kitchen] += rupees
    boxes = [Counter[str]() for _ in range(reducers)]
    for kitchen, total in small.items():
        boxes[crc32(kitchen.encode()) % reducers][kitchen] = total
    return boxes


def reduce_box(parts: list[Counter[str]]) -> Counter[str]:
    return sum(parts, Counter[str]())
```

```py run after=mr
random.seed(2)
orders = [(f"K{random.randrange(200)}", 240) for _ in range(90_000)]
pieces = [orders[i::3] for i in range(3)]
mapped = [map_piece(p, reducers=2) for p in pieces]
bills = [reduce_box([m[r] for m in mapped]) for r in range(2)]
sent = sum(len(box) for m in mapped for box in m)
print("kitchens for each reducer:", [len(b) for b in bills])
print(f"lines read {len(orders):,}, lines sent {sent:,}")
print("nothing lost:", sum(b.total() for b in bills) == 240 * 90_000)
```

The **combiner** is worth its three lines: 600 lines travel in place of 90,000. It works for everything that can be added in any order: sums, counts, the largest, and [sketches](@sketches). An average cannot be combined directly, but a sum and a count can.

Today few people write *map* and *reduce* by hand. You write SQL, and engines such as Spark or BigQuery make such steps from it, and keep more in memory between them. But when a query is slow, its plan shows these words again.

## Where the time goes | the slow ones | the network in the middle, the last worker at the end

Two things make a job slow, and neither is the adding.

**The shuffle.** Say 292 GB of orders are shuffled whole, over 100 machines with 1 GB a second each. Every machine sends and receives about 3 GB, so 3 seconds in theory. Only the two columns that you need: a tenth. So: throw away early what you do not need, and combine at home.

**The last one.** The job ends when the *slowest* worker ends. A tired disk is enough.

```time unit=min max=26 alt="Four workers. Three finish after about nine minutes. The fourth has a bad disk and would need 24 minutes. A second copy of its work starts at minute 10 and finishes at minute 17."
"Worker 1" 0..9 "done" g
"Worker 2" 0..8.4 "done" g
"Worker 3" 0..9.4 "done" g
"Worker 4" 0..24 "bad disk: still reading" r
"The copy" 10..17 "same piece, other machine" y
at 17 "job done"
```

Near the end of a job, Google's system gave the pieces that were still open to a second machine as well, and took whichever came first. In the paper, sorting one terabyte took 891 seconds with this trick and 44% longer without it. It is only allowed because the work has no side effects: doing a piece twice gives the same file.

::: gadbad One kitchen, forty percent
99 of 100 reduce workers are finished after two minutes. The last one runs for an hour. You start a copy on a fresh machine: also an hour. The disk is healthy. What have I done?
---
Nothing. It is your data: one **test account** or one giant kitchen has 40% of all lines, and all lines of one key go to one worker. That is **skew**, the [hot key](@hot-keys) of the night, and a faster machine does not cure it.

- For sums, the combiner helps at once: that kitchen then arrives as 100 lines.
- For joins, cut the key into pieces: *K7-0* to *K7-19*, each with its own worker, and put the twenty results together in a second step. Spark can split such a piece by itself, if its adaptive execution is on.
- And look at the key first. Very often it is *null*, *0* or *unknown*, and does not belong in the result at all.
:::

## When two tables meet | join | send the small one to everybody, or sort both by the key

Each order has to find the commission of its kitchen. The orders are 292 GB, the kitchens 4 MB.

::: trade How do you join?
- **Broadcast**: give the small table to every worker | the large table does not move at all | it must fit into the memory of each worker | one side is small. Spark does it by itself up to 10 MB, and by hint for more
- **Shuffle both** by the key | works for any size | both tables cross the network, and skew hurts | two large tables, once
- **Store both cut by the same key** (buckets) | no shuffle at the join | somebody must have sorted them before, and only one key wins | the same large join every night
:::

Four megabytes to a hundred workers are 400 MB on the network. Shuffling 292 GB is 700 times more. For a query that is slow for no visible reason, this is the first place to look: the engine guessed the size of a table wrongly, and shuffles where it could broadcast.

## Press the button twice | idempotent | replace a whole day, never add to it

Now the job fails at half past two, and somebody starts it again. This is not an accident, it is a **normal Tuesday**. What stands in the table afterwards?

```sql run hl="DELETE FROM good"
CREATE TABLE orders (day date, kitchen int, amount int);
INSERT INTO orders VALUES ('2026-12-30', 7, 240), ('2026-12-30', 7, 310),
  ('2026-12-30', 9, 180);
CREATE TABLE bad  (day date, kitchen int, total int);
CREATE TABLE good (day date, kitchen int, total int);

-- the job that adds, run twice
INSERT INTO bad SELECT day, kitchen, sum(amount) FROM orders
  WHERE day = '2026-12-30' GROUP BY day, kitchen;
INSERT INTO bad SELECT day, kitchen, sum(amount) FROM orders
  WHERE day = '2026-12-30' GROUP BY day, kitchen;

-- the job that replaces its day, run twice
BEGIN;
DELETE FROM good WHERE day = '2026-12-30';
INSERT INTO good SELECT day, kitchen, sum(amount) FROM orders
  WHERE day = '2026-12-30' GROUP BY day, kitchen;
COMMIT;
BEGIN;
DELETE FROM good WHERE day = '2026-12-30';
INSERT INTO good SELECT day, kitchen, sum(amount) FROM orders
  WHERE day = '2026-12-30' GROUP BY day, kitchen;
COMMIT;

SELECT 'bad' AS job, sum(total) FROM bad
UNION ALL SELECT 'good', sum(total) FROM good;
```

Three rules make a job safe to repeat:

1. **One run owns one piece**, mostly one day. It writes *all* of that day and nothing else.
2. **It replaces.** With files: write to a new folder, and switch the name at the very end. Readers see the old day or the new one, never half of each.
3. **The day comes from outside.** A job that asks "what is today?" gives another answer tomorrow. Its day is an argument. In Airflow, each run belongs to a *data interval*, and starts after that interval has ended.

::: trap A job that sends
A job that writes a table can be repeated. A job that sends 20,000 *mails* or moves money cannot be undone by deleting a day. Split it: the first job writes a table of what must be sent, with a key for each line. A second part works through that table and [notes each one](@idempotency) as done.
:::

## Who starts what | the graph | steps and arrows, without a circle

"The report starts at 4:00, because the orders are usually ready by 3:30." That works until the night on which they are not ready, and then the report is quietly wrong. Do not chain jobs by the clock. Chain them by **what they need**.

```flow alt="A graph of jobs. Load orders and load kitchens run side by side. Both lead to clean orders, then a check. If the check fails, stop and call a person. If it is good, bills, report and training run." gy=34 gx=50
a: step "Load orders" @0,0
b: step "Load kitchens" @2,0
c: step "Clean, join" @1,1
q: ask "Same count and\nsum as Ledger?" @1,2
x: err "Stop. Keep yesterday's\nreport, call a person." @2.6,2
d: step "Bills" @0,3.2
e: step "Report" @1,3.2
f: step "Train the model" @2.1,3.2
a -> c
b -> c
c -> q
q -> x "no"
q -> d "yes" {from=l to=t}
q -> e "yes"
q -> f "yes" {from=b to=t mid=-8}
```

Such a graph without a circle is a **DAG**, and the program that walks through it is an **orchestrator**: Airflow, Dagster and others. It starts each step when its inputs are ready, tries failed ones again, shows what is late, and remembers which day is done. The step in the middle, a **check**, is the one that people leave out and then wish for. A wrong table that three others are built on takes a week to clean up.

## The whole year again | backfill | the same job, 365 times, without hurting the shop

::: bhola The rule was wrong
"The tax office says: since *April* we should have counted the delivery fee, too. All bills since then, please. By Friday." What do you do, and what must you have done long ago?
---
Change the job, then run it for each day from 1 April: a **backfill**. It works only if (a) the raw orders are still there, (b) each run takes its day as an argument, and (c) a run replaces its day.

Count first. About 270 days at 12 minutes are 54 hours one after the other. With ten days side by side, 5.4 hours. But is there room? Ten at once must not take the machines from tonight's normal run, nor read from Ledger, which has customers.

Then be careful with the *results*. Write the new days to a second table, compare the two ("every bill should rise by the fee, none should fall"), and switch afterwards. And bills that have been **sent** are not replaced. They get a correction, as an accountant would do it.
:::

::: predict A nightly job takes 5 hours today. Dabba doubles its orders each year, and the job grows evenly. The night has 8 hours. When does it break, and what is the first sign?
---
Doubling means 5, then 10: it passes 8 hours after log2(8 ÷ 5) = 0.68 years, about **eight months**. The first sign comes much earlier. If one run fails at the end and must be repeated, 5 + 5 hours do not fit *today*. A job should fit into its night twice. Ways out: more machines, less data (only the changed days), or moving parts of it to [a stream](@streams), so that the night has less to do.
:::

::: draw Twenty thousand bills
Draw the job that pays the kitchens each night, with its steps and what lies between them. Then mark the places where Gadbad may pull the plug, and say for each what the second run does.
---
```seq alt="The orchestrator starts the sum for 30 December. The job reads orders, dies, is started again and replaces the day. Then the sender goes through the table and pays each line with a key; after a crash it goes on with those that are not marked." still
actors: o "Orchestrator" cron, j "Sum job" worker, t "Table of bills" db, s "Sender" worker, b "Bank" ext
o -> j: day = 30 December
j -x t: dies in the middle
o -> j: again, day = 30 December
j -> t: replace the whole day
j --> o: done, sums agree
o -> s: send what is open
s -> b: pay K7, key K7-2026-12-30
b --> s: ok
s -> t: K7 is paid
note s,t: after a crash: go on with the open ones, same keys
```
Three places. In the *sum*, nothing is visible until the day is replaced, so run it again. In the *sender*, lines already marked are skipped. Between "ok" and "is paid" lies the famous gap: the bank gets K7 twice, sees the same key, and pays once.
:::

::: quiz A job that writes the sums of one day crashed after half of its rows. What makes it safe to start it again without looking?
- [ ] It writes very quickly
- [x] It replaces the whole day in one step
- [ ] It runs at night, when nobody reads
---
Then a half-written day never becomes visible, and a second run gives the same table as one. Speed only makes the accident rarer.
:::
