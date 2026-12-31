---
title: "Sagas: one business step across many databases"
key: Sagas
lead: "An order touches the order service, the kitchen, the payment and the rider, each with its own database. No single transaction covers them all. A saga is a chain of small transactions, in which every step knows how to make up for itself."
hook: "The table is reserved, the lunch is paid, and no rider can be found. Nobody can turn back time. But the money can be returned and the kitchen told to stop."
links: "transactions: what a saga gives up; outbox: how each step reliably triggers the next; idempotency: every step will be repeated some day; services: the cut that made this necessary; durable-agents: an AI agent with many steps is a saga"
terms: "two-phase commit = a protocol in which a coordinator first asks all databases to promise, then tells all of them to commit; in doubt = a database has promised and does not know the decision; saga = a chain of local transactions with a way to make up for each; compensation = a new step that makes up for an earlier one, such as a refund; orchestration = one part tells the others what to do next; choreography = every part reacts to the messages of the others; pivot = the step after which the saga only goes forward; semantic lock = a visible mark that something is not final yet"
docs: "Sagas, Garcia-Molina and Salem 1987 (technical report) | https://www.cs.princeton.edu/research/techreps/598; PREPARE TRANSACTION, PostgreSQL documentation | https://www.postgresql.org/docs/current/sql-prepare-transaction.html; Pattern: Saga, microservices.io | https://microservices.io/patterns/data/saga.html"
---
```scene alt="Three stones across a stream of night: kitchen, payment, rider. The first two are ticked green. The rider stone is missing. Juhi holds a paper that says: give the money back, stop the kitchen."
const g=night({moon:300}); box(28,g-46,96,46,'kitchen',{fill:'g',size:16}); tick(76,g-66); box(142,g-46,96,46,'payment',{fill:'g',size:16}); tick(190,g-66); box(256,g-46,96,46,'rider',{fill:'r',size:16}); cross(304,g-66); arrow([190,g-86],[80,g-86],{bend:-.35,c:'y',dash:1}); text(136,96,'back, one by one',{size:16,hand:1,c:'y'}); juhi(420,g,{look:'l',pose:'give',mood:'calm',say:'Refund first.\nThen the kitchen.',sx:-20});
```

::: why
A [transaction](@transactions) promises all or nothing because one database controls everything it touches: it can hold locks, and it can undo what nobody has seen. Several databases have no common master. Each can only promise something about itself. And some steps are not in a database at all: money at a bank, a phone that rang, rice on a stove. They cannot be undone, only **made up for**. So a long business step needs a plan, not a rollback: what comes next, and if it fails, what do we do about the things that have already happened?
:::

::: talk
bhola: Paid, cooked, and no rider? Then undo everything!
gadbad grin: Undo the rice.
juhi: We cannot undo. We can refund, and offer the lunch to the next customer.
bhola: That is not the same.
juhi: No. That is why you have to decide it, and not the database.
:::

## The strict way, and its trap | two-phase commit | first all promise, then all do it

There is a protocol that makes several databases commit together. A coordinator asks everyone to **prepare**: do the work, keep the locks, write to disk that you *can* commit. If all say yes, it writes its decision down and tells everybody to commit.

```seq alt="The coordinator asks the order database and the payment database to prepare. Both promise and hold their locks. Then the coordinator dies. Both databases are in doubt, keep their locks and wait."
actors: c "Coordinator" app, o "Orders" db, p "Payments" db
c -> o: prepare
c -> p: prepare
o --> c: yes, I promise
p --> c: yes, I promise
busy o
busy p
note c: Gadbad pulls the plug
note o,p: Commit or roll back? Nobody can say.
... minutes, or hours
note o,p: The locks stay closed. Other customers wait.
free o
free p
```

After "yes" a database may not change its mind, since the others may already have committed. It is **in doubt**, and it must keep its locks until the coordinator is back. That is the weak point: two-phase commit is correct, but it can **block**. In PostgreSQL the first phase is called `PREPARE TRANSACTION`. Its manual warns that a forgotten one keeps its locks and disturbs the cleaning of tables, and that ordinary applications should not use it.

It has its place: inside one distributed database, where the coordinator is itself a [consensus group](@consensus) and does not die with one machine. Between services of different teams, and with a bank that knows nothing of your protocol, you need something else.

## A chain with a way back | saga | small transactions, and one repair for each

Hector Garcia-Molina and Kenneth Salem proposed it in 1987, for transactions in a single database that ran for hours. Cut the long one into short ones, each committed at once, and write for each a **compensation**. If step 3 fails, run the compensations of 2 and 1, in reverse.

```state gx=110 gy=70 alt="The order goes from received to accepted by the kitchen to paid to on the way to delivered. If payment fails, the kitchen is told to stop. If no rider is found, the money goes back, then the kitchen is told to stop, and the order is cancelled."
[*] @0,0
r: state "Received" @1,0
k: state "Accepted" "kitchen has a place" @2,0
p: state "Paid" @3,0
w: state "On the way" "no return" @4,0 {c=y}
f: bad "Refunding" @3,1
s: bad "Stopping" "kitchen" @2,1
c: final "Cancelled" @1,1
d: final "Delivered" @4,1
[*] -> r
r -> k "kitchen: yes"
r -> c "kitchen: no"
k -> p "money taken"
k -> s "card refused"
p -> w "rider found"
p -> f "no rider"
f -> s "money back"
s -> c "place free"
w -> d "handed over"
```

Three kinds of steps hide in this picture, and the order in which you put them is the real design work.

- **Can be made up for**: reserve a place, take the money. They come first.
- **The pivot**: the step that decides. Here it is the rider who picks up the lunch. Before it, the saga may turn back. After it, it only goes forward.
- **Must work in the end**: send the receipt, pay the kitchen its share. They come last, and are repeated until they succeed.

So put what fails often and costs little **early**, and what is hard to repair **late**. Asking the kitchen before taking money saves refunds.

```py run
from collections.abc import Callable
from dataclasses import dataclass


@dataclass
class Step:
    name: str
    do: Callable[[], bool]
    undo: str | None = None


def saga(steps: list[Step]) -> str:
    done: list[Step] = []
    for step in steps:
        if step.do():
            print("  did", step.name)
            done.append(step)
            continue
        print("  FAILED", step.name)
        for old in reversed(done):
            print("  made up for it:", old.undo)
        return "cancelled"
    return "delivered"


def order(rider_free: bool) -> list[Step]:
    return [
        Step("reserve kitchen", lambda: True, "tell kitchen to stop"),
        Step("take ₹250", lambda: True, "refund ₹250"),
        Step("find rider", lambda: rider_free),
    ]


print(saga(order(rider_free=False)))
print(saga(order(rider_free=True)))
```

This sketch keeps its place in memory, so a crash would lose it. In a real system each line of progress is written to a table **before** the next step starts, and after a crash another machine reads the table and goes on from there. It cannot know whether the last step was done, so it does it again. Every step and every compensation must therefore be [idempotent](@idempotency). And a compensation may not fail for good: it is repeated until it works, or a person gets a ticket.

## Who tells whom? | conductor or dance | one that knows the plan, or each reacts to the others

```arch alt="Orchestration: an order saga in the middle sends commands to kitchen, payment and rider and hears their answers."
o: app "Order saga" "knows the plan,\nkeeps the state" @1,0 {c=y}
k: app "Kitchen" @0,1
p: app "Payment" @1,1
r: app "Riders" @2,1
d: db "Saga table" @1,-1
o <-> k "1 reserve" {hv}
o <-> p "2 take"
o <-> r "3 find" {hv}
o -> d
```

That was **orchestration**: a conductor. In **choreography** there is none. Everyone listens for events and reacts.

```arch alt="Choreography: the order service publishes order placed, the kitchen reacts and publishes accepted, payment reacts and publishes paid, riders react. No box knows the whole plan."
o: app "Orders" @0,0
k: app "Kitchen" @1,0
p: app "Payment" @2,0
r: app "Riders" @3,0
o ~> k "order placed"
k ~> p "accepted"
p ~> r "paid"
r ~> p "no rider"
p ~> k "refunded"
```

::: trade Conductor or dance?
- Orchestration | the plan is in one place, you can ask "where is order B7?", timeouts have an owner | one more part that everybody depends on, and it tends to grow too clever | more than three steps, money, many exceptions
- Choreography | services stay independent, a new listener needs no change elsewhere | the plan exists only in people's heads, circles are hard to see, and who notices that *nothing* happened? | two or three steps, and simple reactions
:::

There are ready-made engines for the first kind, which store each step and continue after a crash. They are worth a look before you write your own table and timers.

## What everyone can see in between | no isolation | half-done states are visible, so give them names

A transaction hides its work until it commits. A saga cannot: each step is committed at once. For some seconds the order is paid and has no rider, and others can see it.

- **Say so.** Use states like "waiting for rider", not "confirmed". A visible mark that tells others "not final, do not build on this" is called a **semantic lock**.
- **Reserve, then confirm.** Hold the ₹250 on the card instead of taking them. Releasing a hold is cleaner than a refund. Give every reservation an end time, so that a lost saga frees it by itself.
- **Check again** at the pivot what you read at the start: is the kitchen still open?

::: trap A compensation is not an undo
A refund is a second movement of money. The customer sees both on the statement, maybe pays a fee, and has perhaps already had a message "your lunch is coming". Between the two, somebody may have acted on the first. Write compensations with the people who run the business, not alone at your desk: "what do we do if..." is their question.
:::

::: gadbad The refund that came first
The payment service is slow. The saga has waited 30 seconds for "take ₹250", decides that it failed, and sends "refund ₹250". Now I let the refund overtake the payment. What happens in the payment service, and what should happen?
---
A careless service answers the refund with "no such payment, nothing to do", and then executes the payment that arrives late. The customer has paid for a cancelled order. The refund must **leave a mark**: "payment for order B7: cancelled". When the late payment arrives, it finds the mark and does nothing. So a compensation has to work even if its step has not happened yet, and has to stop it from happening later.
:::

::: bhola A gift voucher
"Customers may pay a part with a voucher, and the rest by card. If anything fails, they must get back both." Where do the new steps go, and what does it cost to add them to each of the two designs?
---
"Use voucher" comes before "take money": it is ours, it is fast, and giving it back is one update in our own table. The card stays the last step before the rider, because its repair is the ugliest. With a conductor you add one step and one compensation to one list. In the dance you change who listens to whom: payment now waits for "voucher used", vouchers must listen for "no rider" and for "card refused", and somebody has to draw the new picture. The third or fourth such wish is usually the day on which a team hires a conductor.
:::

::: draw A trip to Goa
One button books a flight, a hotel and a taxi, at three companies. The flight is often sold out and expensive to cancel. The hotel can be cancelled free of charge. The taxi always works. Draw the order of the steps, the pivot, and the way back.
---
```flow alt="First hold the hotel, which can be cancelled for free. Then book the flight, the pivot. If it fails, cancel the hotel. If it works, book the taxi and repeat until it succeeds."
a: start "Button" @0,0
h: step "Hold the hotel\n(free to cancel)" @1,0
f: ask "Book the flight\n= pivot" @2,0
t: step "Book the taxi,\nrepeat until it works" @3,0
e: ok "Done" @3,1
c: step "Cancel the hotel" @2,1
n: err "Sorry, no flight" @1,1
a -> h
h -> f
f -> t "yes"
f -> c "no"
c -> n
t -> e
```
The uncertain and dear step stands in the middle: everything before it is cheap to give back, everything after it cannot fail for good. With the flight first, a missing hotel would cost you a cancelled flight.
:::

::: quiz In two-phase commit, a database has answered "yes" to prepare, and then hears nothing more. What may it do?
- [ ] Roll back after a timeout
- [ ] Commit after a timeout
- [x] Neither: it must keep its locks and wait for the decision
---
Another database may have received "commit" already, or "roll back". Either guess could split the outcome. This waiting is the reason why the protocol is seldom used between separate services.
:::
