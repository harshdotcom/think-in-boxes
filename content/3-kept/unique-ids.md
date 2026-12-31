---
title: "Unique IDs: a name that nobody else has"
key: Unique ID
lead: "Every order, message and photo needs a name that exists only once. With one database, it counts. With many machines that must not ask each other, you build the name out of time, place and chance."
hook: "Two counters, both honest, both start at 1. Each has given the number 1001 to somebody. At the pick-up window the two meet."
links: "indexes: why random keys make a tree slow and growing keys do not; sharding: the reason one counter is not enough; clocks: how far you may trust the time inside an ID; idempotency: the client makes the ID before it asks; d-shortener: short codes for people"
terms: "auto increment = the database hands out the next number itself, also called a sequence; UUID = a 128-bit name that anyone can make without asking; UUIDv4 = a UUID of 122 random bits; UUIDv7 = a UUID that begins with the time and ends with chance; Snowflake ID = a 64-bit number made of time, machine and a counter; k-sorted = nearly in order, wrong by at most a small known distance; birthday problem = among many random picks, two equal ones come far sooner than one thinks"
docs: "Universally Unique IDentifiers, RFC 9562, 2024 | https://rfc-editor.org/rfc/rfc9562.html; Announcing Snowflake, Twitter 2010 | https://blog.x.com/engineering/en_us/a/2010/announcing-snowflake; Sharding and IDs at Instagram | https://instagram-engineering.com/1cf5a71e5a5c; CREATE SEQUENCE, PostgreSQL | https://www.postgresql.org/docs/18/sql-createsequence.html"
---
```scene alt="Two customers stand at a pick-up window, each with a ticket that says 1001. One lunch box with the label 1001 stands between them. Bhola behind them shrugs."
const g=night({moon:440}); person(78,g,{i:0,look:'r',pose:'up',hold:'1001',mood:'worried',say:'Mine!'}); person(400,g,{i:3,look:'l',pose:'up',hold:'1001',mood:'angry',say:'No, mine!'}); const t=table(180,g,116,{h:44}); dabba(238,t,{k:1.35,code:'1001',c:'y'}); bhola(310,g,{look:'l',mood:'doubt',pose:'shrug',k:.86});
```

::: why
To say "this one and no other", a thing needs a name that is never given twice. One counter can promise that, because it remembers what it has given out. But a counter is **one place**. Every new order must travel there and wait in line, and when that place is down, nobody can create anything.

Two machines that do not talk can promise it only in two ways. Either their names **cannot** be equal, because each one carries its machine's own mark. Or equal names are so **unlikely** that you will never see one. Every scheme in this lesson is one of these two, or a mixture.
:::

::: talk
bhola: Order 1, order 2, order 3. What is there to design?
juhi: Who says "next" when there are forty tills?
gadbad grin: They all do. At the same time.
:::

## Let one place count | sequence | small and in order, but one place must answer

Inside one database, use its counter. It is quick, because it does not wait for transactions to end. That has a side effect that surprises accountants:

```sql run
CREATE TABLE orders (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
                     lunch text NOT NULL);
INSERT INTO orders (lunch) VALUES ('idli');
BEGIN;
INSERT INTO orders (lunch) VALUES ('dosa');
ROLLBACK;
INSERT INTO orders (lunch) VALUES ('vada') RETURNING *;
```

Number 2 is gone for ever. A counter that gave numbers back would have to make everybody wait until the last customer has decided. So: never use such a number where the law wants no gaps, as with invoices in many countries.

With several databases the counters start to collide. The oldest cure is to hand out **blocks**:

```seq alt="Server 1 asks the counter for a block and gets 1 to 1000. Server 2 gets 1001 to 2000. Then each gives out numbers from its own memory without asking."
actors: a "Server 1" app, b "Server 2" app, c "Counter" db
a -> c: a thousand, please
c --> a: 1 to 1000
b -> c: a thousand, please
c --> b: 1001 to 2000
a -> a: 1, 2, 3 ...
b -> b: 1001, 1002 ...
note c: may be down for a while, nobody notices
```

One question for a thousand orders. If a server dies, the rest of its block is lost, and that is fine: 64 bits have room for nine billion billion numbers. What is lost as well is the order in time, since 1002 may be older than 3.

## Let chance decide | UUIDv4 | 122 random bits: no asking, no order

Take a random number so large that nobody will ever take it again. A **UUID** has 128 bits. In version 4, six bits say what it is, and **122** are random.

::: predict You make a billion UUIDv4 a second, for a year. How likely is it that any two of them are equal? And if you used 64 random bits instead?
---
With `n` picks out of `N`, there are about n × n / 2 **pairs**, and each pair is equal with chance 1 / N. The pairs are what people forget. It is called the **birthday problem**: among 23 people, two share a birthday with a chance of one half.

```py run
from math import expm1


def two_equal(n: float, bits: int) -> float:
    return -expm1(-n * n / 2 / 2**bits)


year = 1e9 * 365 * 24 * 3600
print(f"122 bits, a billion a second for a year: {two_equal(year, 122):.4%}")
print(f" 64 bits, 4 million a day for a year:    {two_equal(1.46e9, 64):.2%}")
print(f" 64 bits, 4 million a day for 5 years:   {two_equal(7.3e9, 64):.2%}")
```
With 122 bits, forget the question. With 64 bits, Dabba has a real chance of a clash within some years. So random 64-bit numbers need a unique key in the database that catches the clash.
:::

The sum has one condition: the bits must be **really** random. Two copies of a virtual machine that wake up with the same random state will give the same "random" names. Use the source of the operating system (`secrets`, or `uuid.uuid4()` in Python), never a generator that you seeded yourself.

The price of pure chance is **disorder**. A new row lands anywhere in the [index](@indexes), each insert touches another page, and "the newest first" needs a second column.

## The time in front | UUIDv7 | sorts by time, still nobody to ask

Put the clock at the front and chance behind it. Then new names are larger than old ones, as far as the clocks of the makers agree. So they land at the end of the index, and still nobody needs to ask. That is **UUIDv7**, standardised in 2024. The standard advises it over the older kinds that used the time.

```cells alt="A UUIDv7 has 48 bits of time in milliseconds, 4 bits version, 12 random bits, 2 bits variant and 62 random bits. A Snowflake has 1 unused bit, 41 bits of time, 10 bits for the machine and 12 for a counter." cw=17
UUIDv7, 128 bits | time, 48 bits {y w=14} | v {n w=2} | 12 {g w=4} | {n w=1} | chance, 62 bits {g w=18}
Snowflake, 64 bits | {n w=1} | time, 41 {y w=12} | machine, 10 {b w=6} | count, 12 {o w=6}
> yellow: when.   green: chance.   blue: who.   orange: how many already in this millisecond
```

```py run hl="ms << 80 || 7 << 76"
import secrets
from uuid import UUID


def uuid7(ms: int) -> UUID:
    n = ms << 80 | secrets.randbits(80)
    n = n & ~(0xF << 76) | 7 << 76  # version 7
    n = n & ~(0x3 << 62) | 2 << 62  # variant
    return UUID(int=n)


noon = 1_799_130_600_000  # milliseconds since 1970
ids = [uuid7(noon + step) for step in (0, 1, 2, 5_000)]
print("in order of time:", ids == sorted(ids))
print("version:", ids[0].version)
print("made at:", (ids[3].int >> 80) - noon, "ms after noon")
```

Python 3.14 has `uuid.uuid7()` built in, and PostgreSQL 18 has `uuidv7()`. Two names from the *same* millisecond come in any order, unless the maker adds a counter, which the standard allows.

## Sixty-four bits | Snowflake | time, machine, counter: unique by construction

A UUID needs 16 bytes, and it stands in every index and every table that points to it. In 2010 Twitter wanted IDs that fit into 64 bits, could be made by many machines tens of thousands of times a second, and were nearly in order of time (**k-sorted**). Random bits were too few for that (you have done the sum), so **Snowflake** takes no chance at all: *time*, *machine number*, *counter*.

```py run as=snow type hl="if now < self.last || (now - EPOCH) << 22 || self.last, self.count = now, 0"
from collections.abc import Callable

EPOCH = 1_735_689_600_000  # our year zero: 1 January 2025


class Snowflake:
    def __init__(self, machine: int, clock: Callable[[], int]) -> None:
        if not 0 <= machine < 1024:
            raise ValueError("the machine number has 10 bits")
        self.machine, self.clock = machine, clock
        self.last, self.count = -1, 0

    def next(self) -> int:
        now = self.clock()
        if now < self.last:
            raise RuntimeError(f"clock went back {self.last - now} ms")
        if now == self.last:
            if self.count == 4095:
                raise RuntimeError("4096 in one millisecond: wait for the next")
            self.count += 1
        else:
            self.last, self.count = now, 0
        return (now - EPOCH) << 22 | self.machine << 12 | self.count
```

```py run after=snow
print(f"years until 41 bits are full: {2**41 / 1000 / 86400 / 365.25:.1f}")
print(f"IDs a second for one machine: {4096 * 1000:,}")
till = Snowflake(machine=7, clock=lambda: EPOCH + 63_158_400_000)
one, two = till.next(), till.next()
print(one, two, "machine", one >> 12 & 1023)
print("as a JavaScript number:", int(float(one)), int(float(two)))
```

Look at the last line. JavaScript keeps numbers as 64-bit *floating point*, which is exact only up to 2 to the power of 53, about 9 million billion. The two IDs became **one and the same**. Twitter met this in November 2010 and added a field `id_str` to its answers. So send large IDs in JSON as **text**.

::: gadbad Two sevens, and a clock that runs back
Gadbad does two things. It starts a second server with machine number 7. And it sets the clock of server 3 back by two seconds. What can happen in each case, and what does the code above do?
---
**Two sevens**: in the same millisecond both make the same ID, and nobody notices until a unique key complains. So the machine number must be given out by somebody who knows who lives: a small register, as Twitter did with ZooKeeper, or a number that expires if it is not renewed. Copying a configuration file is how this accident usually happens.

**The clock**: the time parts of two seconds ago come again, and with them IDs that were already used. The code refuses until the clock has caught up. For a jump of some milliseconds, waiting is best. For an hour, take the server out and call somebody. But remember that `last` lives in memory: after a restart it is empty. Careful makers also write down the last time they used. More about such [clocks](@clocks) later.
:::

Instagram built a variant **inside** PostgreSQL: 41 bits of time, 13 bits for the *shard*, 10 bits from a counter of that shard. No extra service is needed. And whoever sees a photo's ID knows at once in which shard to look.

## What an ID gives away | it tells | anyone can count, guess and read the clock

```strip alt="Two panels. In the first, a competitor buys a lunch on Monday with number 18200 and one on Tuesday with number 58200 and concludes 40000 a day. In the second, a person changes the number in a web address from 58200 to 58199 and sees the order of a stranger."
cap: Two small orders, and the competitor knows your sales.
const g=night({y:200,moon:0}); person(56,g,{i:4,look:'r',pose:'think',mood:'happy',k:.95}); box(108,44,170,34,'Monday: 18200',{fill:'paper',size:15}); box(108,86,170,34,'Tuesday: 58200',{fill:'paper',size:15}); text(196,150,'40,000 a day',{size:19,c:'y',b:1});
---
cap: Change one digit, and read a stranger's order.
const g=night({y:200,moon:0}); gadbad(46,g,{look:'r',mood:'grin',pose:'point'}); box(92,44,190,32,'/orders/58200',{fill:'paper',size:16}); arrow([186,80],[186,100],{c:'r'}); box(92,104,190,32,'/orders/58199',{fill:'r',size:16}); text(188,164,'not his order',{size:15,c:'soft'});
```

A number that counts up tells everyone **how much** you sell, and which addresses exist. An ID with the time in front tells **when** the account or the order was made. That may be harmless, or not: think of a medical record. Only a random ID says nothing.

::: trap "Nobody can guess the ID, so it is safe"
An unguessable ID is not a lock. It stands in the browser's history, in log files, in a forwarded mail. The UUID standard says it plainly: do not assume that they are hard to guess, and never use one as a permission. **Check on the server, for every request, whether this person may see this order.** The second panel above is one of the most common holes on the web, and the cure is that check, not a longer number.
:::

A common arrangement uses both: a small number inside, and a random name for the outside.

```er alt="Orders has a bigint id as primary key for joins, and a public_id uuid with a unique key that is shown to customers. Order lines refer to the bigint."
table orders @0,0
id bigint PK
public_id uuid UK
created_at timestamptz
table order_lines @1,0
order_id bigint PK FK
line_no int PK
dish text
orders 1--1..* order_lines "joined by the small number"
```

::: bhola "B7, your lunch is ready!"
"I will not shout 01941f29-7c00-7abc... across the kitchen. I want B7!" But two customers may not both be B7. What do you give him?
---
Two names for two purposes. The computer uses the long one. The people in one kitchen, in one lunch hour, use a short one: a letter and a number that count up **per kitchen and day**, with a unique key on `(kitchen, day, short_code)`. It has to be unique only where people could mix it up. After midnight B7 is free again, and that is fine, because nobody ever looks for an old order by its B7.

Ask of every name: *unique among whom, and for how long?*
:::

::: trade Which ID?
- The database counts | 8 bytes, in order, nothing to build | one place, and it shows how much you sell | one database, inside
- Blocks of numbers | 8 bytes, hardly any asking | no order in time, lost blocks | several databases, and numbers must be short
- UUIDv4 | anyone can make it, also the phone while offline. It reveals nothing | 16 bytes, no order, spreads over the whole index | names for the outside, small and middle tables
- UUIDv7 | anyone can make it, sorted by time | 16 bytes, shows when it was made | the calm choice for new systems
- Snowflake | 8 bytes, sorted by time, millions a second | machine numbers and clocks to look after, text in JSON | very many rows, and people who run it
:::

::: draw Where is it made?
Asha presses "Order" in a train. The app sends the order, the train enters a tunnel, no answer comes, and the app sends it again. Draw who makes the order's ID so that she gets **one** lunch.
---
```seq alt="The app makes the ID itself. It sends the order, the answer is lost, it sends the same ID again, and the database refuses the second row because the ID exists, so the service answers with the first order."
actors: a "App" client, s "Order service" app, d "Ledger" db
a -> a: make ID 0194-ab
a -> s: order 0194-ab
s -> d: insert 0194-ab
d --> s: saved
s -x a: saved (lost in the tunnel)
a -> s: order 0194-ab, again
s -> d: insert 0194-ab
d --> s: exists already
s --> a: saved, it is this one
```
The **app** makes it, before the first attempt. Only names that need no asking allow this: a UUID can be made on a phone in a tunnel, a counter in the database cannot. This is the seed of [idempotency](@idempotency).
:::

::: quiz You need 64-bit IDs on 200 servers, with no messages between them, and never a duplicate. What is it that makes a Snowflake ID unique?
- [ ] Its random part is long enough
- [x] No two servers have the same number, and each server counts within a millisecond
- [ ] The clocks of all servers show the same time
---
Different servers differ in the middle bits, whatever their clocks say. One server differs from itself by time and counter. The clocks matter for the *order* of the IDs, and for uniqueness only in one way: a server's own clock must never run back.
:::
