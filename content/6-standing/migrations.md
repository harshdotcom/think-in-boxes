---
title: "Migrations: changing the wheels while driving"
key: Migration
lead: "The data must take a new shape, and the shop may not close. The answer is always the same: add the new beside the old, move over in small steps that can each be taken back, and remove the old last."
hook: "The new bridge stands beside the old one until the last cart is across. Nobody takes down the first bridge while people are still on it."
links: "deploys: why old and new code run at the same time; transactions: what a lock is and who waits for it; outbox: how a second store hears of every change; services: a cut through a system is a migration too; recovery: what you want to have before you begin; adapter: the class that hides old and new behind one face"
terms: "migration = a change of the shape or the place of stored data; backfill = filling the new place with the old data; expand and contract = first add the new, then move everybody, then remove the old, also called parallel change; dual write = writing to old and new for a while; dual read = reading both and comparing, while the answer still comes from the old; cutover = the moment from which the new one gives the answers; strangler fig = replacing a system piece by piece behind the same door; lock queue = everybody who waits behind somebody who waits for a table"
docs: "ALTER TABLE, PostgreSQL 16 | https://www.postgresql.org/docs/16/static/sql-altertable.html; Online migrations at scale, Stripe, 2017 | https://stripe.com/en-gb/blog/online-migrations; Parallel Change, Danilo Sato, 2014 | https://www.martinfowler.com/bliki/ParallelChange.html; Strangler Fig, Martin Fowler | https://www.martinfowler.com/bliki/StranglerFigApplication.html"
---
```scene alt="Two bridges side by side over a gap. A scooter crosses the old wooden bridge. Hands works on the new one, which is nearly finished. Juhi stands on the right and holds up one hand: not yet."
const g=night({moon:240,k:.5}); box(116,g-1,258,46,'',{fill:'dark',r:0}); box(100,g-30,290,12,'',{fill:'o',r:2}); for(let i=0;i<6;i++) line(118+i*50,g-18,118+i*50,g+34,{c:'o'}); text(362,g-36,'old',{size:15,c:'o'}); box(100,g-104,214,12,'',{fill:'g',r:2}); for(let i=0;i<5;i++) line(112+i*48,g-92,112+i*48,g-32,{c:'g'}); box(318,g-104,64,12,'',{dash:1,r:2}); hands(280,g-104,{n:1,look:'r',mood:'happy',k:.75}); scooter(190,g-30); text(350,g-112,'new',{size:15,c:'g'}); juhi(436,g,{look:'l',mood:'calm',pose:'stand',say:'Not yet.'}); bhola(48,g,{look:'r',mood:'doubt',pose:'hips'});
```

::: why
Code can be replaced in a second: the new version starts, the old one stops. Data cannot. A billion rows take hours to touch, and while you touch them, customers write more.

And there is never a moment at which "everything" switches. While new servers start, old ones still work. For some minutes, or for some days, **two versions of the code read and write the same data**. So a change that only the new code understands breaks the old code, and the other way round. From this one fact follows every rule in this lesson: *each single step must be right for the version before it and for the version after it.*
:::

::: talk
bhola: 99 rupees and 50 paise. The menu won't let me type the 50 paise!
juhi: The price is a whole number of rupees. In 1.4 billion rows.
bhola: Then rename the column. One minute, no?
gadbad grin: Yes! One minute. At lunch, please. I will bring friends.
:::

## Beside, move, remove | expand, contract | first add, then move everybody, then remove

We want `price_paise bigint` in place of `price integer`. The brave way is one command: change the type, multiply by 100. Then old code writes 99 for ninety-nine rupees, new code reads 99 paise, and for ten minutes lunch costs one rupee. Here is the way that nobody notices:

```cells alt="Seven steps in columns. The old column is written in steps 1 to 5 and gone in step 7. The new column is written from step 2, filled in step 3, compared in step 4, read from step 5. In step 6 the old one is no longer written."
step | 1 add | 2 write both | 3 fill | 4 compare | 5 read new | 6 stop old | 7 remove
old: write | yes {o} | yes {o} | yes {o} | yes {o} | yes {o} | no | gone
old: read | yes {o} | yes {o} | yes {o} | yes {o} | no | no | gone
new: write | no | yes {g} | yes {g} | yes {g} | yes {g} | yes {g} | yes {g}
new: read | no | no | no | in secret {y} | yes {g} | yes {g} | yes {g}
> every step is one small release; up to and including step 5 you can go back one step without losing anything
```

This is called **expand and contract**. Look at two columns more closely.

**Step 5** reads the new and still *writes the old*. It looks useless. It is your way back: if the new column turns out wrong on Tuesday, you go back to reading the old one, and it is complete. After step 6 it is not. So leave days between 5 and 6, and a full week between 6 and 7.

**Step 7** is the only one that destroys something. It is also the one that is forgotten. Then the table carries a dead column for years, and each new colleague asks which of the two is right. Put it in the calendar when you begin.

```sql run hl="ADD COLUMN || SET price_paise = price * 100 || DROP COLUMN"
CREATE TABLE lines (id int PRIMARY KEY, price int NOT NULL);
INSERT INTO lines SELECT n, 90 + n % 60 FROM generate_series(1, 10000) n;

-- 1: add. No default, no NOT NULL: old code knows nothing of it
ALTER TABLE lines ADD COLUMN price_paise bigint;

-- 2: new code writes both
INSERT INTO lines VALUES (10001, 99, 9950);

-- 3: fill, only where nothing is yet, in small bites
UPDATE lines SET price_paise = price * 100
WHERE price_paise IS NULL AND id BETWEEN 1 AND 5000;
UPDATE lines SET price_paise = price * 100
WHERE price_paise IS NULL AND id BETWEEN 5001 AND 10000;

-- 4: compare. Rupees must agree, paise are new
SELECT count(*) AS all_lines,
       count(*) FILTER (WHERE price_paise IS NULL) AS empty,
       count(*) FILTER (WHERE price_paise / 100 <> price) AS different
FROM lines;

-- 7: a week after the last reader is gone
ALTER TABLE lines DROP COLUMN price;
```

One catch: begin step 3 only when the *last* server with the old code is gone. In the minutes of the change, an old server may still have altered `price` alone, in a line that already had its paise. Such lines are not empty, so step 3 passes them by. Step 4 is there to find them.

## Short locks | the lock queue | not the change is long, but the waiting behind it

`ALTER TABLE` in PostgreSQL takes the strictest lock unless the manual says otherwise: nobody may even *read* meanwhile. For many changes this lasts a millisecond, because only the description of the table changes. So why does the shop stand still?

```seq alt="A report reads the orders table for ten minutes. An ALTER TABLE has to wait for it. All customers who come after it have to wait behind the ALTER." still
actors: r "Report" cron, d "orders" db, m "Migration" worker, c "Customers" client
r -> d: long SELECT, ten minutes
m -> d: ALTER TABLE, 1 ms of work
note m,d: waits for the report
c -> d: read an order
c -> d: read an order
note c,d: all wait behind the ALTER
... ten minutes
d --> r: finished
d --> m: done
d --> c: at last
```

The lock is a **queue**. The migration waits for one slow reader, and everybody else waits behind the migration. The cure is a single line: be impatient, give up, try again. A small table to try it on:

```sql run file=lines.sql quiet
CREATE TABLE lines (id int PRIMARY KEY, price int NOT NULL);
INSERT INTO lines SELECT n, 90 + n % 60 FROM generate_series(1, 1000) n;
```

```sql run sessions with=lines.sql
A> BEGIN;
A> SELECT count(*) FROM lines;
B> SET lock_timeout = '200ms';
B> ALTER TABLE lines ADD COLUMN note text;
A> COMMIT;
B> ALTER TABLE lines ADD COLUMN note text;
B> SELECT count(*) FROM lines WHERE note IS NULL;
```

What is cheap and what is dear? For PostgreSQL 16:

| Change | What it does | Do this |
| --- | --- | --- |
| Add a column, empty or with a fixed default | changes the description only | with `lock_timeout` |
| Change the type | **writes the whole table again**, all wait | expand and contract |
| Build an index | reads go on, **writes wait** | `CREATE INDEX CONCURRENTLY`: slower, reads twice, nobody waits. If it fails, drop the invalid rest |
| Add a rule (`CHECK`, foreign key) | reads all rows to check them | first `NOT VALID` (only new rows are checked), later `VALIDATE`, with a mild lock |
| Remove a column | changes the description only | after the last reader is gone |

Other databases differ, sometimes from one version to the next. So look in the manual, and *try it on a copy with real size*. On a thousand rows, everything is quick.

## Fill in small bites | backfill | a few thousand rows, a pause, and always repeatable

::: trap One UPDATE for a billion rows
It is one transaction. It holds locks on every row it has touched until the end. It makes a second version of each row, so the table may double. The [copies](@replication) fall behind. And if it breaks after five hours, all of it is undone, and you begin again.
:::

So walk through the table by its key, a few thousand rows at a time, each bite its own transaction. Between two bites look at the pulse: *are the copies behind? is the shop slow?* Then wait. Write down how far you are, and make each bite harmless when it is repeated.

::: predict 1.4 billion rows, bites of 5,000. A bite takes 0.2 seconds, and you pause as long again, so that the shop stays quick. How long does it take?
---
280,000 bites × 0.4 s = 112,000 seconds, about **31 hours**. That sounds bad and is not: nobody waits for it. A backfill has all the time in the world, because the old column is still right. What must be quick are the locks, not the job.
:::

::: gadbad The slow hand
Your backfill is a small program. It reads line 7: price 90. Before it writes, Bhola changes the price of line 7 to 95.50, and the new code writes *both* columns, correctly. Then your program writes what it had calculated. What stands there now, and how do you make it impossible?
---
```seq still alt="The backfill reads price 90. The service writes 95 and 9550. The backfill then writes 9000 over the newer value."
actors: b "Backfill" worker, d "lines" db, s "New code" app
b -> d: read line 7
d --> b: price 90
s -> d: price 95, paise 9550
b -> d: paise 9000
note d: 95 and 9000: they disagree
```
The older value has won, and nobody sees an error. Never let the backfill carry a value through its own memory. Let the database do it in one step, and **only where nothing is yet**: `SET price_paise = price * 100 WHERE price_paise IS NULL`. The new code always wins, because it has always written already. If the new place is *another database*, this trick is not available. Then compare version numbers, or let the change log of the old one feed the new one, in order.
:::

## Trust, but look | dual reads | ask both, answer with the old, count the differences

You think that old and new say the same. How do you *know*? For some days, let the service read both. The customer gets the old answer. If the new one differs, write a line, with the id.

```py run hl="differences.append || return a"
from collections.abc import Callable

old = {7: 95, 8: 120, 9: 80}  # rupees
new = {7: 9550, 8: 12000, 9: 80}  # paise; 9 was forgotten to multiply
differences: list[str] = []


def price(line: int, check: Callable[[int, int], bool]) -> int:
    a = old[line]
    try:
        b = new[line]
        if not check(a, b):
            differences.append(f"line {line}: old {a}, new {b}")
    except KeyError:
        differences.append(f"line {line}: missing in the new one")
    return a  # the customer always gets the old answer


for line in old:
    price(line, check=lambda a, b: b // 100 == a)
print(differences)
```

The new path must never harm the old one: not by an error, and not by its time. Give it a short timeout, or do it for one request in a hundred. **Stripe** described this way in 2017, when it moved hundreds of millions of subscriptions into a table of their own: write both, compare reads with a small library that raises an alarm at the first difference, move the reads, move the writes, remove the old. The heavy search for what still had to be copied ran on a snapshot in a separate cluster, not on the database that serves customers.

The number of differences tells you when to go on. Not "few". **Zero**, for some days, or a reason for each one.

## A whole system | strangler fig | behind the same door, piece by piece, until the old one is empty

Sometimes not a column is old, but everything. The dream is to write it anew and switch over on one Sunday. Such projects take years, the old system keeps changing meanwhile, and on that Sunday everything is tried for the first time at once. Martin Fowler found a better picture in the forests of Queensland: a **strangler fig** begins in the branches of a tree, grows around it slowly, and in the end stands by itself.

```arch alt="In three steps, a gateway is put in front of the old system. Then the menu moves to a new service while the rest stays. Then orders move too, and the old system is switched off." gy=40 gx=80
step "First only a door. All requests go through the gateway to the old system. Nothing has changed, and this alone is worth testing."
c: client "Customers" @0,0.5
g: gate "Gateway" "who does what?" @1,0.5
o: app "Old system" "does everything" @2,1 {till=2}
c -> g
g -> o "all" {till=1}
step "One piece moves: the menu. It is read-only and harmless. If it goes wrong, one line in the gateway leads back."
m: app "New menu" @2,0
g -> m "/menus"
g -> o "the rest" {till=2}
o ~> m "changes" {till=2 from=t to=b}
step "Piece by piece. The last one is the hardest. Then nobody asks the old system any more, and it may be switched off."
n: app "New orders" @2,1
g -> n "/orders"
```

Each piece is useful on its own. If the project is stopped after a year, and many are, you still have half a better system and not half of nothing.

::: bhola Back!
It is Wednesday. Since Monday the service reads and writes only the new column (step 6). Bhola calls: "Prices in the bill are wrong for all kitchens with discounts. Go *back* to last week!" Can you?
---
Not without thinking. Since Monday nobody has written the old column, so going back would show prices from Monday morning. You have three ways, from good to bad: repair **forward**, because only the discount rule is wrong and the raw data is right. Or fill the old column again from the new one, for the rows since Monday, and then go back: a small backfill in the other direction. Or restore, and lose three days.

And you learn why one waits between steps 5 and 6. Discounts are paid out on Tuesdays. A migration should live through one full week, one end of a month, and whatever else happens in your business only sometimes, *before* it burns the bridge.
:::

::: draw Rename a column
"Rename `phone` to `mobile`" sounds like one second. Write down all steps as separate releases, and for each: what does the code from *before* this step do, if it still runs? Which steps may be taken back?
---
```time unit=day max=30 alt="A timeline of thirty days. The column is added on day 0, both are written from day 1, the backfill runs from day 2 to 4, comparing from day 4 to 8, the new one is read from day 8, the old one is written until day 15 and removed on day 24."
"Add mobile" 0..1 "" b
"Write both" 1..15 "write phone and mobile" g
"Fill" 2..4 "bites" v
"Compare" 4..8 "in secret" y
"Read mobile" 8..30 "answers from the new one" g
"Phone unused" 15..24 "still there" o
at 15 "no quick way back"
at 24 "drop phone"
```
Seven steps for one word. That is the honest price, and there is a cheaper answer worth offering: *leave the name*, and let the code call it `mobile`. A mapping in [the repository](@repository) costs one line. Migrate for a meaning that has changed, and think twice before you migrate for beauty.
:::

::: quiz Why does the new code go on writing the old column after it has started to read the new one?
- [ ] Because the database needs both columns for its index
- [x] So that you can go back to reading the old one without losing data
- [ ] Because the backfill is not finished yet
---
The old column stays complete, and so the last step can be undone in a minute. The backfill must have ended long before, otherwise the new column would not be ready to be read.
:::
