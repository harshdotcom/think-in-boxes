---
title: "Outbox: save it and tell it, both or neither"
key: Outbox
lead: "Save an order in the database, and tell the kitchen by a message. Between the two, the server can die. An outbox puts the message into the same transaction as the order, and a separate carrier sends it later, as often as needed."
hook: "Ledger drops the letter into its own tray in the same movement in which it writes the order down. If the order is in the book, the letter is in the tray. The postman may come late, or twice, but never for nothing."
links: "transactions: the only all-or-nothing you have, so put everything in it; idempotency: the receiver's half of the bargain; sagas: every step needs this to call the next; event-logs: where the messages usually go; search-index: kept up to date in this way"
terms: "dual write = writing to two systems one after the other, with a gap between them; transactional outbox = a table for messages that is written in the same transaction as the data; relay = the program that takes messages from the outbox and sends them; change data capture = reading the database's own log to learn of every change (CDC); inbox = a table in which the receiver notes the messages it has handled; replication slot = a bookmark in PostgreSQL's log, which keeps the log until the reader has passed"
docs: "Pattern: Transactional outbox, microservices.io | https://microservices.io/patterns/data/transactional-outbox.html; Outbox Event Router, Debezium documentation | https://debezium.io/documentation/reference/transformations/outbox-event-router.html; Logical Decoding Concepts, PostgreSQL documentation | https://www.postgresql.org/docs/current/logicaldecoding-explanation.html"
---
```scene alt="Ledger holds order B7 and has a tray marked out with letters beside it. A postman with a thinking bubble looks into the tray. On the right waits Patience, the queue."
const g=night({moon:300}); ledger(76,g,{look:'r',mood:'happy',pose:'give',say:'Book and tray,\nin one go.'}); box(130,g-60,84,36,'OUT',{fill:'o',size:17}); paper(140,g-88,30,26,2); paper(172,g-92,30,30,2); person(262,g,{i:0,look:'l',pose:'point',mood:'calm'}); arrow([292,g-70],[336,g-52],{c:'v',dash:1}); patience(404,g,{items:['B5','B6'],slots:3,mood:'calm'});
```

::: why
A transaction is all or nothing, but only inside **one** database. The message to the kitchen goes to another system, which knows nothing of your transaction. So there are two separate steps, and a machine can stop between any two steps. No order of the steps is safe: whichever comes first can happen alone. The way out is to have only **one** step that counts. Write the wish to send into the same database, in the same transaction, and let somebody carry it out afterwards. Carrying out can be repeated. Deciding happens once.
:::

## The gap between two writes | dual write | whichever comes first can happen alone

```seq alt="Two orders of the steps. If the service saves first and then crashes, the kitchen never hears of the order. If it sends first and the save fails, the kitchen cooks an order that does not exist."
actors: a "Order service" app, d "Ledger" db, q "Queue to kitchen" queue
alt save first
a -> d: order B7, commit
note a: crash
note q: never hears of B7. Paid, not cooked.
else send first
a -> q: cook B7
a -x d: order B7: refused, rolled back
note q: cooks a lunch that nobody ordered
end
```

"Then send **inside** the transaction, before the commit!" That is the second case again: the message is out, and the commit can still fail. "Then try again after a crash!" Who? The server that knew about it has lost its memory. This mistake is called a **dual write**, and it hides wherever code writes to two places: database and queue, database and search index, database and [cache](@caching).

::: predict In a year, Dabba takes about 1.5 billion orders. Suppose the server dies between the two steps once in a million orders. Is that rare enough?
---
1,500,000,000 / 1,000,000 = **1,500 people** a year who paid and got nothing, about four every day. And nobody has a list of them: no error was written, because the program that would have written it is dead. Such faults show up as angry calls, not as alarms.
:::

## A tray inside the database | outbox table | order and message commit together

```arch alt="In step one the order service saves the order and its message in one transaction. In step two a relay takes messages from the tray and puts them into the queue. In step three the kitchen notes the number of each message it has handled."
step "One transaction, two tables: the order, and the letter about it. After the commit the customer gets an answer. Nothing has been sent yet."
a: app "Order service" @0,0.5
o: db "orders" @1,0
b: db "outbox" "unsent letters" @1,1 {c=y}
group "Ledger: one transaction" : o b
a -> o
a -> b
step "The relay looks into the tray, sends each letter, and ticks it off only after the queue has said yes."
r: worker "Relay" "the postman" @2,1
q: queue "Patience" @3,1
b -> r "unsent?"
r -> q "send"
r ~> b "tick" {from=b to=b}
step "If the relay dies between sending and ticking, the letter goes out twice. So the kitchen notes the numbers it has seen."
k: app "Kitchen" "keeps an inbox" @4,1
q -> k "maybe twice"
```

```sql run file=shop.sql
create table orders (id text primary key, dish text not null);
create table outbox (
    id bigint generated always as identity primary key,
    letter text not null,
    sent bool not null default false
);
```

```sql run with=shop.sql
begin;
insert into orders values ('B7', 'thali');
insert into outbox (letter) values ('kitchen: cook B7');
commit;

begin;
insert into orders values ('B8', 'dosa');
insert into outbox (letter) values ('kitchen: cook B8');
rollback;

select orders.id, outbox.letter from orders, outbox;
```

B7 has its letter. B8 was rolled back, and its letter vanished with it. There is no moment, for anybody, at which one exists without the other.

## Who carries the letters | relay | ask the table every moment, or read the database's log

The first kind of relay **asks the table**: every 100 ms, "what is unsent?". For more speed, run several. `for update skip locked` lets them share the work without waiting for each other.

```sql run sessions with=shop.sql
A> insert into outbox (letter) values ('a'), ('b'), ('c'), ('d');
A> begin;
A> select id from outbox where not sent limit 2 for update skip locked;
B> begin;
B> select id from outbox where not sent limit 2 for update skip locked;
A> update outbox set sent = true where id in (1, 2);
A> commit;
B> update outbox set sent = true where id in (3, 4);
B> commit;
```

Relay B did not wait for A and did not take the same letters. The price of two relays is the **order**: letters 3 and 4 may arrive before 1 and 2. If the order matters for each kitchen, let one relay handle all letters of the same kitchen.

The second kind **reads the log**. A database writes every change into a log before it does anything else, and that log already has everything in the right order. A program such as Debezium reads it and passes new rows of the outbox on. This is **change data capture**, CDC.

::: trade How do letters leave the tray?
- Ask the table | works with every SQL database, a page of code | a question every moment, even when nothing is there; some delay | up to some hundreds of letters a second, small teams
- Read the log (CDC) | in the order of the commits, quick, no extra questions | one more system to run, and rights to read the log | many letters, or many readers
- CDC on the business tables, without an outbox | no change to the application at all | every reader depends on your table columns, and must guess what a change *meant* | copies for search and reports
:::

::: trap The bookmark that filled the disk
PostgreSQL keeps its log for a CDC reader until the reader has passed. The bookmark is called a replication slot, and it knows nothing about its reader. If the reader is dead over the weekend, or was removed and the slot forgotten, the log grows until the disk is full, and then the **database** stops. Watch the length of the log, and give it a limit (`max_slot_wal_keep_size`).
:::

::: gadbad The letter that nobody saw
A clever relay remembers the last number it sent and asks: "everything with id > last". Fewer rows to look at, no ticks needed. I start two orders at the same moment. Can you see what I did?
---
```sql run sessions with=shop.sql
A> begin;
A> insert into outbox (letter) values ('slow order') returning id;
B> insert into outbox (letter) values ('quick order') returning id;
B> select id, letter from outbox where id > 0;
A> commit;
B> select id, letter from outbox where id > 2;
```
Number 1 was given out first but committed **last**. The relay saw number 2, remembered it, and never looks below it again. Number 1 is lost, although everything was saved correctly. Numbers are given out in the order of asking, not in the order of commits. So use a tick for each row, as above, or the log, which is in the order of commits.
:::

## The other end | inbox | note the number in the same transaction as the work

The relay sends, and dies before it ticks. The next relay sends again. So the outbox promises **at least once**, never "exactly once". The receiver does the rest, with the tool from [idempotency](@idempotency): an **inbox**.

```sql run
create table inbox (message_id bigint primary key);
create table to_cook (dish text not null, portions int not null);
insert into to_cook values ('thali', 0);

create function handle(message bigint) returns text language plpgsql as $$
begin
    insert into inbox values (message) on conflict do nothing;
    if not found then
        return 'seen before, nothing done';
    end if;
    update to_cook set portions = portions + 1 where dish = 'thali';
    return 'one more thali';
end $$;

select handle(71);
select handle(71);
select * from to_cook;
```

Number and work commit together, so a crash in the middle leaves neither. Outbox on one side, inbox on the other, and a carrier who may stumble in between: this pair is how separate services stay in step without a common transaction.

::: note Clean the tray
Delete sent letters after some days, in small portions. An outbox that keeps 4 million rows a day is slow after a month, and the partial index `on outbox (id) where not sent` keeps the question "what is unsent?" quick. With CDC you may delete the row at once: the log has it already, and Debezium's outbox reader ignores deletes.
:::

::: bhola The search page, too
"When a kitchen changes its menu, the search page must know. And the city page. And I want an e-mail." Does the menu service need three more letters for each change?
---
No. One letter, "menu of kitchen 7 changed, version 12", goes to a place where **many** can read it, and each reader takes from it what it needs. The menu service does not know its readers, so the fourth one costs it nothing. Such a place is called an [event log](@event-logs). Put the version number in, so that a reader who receives 12 before 11 can throw the 11 away.
:::

::: draw Pay and tell
The payment service saves "B7 paid". Then the order service must continue, the customer gets a receipt by mail, and a cached page "my orders" must be deleted. Draw it so that a crash at any point loses nothing. Mark every place where something can happen twice.
---
```arch alt="The payment service writes payment and outbox row in one transaction. A relay sends the event to a log. Three readers take it: the order service, the mailer and the cache cleaner. Each may see it twice."
p: app "Payment\nservice" @0,1
d: db "Ledger" "payments + outbox" @1,1
r: worker "Relay" @2,1
l: log "Events" "B7 paid" @3,1
o: app "Order service" "inbox" @4,0
m: worker "Mailer" "key: receipt B7" @4,1
c: worker "Cache cleaner" "deleting twice is fine" @4,2
p -> d "1 commit"
d -> r
r -> l "maybe twice"
l -> o
l -> m
l -> c
```
Each reader deals with repeats in its own way: an inbox, a key for the mail service, and an action that is harmless by nature.
:::

::: quiz The relay has sent a message, and dies before it can mark it as sent. What happens?
- [ ] The message is lost
- [x] The message is sent again, and the receiver must recognise it
- [ ] The transaction of the order is rolled back
---
Losing messages is excluded, so repeating them must be allowed. If the relay marked them **before** sending, it would be the other way round: never twice, and sometimes never.
:::
