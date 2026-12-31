---
title: "Aggregates: draw the fence around a rule"
key: Aggregates
lead: "Some things must be right together, at every moment: the lines of an order and its limit. Put a fence around exactly those, with a single gate. Everything outside the fence may be a moment late, and that is what lets a system grow."
hook: "Whoever wants something from the boxes inside talks to the one at the gate, who knows the rule. Gadbad, as always, tries it over the fence."
links: "value-objects: the small, unchanging things that fill an aggregate; repository: loads and saves one whole aggregate, never a half; db-locks: one version number for each fence; outbox: how an event leaves the fence without being lost; services: where a context becomes a program of its own"
terms: "invariant = a rule that must be true at every moment, not only in the evening; aggregate = a group of objects that is changed, checked and saved as one; aggregate root = the one object of the group that others may talk to; bounded context = the part of a business in which each word has one meaning; domain event = something that has happened and that others may want to know, named in the past tense; eventual consistency = right after a while, and possibly wrong until then; context map = a drawing of the contexts and of who translates between them"
docs: "DDD Aggregate, Martin Fowler | https://martinfowler.com/bliki/DDD_Aggregate.html; Effective Aggregate Design, Vaughn Vernon, 2011 | https://www.dddcommunity.org/library/vernon_2011/; Bounded Context, Martin Fowler | https://martinfowler.com/bliki/BoundedContext.html"
---
```scene alt="A wooden fence around three lunch boxes in lamp light. At the only gate stands a guard with a sign: at most 20. Bhola asks at the gate. Gadbad tries to reach over the fence from the other side."
const g=room({lamp:250}); for(let x=150;x<=350;x+=22) box(x,g-58,13,58,'',{fill:'wood',r:2}); box(146,g-46,222,8,'',{fill:'wood',r:2}); dabba(205,g-62,{code:'1',n:2,k:.7}); dabba(255,g-62,{code:'2',n:2,k:.7}); dabba(305,g-62,{code:'3',n:2,k:.7}); person(130,g,{i:2,look:'l',mood:'calm',pose:'cross'}); text(136,g-138,'Order',{size:17,b:1}); bhola(44,g,{look:'r',mood:'happy',pose:'give',say:'2 more?'}); gadbad(408,g,{look:'l',mood:'grin',pose:'point'}); text(258,66,'at most 20 boxes',{size:16,b:1,c:'y'});
```

::: why
Every object in a program is connected to some other one: the order to its customer, the customer to all earlier orders, those to their kitchens. If you had to load and check everything that is connected, you would load the whole company to add a chai.

But rules do not reach that far. "At most 20 boxes" concerns the lines of **one** order and nobody else. So a rule tells you where to cut. What a rule needs must be read together, checked together and saved together. What no rule ties together must *not* be, because everything you hold together makes somebody wait.
:::

## A rule that nobody guards | invariant | true at every moment, not only in the evening

One order goes into one rider's bag, and the bag holds 20 boxes. The code below has the rule, in the right place, and still loses.

```py run wrong hl="order.lines[0].count = 40"
from dataclasses import dataclass, field


@dataclass
class Line:
    dish: str
    count: int


@dataclass
class Order:
    id: int
    lines: list[Line] = field(default_factory=list)

    def add(self, dish: str, count: int) -> None:
        if sum(line.count for line in self.lines) + count > 20:
            raise ValueError("the bag holds 20 boxes")
        self.lines.append(Line(dish, count))


order = Order(7)
order.add("thali", 18)
order.lines[0].count = 40  # another part of the program
print(sum(line.count for line in order.lines), "boxes in a bag for 20")
```

`add` is honest and useless, because there is a hole in the fence. A rule of this kind is an **invariant**: it must hold *before* and *after* every change. That works only if there is no way to change something without passing by the rule.

::: talk
juhi: Which of your rules may never be broken, not even for a second?
bhola: All of them!
juhi calm: More than 20 boxes in a bag?
bhola: Never. The bag bursts.
juhi: And the number of orders on the screen in your office?
bhola laugh: Oh, that one is always a little behind.
:::

Two kinds of rules, and the second answer is worth more than the first. "Never" costs a fence. "A little behind" costs nothing. Ask for every rule.

## One gate | aggregate root | outsiders talk to the root, and to nobody inside

```class alt="Inside the fence the Order is the root, with Lines and an Address. Customer and Kitchen stand outside and are known by their id only." gx=80
class Order @1,0
- id: OrderId
- version: int
- customer: CustomerId
- kitchen: KitchenId
+ set(dish, count)
+ pay()
class Line @2,0
- dish: DishId
- count: int
class Address @2,1
- street: str
class Customer @0,0
- id: CustomerId
class Kitchen @0,1
- id: KitchenId
Order *-- Line {b=0..*}
Order *-- Address {b=1}
Order ..> Customer "by id"
Order ..> Kitchen "by id" {hv from=b to=r}
group "the aggregate Order" {c=y} : Order Line Address
```

Eric Evans gave the group its name in his book *Domain-Driven Design* (2003): an **aggregate**. The one at the gate is the **root**. Three rules follow, and each has a reason:

1. **From outside, only the root is known.** Nobody keeps a line. A line that somebody keeps can be changed behind the rule's back.
2. **The group is loaded and saved as a whole.** A rule cannot check what was not loaded. So there is one [repository](@repository) for each root, and none for `Line`.
3. **Other aggregates are held by their id, not as objects.** Otherwise you could walk from the order into the customer and change something there, through no gate at all.

What lies inside is of two kinds you know. The root is an **entity**: order 7 stays order 7 while everything in it changes. `Address` is a [value](@value-objects): if it changes, you put a new one in its place. A line here is a value too. Nobody asks for "line 3 of order 7" by name.

```py run as=order hl="tuple[Line, ...] || def _check || self._check("
from dataclasses import dataclass


@dataclass(frozen=True)
class Line:
    dish: str
    count: int


@dataclass(frozen=True)
class OrderPaid:
    order: int
    boxes: int


class Order:
    LIMIT = 20

    def __init__(self, id: int, customer: int, kitchen: int) -> None:
        self.id, self.customer, self.kitchen = id, customer, kitchen
        self._lines: dict[str, int] = {}
        self._paid = False
        self.events: list[OrderPaid] = []

    @property
    def lines(self) -> tuple[Line, ...]:
        return tuple(Line(d, n) for d, n in self._lines.items())

    @property
    def boxes(self) -> int:
        return sum(self._lines.values())

    def set(self, dish: str, count: int) -> None:
        self._check(self._lines | {dish: count})
        self._lines[dish] = count

    def pay(self) -> None:
        if self._paid or not self._lines:
            raise ValueError("nothing to pay")
        self._paid = True
        self.events.append(OrderPaid(self.id, self.boxes))

    def _check(self, lines: dict[str, int]) -> None:
        if self._paid:
            raise ValueError("a paid order does not change")
        if min(lines.values()) < 1:
            raise ValueError("at least one box for each dish")
        if sum(lines.values()) > self.LIMIT:
            raise ValueError(f"the bag holds {self.LIMIT} boxes")


order = Order(7, customer=5, kitchen=3)
order.set("thali", 18)
for dish, count in (("thali", 40), ("chai", 3), ("chai", 2)):
    try:
        order.set(dish, count)
        print(f"{count} {dish}: fine, {order.boxes} boxes")
    except ValueError as reason:
        print(f"{count} {dish}: {reason}")
print(order.lines[0])
```

Look at how it checks: first it asks what the order *would* be, then it changes. There is no moment, not even inside the method, in which a wrong order exists. And `lines` hands out unchangeable copies, so the hole in the fence is closed.

## How large should it be? | small | only what one true rule ties together

The most natural mistake comes from everyday language. "A kitchen **has** orders." So the kitchen becomes the root, and all its orders lie inside. Count what that costs, with 40 orders a day and 300 working days:

- To add one chai, a year of 12,000 orders is loaded.
- All customers of the kitchen now change **the same aggregate**, with one [version number](@db-locks). At noon, two of them who have nothing to do with each other get in each other's way.

```arch gy=50 alt="First one large fence around the kitchen and orders 7, 8 and 9, with one version number for all. Then the kitchen and each order have a fence and a version number of their own, and the orders know the kitchen by its id."
step "One fence for all. Three customers change three orders, and all three want the same version number."
group "one aggregate, v1207" {c=r till=1} : k o7 o8 o9
k: box "Kitchen 3" "the root" @1,0 {till=1}
o7: box "Order 7" @0,1 {till=1}
o8: box "Order 8" @1,1 {till=1}
o9: box "Order 9" @2,1 {till=1}
k -- o7 {till=1}
k -- o8 {till=1}
k -- o9 {till=1}
step "Four fences. Each order has its own number and remembers only the id of its kitchen."
group "v2" {c=y} : k2
k2: box "Kitchen 3" "menu, hours" @1,0
group "v5" {c=y} : p7
p7: box "Order 7" "kitchen: 3" @0,1
group "v1" {c=y} : p8
p8: box "Order 8" "kitchen: 3" @1,1
group "v9" {c=y} : p9
p9: box "Order 9" "kitchen: 3" @2,1
p7 ~> k2 "id" {vh}
p8 ~> k2 "id"
p9 ~> k2 "id" {vh}
```

"Has" is not a rule. Ask instead: **is there an invariant that needs both?** If no rule speaks about the orders of a kitchen *together*, they do not belong in one fence. Vaughn Vernon, who wrote the best-known guide to this (2011), advises small aggregates: the root and as little more as the rule needs. He reports from one project, in finance, where about 70% of the aggregates were a root with nothing but values in it.

::: predict Too small is wrong as well
Somebody makes each line an aggregate of its own, "small is good". An order has 18 boxes. Two colleagues share it, and each adds 2 more, at the same moment. Each one's program counts first, then inserts. What is stored?
---
```sql file=lines.sql run
CREATE TABLE line (order_id int, dish text, count int);
INSERT INTO line VALUES (7, 'thali', 18);
```
```sql run sessions with=lines.sql
A> BEGIN;
B> BEGIN;
A> SELECT sum(count) FROM line WHERE order_id = 7;
B> SELECT sum(count) FROM line WHERE order_id = 7;
A> INSERT INTO line VALUES (7, 'chai', 2);
B> INSERT INTO line VALUES (7, 'lassi', 2);
A> COMMIT;
B> COMMIT;
A> SELECT sum(count) FROM line WHERE order_id = 7;
```
Twenty-two, although both have counted. They wrote *different* rows, so nothing clashed ([write skew](@transactions)). Of the isolation levels, only *serializable* would have stopped one of them. The cure is what makes a group into an aggregate: every change inside must also touch the **root**, for example with `UPDATE orders SET version = version + 1 WHERE id = 7 AND version = 4`. Then the second one finds no row, reads again, sees 20, and is refused. **The rule, the fence and the version number must have the same size.**
:::

## Between the fences | domain event | one fence in one transaction, the others hear of it

An order is paid. Now the kitchen's plan for the day must change, and the customer gets a point. Three aggregates. Do all three have to change in *one* transaction?

Usually not. Fowler and Vernon give the same rule of thumb: **one transaction changes one aggregate**. The others hear about it. The root writes down what has happened, in the past tense, as a **domain event**: `OrderPaid`. After the save, others react to it, each in a transaction of its own.

```py run after=order hl="order.events"
class KitchenPlan:
    """Another aggregate, changed in a transaction of its own."""

    def __init__(self) -> None:
        self.boxes, self._seen = 0, set[int]()

    def on_paid(self, event: OrderPaid) -> None:
        if event.order in self._seen:
            return  # the same news twice
        self._seen.add(event.order)
        self.boxes += event.boxes


plan = KitchenPlan()
order = Order(8, customer=5, kitchen=3)
order.set("dosa", 4)
order.pay()
print("before the news:", plan.boxes)
for event in order.events + order.events:  # delivered twice
    plan.on_paid(event)
print("after it:       ", plan.boxes)
```

```seq alt="Pay order 8: the order and its event are saved in one transaction and the customer gets an answer. A moment later the relay brings the event to the kitchen plan and to the points, each with its own transaction."
actors: u "Pay" app, d "Ledger" db, r "Relay" worker, k "Kitchen plan" app, p "Points" app
u -> d: order 8 is paid + event OrderPaid, one commit
u -> u: answer the customer
... a moment later
r -> d: any news?
d --> r: OrderPaid(8, 4 boxes)
r -> k: OrderPaid
k -> d: plan + 4, own commit
r -> p: OrderPaid
p -> d: point + 1, own commit
```

For a moment the plan is behind. This is **eventual consistency**, and it is a decision, not an accident. How do you decide? Vernon passes on a good question: **whose job is it?** If the person who presses the button is responsible for the result being right *now*, keep it in one fence. If somebody else or the system may put it right later, let an event carry it. How an event gets out without being lost is the subject of the [outbox](@outbox).

::: trade A rule needs two things. Where do they live?
- In one aggregate | the rule is never broken, one save | all changes stand in one line | it is a true "never", and few people change it at once
- In two, joined by an event | each is quick, they can live in different programs | a while in which it is not true yet, and work when it cannot be made true | "soon" is good enough, which is so more often than you think
- In two, in one transaction | no gap and no events | locks on both, and both must stay in one database for ever | a small program with one database, chosen knowingly
:::

::: bhola At most three open orders
"One customer may have at most three open orders. Somebody ordered eleven times for fun yesterday." The orders are separate aggregates. Who guards the new rule?
---
First ask how bad a *fourth* one would be. "Not at all, I want to stop eleven." Then count before you save, and accept that two clicks in the same moment may slip through. No new fence.

If it were a true "never", you would give the rule a home of its own, a small aggregate that knows only what the rule needs:

```py run
class OpenOrders:
    """One for each customer. Knows ids, not orders."""

    def __init__(self) -> None:
        self._ids: set[int] = set()

    def open(self, order: int) -> None:
        if len(self._ids) >= 3 and order not in self._ids:
            raise ValueError("three orders are open already")
        self._ids.add(order)

    def close(self, order: int) -> None:
        self._ids.discard(order)


asha = OpenOrders()
for order in (1, 2, 3):
    asha.open(order)
try:
    asha.open(4)
except ValueError as reason:
    print(reason)
asha.close(2)
asha.open(4)
print("open again")
```
Do **not** pull all orders into `Customer`. The rule needs three numbers, not three orders.
:::

## One word, several meanings | bounded context | inside the border, each word means one thing

```strip alt="Three panels. At the counter an order is a wish with a price. In the kitchen it is a list of things to cook. For the rider it is an address and a box."
cap: At the counter, an order is dishes and a price.
const g=room({y:200,lamp:0}); juhi(80,g,{look:'r',mood:'happy',say:'2 dosas,\n₹160'}); sign(232,g,'Counter',{h:92,fill:'y',size:16});
---
cap: In the kitchen, it is something to cook by 12:30.
const g=room({y:200,lamp:0}); bhola(80,g,{look:'r',mood:'happy',k:.88,say:'Batter,\nstove 2'}); sign(232,g,'Kitchen',{h:92,fill:'g',size:16});
---
cap: For the rider, it is a box and a door.
const g=night({y:200,moon:0}); person(80,g,{i:3,look:'r',mood:'happy',pose:'hold',dabba:'7',say:'Third floor,\nring twice'}); sign(232,g,'Street',{h:92,fill:'b',size:16});
```

Try to build one class `Order` that is right for all three. It gets 40 attributes, half of them empty at any time, and each change for the kitchen can break the bill. The mistake lies in the word: there are three things here with one name. Martin Fowler tells of an electricity company where *meter* meant three different things in different departments, and in conversation nobody noticed.

So draw a border around each area in which the words have **one** meaning: a **bounded context**. Inside there is one model, one team, one language. At the border you translate.

```arch alt="Three contexts, ordering, kitchen and delivery. Ordering sends OrderPaid to the kitchen, which makes a Ticket of it. The kitchen sends BoxReady to delivery, which makes a Trip of it. All three keep the same number, order 7." gx=90
group "Ordering" {c=y} : o
group "Kitchen" {c=g} : t
group "Delivery" {c=b} : d
o: pack "Order 7" "dishes, prices,\nvoucher" @0,0
t: pack "Ticket 7" "steps, stove,\nready by" @1,0 {c=g}
d: pack "Trip 7" "box, door,\nrider" @2,0 {c=b}
o ~> t "OrderPaid"
t ~> d "BoxReady"
```

Only the number is the same everywhere. This drawing is called a **context map**, and it is often the best first cut when a program is to become [several services](@services): a border between meanings is a good place for a border between machines. The reverse is a mistake: two services that share one meaning will have to change together for ever.

::: trap Rules in the service, data in the objects
A class `Order` with twenty getters and setters, and an `OrderService` with all the rules. The words are from this lesson, and the fence is missing: every other service can call `order.set_status("paid")`. Look for the test: *can I build a wrong order with the public methods?* If yes, the root is a table with a class around it. See [tell, don't ask](@tell-dont-ask).
:::

::: draw Fences in a cinema
A cinema has films, halls, shows (a film in a hall at a time), seats and bookings. The rules: *a seat is sold once for each show*, *a booking has 1 to 8 seats*, *a booking ends after 10 minutes without payment*. The board in the lobby shows how many seats are free. Draw the fences, the roots, and what crosses by id or by event.
---
```arch alt="A booking with its seat numbers and end time is one aggregate. Each seat of a show is an aggregate of its own, and so is the show. Film and hall are known by id. The free-seats board hears events." gx=70
group "Booking 31" {c=y} : b
group "Seat F7 of show 5" {c=y} : s
group "Show 5" {c=y} : h
b: box "Booking" "1 to 8 seat ids,\nends 19:40" @0,0
s: box "Seat" "held by: 31" @1,0
h: box "Show" "film id, hall id,\ntime" @2,0
m: ext "Board in the lobby" "27 free" @1,1
b ~> s "seat ids"
s ~> h "show id"
s ~> m "SeatHeld,\nSeatFreed"
```
The surprise is the **seat**. If the show held all its seats, the rule would be safe too, but 300 people would stand in line for one version number, in the first minute of a new film. No rule speaks about two seats at once, so each seat for each show has a fence of its own (in the database: one row, unique for show and seat). The price: a booking for four seats changes four seats and itself. In one database, do it in one transaction, knowingly, in a fixed order. The board may be late. [The whole design](@o-seats) follows.
:::

::: quiz In a chat program, a `Room` has members and messages. The only rule is: at most 100 members. What belongs in the aggregate `Room`?
- [ ] Members and messages, because a room has both
- [x] The members only
- [ ] Nothing, each member is an aggregate of its own
---
The rule counts the members, so they must be read and changed together. No rule needs the messages, and with them inside, every message would load the whole history and collide with every other one. If each member stood alone, two people could join as number 100.
:::
