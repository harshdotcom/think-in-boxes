---
title: "Two editors, one row: optimistic and pessimistic locks"
key: Row locks
lead: "Two people change the same row. Either you let both work and check at the end whether somebody was quicker, or you let one in and make the other wait. Both are right somewhere, and one of them will not survive a lunch break."
hook: "Both took a copy of card number 3. The first one back turned it into number 4. The second one is refused, and that is good: nobody was overwritten without knowing it."
links: "transactions: the four promises on which all of this stands; races: the same accident in memory; aggregates: what exactly one version number should guard; rest-api: the same check, spoken in HTTP; queues: when the work list deserves a system of its own; d-tickets: a million people who want the same row"
terms: "optimistic locking = nobody waits, and a write counts only if the row is still the version that was read; pessimistic locking = lock the row before you work on it, and all others wait; version column = a number in the row that rises with every change; offline lock = a protection that lasts longer than one database transaction; SKIP LOCKED = give me rows that nobody holds, and do not wait for the others; claim = a worker writes its name and an end time on a job, so that no lock has to stay open"
docs: "Explicit Locking, PostgreSQL 16 | https://www.postgresql.org/docs/16/explicit-locking.html; SELECT, the locking clause, PostgreSQL 16 | https://www.postgresql.org/docs/16/sql-select.html; Optimistic Offline Lock, David Rice in Fowler's catalogue | https://martinfowler.com/eaaCatalog/optimisticOfflineLock.html; Configuring a Version Counter, SQLAlchemy 2.0 | https://docs.sqlalchemy.org/en/20/orm/versioning.html"
---
```scene alt="In a lamp-lit office, Ledger holds up card number 4. On the left Bhola hands in his copy with number 3 and is stopped. On the right Juhi goes away content."
const g=room({lamp:244}); bhola(70,g,{look:'r',mood:'shock',pose:'give'}); paper(118,g-104,48,58,3); text(142,g-112,'no. 3',{size:15,b:1}); cross(146,g-72,16); table(176,g,136,{h:44}); ledger(244,g-44,{mood:'calm',look:'l',k:.9}); box(270,g-92,58,40,'no. 4',{fill:'y',size:16}); juhi(410,g,{look:'l',mood:'happy',say:'I was first'});
```

::: why
A transaction protects you for milliseconds. A person who fills in a form thinks for minutes, and then the phone rings. Between *reading* the row and *writing* it back lies a time in which the row belongs to nobody, and whoever writes last wipes out what came in between.

There are only two ways to deal with a gap like that. Close it: nobody else may enter while I am here. Or measure it: enter freely, and compare at the end. Closing costs waiting, always. Measuring costs work that is thrown away, sometimes. So everything depends on one question: **how often do two people really want the same row?**
:::

## The form that was open for ten minutes | the gap | a person thinks longer than a lock may last

```sql file=kitchen.sql run
CREATE TABLE kitchen (
    id int PRIMARY KEY, name text, lunches int, closes time,
    v int NOT NULL DEFAULT 3);  -- the version
INSERT INTO kitchen VALUES (7, 'Bhola', 200, '14:00');

CREATE TABLE job (
    id int PRIMARY KEY, what text,
    state text DEFAULT 'waiting', until timestamptz);
INSERT INTO job VALUES
    (1, 'dosa'), (2, 'thali'), (3, 'idli'), (4, 'chai');
```

In the office, Mira opens the page of kitchen 7 to raise the number of lunches. Bhola opens the same page at home to close an hour later. Each page shows *all* fields, and "Save" sends all of them back.

```sql run sessions with=kitchen.sql
A> SELECT lunches, closes FROM kitchen WHERE id = 7;
B> SELECT lunches, closes FROM kitchen WHERE id = 7;
A> UPDATE kitchen SET lunches=250, closes='14:00' WHERE id=7;
B> UPDATE kitchen SET lunches=200, closes='15:00' WHERE id=7;
A> SELECT lunches, closes FROM kitchen WHERE id = 7;
```

Mira's 250 is gone, and nobody was told. This is the [lost update](@transactions), and this time no isolation level can help. The reads and the writes were *different requests*, so they lay in different transactions. The database never knew that they belonged together.

Could you keep one transaction open while Bhola thinks? Then the row stays locked during his lunch, and his closed laptop holds up the whole office. Locks for people must live outside the database transaction. They are called **offline locks**.

## A number in the row | version column | write only if the version is still the one I read

Give the row a number that rises with every change. Read it together with the data, carry it through the form, and hand it in with the save. This is **optimistic locking**.

```sql run sessions with=kitchen.sql
A> SELECT lunches, closes, v FROM kitchen WHERE id = 7;
B> SELECT lunches, closes, v FROM kitchen WHERE id = 7;
A> UPDATE kitchen SET lunches=250, v=4 WHERE id=7 AND v=3 RETURNING v;
B> UPDATE kitchen SET closes='15:00', v=4 WHERE id=7 AND v=3 RETURNING v;
A> SELECT lunches, closes, v FROM kitchen WHERE id = 7;
```

B's update found **no row** with number 3. No error, no waiting, only "0 rows". The program must look at that zero, or all of this was for nothing.

```py run as=shelf type hl="AND version = ? || if done.rowcount == 0:"
import sqlite3
from dataclasses import dataclass, replace


class Outdated(Exception):
    """Somebody saved after you had read."""


@dataclass(frozen=True)
class Kitchen:
    id: int
    lunches: int
    closes: str
    version: int


class Kitchens:
    def __init__(self, db: sqlite3.Connection) -> None:
        self._db = db

    def get(self, id: int) -> Kitchen:
        sql = "SELECT id, lunches, closes, version FROM kitchen WHERE id = ?"
        return Kitchen(*self._db.execute(sql, [id]).fetchone())

    def save(self, k: Kitchen) -> Kitchen:
        done = self._db.execute(
            """UPDATE kitchen SET lunches = ?, closes = ?, version = ?
               WHERE id = ? AND version = ?""",
            [k.lunches, k.closes, k.version + 1, k.id, k.version],
        )
        if done.rowcount == 0:
            raise Outdated(f"kitchen {k.id} is no longer at {k.version}")
        return replace(k, version=k.version + 1)


db = sqlite3.connect(":memory:", isolation_level=None)
db.execute("CREATE TABLE kitchen (id, lunches, closes, version)")
db.execute("INSERT INTO kitchen VALUES (7, 200, '14:00', 3)")
kitchens = Kitchens(db)

mira, bhola = kitchens.get(7), kitchens.get(7)
print("saved:  ", kitchens.save(replace(mira, lunches=250)))
try:
    kitchens.save(replace(bhola, closes="15:00"))
except Outdated as why:
    print("refused:", why)
```

What next? That depends on who is at the other end.

- **A program** reads again, *decides* again and saves again. The whole piece of business repeats, not only the last line.
- **A person** must be asked. Show what has changed, keep what they typed.

```py run after=shelf hl="k = kitchens.get(id)"
from collections.abc import Callable


def change(id: int, rule: Callable[[Kitchen], Kitchen]) -> int:
    for attempt in range(1, 6):
        k = kitchens.get(id)
        if attempt == 1:  # somebody else is quicker, once
            kitchens.save(replace(k, lunches=k.lunches + 5))
        try:
            kitchens.save(rule(k))
            return attempt
        except Outdated:
            continue
    raise Outdated("five times in a row: use another lock here")


tries = change(7, lambda k: replace(k, lunches=k.lunches - 1))
print("attempts:", tries, " ", kitchens.get(7))
```

250 plus 5 minus 1 is 254. Neither change was lost. Libraries bring this along: in SQLAlchemy you name the column once (`version_id_col`), and a save that finds no row raises `StaleDataError`. Between machines, the same number travels as an [`ETag`](@rest-api).

::: trap The check that always passes
A careful colleague writes in `save`: "read the current version, then `UPDATE ... WHERE version = current`". It never fails. It cannot, because it compares the row with *itself*, one millisecond apart. The number that counts is the one **the person saw**, so it must have travelled through the form and back. A hidden field in the page is part of the lock.
:::

## Lock first, then work | FOR UPDATE | read and lock in one step, the others wait

Now the other way. Kitchen 7 has 200 lunches to give, and at noon thirty offices want to book some in the same second. Here, hoping for the best is a bad plan. Take the row and hold it: **pessimistic locking**.

```sql run sessions with=kitchen.sql
A> BEGIN;
A> SELECT lunches FROM kitchen WHERE id = 7 FOR UPDATE;
B> SELECT lunches FROM kitchen WHERE id = 7;
B> BEGIN;
B> SELECT lunches FROM kitchen WHERE id = 7 FOR UPDATE;
A> UPDATE kitchen SET lunches = lunches - 40 WHERE id = 7;
A> COMMIT;
B> COMMIT;
```

Read it slowly, there are three lessons in it. B's *plain* read did not wait: a row lock stops writers and lockers, never readers. B's second read did wait, and then got **160**, the new value, not the 200 from before (at *read committed*, the normal setting). And A's lock went away with `COMMIT`. There is no "unlock".

What if B does not want to stand there? There are two ways to say so:

```sql run sessions with=kitchen.sql
A> BEGIN;
A> SELECT lunches FROM kitchen WHERE id = 7 FOR UPDATE;
B> SELECT lunches FROM kitchen WHERE id = 7 FOR UPDATE NOWAIT;
B> SET lock_timeout = '200ms';
B> SELECT lunches FROM kitchen WHERE id = 7 FOR UPDATE;
A> COMMIT;
```

`NOWAIT` gives up at once, a `lock_timeout` after a while. Without either, PostgreSQL waits as long as it takes. For a web page, set the timeout. And if you need several rows, take them in a fixed order (`ORDER BY id`), or you will meet a [deadlock](@deadlock).

::: deep There are four strengths
`FOR UPDATE` is the strongest: "I may delete this row or change its key". `FOR NO KEY UPDATE` is what a normal `UPDATE` takes by itself. `FOR SHARE` says "nobody may change it, but others may share it with me". `FOR KEY SHARE` is the weakest: "do not delete it, and leave the key alone".

Why so fine? Because of children. To add a line to order 7 you only need order 7 to *stay*, not to stay unchanged. `FOR NO KEY UPDATE` and `FOR KEY SHARE` can be held together, and `FOR UPDATE` blocks both. So if you change a parent row but not its key, `FOR NO KEY UPDATE` lets more others through.
:::

::: predict Sixty people, one row
Each transaction on the row "vouchers left" holds its lock for 20 ms, because it also writes an order. 60 people press the button in the same moment. How long does the last one wait with `FOR UPDATE`? And how many attempts are needed in all with a version number, if everybody who loses tries again at once?
---
With the lock they stand in line: the last one is done after 60 × 20 ms = **1.2 s**.

With the version, all 60 read number 1 and one of them wins. Then 59 read number 2 and one wins, and so on.

```py run
def attempts(people: int) -> int:
    return sum(range(1, people + 1))


for people in (1, 2, 5, 60):
    total = attempts(people)
    print(f"{people:3} people: {total:5} attempts, {total - people} wasted")
```
1,830 attempts for 60 changes, in the worst case. The line is boring, and it wins. Quicker than both is to need no gap at all: `UPDATE ... SET left = left - 1 WHERE left > 0`, last in the transaction, so that the lock is held for one millisecond and not for twenty.
:::

## Take what nobody holds | SKIP LOCKED | several workers, one table, nobody waits

A table of jobs, and several workers. With `FOR UPDATE` alone, all of them would queue up for the *first* job. But a worker does not want job 1. It wants **any** job that is free.

```sql run sessions with=kitchen.sql
A> BEGIN;
A> SELECT id FROM job WHERE state='waiting' LIMIT 1 FOR UPDATE SKIP LOCKED;
B> BEGIN;
B> SELECT id FROM job WHERE state='waiting' LIMIT 1 FOR UPDATE SKIP LOCKED;
A> ROLLBACK;
B> UPDATE job SET state = 'done' WHERE id = 2;
B> COMMIT;
A> SELECT id FROM job WHERE state='waiting' LIMIT 1 FOR UPDATE SKIP LOCKED;
```

A took job 1, B went straight past it to job 2. Then A "crashed" (`ROLLBACK`; a lost connection does the same, once the server notices it). Its lock fell off, and job 1 lies on the table again as if nothing had happened. A small, honest [queue](@queues) in ten words of SQL, and it lies in the same transaction as your other data.

The manual gives a fair warning: what you see this way is *not* a consistent view of the table. Use it to hand out work, never to count or to add up.

It has a limit too: the transaction stays open as long as the work lasts. For 50 ms that is fine. For a video of ten minutes, do not hold a lock. Write a **claim** with an end time into the row, and commit at once:

```sql run with=kitchen.sql
UPDATE job SET state = 'taken', until = now() + interval '15 min'
WHERE id = (
    SELECT id FROM job
    WHERE state = 'waiting' OR (state = 'taken' AND until < now())
    ORDER BY id LIMIT 1
    FOR UPDATE SKIP LOCKED)
RETURNING id, what, state;
```

The lock now lasts for one statement, and the *row* remembers who is at work. If the worker dies, the end time passes and somebody else may take the job.

```state alt="A job starts as waiting. Take it moves it to taken. Done leads to done. When the time runs out, it goes back to waiting."
[*] @0,0
w: state "Waiting" @1,0
t: state "Taken" "until 12:15" @2,0 {c=y}
d: final "Done" @3,0
[*] -> w
w -> t "take it"
t -> d "finished"
t -> w "time is up" {from=b to=b}
```

::: gadbad The worker that was only slow
Your worker took a job until 12:15. I let its machine sleep. At 12:16 another worker takes the same job and finishes it. At 12:17 the first one wakes up, knows nothing, and writes its result. What saves you?
---
The version column, a second time. Let every *taking* raise the number, and let the end check it:

```sql run with=kitchen.sql
ALTER TABLE job ADD version int DEFAULT 1;
UPDATE job SET state = 'taken', version = 3 WHERE id = 1;

UPDATE job SET state = 'done' WHERE id = 1 AND version = 2;
UPDATE job SET state = 'done' WHERE id = 1 AND version = 3
RETURNING id, state;
```
The sleeper holds number 2 and finds no row. Between machines this number is called a [fencing token](@locks). It is the same idea: hope, and check at the end. The *mail* that the worker sent on the way cannot be taken back, so the work itself should be [safe to do twice](@idempotency).
:::

## Which one? | the choice | how often two meet, and how long they stay

Three people want the same row, and each needs 20 ms. Compare what the machine does:

```time unit=ms max=70 alt="With a lock, Asha works from 0 to 20, Bhola waits and works from 20 to 40, Chetan waits until 40 and works until 60. With versions all three work from 0 to 20, two of them for nothing, then two again, one for nothing, then one."
"lock: Asha" 0..20 "work" g
"Bhola" 20..40 "work" g
"Chetan" 40..60 "work" g
"version: Asha" 0..20 "work" g
"Bhola" 0..20 "wasted" r
20..40 "work" g
"Chetan" 0..20 "wasted" r
20..40 "wasted" r
40..60 "work" g
```

The last one is done at the same moment. The version number did not make the row faster, it made the waiting *busy*. When two rarely meet, there is nothing to waste and nobody has to hold anything: then it is the better one.

```flow alt="Can one statement do it? Then use one UPDATE. Otherwise: is a person or another machine thinking in between? Then a version number. Otherwise: do many want the same row? Then FOR UPDATE, or SKIP LOCKED if any row will do. Otherwise a version number."
s: start "read, decide, write" @0,0
q1: ask "can one UPDATE\ndecide it?" @1,0
a1: ok "one UPDATE" "with a condition" @1,1
q2: ask "a person thinks\nin between?" @2,0
a2: ok "version number" @2,1
q3: ask "do many want\nthe same row?" @3,0
a3: ok "FOR UPDATE" "or SKIP LOCKED,\nif any row will do" @3,1
s -> q1
q1 -> a1 "yes"
q1 -> q2 "no"
q2 -> a2 "yes"
q2 -> q3 "no"
q3 -> a3 "yes"
q3 -> a2 "seldom" {from=l to=r mid=10}
```

::: trade How do you protect a row?
- One `UPDATE` with a condition | shortest lock, no repeats, no extra column | only for decisions that fit into SQL | counters, stock, status changes
- A version number | nobody waits, survives lunch breaks and lost connections | the loser's work is thrown away or must be merged | forms, and rows that two people rarely want at once
- `SELECT ... FOR UPDATE` | everyone gets a turn, nothing is thrown away | everyone waits, connections are held, deadlocks are possible | many want the same row for a very short time
- `FOR UPDATE SKIP LOCKED` | workers never wait for each other | order is only roughly kept, no true picture of the table | handing out jobs, seats or numbers where any one will do
:::

::: bhola "I had typed for ten minutes!"
"Your clever number throws my text away and tells me to start again. Mira changed the *lunches*. I changed the *closing time*. Where is the quarrel?" He is right. Make it kinder, without going back to the lost update.
---
You have three versions in hand: what he **saw**, what he **wants**, and what is stored **now**. Compare field by field, as Git does with lines:

```py run
type Row = dict[str, str]


def merge(saw: Row, wants: Row, now: Row) -> tuple[Row, list[str]]:
    result, quarrels = dict(now), []
    for field, value in wants.items():
        if value == saw[field]:
            continue  # he did not touch it
        if now[field] not in (saw[field], value):
            quarrels.append(field)  # both touched it
        result[field] = value
    return result, quarrels


saw = {"lunches": "200", "closes": "14:00"}
bhola = saw | {"closes": "15:00"}
print(merge(saw, bhola, saw | {"lunches": "250"}))
print(merge(saw, bhola, saw | {"closes": "13:00"}))
```
Only for a real quarrel do you show him both values and ask. The save that follows still carries a version number, the one of `now`, because a third person may be quick too. And be careful: two harmless changes can break a rule *together*, for example 400 lunches **and** closing at 13:00. So check the rules again after merging.
:::

::: draw Two editors, on paper
Draw Mira and Bhola as a sequence with the web page, the program and the database: both read version 3, both save. Write the version on every arrow that must carry it. Then mark the only moment at which the row is locked.
---
```seq alt="Mira and Bhola both get version 3. Mira saves with version 3 and gets version 4. Bhola saves with version 3, the database reports zero rows, and he is shown Mira's change." still
actors: m "Mira" client, b "Bhola" client, a "Office page" app, d "Ledger" db
m -> a: open kitchen 7
a --> m: 200, 14:00, v3
b -> a: open kitchen 7
a --> b: 200, 14:00, v3
... ten minutes
m -> a: save 250, v3
a -> d: UPDATE ... AND version = 3
note d: locked for this\none statement
d --> a: 1 row
a --> m: saved, v4
b -> a: save 15:00, v3
a -> d: UPDATE ... AND version = 3
d --> a: 0 rows
a --> b: Mira has changed lunches to 250
```
Seven arrows carry a version. If you left it out on "open", the page has nothing to send back. If you left it out on "save", the program will look it up itself, and you have built the check that always passes.
:::

::: quiz In a table of jobs, five workers run `SELECT ... WHERE state = 'waiting' ORDER BY id LIMIT 1 FOR UPDATE`, without `SKIP LOCKED`. What happens?
- [ ] Each worker gets a different job
- [ ] Two workers do the same job
- [x] They work one after the other, as if there were a single worker
---
All five want the first row, one gets it, four wait. When it commits, PostgreSQL looks again, sees that this job is no longer "waiting", and the next worker locks the job after it, while three still wait. The work is correct, but five workers are as fast as one. `SKIP LOCKED` lets each one take the next free job.
:::
