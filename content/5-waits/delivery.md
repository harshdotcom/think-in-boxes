---
title: "Delivery: never, once or twice"
key: Delivery
lead: "Every queue and every log has to choose what happens after a crash: lose a message, or give it out again. \"Exactly once\" is something you build on top, and it is true only inside a border. Learn to see the border."
hook: "The lunch is cooked, the bookmark is not yet moved, and the lights go out. When Hands wakes up, the diary says: cook B7. Losing and doubling are the same crash, seen from two sides."
links: "event-logs: the bookmark that this lesson moves; queues: done and the lease are the same question for one message; idempotency: how to make the second time harmless; outbox: the sending half of the same promise; streams: state and bookmarks saved together, all the time"
terms: "at most once = a message is never handled twice, but may be lost; at least once = a message is never lost, but may be handled twice; exactly once = each message has its effect one time, which holds only inside one system; commit an offset = to save the bookmark; deduplication window = how long a system remembers what it has seen; zombie = a reader that was declared dead and still works; reconciliation = comparing two lists afterwards to find what is missing or double"
docs: "Design, message delivery semantics, Apache Kafka 4.4 documentation | https://kafka.apache.org/44/design/design/; KafkaConsumer, Apache Kafka 4.3 API | https://kafka.apache.org/43/javadoc/org/apache/kafka/clients/consumer/KafkaConsumer.html; Exactly-once semantics in Apache Kafka, Confluent 2017 | https://confluent.io/blog/exactly-once-semantics-are-possible-heres-how-apache-kafka-does-it; Using the message deduplication ID, Amazon SQS | https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/using-messagededuplicationid-property.html"
---
```scene alt="At night a small server looks confused at a diary whose bookmark stands at B7. Next to it a lunch box B7 is already finished. Gadbad holds a cut cable and grins."
const g=night({moon:440}); hands(222,g,{n:1,look:'l',mood:'dizzy',say:'Did I cook\nB7 or not?'}); for(const [i,t] of [[0,'B6'],[1,'B7'],[2,'B8']]) box(24+i*42,g-120,40,34,t,{fill:i===1?'y':'paper',size:15,r:3}); arrow([86,g-52],[86,g-82],{c:'y'}); text(86,g-34,'bookmark',{size:14,c:'y'}); dabba(298,g,{code:'B7',n:3}); gadbad(406,g,{look:'l',mood:'grin',cut:1,say:'Who knows?'});
```

::: why
Handling a message has two parts: do the work, and note that it is done. They are two steps, and a machine can stop between any two steps. After the crash somebody looks at the note. If the note was made first, the work may be missing. If the work was made first, the note may be missing. So there are exactly two orders and two kinds of damage, and no message queue in the world can sell you a third. The only escape is to make the two parts **one** step, and that is possible only where one system holds both the work and the note.
:::

::: talk
bhola: The brochure says "exactly once delivery".
gadbad laugh: I love that brochure.
juhi: Exactly once *where*?
bhola doubt: It does not say.
:::

## Which first, work or bookmark? | at most, at least | note first and you lose, work first and you repeat

```strip alt="Three panels. First: the bookmark moved to B8 before the work, and B7 was never cooked. Second: the work was done first, and B7 is cooked twice. Third: work and bookmark lie together in the database, and B7 exists once."
cap: At most once. The bookmark moved first, then the crash. Nobody cooks B7.
const g=night({y:200,moon:0}); for(const [i,t] of [[0,'B7'],[1,'B8']]) box(46+i*48,30,46,34,t,{fill:i?'y':'paper',size:15,r:3}); arrow([117,100],[117,68],{c:'y'}); hands(90,g,{n:1,look:'r',mood:'happy',k:.95}); person(224,g,{i:0,look:'l',mood:'sad',pose:'shrug',say:'And mine?',k:.9});
---
cap: At least once. The work was done, then the crash. B7 is cooked again.
const g=night({y:200,moon:0}); for(const [i,t] of [[0,'B7'],[1,'B8']]) box(46+i*48,30,46,34,t,{fill:i?'paper':'y',size:15,r:3}); arrow([69,100],[69,68],{c:'y'}); hands(90,g,{n:1,look:'r',mood:'doubt',k:.95}); dabba(176,g,{code:'B7',n:2}); dabba(236,g,{code:'B7',n:2});
---
cap: Once in effect. Work and bookmark are saved in one step, in one place.
const g=night({y:200,moon:0}); ledger(94,g,{look:'r',mood:'proud',say:'Both or\nneither.'}); box(168,86,106,30,'B7 cooked',{fill:'g',size:15}); box(168,124,106,30,'next: B8',{fill:'y',size:15}); tick(222,64);
```

Let a machine crash a few hundred times and count:

```py run hl="bookmark += 1 || done[bookmark] += 1"
import random

EVENTS = 100_000


def crash() -> bool:
    return random.random() < 0.002


def run(bookmark_first: bool) -> str:
    random.seed(7)
    done, bookmark = [0] * EVENTS, 0
    while bookmark < EVENTS:
        if bookmark_first:
            here, bookmark = bookmark, bookmark + 1
            if crash():
                continue  # starts again at the bookmark
            done[here] += 1
        else:
            done[bookmark] += 1
            if crash():
                continue
            bookmark += 1
    twice = sum(times - 1 for times in done)
    return f"never done {done.count(0)}, extra {max(0, twice)}"


print("bookmark first:", run(bookmark_first=True))
print("work first:    ", run(bookmark_first=False))
```

The same crashes, the same number of victims. You do not choose *how many*, you choose *which kind*. In practice readers save the bookmark not after each line but after a block, because each save costs a trip over the network. If the bookmark is saved after every 500 lines, one crash repeats up to 500.

::: trap The bookmark that moves by itself
Kafka's client can save the bookmark automatically, every few seconds, and this is switched on by default. If your loop finishes each block before it asks for the next, that gives at least once. If your loop hands the lines to other threads and asks for more at once, the bookmark can run **ahead** of the work. Then a crash loses lines, and you believed that you had "at least once". The manual says so in one sentence. When threads or slow calls are involved, turn it off and save the bookmark yourself, after the work.
:::

## Doubled before it arrives | the sender | a lost "kept" makes a second copy

The reader is only one half. The writer has the same problem one step earlier: it sends, the answer gets lost, it sends again. Now the log itself has the line twice, and a perfect reader handles both.

```seq alt="The order service sends line 41 to the log. The log stores it, but the answer is lost. The service sends line 41 again. The log sees that number 41 of this writer is there already, stores nothing and answers kept."
actors: a "Relay" worker, l "Log" log
a -> l: writer 9, number 41: B7 paid
l -> l: appends at offset 880
l -x a: kept
... silence
a -> l: writer 9, number 41: B7 paid
note l: writer 9 is at 41 already
l --> a: kept, at offset 880
```

The cure is a number for each writer and partition. The log remembers the last number of each writer, and drops what it has. Kafka calls this the **idempotent producer**. Amazon's SQS does it for its FIFO queues with an id for each message, and remembers it for **five minutes**.

Know what this covers. It catches repeats of *one sending*. If the program crashes and its successor sends the event again as a new message, with a new number, the log sees two different lines. That is why the event itself needs an id from the business: *payment 552*, not *line 41*.

::: predict A worker takes a message from a FIFO queue, crashes and stays down for a weekend. On Monday its successor sends the same event again, with the same deduplication id. The queue remembers ids for five minutes. What happens?
---
The message is accepted as new. A **deduplication window** protects only against repeats that come quickly. A crash, a manual restart or a replay from the log comes hours later. So the last guard has to stand at the place where the effect happens, with a memory as long as the oldest thing that can come back.
:::

## Work and bookmark in one step | one transaction | keep the bookmark where the result is

If the result lives in a database, put the bookmark **there** too, and not into the log. Then one transaction covers both. One row for each partition is enough, because lines come in order: everything below the bookmark is done.

```sql run file=points.sql
create table bookmark (
    partition int primary key,
    next bigint not null
);
insert into bookmark values (0, 7);
create table points (customer text primary key, n int not null);
insert into points values ('Asha', 9);

create function handle(p int, line bigint, who text)
returns text language plpgsql as $$
begin
    update bookmark set next = line + 1
    where partition = p and next <= line;
    if not found then
        return 'line ' || line || ' seen before';
    end if;
    update points set n = n + 1 where customer = who;
    return 'line ' || line || ' done';
end $$;
```

```sql run with=points.sql
select handle(0, 7, 'Asha');
select handle(0, 7, 'Asha');
select * from points, bookmark;
```

Compare the cost with a [table of all ids](@idempotency). Dabba has 4,000,000 × 5 = 20 million events a day. Remembering each for a week at 40 bytes is 20 million × 7 × 40 = 5.6 GB. The bookmark table has as many rows as the topic has partitions, perhaps 24. The price: it needs the order inside a partition. With a queue, where messages come in any order, you must keep the ids.

::: gadbad The reader that came back from the dead
Reader A takes line 7 and stops: not dead, only a long pause of its memory cleaning. The group gives the partition to reader B, which starts at line 7 too. Now A wakes up and goes on as if nothing had happened. Two readers write the same points. Who stops them?
---
Not the log: it has thrown A out of the group, but A does not know it yet and talks directly to the database. The `where next <= line` stops them. Watch what the second one gets:

```sql run sessions with=points.sql
A> begin;
A> select handle(0, 7, 'Asha');
B> begin;
B> select handle(0, 7, 'Asha');
A> commit;
B> commit;
B> select n from points;
```
B waits for the row of A, then finds the bookmark already at 8, and does nothing. A reader that was declared dead and still works is called a **zombie**. This is the same idea as the [fencing token](@locks): the store itself refuses those who are late.
:::

## What "exactly once" means | the border | true inside one system, never across its edge

Kafka offers exactly once, and it is honest work: read from a topic, compute, write to another topic, and save the bookmark, all in one **transaction** of the log. Readers that ask for `read_committed` never see half of it. Confluent, the company behind much of Kafka, measured in 2017 that this costs a writer 3% of its speed compared with safe writing without it, for messages of 1 kB and transactions of 100 ms.

But look at where the border runs.

```arch gx=70 alt="Inside one dashed border are the topic payments, the points program, the topic points and the bookmarks. Outside the border are the SMS company and the points database, reached by arrows that can happen twice."
group "One transaction of the log" : a p b o
a: log "Topic: payments" @0,0
p: worker "Count points" @1,0
b: log "Topic: points" @2,0
o: log "Bookmarks" @1,1
a -> p
p -> b
p -> o
s: ext "SMS company" @3.2,-0.1
d: db "Points table" "own guard" @3.2,1
p ~> s "maybe twice" {from=t to=t c=r}
b -> d "maybe twice" {c=y}
```

The arrow to the SMS company leaves the border. If the transaction is rolled back, the SMS has been sent all the same. The arrow to the table leaves it too, but there a guard can stand, as above. So when somebody says "exactly once", ask two questions. **From where to where?** And **what is at the edge?**

::: trade Which promise for which message?
- At most once | no memory, no repeats, the quickest | losses that nobody sees | measurements, positions, advertising
- At least once, and harmless repeats | nothing lost, works with every queue and every store | each reader must be built for it | nearly everything: the normal choice
- Transactions inside the log | no guard to write in each program | only for work that stays in the log, a little slower | counting and joining streams
- At least once, and a nightly comparison | finds also the mistakes of your own code | damage exists until the morning | money, together with the second line
:::

::: bhola Two SMS for one lunch
"The SMS company knows no keys. If your worker dies after sending, you send again, and I pay twice. If you do not, somebody stands at the door without a message. Fix it!" Can you?
---
Not fully, and it is better to say so. Write "sending" into the table before the call and "sent" after it. After a crash, a row that says "sending" means *I do not know*. Then the business decides, for each kind: "Your lunch is at the door" goes out again, because a second SMS annoys less than a cold lunch. "20% off today" does not. Also ask the company whether it can list the messages of the last hour. Then the worker looks before it sends again. That is reconciliation in small.
:::

::: draw Follow one payment
"B7 paid" goes from the payment service to a log, then to a program that adds points in Ledger, then to an SMS "you have 10 points". Draw it, and write on each arrow what can happen twice and who catches it.
---
```arch gx=84 alt="Payment service with outbox, relay, log, points program, Ledger with points, bookmark and outbox, then an SMS worker and the SMS company. Each arrow is marked with its guard."
p: db "Payments" "+ outbox" @0,0
r: worker "Relay" @1,0
l: log "Payments log" @2,0
c: worker "Points" @3,0
d: db "Ledger" "points, bookmark,\noutbox" @3,1
s: worker "SMS worker" @2,1
x: ext "SMS company" @1,1
p -> r "again"
r -> l "again"
l -> c "again"
c -> d "guard: bookmark" {lx=8}
d -> s "again"
s ~> x "rarely twice"
```
Repeats may happen on almost every arrow, and that is allowed. One guard at Ledger catches all that came before it. The last arrow leaves the building, and there the honest word is "rarely".
:::

::: quiz A reader does the work, then saves the bookmark, and both are separate steps. It crashes from time to time. Which promise is that?
- [ ] At most once
- [x] At least once
- [ ] Exactly once, if crashes are rare
---
After a crash between the two steps the bookmark still points to the finished line, so it is done again. Nothing is lost. Rare crashes make repeats rare, and rare is not never.
:::
