---
title: "Analytics: one question to a billion rows"
key: Analytics store
lead: "Taking an order touches one row. \"What did we earn in each city this year?\" touches all of them. These two kinds of work want the data laid out in opposite ways, so big systems keep it twice."
hook: "Bhola pulls one full tray, and gets everything about one order. Juhi pulls one tall column, and gets one fact about every order. The boxes are the same."
links: "indexes: help you find a few rows, and do nothing for a sum over all; event-logs: how the orders get here without disturbing the shop; batch: the jobs that build the tables of the morning; sketches: answers that are nearly right, for a thousandth of the memory; d-metrics: a store for numbers over time"
terms: "OLTP = online transaction processing, many small reads and writes by key; OLAP = online analytical processing, few large questions over many rows; column store = a store that keeps all values of one column side by side; dictionary encoding = writing a small number in place of a repeated text; run-length encoding = writing a value once, with how often it repeats; fact table = the long table of what happened, one row for each event; dimension = a small table that describes one side of a fact, such as the kitchen; star schema = a fact table with its dimensions around it; grain = what exactly one row of a fact table stands for; ELT = extract, load, transform, the raw data goes in first and is shaped inside; data lake = files of all kinds in cheap object storage; lakehouse = tables with transactions on top of such files"
docs: "Dremel: Interactive Analysis of Web-Scale Datasets, Google, 2010 | https://static.googleusercontent.com/media/research.google.com/en//pubs/archive/36632.pdf; File format, Apache Parquet | https://parquet.apache.org/docs/file-format/; Lakehouse, Armbrust and others, CIDR 2021 | https://www.cs.cmu.edu/~15721-f24/papers/Lakehouse.pdf; Dimensional modeling techniques, Kimball Group | https://www.kimballgroup.com/data-warehouse-business-intelligence-resources/kimball-techniques/dimensional-modeling/"
---
```scene alt="A wall of small boxes in four rows and four columns. One whole row is green and Bhola on the left points at it. One whole column is yellow and Juhi on the right points at it."
const g=night({moon:0,k:.5}); const c=['B7','Dadar','240','paid'],r=[['B5','Pune','180','paid'],['B6','Dadar','310','new'],c,['B8','Worli','95','paid']]; r.forEach((row,j)=>row.forEach((v,i)=>box(120+i*60,40+j*36,57,33,v,{fill:i===2?'y':j===2?'g':'steel',size:14,r:3}))); bhola(66,g,{look:'r',mood:'happy',pose:'point'}); juhi(414,g,{look:'l',mood:'happy',pose:'point'});
```

::: why
A disk, a network and a processor all like the same thing: long runs of bytes that lie side by side. So the question is always, *what lies side by side?* In [a normal database](@choose-store) it is the row, because the shop asks for whole orders. A report asks for two columns of a billion orders. In a row store, the other eighteen columns lie in between, and they are read and thrown away.

You cannot have both orders in one copy. So you keep a second copy, turned on its side, for the people who ask about everything.
:::

::: talk
bhola proud: I wrote a small question: all sales by city, for the whole year.
ledger dizzy: At ten past one. During lunch.
hands worried: Four hundred customers are waiting for you, Ledger.
juhi: Two kinds of work, one shelf. That was bound to happen.
:::

## Two kinds of question | OLTP, OLAP | one order at once, or all orders at once

| | Running the shop: **OLTP** | Understanding the shop: **OLAP** |
| --- | --- | --- |
| Typical question | order B7, please | sales by city and month |
| Rows touched | 1 to 100 | millions to billions |
| Columns touched | nearly all | two or three |
| How often | thousands a second | a few a minute |
| Writes | one row, now, with a transaction | large batches, or a steady stream |
| Must be fresh? | to the last commit | mostly minutes or hours are fine |
| Who waits | a customer | an analyst, or a program at night |

An index does not save you. It is good at finding *few* rows. For a sum over all of them, the database reads the whole table, and pushes the pages of the shop out of memory while doing so.

## Turn the table on its side | columns | read only the columns the question names

```cells alt="The same three orders stored in two ways. In the row file each order lies together. In the column file all ids lie together, then all cities, then all amounts, then all states."
rows | B5 | Pune | 180 {y} | paid | B6 | Dadar | 310 {y} | new | B7 | Dadar | 240 {y} | paid
columns | B5 | B6 | B7 | Pune | Dadar | Dadar | 180 {y} | 310 {y} | 240 {y} | paid | new | paid
> the sum of the amounts needs the yellow cells: spread out above, side by side below
```

Dabba in ten cities makes 4 million orders a day, 1.46 billion a year. Say that a row has 20 columns and 200 bytes. A year is then 292 GB. "Sales by city" needs the city and the amount, together perhaps 12 bytes: 17.5 GB. That is **17 times less** to read, before any other trick.

Google measured this in its paper on Dremel in 2010. The same question over 85 billion rows, on 3,000 machines: with rows, 87 TB had to be read and it took hours. With columns it was half a terabyte, and minutes.

The files have a cunning shape. They are cut into **row groups**, say a million rows each, and inside a group each column lies by itself. At the end of the file stands where everything is. That is the shape of **Parquet**, the format that most tools read today. For each piece the smallest and the largest value are noted. If the question is about December and a piece ends in March, it is **skipped** unread.

```scene w=480 h=230 alt="A Parquet file as a tall box. Two row groups, each with columns for day, city and amount. The first group is all January, and nothing of it is read. Of the second group only two columns are bright. Below is the footer." cap="The question: sales by city in December. Only the two bright pieces are read."
box(24,14,300,82,'',{fill:'dark',r:6}); box(24,104,300,82,'',{fill:'dark',r:6}); text(174,34,'row group 1: all January',{size:14,c:'soft'}); text(174,124,'row group 2: all December',{size:14,c:'g'}); ['day','city','amount','17 more'].forEach((t,i)=>{box(36+i*70,46,64,38,t,{fill:'steel',size:13.5,r:3}); box(36+i*70,136,64,38,t,{fill:i===1||i===2?'y':'steel',size:13.5,r:3});}); box(24,194,300,28,'footer: where is what, smallest, largest',{fill:'b',size:13.5,r:5}); text(404,54,'skipped:',{size:15,c:'soft'}); text(404,74,'no December',{size:15,c:'soft'}); text(404,148,'read: 2 of 20',{size:15,c:'y'}); text(404,168,'columns',{size:15,c:'y'}); text(404,213,'read first',{size:15,c:'b'});
```

## Equal things together | compression | equal neighbours shrink, and sorted ones nearly vanish

The value next to a city is another city, often the same one. A compressor loves that. Three simple ways come before any general compressor:

- **Dictionary**: write each city once, then only its number. Ten cities need 4 bits in place of 10 letters.
- **Run lengths**: sorted by city, a million times "Mumbai" becomes *Mumbai, 1,000,000 times*.
- **Differences**: times that grow by a few seconds are written as those few seconds.

Let us measure it, with the same orders in both forms:

```py run hl="as_rows = || as_columns = || sort"
import random
import zlib

random.seed(3)
CITIES = ["Mumbai", "Pune", "Delhi", "Chennai", "Kolkata"]
STATES = ["delivered", "cancelled", "refunded"]
type Order = tuple[str, str, str, str, str]


def order(n: int) -> Order:
    city = random.choices(CITIES, [8, 4, 4, 2, 2])[0]
    state = random.choices(STATES, [95, 4, 1])[0]
    second = f"{36_000 + n // 4:05}"
    amount = f"{random.randrange(80, 600, 10):03}"
    return second, city.ljust(8), f"{n:08}", amount, state


orders = [order(n) for n in range(200_000)]


def size(text: str) -> str:
    raw = text.encode()
    small = len(zlib.compress(raw))
    return f"{len(raw) / 1e3:7,.0f} kB, compressed {small / 1e3:7,.0f} kB"


as_rows = "".join("".join(o) for o in orders)
print("row file         ", size(as_rows))
as_columns = ["".join(column) for column in zip(*orders, strict=True)]
print("column file      ", size("".join(as_columns)))
print("city and amount  ", size(as_columns[1] + as_columns[3]))
orders.sort(key=lambda o: o[1])
cities = "".join(o[1] for o in orders)
print("city, when sorted", size(cities))
```

Same facts, different neighbours. Turning alone saves a quarter here, because the amounts are pure chance and chance does not compress. For "sales by city" compare the first line, all of it, with the third. And look at the last: sorting makes the column of cities all but disappear. So the **sort order** is the one great choice in such a store: sort by what most questions filter on, mostly the date first.

::: deep Why is it also quick to calculate?
A processor can add eight or sixteen numbers with one instruction, if they lie side by side in memory and have the same type. A column is exactly that. So engines such as ClickHouse or DuckDB do not go row by row. They pass blocks of a thousand or so values of one column from step to step, which also keeps the work in the fastest memory of the processor. This is called **vectorised** execution. Some steps even work on the compressed form: *Mumbai, one million times* can be counted without unpacking it.
:::

::: trap And now change one order
In a column file, one order lives in twenty places, each inside a compressed block. Changing it means writing whole blocks again. So these stores take data in **large batches** and are poor at single changes. Do not put the shop's cart into the warehouse because "it is so fast". It is fast at the other thing.
:::

## Facts in the middle | star | what happened in the middle, who and where around it

How should the tables look? In the shop you avoid saying anything twice ([normal form](@data-model)). For reports, people must be able to find their way, and each join over a billion rows costs. The usual shape is a **star**.

```er alt="A star. In the middle the fact table order_lines with keys and numbers. Around it the dimensions days, kitchens, customers and dishes." gx=70
table order_lines @1,1
day_key int FK
kitchen_key int FK
customer_key int FK
dish_key int FK
quantity int
amount numeric
table days @0,0
day_key int PK
month text
is_holiday bool
table kitchens @2,0
kitchen_key int PK
name text
city text
table customers @0,2
customer_key int PK
joined date
table dishes @2,2
dish_key int PK
name text
kind text
days 1--0..* order_lines
kitchens 1--0..* order_lines
customers 1--0..* order_lines
dishes 1--0..* order_lines
```

The **fact table** is long and thin: keys and numbers that can be added. The **dimensions** are short and wide: everything one may want to group by. Before all else, write one sentence, the **grain**: *one row is one dish in one order*. If half of the rows mean something else, every sum is wrong, and nobody sees it.

::: bhola The kitchen that moved
"In June my kitchen moved from Andheri to Dadar. Now the report says that Dadar sold a lot in *March*. We were not even there!" What happened, and how do you keep the past true?
---
Somebody changed the row in `kitchens`, and all old facts point to that row. The past was painted over. The cure is to never change it: end the old row and add a **new one with a new key**. Old facts keep the old key.

```sql run hl="2026-06-01"
CREATE TABLE kitchens (kitchen_key int PRIMARY KEY, kitchen_id int,
  area text, valid_from date, valid_to date);
INSERT INTO kitchens VALUES
  (1, 7, 'Andheri', '2025-01-01', '2026-06-01'),
  (2, 7, 'Dadar',   '2026-06-01', NULL);

CREATE TABLE sales (day date, kitchen_key int, amount int);
INSERT INTO sales VALUES ('2026-03-10', 1, 900),
  ('2026-03-11', 1, 700), ('2026-07-02', 2, 1200);

SELECT to_char(day, 'YYYY-MM') AS month, area, sum(amount)
FROM sales JOIN kitchens USING (kitchen_key)
GROUP BY 1, 2 ORDER BY 1;
```
This is called a **slowly changing dimension**, type 2 (type 1 is painting over). Notice the two names of a kitchen: `kitchen_id` is who it is, `kitchen_key` is who it was *at that time*.
:::

## Getting it there | ELT | first in, raw, then shape it, so that you can do it again

```arch alt="In three steps, orders flow from Ledger into a log and raw files, are cleaned inside the analytics store, and become star tables that reports read."
step "Changes leave Ledger through its log. The shop feels nothing, and the raw lines are kept as they came."
d: db "Ledger" "the shop, OLTP" @0,0
l: log "Changes" @1,0
r: blob "Raw" "as it came, for ever" @2,0
d ~> l "outbox or CDC"
l ~> r "every few minutes"
step "Inside, a job makes them clean: no doubles, one time zone, one currency."
c: store "Clean" "one row, one order" @3,0
r -> c "job"
step "From these the stars are built, and only here people ask."
m: store "Stars" "sales, customers" @3,1
b: monitor "Reports" @2,1
p: person "Bhola" @1,1
c -> m "job"
b -> m "asks"
p -> b
```

In older systems the data was shaped on the way and only the result was kept: extract, *transform*, load, **ETL**. Today the raw lines usually go in first and are shaped inside: **ELT**. The reason is that storage became cheap and mistakes stayed common. If the shaping had a bug, you repair it and run it again over the raw lines. With ETL, what was thrown away is gone. How such jobs are built, so that a second run does no harm, is [a lesson of its own](@batch).

::: gadbad Four million tiny files
A new colleague writes each order straight to the object store as one Parquet file, "so that it is fresh at once". After a day the report that took four seconds takes many minutes. Gadbad is delighted. Why?
---
A day has 4,000,000 files. Before reading anything, the engine must list them and open each one, and each opening is a [round trip](@latency) of, say, 20 ms. With 100 at a time that is 4,000,000 × 0.02 ÷ 100 = 800 seconds, about **13 minutes**, only to say hello. And with one row for each file there is nothing to compress and nothing to skip.

Collect first: a file every few minutes, and a job in the background that merges small files into large ones, of some hundred megabytes. You know this move from [LSM trees](@lsm-trees). Freshness has a price, and here you can see the bill.
:::

## Warehouse, lake, lakehouse | where | a tidy shop, a pile of files, or tables upon files

```layers alt="A lakehouse from top to bottom: people and tools, query engines, the table layer that keeps a list of valid files, the Parquet files, and the object store."
"People and tools" "reports, notebooks, model training" n
"Engines" "one for SQL, one for big jobs, all read the same tables" g
"Table layer" "which files belong to version 812: Iceberg, Delta" y
"Files" "Parquet, never changed after writing" b
"Object store" "cheap, huge, knows nothing of tables" o
```

::: trade Where should the second copy live?
- A copy of the normal database, read only | an hour of work, always fresh | row layout, slow beyond some hundred million rows | the first years, honestly
- A **warehouse** (BigQuery, Snowflake, Redshift, ClickHouse) | tables, rights, quick, and most have transactions | their format, their price, one engine | most questions are SQL
- A **lake**, files in an object store | cheapest, any kind of data, any tool | no transactions: a reader can see half a job | raw data, pictures, training of models
- A **lakehouse**, files with a table layer | one copy for reports and models, changes whole or not at all | you put it together and look after it | large data and many tools
:::

What does that table layer do? A file in an object store cannot be changed, only added or replaced. So a table is *a list of files*, and a change is *a new list*. Switching from one list to the next is one small step, and it happens or it does not. Readers who began with the old list finish with it. The authors of the 2021 paper on lakehouses give the reason why people want it: with a lake **and** a warehouse you pay twice, copy all the time, and the warehouse is always behind.

::: predict Your orders table has 30 million rows and grows by 40,000 a day. Bhola wants five reports each morning. Which of the four do you choose?
---
The first one. 30 million rows of 200 bytes are 6 GB. A read copy of PostgreSQL adds that up in some seconds to a minute, and five times in the morning is nothing. Add a table with the sums for each day, and it is instant. A warehouse would bring new bills, new rights and a pipeline that can break at night. The day to change comes when questions take minutes, when several systems must be joined, or when analysts start to wait. At 4 million orders a day it comes soon.
:::

::: draw From the order to the morning report
Draw the way of order B7 until it shows in Bhola's report at 7:00. Write on each arrow how old the data may be there. Then mark the point from which you could build everything to the right of it again.
---
```time unit="min" max=600 alt="A timeline of a night. The order is paid at minute 0, it is in the raw files at minute 12, the cleaning job runs from minute 240 to 275, the star job to 310, the checks to 330, and Bhola reads at minute 540." cap="Minute 0 is 22:00."
"Order B7" 0..12 "paid" g
"Raw files" 12..240 "waits here, safe" o
"Clean" 240..275 "job" b
"Stars" 275..310 "job" y
"Checks" 310..330 "sums agree?" v
at 330 "ready"
at 540 "7:00, Bhola reads"
```
The point is the **raw files**. If the cleaning had a bug since March, repair it, and run it again for all days since March. The checks deserve their own bar: compare the number of orders and the sum with Ledger, and if they differ, show yesterday's report with a note. A wrong number costs more trust than a late one.
:::

::: quiz A table has 40 columns. A question sums one of them over all rows. Why is a column store so much quicker?
- [ ] It has an index on every column
- [ ] It keeps everything in memory
- [x] It reads that one column, and equal kinds of values lie together and are small
---
It reads about a fortieth of the bytes, and compression makes these few smaller still. There is no index for it, and the files may well lie on disks or in an object store.
:::
