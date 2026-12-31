---
title: "State: the same call, another answer"
key: State
lead: "Some objects behave differently at different moments of their life. Give each moment its own object, or its own row in a table, and the question \"where are we now?\" is asked once instead of in every method."
hook: "The same button, pressed twice. What it does depends on where the lunch is, not on who presses."
links: "behaviour-diagrams: how to read and draw the life of one thing; strategy: the same class diagram for another reason; tell-dont-ask: do not ask for the status, tell the order; db-locks: when two people change the state at once; durable-agents: a state machine that survives a crash"
terms: "state pattern = an object hands each call to a second object that stands for its present state; transition = the step from one state to the next; state machine = a fixed set of states with the events that lead from one to another; transition table = the same machine written as data; typestate = each state is a type of its own, so a wrong call does not pass the type checker"
docs: "How Payment Intents work, the list of states, Stripe | https://docs.stripe.com/payments/paymentintents/lifecycle; TCP, state machine overview, RFC 9293, 2022 | https://www.rfc-editor.org/rfc/rfc9293.html#name-state-machine-overview"
---
```scene alt="Two halves. In both, Juhi presses the same red button marked cancel. Left, the lamp says paid and the box answers money back. Right, the lamp says cooking and the box answers too late."
const g=room({lamp:0}); line(240,20,240,g,{c:'edge',w:4}); [[0,'PAID','y','happy','Money back!'],[240,'COOKING','o','sad','Too late!']].forEach(([dx,l,c,m,s])=>{ const t=table(dx+106,g,118,{h:44}); box(dx+118,t-90,94,90,'',{fill:'steel'}); box(dx+124,t-83,82,22,l,{fill:c,size:14}); circle(dx+165,t-40,14,{fill:'r'}); text(dx+165,t-9,'cancel',{size:15,b:1,c:'dark'}); juhi(dx+58,g,{look:'r',mood:m,hr:[dx+150,t-40]}); bubble(dx+168,t-142,s,[dx+165,t-92]); });
```

::: why
A call says *what* somebody wants. It does not say *when* in the life of the object it arrives. "Cancel" is harmless before the money has moved, costs a refund afterwards, and comes too late once the rice is on the fire. So the right answer depends on two things: the call, **and everything that happened before it**. An object must remember the part of its past that still matters. That memory is called its **state**. Every method has to look at it, and the only question is how often you want to write that look down.
:::

::: talk
bhola: Cancel is one button. How hard can it be?
juhi think: Not paid, paid, cooking, on the road, delivered...
gadbad grin: And I press it twice.
:::

## Every method asks the same question | the pain | the status is looked at in each method again

This class works. Read it as somebody who must add one more status.

```py run wrong notype
class Order:
    def __init__(self, total):
        self.total, self.status, self.refund = total, "open", 0

    def pay(self):
        if self.status == "open":
            self.status = "paid"
        elif self.status == "cancelled":
            raise ValueError("this order was cancelled")

    def cancel(self):
        if self.status == "paid":
            self.refund = self.total
        elif self.status == "cooking":
            raise ValueError("too late")
        self.status = "cancelled"


order = Order(165)
order.status = "delivered"
order.cancel()
print(order.status, "after it was eaten")
```

`cancel` thought of two states and let all others through. `pay` on a delivered order does nothing and says nothing. To see what a *cooking* order can do, you must read every method and collect the pieces. The code is cut by call, but the questions people ask are cut by state.

## First the life, then the code | the drawing | states, events, and the arrows that are missing

```state alt="Open goes to paid with pay, or to cancelled with cancel. Paid goes to cooking with start, or to cancelled with cancel and full refund. Cooking goes to on the road with pick up. On the road goes to delivered with hand over."
[*] @0,0
open: state "Open" @1,0
paid: state "Paid" @2,0
cook: state "Cooking" @3,0
road: state "On the road" @4,0
done: final "Delivered" @4,1
no: bad "Cancelled" @1.5,1
[*] -> open
open -> paid "pay"
paid -> cook "start"
cook -> road "pick up"
road -> done "hand over"
open -> no "cancel"
paid -> no "cancel / refund"
```

Drive it: press the events, and try to cancel at each stop. Where no arrow leaves with that word, the call has no meaning, and the program must say so. (How to draw these is in [Drawings of behaviour](@behaviour-diagrams).)

::: draw The bank card
A bank card is new until it is activated, then it works. After three wrong PINs in a row it is blocked, and the bank can unblock it. When it is reported stolen, it is closed for good, from any state. Draw it. How do you show "the third time"?
---
```state gx=90 alt="New goes to Active with activate. Active goes to Blocked with wrong PIN when it is the third. Blocked goes to Active with unblock. Active and Blocked go to Closed with report stolen."
[*] @0,0
new: state "New" @1,0
act: state "Active" "counts wrong PINs" @2.3,0
blo: state "Blocked" @4.3,0
clo: bad "Closed" @2.3,1.1
[*] -> new
new -> act "activate"
act -> blo "wrong PIN [third]" {from=r to=l}
blo -> act "unblock" {from=t to=t}
new -> clo "stolen" {vh}
act -> clo "stolen"
blo -> clo "stolen" {vh}
```
The number of wrong PINs is not three more states. It is a **number that the state Active remembers**, and `[third]` is a guard. Use a state when the *answers* change, and a field when only a value changes.
:::

## One object for each state | the pattern | the order asks its state and never looks at a word

```class alt="Order holds one State. State has pay, start and cancel. Open, Paid, Cooking and Cancelled inherit from State." gx=60
class Order @0,0 "Order (context)"
- state: State
+ pay()
+ start()
+ cancel()
+ become(next: State)
abstract State @1.5,0
+ pay(order)
+ start(order)
+ cancel(order)
class Open @0,1
+ pay(order)
+ cancel(order)
class Paid @1,1
+ start(order)
+ cancel(order)
class Cooking @2,1
class Cancelled @3,1
Order --> State "hands calls to"
Open --|> State
Paid --|> State
Cooking --|> State
Cancelled --|> State
```

The classic names: `Order` is the **context**, `State` is the **state**, and the four below are the **concrete states**. The parent does one important thing. It refuses everything.

```py run as=state hl="raise NotNow || self._state.cancel(self) || order.become("
class NotNow(Exception):
    pass


class State:
    def pay(self, order: "Order") -> None:
        raise NotNow(f"cannot pay: {self}")

    def start(self, order: "Order") -> None:
        raise NotNow(f"cannot start: {self}")

    def cancel(self, order: "Order") -> None:
        raise NotNow(f"cannot cancel: {self}")

    def __str__(self) -> str:
        return type(self).__name__.lower()


class Open(State):
    def pay(self, order: "Order") -> None:
        order.become(Paid())

    def cancel(self, order: "Order") -> None:
        order.become(Cancelled())


class Paid(State):
    def start(self, order: "Order") -> None:
        order.become(Cooking())

    def cancel(self, order: "Order") -> None:
        order.refund = order.total
        order.become(Cancelled())


class Cooking(State):
    pass


class Cancelled(State):
    pass


class Order:
    def __init__(self, total: int) -> None:
        self.total, self.refund = total, 0
        self._state: State = Open()

    def become(self, state: State) -> None:
        print(f"  {self._state} -> {state}")
        self._state = state

    def pay(self) -> None:
        self._state.pay(self)

    def start(self) -> None:
        self._state.start(self)

    def cancel(self) -> None:
        self._state.cancel(self)


first, second = Order(165), Order(120)
for order in (first, second):
    order.pay()
first.cancel()
print("refund", first.refund)
second.start()
try:
    second.cancel()
except NotNow as no:
    print(no)
```

`Cooking` is empty, and that is a full description: a cooking order can do none of the three. No method contains `if`, and the one place that changes the state, `become`, is where you would write to a log.

```seq alt="The app calls cancel on the order. The order passes the call to its state, Paid. Paid sets the refund and tells the order to become Cancelled. A second cancel reaches the state Cancelled, which refuses."
actors: a "App" client, o "Order" app, p "Paid" app, c "Cancelled" app
a -> o: cancel()
o -> p: cancel(order)
p -> o: refund = 165
p -> o: become(Cancelled)
o --> a: done
... Gadbad presses again
a -> o: cancel()
o -> c: cancel(order)
c --> a: NotNow
```

Is this not the picture of [Strategy](@strategy)? The boxes are the same. The difference is **who changes the object behind the arrow, and who knows about it**. A strategy is picked from outside, stays, and knows nothing of its brothers. A state is replaced by the machine itself during its life, and each one knows who may come next. (In the book, the context may also decide the next state. Then the states know nothing of each other.)

## Or write it as a table | the table | only the next state differs? then it is data

Look at the classes again. Most of them say only: *on this event, go there*. That is a list, and lists belong in tables.

```py run as=table hl="RULES.get((state, event))"
from enum import StrEnum


class S(StrEnum):
    OPEN = "open"
    PAID = "paid"
    COOKING = "cooking"
    ROAD = "on the road"
    DELIVERED = "delivered"
    CANCELLED = "cancelled"


# (state, event): (next state, percent paid back)
RULES: dict[tuple[str, str], tuple[str, int]] = {
    (S.OPEN, "pay"): (S.PAID, 0),
    (S.OPEN, "cancel"): (S.CANCELLED, 0),
    (S.PAID, "start"): (S.COOKING, 0),
    (S.PAID, "cancel"): (S.CANCELLED, 100),
    (S.COOKING, "pick up"): (S.ROAD, 0),
    (S.ROAD, "hand over"): (S.DELIVERED, 0),
}


def step(state: str, event: str) -> tuple[str, int]:
    if found := RULES.get((state, event)):
        return found
    raise ValueError(f"cannot {event}: {state}")


print(*step(S.PAID, "cancel"))
print("ends:", *(s for s in S if not any(a == s for a, _ in RULES)))
```

Now a program can **ask the machine questions**. The last line finds all states that nothing leaves. If it ever prints *cooking*, somebody forgot a row, and lunches are stuck in the kitchen.

::: trade How do you write down a state machine?
- if in each method | nothing to learn | every new state opens every method | two states, two calls
- State objects | each state has its own code and its own data | many small classes, and the whole life is spread over them | the states really behave differently
- A transition table | the whole life on one screen, can be checked and drawn | larger actions do not fit into a cell | orders, payments, tickets: most business objects
- One match on (state, event) | short, and the code sits beside the arrow | grows into one long function | a handful of arrows with small actions
:::

::: bhola Ready, but no rider
"In the rain my boxes stand on the shelf for ten minutes and nobody has picked them up. I want to see *that* on the screen, and there the customer may still cancel for half the money." Do it in both versions. What must you open?
---
**In the table**: one new word, one row changed, two rows added.

```py run after=table hl="del rows || )] = ("
READY = "ready"
rows = dict(RULES)
del rows[(S.COOKING, "pick up")]
rows[(S.COOKING, "done")] = (READY, 0)
rows[(READY, "pick up")] = (S.ROAD, 0)
rows[(READY, "cancel")] = (S.CANCELLED, 50)
print(len(RULES), "arrows before,", len(rows), "after")
print("cancel when ready:", *rows[(READY, "cancel")])
```

(In real code you edit the table itself. The example leaves the old one alone, so that you can count.)

**With objects**: one new class `Ready` with `pick_up` and `cancel`, and in `Cooking`, the state before it, `done` in place of `pick_up`. But `done` is a new **event**, so `State` and `Order` each get a method too. New states are cheap in this pattern. New events are not. That is the [two-sided price](@ocp) you know already.
:::

## Where you meet it | in the wild | payments, connections, and the row in the database

**Payments.** Stripe's documentation lists the states of a payment by name, from `requires_payment_method` over `processing` to `succeeded` or `canceled`, and says that you can cancel before `processing` or `succeeded`, with an exception for some bank debits. A failed attempt goes **back** to `requires_payment_method`. If your own order copies such a state, copy the arrows too.

**Connections.** Every TCP connection of your computer is a state machine. RFC 9293 names eleven states, from LISTEN to CLOSED, and calls CLOSED *fictional*: it stands for a connection that does not exist.

**Your database.** The order lives in a row, and the state is a word in a column. Two servers may load the same order and both believe it is *paid*. So put the old state into the condition of the write:

```sql run
create table orders (id int primary key, state text not null);
insert into orders values (7, 'paid');

update orders set state = 'cooking'
where id = 7 and state = 'paid' returning id, state;

update orders set state = 'cancelled'
where id = 7 and state = 'paid' returning id, state;
```

The first one changed a row, the second one changed none. **Zero rows** means: somebody was faster, load it again and look. More about this in [locks in the database](@db-locks).

::: deep Let the type checker refuse
In the versions above, a wrong call is found when it runs. You can also make each state its **own type**, and give it only the methods that make sense:

```py run
from dataclasses import dataclass


@dataclass(frozen=True)
class CookingOrder:
    total: int


@dataclass(frozen=True)
class PaidOrder:
    total: int

    def start(self) -> CookingOrder:
        return CookingOrder(self.total)


@dataclass(frozen=True)
class OpenOrder:
    total: int

    def pay(self) -> PaidOrder:
        return PaidOrder(self.total)


print(OpenOrder(165).pay().start())
```

`OpenOrder(165).start()` is now a red line in the editor, because there is no such method. This is called **typestate**, and it is liked in Rust, where the old value cannot be used again after the step. The price: an order that comes from the database has a state nobody knew when the code was written, so at that border you need a `match` anyway.
:::

::: trap A state for every combination
*Paid and late*, *paid and gift*, *cooking and late and gift*. If the names of your states contain "and", you have mixed two machines, and they multiply: 6 states for the order and 3 for the rider make 18 together. Keep two small machines side by side, 6 and 3, and let each have its own column.
:::

::: quiz Bhola picks "festival prices" in the settings, and the till uses them until he changes it back. State or strategy?
- [ ] State, because the behaviour of the till changes over time
- [x] Strategy, because somebody outside picks it and the rule knows no successor
- [ ] State, because there is one class for each kind of price
---
Both have the same class diagram. Ask who swaps. Here a person picks a rule from outside, and *festival* does not know what comes after it. In a state machine the swap is the result of an event, and the present state decides which one may follow.
:::
