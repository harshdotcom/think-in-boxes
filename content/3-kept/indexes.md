---
title: "Indexes: a second, sorted copy"
key: Index
lead: "An index is a sorted copy of one or two columns, with a pointer to the row. It turns a walk through the whole table into three or four steps. Every write pays for it."
hook: "The boxes lie on the shelf in the order in which they came. The card box is sorted by name, and each card says which shelf. Ledger needs one look at a card and one walk."
links: "choose-store: which order the data lies in, this lesson adds a second one; lsm-trees: the other great way to keep things sorted; search-index: an index over words; unique-ids: why random keys hurt a tree; d-typeahead: finding by the first letters, for millions"
terms: "index = a sorted copy of some columns that points to the rows; page = the block that a database reads and writes as one piece, 8 kB in PostgreSQL; B-tree = a flat, wide tree of sorted pages; composite index = an index over more than one column; covering index = an index that holds every column a question needs; query plan = the steps the database chose to answer a question"
docs: "B-Tree implementation, PostgreSQL 16 | https://www.postgresql.org/docs/16/btree-implementation.html; Multicolumn indexes, PostgreSQL 16 | https://www.postgresql.org/docs/16/indexes-multicolumn.html; Index-only scans and covering indexes, PostgreSQL | https://www.postgresql.org/docs/18/indexes-index-only-scans.html; Using EXPLAIN, PostgreSQL | https://www.postgresql.org/docs/19/using-explain.html"
---
```scene alt="Ledger stands beside a small box with sorted name cards from A to T. One card is lifted and says Ravi, shelf 9. An arrow leads from the card to one box on a large shelf with many unsorted boxes."
const g=night({moon:30}); shelf(262,118,[['9','y'],'7','2','4','1'],{w:42,h:38}); shelf(262,172,['8','3','6','5','0'],{w:42,h:38}); line(262,177,262,g); line(472,177,472,g); ledger(60,g,{look:'r',mood:'happy',pose:'point'}); const t=table(112,g,104,{h:46}); box(120,t-26,88,26,'A ... T',{fill:'steel',size:14}); box(122,t-64,84,28,'Ravi: 9',{fill:'y',size:14.5,r:3}); arrow([210,t-54],[258,99],{bend:.12,c:'y'});
```

::: why
Two facts. A disk hands out data in **pages**, not in single rows: PostgreSQL reads 8 kB or nothing. And rows lie in the order in which they arrived, because writing at the end is cheapest.

So "all orders of customer 42" may be anywhere, and the only safe way is to read every page. In a **sorted** list you could jump. But you cannot keep one table sorted by customer *and* by kitchen *and* by date. What you can do is keep small sorted copies beside it.
:::

## Wide and flat | B-tree | each page sends you to one of hundreds

Searching a sorted list by halves would need 18 jumps for 200,000 rows, and each jump may be another page. A page has room for hundreds of keys, so why divide only by two? A **B-tree** puts hundreds of signposts into each page.

```tree alt="A tree of three levels. The root holds 40 and 80. The search for 57 goes to the middle page with 50 and 60, then to the leaf with 50, 53, 57." cap="Looking for 57: right of 40, left of 80, then right of 50, left of 60. Three pages."
40 | 80 {hot}
  30 : below 40
    20 | 24 | 27
    30 | 33 | 38
  50 | 60 {hot} : 40 to 79
    40 | 44
    50 | 53 | 57 {hot}
    60 | 66 | 71
  90 : 80 and more
    80 | 84 | 88
    90 | 92 | 94
```

The lowest pages, the **leaves**, hold every key in order, each with the address of its row. (In MySQL's InnoDB, the leaves of the primary key hold the rows themselves.) Leaves are linked to their neighbours, so "everything from 50 to 70" means: go down once, then walk to the right.

This is a drawing. Now look into a real one. `pageinspect` is an extension that comes with PostgreSQL and shows the pages as they are:

```sql run
CREATE EXTENSION pageinspect;
CREATE TABLE orders (id bigint PRIMARY KEY);
INSERT INTO orders SELECT generate_series(1, 200000);

SELECT level AS levels_above_leaves FROM bt_metap('orders_pkey');
SELECT type, live_items AS keys FROM bt_page_stats('orders_pkey', 1)
UNION ALL
SELECT type, live_items FROM bt_page_stats('orders_pkey', 3);
```

A leaf (`l`) holds 367 keys, the first inner page (`i`) 286. With three levels that is 367 × 286 × 286, about **30 million** rows. A fourth level makes it 8.6 billion. The top levels stay in memory, so finding one order in a whole year of Dabba costs about two reads from the disk: one leaf, and the row itself.

## Growing by splitting | page splits | a full page becomes two, and tells its parent

A new key must go to its place, not to the end. If that leaf is full, it is split:

```cells alt="Before: one full leaf with 50, 53, 57 and 59, and a parent with 50. After inserting 55, two leaves 50, 53 and 55, 57, 59, and the parent has 50 and 55."
parent, before | 50 | _ | _ | _
leaf, full | 50 | 53 | 57 | 59
parent, after | 50 | 55 {g} | _ | _
leaf | 50 | 53 | _ | _
new leaf | 55 {g} | 57 | 59 | _
> 55 comes in. The upper half moves to a new page, and the parent gets one new signpost.
```

If the parent is full too, it splits as well, up to the root. That is how the tree gets a new level: it grows at the **top**, so all leaves are always equally deep.

::: gadbad Random keys
Gadbad changes the primary key from a counter to a random UUID. "A number is a number!" The same 200,000 rows go in. What happens to the index?
---
```sql run
CREATE TABLE in_order (id uuid PRIMARY KEY);
CREATE TABLE random  (id uuid PRIMARY KEY);
INSERT INTO in_order
  SELECT lpad(to_hex(n), 32, '0')::uuid
  FROM generate_series(1, 200000) n;
INSERT INTO random
  SELECT md5(n::text)::uuid FROM generate_series(1, 200000) n;

SELECT pg_relation_size('in_order_pkey') / 8192 AS pages_in_order,
       pg_relation_size('random_pkey')   / 8192 AS pages_random;
```
Growing keys always land in the last leaf, and PostgreSQL leaves the pages behind it 90% full. Random keys land everywhere, so pages split in the middle: 1,067 pages for what fits into 773 means that they are about two thirds full.

The size is the smaller problem. With growing keys, all writes go to **one** page, which is in memory. With random keys, each write needs a different leaf. Once the index is larger than the memory, each insert has to read a page from the disk first. [Ids that begin with the time](@unique-ids) avoid this.
:::

## Two columns, one order | composite | equal first, then range or sort

A **composite index** is sorted like a phone book: by the first column, and *within* it by the second.

```cells alt="An index on customer and time. The entries of customer 42 lie together and are sorted by time."
customer | 41 | 41 | 42 {y} | 42 {y} | 42 {y} | 43 | 43
placed at | 9:10 | 12:40 | 8:55 {y} | 12:05 {y} | 13:20 {y} | 11:30 | 12:06
> customer 42 in order of time: one run.   "Everybody at 12:05 or later": scattered over the whole index.
```

The PostgreSQL manual gives the exact rule: columns with `=` from the left, plus a range on the first column after them, decide **how much** of the index is read. All conditions further right only filter what has been read. So put the equal ones first, and the range or the sorting last.

To see it, we take 200,000 orders and a small helper that shows a plan with the number of pages:

```sql run file=schema.sql
CREATE TABLE orders (id bigint PRIMARY KEY, customer_id int,
  kitchen_id int, placed_at timestamptz, status text, total int);
INSERT INTO orders
  SELECT n, n * 77 % 2003, n * 101 % 997,
         timestamptz '2026-01-01' + n * interval '1 minute',
         CASE WHEN n % 500 = 0 THEN 'open' ELSE 'done' END,
         90 + n % 400
  FROM generate_series(1, 200000) n;
VACUUM ANALYZE orders;

-- asks twice, shows the second plan: then every page is in memory
CREATE FUNCTION plan(q text) RETURNS SETOF text LANGUAGE plpgsql
SET max_parallel_workers_per_gather = 0 AS $$
DECLARE line text; BEGIN
  EXECUTE q;
  FOR line IN EXECUTE 'EXPLAIN (ANALYZE, BUFFERS, COSTS OFF,
    TIMING OFF, SUMMARY OFF) ' || q
  LOOP RETURN NEXT regexp_replace(line,
    ' 00:00:00\+00''::timestamp with time zone', '''', 'g');
  END LOOP; END $$;
```

```sql run with=schema.sql hl="CREATE INDEX"
SELECT plan('SELECT placed_at, total FROM orders
  WHERE customer_id = 42 ORDER BY placed_at DESC LIMIT 10');

CREATE INDEX by_customer ON orders (customer_id, placed_at);

SELECT plan('SELECT placed_at, total FROM orders
  WHERE customer_id = 42 ORDER BY placed_at DESC LIMIT 10');
```

Read a plan from the inside out. `Seq Scan` walked through all pages and threw 199,900 rows away. `Buffers: shared hit` counts the pages: from 1,667 down to 13. And the `Sort` step is gone, because the index had the order already: it was read backwards.

::: predict "Orders of kitchen 7 in February." Is it the same whether you index `(kitchen_id, placed_at)` or `(placed_at, kitchen_id)`?
---
```sql run with=schema.sql
CREATE INDEX good ON orders (kitchen_id, placed_at);
SELECT plan('SELECT id FROM orders WHERE kitchen_id = 7
  AND placed_at >= ''2026-02-01''
  AND placed_at <  ''2026-03-01''');

DROP INDEX good;
CREATE INDEX turned ON orders (placed_at, kitchen_id);
SELECT plan('SELECT id FROM orders WHERE kitchen_id = 7
  AND placed_at >= ''2026-02-01''
  AND placed_at <  ''2026-03-01''');
```
44 pages against 198. Both find the same 41 rows, and both visit 41 pages of the table for them. The difference is the index. In the first order the 41 entries lie side by side, on 3 pages. In the second one, PostgreSQL has to read the entries of *all* kitchens in February: 157 pages.
:::

## Never touch the table | covering | if the index has it all, stay in the index

Of the 13 pages above, 10 were visits to the table, one for each row, only to fetch `total`. Put it into the index:

```sql run with=schema.sql
CREATE INDEX covering ON orders (customer_id, placed_at)
  INCLUDE (total);
SELECT plan('SELECT placed_at, total FROM orders
  WHERE customer_id = 42 ORDER BY placed_at DESC LIMIT 10');
```

```chart alt="Bars for the pages read: whole table 1,667, index 13, covering index 4." h=190 ylog min=1 cap="Pages read for the last ten orders of one customer. The bars grow with the number of digits, or the last one would be invisible."
bar "whole table" 1667 r "1,667 pages"
bar "index" 13 y "13 pages"
bar "covering index" 4 g "4 pages"
```

`Index Only Scan` with `Heap Fetches: 0`: the table was not opened. This works only as long as PostgreSQL knows that all rows of a page are visible to everybody, and it learns that from `VACUUM`. On a table that changes all the time, a covering index often has to look into the table anyway.

::: trade Which kind of index?
- **B-tree** | `=`, `<`, ranges, sorting, first letters | grows with every row | nearly always
- **Partial** (`WHERE status = 'open'`) | tiny: here 400 entries, not 200,000 | helps only questions with the same condition | you always ask for the few unfinished ones
- **GIN** | finds rows by one of many values inside them: words, tags, JSON | slow to update | search in texts and lists
- **BRIN** | a few pages for a huge table: smallest and largest value of each block | useful only if the rows lie in that order already | logs, measurements by time
:::

## Every index is a tax | the price | each write pays for every index

::: trap One index for each question
A table with six indexes is seven sorted things. A new row must be put into all of them, each in a different place. In PostgreSQL even an `UPDATE` of one column can need a new entry in *every* index, because it writes a new version of the row at a new address. So look for indexes that nobody uses (`idx_scan = 0` in `pg_stat_user_indexes`, but keep the unique ones, they guard a rule), and for those that are the beginning of another one: `(customer_id)` is rarely needed beside `(customer_id, placed_at)`.
:::

And sometimes an index exists and the database ignores it. It is mostly right:

| The question | Why the index does not help |
| --- | --- |
| `WHERE status = 'done'` | 99.8% of the rows match. Reading everything in one go is cheaper than jumping |
| `WHERE lower(name) = 'asha'` | the index is sorted by `name`, not by `lower(name)`. Index the expression |
| `WHERE name LIKE '%sha'` | sorted by the first letters, asked for the last ones |
| `WHERE placed_at > ...` with an index on `(customer_id, placed_at)` | the first column is missing. (PostgreSQL 18 can jump from customer to customer, a *skip scan*, which pays only when there are few of them) |

::: bhola The big red list
"On my screen I want all open orders of all kitchens, oldest first. Refresh it every second." There are 1.5 billion orders, and about 50,000 are open. Which index, and how large is it?
---
`CREATE INDEX open_orders ON orders (placed_at) WHERE status = 'open'`. It holds only the 50,000 open orders. At 367 entries in a page that is about 140 pages, or 1 MB. When an order is done, it leaves the index. Build it with `CREATE INDEX CONCURRENTLY`: without that word, all writes to the table wait until it is finished, and with 1.5 billion rows that is a long lunch.
:::

::: draw Put in 72
Take the tree at the top of the page. A leaf has room for three keys, an inner page for two signposts. Now 72 comes in. Draw the tree afterwards.
---
The leaf `60 66 71` is full and splits. The parent `50 60` would need a third signpost, so it splits too. And the root `40 80` is also full. The tree gets a new top:
```tree alt="The tree after inserting 72. A new root holds 60. Below it are two pages, 40 and 80. The full leaf was split into 60, 66 and 71, 72. The leaves are written below their parents."
60 {g}
  40
    30 : 20 24 27 and 30 33 38
    50 : 40 44 and 50 53 57
  80 {g}
    71 {g} : 60 66 and 71 72
    90 : 80 84 88 and 90 92 94
```
One insert changed three old pages and made four new ones. With real pages of hundreds of keys this is rare. Trees differ in whether the middle key goes left or right, so yours may look a little different and be right.
:::

::: quiz You have an index on `(kitchen_id, status, placed_at)`. Which question can it answer by reading one short run?
- [ ] All open orders since noon
- [ ] All orders of kitchen 7 since noon
- [x] All open orders of kitchen 7 since noon
---
Only the third gives equal values for the first two columns and a range for the third. The first question misses the first column. In the second one `status` is missing, so all of today's and all older orders of kitchen 7 must be looked at in the index.
:::
