---
title: "Transactions: all of it, or none of it"
key: Transaction
lead: "Several changes that count as one. If the machine stops in the middle, nothing happened. If two people work at once, the store keeps them apart, as strictly as you ask it to."
hook: "Two servers read the same sign, and both sell the last dosa. Each of them did everything right. Only together are they wrong."
links: "races: the same fault between two threads in one program; db-locks: optimistic and pessimistic locking in code; sagas: what to do when one transaction cannot reach across all stores; idempotency: how to repeat a transaction safely; d-tickets: the last seat, sold once"
terms: "transaction = a group of reads and writes that succeeds or fails as one; ACID = atomicity, consistency, isolation, durability, the four promises of a transaction; isolation level = how much of other running transactions you can notice; lost update = two read, both change, and one change disappears; write skew = two read the same, change different rows, and break a rule together; MVCC = keeping several versions of a row, so that readers and writers do not wait for each other; serialisable = as if all transactions had run one after the other"
docs: "Transaction Isolation, PostgreSQL 16 | https://www.postgresql.org/docs/16/transaction-iso.html; A Critique of ANSI SQL Isolation Levels, Berenson et al., 1995 | https://arxiv.org/pdf/cs/0701157"
---
```scene alt="A sign says Dosa, 1 left. Two servers stand left and right of it, each with a customer, and both say Sold. Gadbad grins in the middle, under the sign."
const g=night({moon:240}); person(48,g,{i:0,look:'r',mood:'happy'}); hands(135,g,{look:'r',mood:'proud',say:'Sold!',pose:'point'}); sign(240,g,'Dosa: 1 left',{h:96,fill:'y',size:17}); gadbad(240,g,{look:'r',mood:'grin',k:.8}); hands(345,g,{look:'l',mood:'proud',say:'Sold!',pose:'point'}); person(432,g,{i:3,look:'l',mood:'happy'});
```

::: why
For people, "Asha orders a dosa" is one thing. For a machine it is several: read the stock, lower it, write the order, write the payment. Between any two of these, two things can happen. The machine can **stop**. And somebody else can **look or write**.

You cannot forbid either. So the database offers a frame around the steps: from the outside, only *before* and *after* can be seen, and never the middle. The first half of that promise is cheap. The second half has a price, and so you may choose how much of it you want.
:::

## Four promises | ACID | nothing half, no rule broken, no peeking, no forgetting

| Letter | The promise | How it is kept |
| --- | --- | --- |
| **A**tomicity | all changes, or none | a [log](@lsm-trees) of the changes, and an end mark for "it counts" |
| **C**onsistency | the rules of the tables hold before and after | keys and `CHECK`s from [the data model](@data-model). The other rules are your job |
| **I**solation | others do not see the middle | versions and locks: the rest of this lesson |
| **D**urability | after "committed", a power cut changes nothing | the log is forced onto the disk first |

```sql run fails
CREATE TABLE purse (owner text PRIMARY KEY,
                    rupees int CHECK (rupees >= 0));
INSERT INTO purse VALUES ('Asha', 100), ('Bhola', 500);

BEGIN;
UPDATE purse SET rupees = rupees + 140 WHERE owner = 'Bhola';
UPDATE purse SET rupees = rupees - 140 WHERE owner = 'Asha';
COMMIT;

SELECT * FROM purse ORDER BY owner;
```

Bhola's ₹140 had been written already. When Asha's line broke the rule, they went away again, although we said `COMMIT`. In PostgreSQL, from the first error on only one way is open (unless you set a savepoint before). Walk through it:

```state alt="A transaction begins and is active. From there, commit leads to stored for good, and rollback leads to never happened. An error leads to failed, and from failed only rollback is possible."
[*] @0,0
none: state "Nothing open" @1,0
act: state "Active" "changes are yours alone" @2,0
fail: bad "Failed" "every command is refused" @2,1
ok: final "Stored for good" @3,0
gone: final "Never happened" @3,1
[*] -> none
none -> act "BEGIN"
act -> ok "COMMIT"
act -> fail "a rule breaks"
fail -> gone "COMMIT\nor ROLLBACK"
act -> gone "ROLLBACK" {straight}
```

## The lost dosa | lost update | two read 1, both write 0, two are sold

Now with two people. The lines marked A and B come from two connections to the same database, one line after the other.

```sql file=schema.sql run
CREATE TABLE stock (dish text PRIMARY KEY, n int);
INSERT INTO stock VALUES ('dosa', 1);
CREATE TABLE cooks (name text PRIMARY KEY, on_duty boolean);
INSERT INTO cooks VALUES ('Bhola', true), ('Mira', true);
```

```sql run sessions with=schema.sql
A> BEGIN;
B> BEGIN;
A> SELECT n FROM stock WHERE dish = 'dosa';
B> SELECT n FROM stock WHERE dish = 'dosa';
A> UPDATE stock SET n = 0 WHERE dish = 'dosa';
A> COMMIT;
B> UPDATE stock SET n = 0 WHERE dish = 'dosa';
B> COMMIT;
```

Both saw 1, both sold one, and the database is content. This is a **lost update**, and it happens at PostgreSQL's normal setting. The cure is often one line: let the database do the reading and the writing in **one** step, and ask what happened.

```sql run sessions with=schema.sql
A> BEGIN;
B> BEGIN;
A> UPDATE stock SET n = n-1 WHERE dish='dosa' AND n>0 RETURNING n;
B> UPDATE stock SET n = n-1 WHERE dish='dosa' AND n>0 RETURNING n;
A> COMMIT;
B> COMMIT;
```

B had to wait, because A had changed the row and not finished. Then PostgreSQL checked the condition again on the **new** row. It got no row back, and that means: sold out. When the decision needs more than one line of SQL, read with `SELECT ... FOR UPDATE`: that locks the row for you until the end.

## Versions, not locks | MVCC | a writer adds a version, a reader keeps the old one

How can A read while B writes, and neither waits? The old version is kept. PostgreSQL does not overwrite: it writes a **new version** of the row next to the old one, and each version carries two numbers: which transaction made it, and which one ended it. (MySQL and Oracle change the row and keep the old version in a separate *undo* area. The effect is the same.)

```cells alt="Three versions of the dosa row. Version 5 was made by transaction 71 and ended by 80. Version 4 was made by 80 and ended by 93. Version 3 was made by 93 and is current." cw=108
left over | 5 | 4 {g} | 3 {y}
made by | 71 | 80 | 93
ended by | 80 | 93 | _
> green: what a reader sees whose snapshot was taken after 80 and before 93 committed.   yellow: what a new reader sees
```

A reader takes a **snapshot**, a note of who had finished when it began, and picks the version that fits. This is **MVCC**, multiversion concurrency control. A plain `SELECT` does not wait for writers, and writers do not wait for it. Two writers of the *same row* still wait.

When is the snapshot taken? That is the whole difference between two levels. At **read committed**, for each statement. At **repeatable read**, once, at the first statement, for the whole transaction:

```sql run sessions with=schema.sql
A> BEGIN ISOLATION LEVEL REPEATABLE READ;
A> SELECT n FROM stock;
B> UPDATE stock SET n = 50;
A> SELECT n FROM stock;
A> UPDATE stock SET n = n - 1;
A> ROLLBACK;
A> SELECT n FROM stock;
```

A lives in its own frozen world. When A tries to *change* a row that has moved on, PostgreSQL refuses. It does not guess. The program must begin again from `BEGIN`.

::: trap The coffee break inside a transaction
`BEGIN`, lock the order, **call the bank**, write the result, `COMMIT`. The bank takes 8 seconds today. For 8 seconds the row is locked and one connection is taken. With 100 connections and 20 orders a second you are out of connections after 5 seconds. And no old version can be cleaned up as long as some snapshot might need it, so the table grows. Keep strangers out of a transaction: no network calls, no waiting for people.
:::

## Together wrong | write skew | each is right alone, both together break the rule

A frozen world is comfortable and still not safe. The rule of the kitchen: *at least one cook must be on duty.*

::: predict Bhola and Mira both want to go home. Each asks how many are on duty, sees 2, and signs off. Both work at `REPEATABLE READ`. What happens?
---
```sql run sessions with=schema.sql
A> BEGIN ISOLATION LEVEL REPEATABLE READ;
B> BEGIN ISOLATION LEVEL REPEATABLE READ;
A> SELECT count(*) FROM cooks WHERE on_duty;
B> SELECT count(*) FROM cooks WHERE on_duty;
A> UPDATE cooks SET on_duty = false WHERE name = 'Bhola';
B> UPDATE cooks SET on_duty = false WHERE name = 'Mira';
A> COMMIT;
B> COMMIT;
A> SELECT count(*) FROM cooks WHERE on_duty;
```
Nobody is left. They changed **different** rows, so there was nothing to wait for and nothing to refuse. This is called **write skew**. It was described in 1995, in a paper that showed how vague the levels of the SQL standard were.
:::

The strongest level promises that the result is one that could also have come from running the transactions **one after the other**:

```sql run sessions with=schema.sql
A> BEGIN ISOLATION LEVEL SERIALIZABLE;
B> BEGIN ISOLATION LEVEL SERIALIZABLE;
A> SELECT count(*) FROM cooks WHERE on_duty;
B> SELECT count(*) FROM cooks WHERE on_duty;
A> UPDATE cooks SET on_duty = false WHERE name = 'Bhola';
B> UPDATE cooks SET on_duty = false WHERE name = 'Mira';
A> COMMIT;
B> COMMIT;
```

::: deep How does it notice, without making everybody wait?
PostgreSQL remembers what each transaction has **read**, also the *conditions* ("all cooks on duty"). If another one writes something that would have changed such a read, there is an arrow between the two: *you read before I wrote*, so you must have come first. In our example the arrows go both ways, so no order one after the other can explain what they saw. Then one of them is stopped.

```flow alt="Two boxes with arrows in both directions: Bhola's transaction must come before Mira's, and Mira's before Bhola's. A circle has no beginning."
a: step "Bhola signs off" "counted 2" @0,0
b: step "Mira signs off" "counted 2" @1,0
a -> b "read before\nMira wrote" {c=r}
b -> a "read before\nBhola wrote" {c=r}
```
 This is called serialisable snapshot isolation. It sometimes stops a transaction that would have been harmless, but the check itself makes nobody wait. Other systems, such as MySQL at this level, lock everything that is read, which is safe and makes people wait (*two-phase locking*).
:::

## Choose your level | the choice | the weaker the level, the more your code must know

What PostgreSQL 16 lets through at each level:

| | Read uncommitted value | Same row, other value | Rows appear | Lost update | Write skew |
| --- | --- | --- | --- | --- | --- |
| Read committed | no | yes | yes | yes | yes |
| Repeatable read | no | no | no | stops with an error | yes |
| Serialisable | no | no | no | stops with an error | stops with an error |

The first three have names you will be asked for: **dirty read**, **non-repeatable read** and **phantom**. Beware: the same words mean different things elsewhere. MySQL's *repeatable read* lets the lost dosa through in silence, and other products have used the word *serialisable* for less. Look it up for your store, and try it as we did here.

::: trade How do you keep two people apart?
- Read committed, and one careful `UPDATE` | the least waiting, no repeats | you must see each danger yourself | the decision fits into one statement
- `SELECT ... FOR UPDATE` | plain and sure for rows that exist | others wait, and two locks in a different order can [block each other](@deadlock) | many want the same row
- A version number in the row | nobody waits, works across a coffee break | the loser must be told and try again | people edit forms, conflicts are rare
- Serialisable | you only have to think about one transaction at a time | your program must repeat stopped transactions | rules over several rows, money
:::

::: gadbad The answer that never came
Your program sends `COMMIT`. Gadbad cuts the cable. The program sees an error. Was the order stored, or not? What do you do now?
---
Nobody on your side can know. Perhaps the word `COMMIT` was lost on the way there, perhaps the answer was lost on the way back. If you repeat it, Asha may get two lunches. If you do not, perhaps none.

So make the repetition harmless **before** you need it. Give the order a key that the program chose (`order_key` with `UNIQUE`), and write it in the same transaction. The second attempt then fails with "duplicate key", and that is good news: it was stored. This is [idempotency](@idempotency). (A transaction that was *refused*, with an error like the ones above, is a kinder case: it left nothing behind and can be repeated as it is.)
:::

::: draw What does C see?
The stock is 5. Transaction A begins and sets it to 4, but does not commit yet. Then C begins at repeatable read and reads. A commits. C reads again. Then D begins and reads. Draw the times as bars and write down the three answers.
---
```time unit=ms max=100 alt="A runs from 0 to 55 and commits. C runs from 20 to 90 and reads 5 twice. D starts at 65 and reads 4."
"A" 0..55 "writes 4" o
"C" 20..54 "reads 5" g
"C" 56..90 "again 5" g
"D" 65..100 "reads 4" y
at 55 "A commits"
```
C's snapshot was taken when A had not finished. For C, A does not exist until C itself is over. With read committed, C's second answer would have been 4.
:::

::: quiz A cinema stores one row for each booked seat. Two transactions check "is seat 12 free?", see no row, and each inserts one. Which is the simplest safe cure?
- [ ] `SELECT ... FOR UPDATE` on the row of seat 12
- [x] A unique key on show and seat
- [ ] Repeatable read
---
You cannot lock a row that does not exist, and under repeatable read both insert without noticing each other. A unique key is checked against *all* rows, also those that others have not committed yet: the second one waits, and then it is refused.
:::
