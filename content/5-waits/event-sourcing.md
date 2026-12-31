---
title: "Event sourcing: keep the story, not the last page"
key: Event sourcing
lead: "Most systems store how things are, and overwrite how they were. You can also store what happened, line after line, and calculate how things are. That answers questions about the past, and it has a price that many teams meet too late."
hook: "The board says 340, and somebody wiped it a hundred times today. The roll of paper says how it came to 340. Only one of them can answer Bhola's question."
links: "event-logs: the same idea between services, here it is the truth of one; recovery: point-in-time recovery is event sourcing done by the database; aggregates: what exactly one stream of events belongs to; memento: the class design of a snapshot; outbox: how events leave for others without gaps"
terms: "event sourcing = the events are the stored truth, and the present state is calculated from them; stream = all events of one thing, in order; fold = going through the events and applying each to the state so far; projection = a table calculated from events for one kind of question, also called read model; snapshot = the state at one event number, kept to save time; CQRS = command query responsibility segregation, separate models for changing and for reading; command = a wish that can be refused; upcaster = a small function that turns an old form of an event into the present one; crypto-shredding = making data unreadable by throwing away its key"
docs: "Event Sourcing, Martin Fowler, 2005 | https://martinfowler.com/eaaDev/EventSourcing.html; Event Sourcing pattern, Microsoft Azure Architecture Center | https://learn.microsoft.com/en-us/azure/architecture/patterns/event-sourcing; CQRS, Martin Fowler, 2011 | https://www.martinfowler.com/bliki/CQRS.html"
---
```scene alt="On the left a board with the wiped number 340. In the middle Bhola asks why. On the right Ledger holds a long roll of paper with lines: plus 240, plus 180, minus 80."
const g=night({moon:0}); box(24,52,104,66,'340',{fill:'dark',size:30}); bhola(178,g,{look:'l',mood:'doubt',pose:'shrug',say:'Why 340?'}); box(262,24,112,146,'+ 240 sold\n+ 180 sold\n- 63 fee\n- 80 refund\n+ 63 back\n= 340',{fill:'paper',size:13.5,r:2}); ledger(424,g,{look:'l',mood:'proud',pose:'point'});
```

::: why
A stored number is an **answer**, and an answer has forgotten its question. "Balance: 340" is the same after one sale or after fifty sales and three quarrels. Overwriting throws the reasons away, because once upon a time disks were small and dear.

Two facts turn this round. What *happened* can never become wrong later: the refund on Monday stays true for ever, even if it was a mistake. And from everything that happened, you can always calculate how things are. The other direction does not work. So the events are the richer thing. The question is only whether you need the riches.
:::

::: talk
bhola angry: My account says 340. I sold for much more than that!
ledger calm: I can tell you what it is. Not why.
juhi: Accountants had this problem five hundred years ago. They never use an eraser.
:::

## The story is the truth | events | write what happened, never change a line

In a kitchen's account, these are the lines that are stored. They are in the past tense, they are small, and they say what was *meant* ("order refunded"), not only what changed ("balance minus 80").

```cells alt="Six events of kitchen 7, numbered 1 to 6: sold 240, sold 180, fee 63, refunded 80, fee returned 63, and a last empty place. Below each the balance after it: 240, 420, 357, 277, 340."
number | 1 | 2 | 3 | 4 | 5 | 6
event | Sold 240 | Sold 180 | FeeTaken 63 | Refunded 80 | FeeReturned 63 | _
balance | 240 | 420 | 357 | 277 | 340 {y} | _
> the second row is stored; the third is calculated and could be thrown away
```

The state is a **fold**: begin with nothing, and apply one event after the other.

```py run as=account type hl="case Sold(amount) || reduce(apply"
from dataclasses import dataclass, replace
from functools import reduce


@dataclass(frozen=True)
class Sold:
    amount: int


@dataclass(frozen=True)
class Refunded:
    amount: int


@dataclass(frozen=True)
class PaidOut:
    amount: int


type Event = Sold | Refunded | PaidOut


@dataclass(frozen=True)
class Account:
    balance: int = 0
    sold: int = 0


def apply(now: Account, event: Event) -> Account:
    match event:
        case Sold(amount):
            return Account(now.balance + amount, now.sold + amount)
        case Refunded(amount) | PaidOut(amount):
            return replace(now, balance=now.balance - amount)


def fold(events: list[Event]) -> Account:
    return reduce(apply, events, Account())
```

```py run after=account hl="story[:3]"
story: list[Event] = [Sold(240), Sold(180), PaidOut(300), Refunded(80)]
print("now:             ", fold(story))
print("after three days:", fold(story[:3]))
```

The second line of the output is the gift: any moment of the past, for free. `apply` asks no questions and refuses nothing. The refund *has happened*, and a function cannot argue with the past.

## A wish is not a fact | command | check first, then write one line, with its number

Refusing belongs one step earlier. A **command** is a wish: *pay me 500*. The service loads the events of this one account, folds them, checks the rule, and only then writes a new event. But two servers can do this at the same moment, and each sees enough money. The number of the event settles it:

```sql run fails hl="PRIMARY KEY"
CREATE TABLE events (
  stream text, number int, kind text, body jsonb,
  at timestamptz DEFAULT now(),
  PRIMARY KEY (stream, number)
);
INSERT INTO events VALUES ('kitchen-7', 1, 'Sold', '{"amount": 500}');

-- both servers have read up to number 1, and both want to pay out
INSERT INTO events VALUES ('kitchen-7', 2, 'PaidOut', '{"amount": 500}');
INSERT INTO events VALUES ('kitchen-7', 2, 'PaidOut', '{"amount": 500}');
```

The second one is refused. It loads again, sees a balance of 0, and says no. You know this as [writing without a lock](@locks). It also shows how large a **stream** should be: everything that one rule must see together, and nothing more. One stream for each account, not one for all kitchens.

## Tables for questions | projection, CQRS | one side takes wishes, the other gives answers

"Which twenty kitchens have the highest balance?" With events alone, you would fold 20,000 streams. So a second program reads all new events and keeps ordinary tables up to date, one for each kind of question. Such a table is a **projection**.

```arch alt="In three steps: commands go to the write side, which stores events. Then two projections read the events and fill tables for questions. Then a new question gets a new projection that starts from the first event." gy=46
step "Wishes come in, are checked, and become events. Nothing else is stored here."
c: client "Command" "pay out 500" @0,0
w: app "Account service" "fold, check" @1,0
e: log "Events" "the truth" @2,0
c -> w
w -> e "number 6"
step "Projections read the events and keep plain tables. Questions go only to them, and they are quick."
p1: worker "Balances" @3,-0.5
p2: worker "Daily sales" @3,0.5
t1: db "Table 1" @4,-0.5
t2: db "Table 2" @4,0.5
e ~> p1
e ~> p2
p1 -> t1
p2 -> t2
step "A new question comes up in December. A new projection starts at event 1, and the answer covers the whole year."
p3: worker "Refunds by hour" @3,1.5 {c=y}
t3: db "Table 3" @4,1.5 {c=y}
e ~> p3 {from=b to=l}
p3 -> t3
```

Separating the two sides has a name of its own: **CQRS**. The side for *commands* is small and strict. The side for *queries* is broad and loose, in as many shapes and stores as you like. You can have CQRS without event sourcing (a search index beside a database is a mild form of it). The other way round it is hardly possible: a store of events can answer only "give me stream 7", so you need projections.

The price is the word *later*. The kitchen presses "pay out", and for some milliseconds, or minutes on a bad day, the table still shows the old balance. You need the same tricks as with [any copy that is behind](@consistency): show the kitchen its own change at once, or wait until the projection has reached number 6.

::: gadbad Play it again
A projection has a mistake, so you repair it, empty its table, and let it read all events again from the beginning. Five minutes later, 80,000 customers call: they have received a mail, "your lunch is on its way", for a lunch in *March*. What was the mistake?
---
The same program that keeps the table also **sends mails**. For it, an event read again looks like an event that is new. Martin Fowler warned of exactly this in 2005: in a replay, everything that leads outside must be switched off.

So split readers into two kinds. **Projections** only write their own table, and may be repeated as often as you like. **Reactions** (send a mail, call the bank) keep a list of the event numbers they have dealt with, and are *never* set back to the beginning. If one program does both, a replay is a bomb.
:::

## The long roll | snapshot | remember the state at number 5,000, and go on from there

::: predict A busy kitchen makes 600 events a day. Loading and applying an event costs 0.01 ms. How long does one command take after a year, if it folds everything? And with a snapshot after each 500 events?
---
600 × 365 = 219,000 events, times 0.01 ms = **2.2 seconds**, for each payout, and it grows. With snapshots at most 500 events have to be applied: **5 ms**, in the tenth year as in the first.
:::

A **snapshot** is the state at one event number, saved beside the stream. Load it, then apply only what came after.

```chart x="days since the kitchen opened" y="ms for one command" max=1200 h=230 alt="Without snapshots the time grows in a straight line and passes 1000 milliseconds after about 170 days. With snapshots it stays at the bottom, below 5 milliseconds."
fn r 0..365: x*600*.01 "fold everything"
fn g 0..365: 5 "with snapshots"
```

A snapshot is never the truth, only a shortcut. You may delete it at any time. You *must* delete it when `apply` changes, otherwise the old mistakes live on inside it. Often there is an even better cut, one that people make themselves: accountants **close the year**. The last event of the old stream becomes the first of the new one, "opened with 340", and the old stream goes to the cellar. Most streams (an order, a trip) are short and need no snapshot at all.

## What it costs | the price | old events stay for ever: their form, their mistakes, their names

Now the part that is missing in many talks.

- **The form of events changes.** In 2025 an event had `amount`, since 2026 it has `amount` and `currency`. The code must understand *all* forms that were ever written. An **upcaster** turns the old form into the new one while reading. After five years you have a small museum of them.
- **Mistakes stay.** You cannot repair a wrong event. You write another one that puts it right, and all projections must understand that too.
- **Forgetting is a duty.** A customer has the right to be deleted, and you have promised never to delete. So keep names and addresses *outside*, in a normal table, with only an id in the event. Or encrypt them with a key for each customer, and throw away the key: **crypto-shredding**.
- **Everybody must learn it.** "Change the phone number" is one line of SQL elsewhere. Here it is a command, an event, a rule in `apply` and a projection.

::: trade Do you need the whole story?
- Store the state, overwrite | everybody knows it, any question by SQL | the reasons are gone | most things: menus, profiles, settings
- State, plus a **history table** written in the same transaction | who changed what and when, with normal tools | the history is a copy, and nobody checks that it is complete | you need an audit trail, and nothing more
- Event sourcing for one part | every past state, new questions about old times, nothing hidden | all of the above | money, stock, seats, bookings: where *how it came to this* is the business
- Event sourcing for everything | one style | the full price, also for the phone number | hardly ever
:::

Martin Fowler writes about CQRS that for most systems it adds *risky complexity*, and that it belongs to single parts and not to a whole system. Microsoft says of event sourcing that it is costly to move to and costly to leave. Take that seriously: it is a [one-way door](@tradeoffs).

::: trap A queue is not the story
"We send all events to Kafka, so we do event sourcing." Only if the events are what your service *reads to know its own state*. If there is also a table with the balance, and the events are news for others, that is [an outbox](@outbox) or a log: good, common, and something else. And Kafka cannot check "only if the last number is 5", so the truth of an account usually lives in a database, and Kafka carries it onward.
:::

::: bhola A question about last spring
"When customers remove a dish from the box shortly before they pay: which dish is it? Also for the last six months, please." Juhi has event sourcing for orders. Her friend at another company has a table `orders`. What does each of them say?
---
Juhi: "Tomorrow." The events `DishRemoved` have been there all the time, although nobody had asked for them. She writes a projection, lets it read from the first event, and has six months of answers.

Her friend: "In six months." The table knows only what was in the box at the end. They can start to write it down today. This is the best argument for event sourcing, and an honest test: *can you name three questions like this one?* If not, take the table.
:::

::: draw The life of an order
Take one lunch order, from the first tap to the empty box coming back. Write its events in order, in the past tense. Then draw three projections that different people would want, and mark which event changes which of them.
---
```seq still alt="Events of order B7 in order: placed, dish removed, paid, cooked, picked up, delivered, box returned. Notes show which projection each one changes."
actors: o "Order B7" log, k "Kitchen's list" db, c "Customer's page" db, m "Money" db
o ->> c: OrderPlaced
o ->> c: DishRemoved
o ->> k: OrderPaid
o ->> m: OrderPaid
o ->> k: LunchCooked
o ->> c: PickedUp
o ->> c: Delivered
o ->> m: BoxReturned
```
Look at the names. *StatusChanged to 4* would be an event as well, and a useless one: it says that something changed and not what happened. Look also at what is missing: *DishRemoved* means nothing to the kitchen, because the kitchen hears of an order only when it is paid.
:::

::: quiz You find a mistake in the code of a projection. The table has shown wrong sums for a month. What do you do?
- [ ] Correct the wrong rows by hand, one after the other
- [ ] Change the events of the last month
- [x] Repair the code, empty the table, and let it read the events again
---
The events were right, only the calculation was wrong. A projection can always be thrown away and built again. The events never.
:::
