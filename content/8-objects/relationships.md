---
title: "How objects hold on to each other"
key: Relationships
lead: "Objects work together, so they must know each other. For a moment, for longer, or for life: the kind of bond decides who may create the other one, who may throw it away, and what the code looks like."
hook: "Three tiers belong to this lunch box, and go where it goes. The rider holds it for an hour. The cook only looked at the label."
links: "objects: collaborators on a card become lines in a drawing; data-model: the same relations as tables and keys; class-diagrams: all the marks in one place; composition: building behaviour out of parts; aggregates: the bond for life, seen from the database"
terms: "association = one object keeps a reference to another; dependency = one object uses another for a moment; aggregation = a whole has parts that can live without it; composition = a whole owns its parts, and they end with it; multiplicity = how many objects may stand at one end of a relation; navigability = the direction in which one object can reach the other"
docs: "Aggregation And Composition, Martin Fowler | https://martinfowler.com/bliki/AggregationAndComposition.html; UML Association reference | https://www.uml-diagrams.org/association-reference.html; UML Composition | https://www.uml-diagrams.org/composition.html"
---
```scene alt="A big lunch box with three tiers stands in the middle. A rider holds its handle with one hand. Bhola stands apart and only points at the label."
const g=room({lamp:215}); const t=table(165,g,100,{h:30}); const d=dabba(215,t,{code:'B7',k:1.7}); person(335,g,{i:1,look:'l',mood:'happy',hl:[262,138],hr:[250,118],say:'Mine for\nan hour'}); bhola(70,g,{look:'r',pose:'point',mood:'happy',say:'B7? Good.'});
```

::: why
No object can do much alone. To ask another object for something, it needs a **reference**: a name tag that hangs on the other one. Every reference has a price. Whoever holds it can be hit by changes on the other side, and in languages such as Python and Java, as long as somebody holds it, the other object cannot go away. So the questions "who holds whom, how many, for how long, and who is responsible for the end?" are not decoration in a drawing. They become constructor arguments, lists, and rules for deleting.
:::

::: talk
bhola: An order has a customer, an order has dishes, an order has a printer.
juhi: Three times "has". If the order is thrown away, do we throw away the customer?
bhola shock: Asha? Never!
juhi happy: Then it is not the same "has".
:::

## Four bonds, from loose to tight | the ladder | uses, knows, has, owns

```class alt="Four pairs of classes. Order depends on Printer with a dashed arrow. Order is associated with Customer by a solid arrow. Kitchen has Riders with a hollow diamond. Order owns Lines with a filled diamond." gx=130 gy=22
class Order1 @0,0 "Order"
class Printer @1,0
class Order2 @0,1 "Order"
class Customer @1,1
class Kitchen @0,2
class Rider @1,2
class Order3 @0,3 "Order"
class Line @1,3
Order1 ..> Printer "uses"
Order2 --> Customer "knows"
Kitchen o-- Rider "has"
Order3 *-- Line "owns"
```

| Bond | In words | In code | When the left one goes |
| --- | --- | --- | --- |
| **Dependency** | uses it for one call | a parameter or a local variable | nothing to do |
| **Association** | knows it for longer | an attribute, given from outside | the other one stays |
| **Aggregation** | has it as a part, others may too | an attribute, given from outside | the part stays |
| **Composition** | owns it | an attribute, usually created inside | the part goes too |

Two more lines, for "is a kind of" and "keeps this promise", come in the [next lesson](@interfaces).

```py run as=order hl="for_whom: Customer || _Line(dish, count) || def print_on(self, printer"
from dataclasses import dataclass
from typing import TextIO
import sys


@dataclass
class Customer:
    name: str


@dataclass(frozen=True)
class _Line:
    dish: str
    count: int


class Order:
    def __init__(self, for_whom: Customer) -> None:
        self.customer = for_whom
        self._lines: list[_Line] = []

    def add(self, dish: str, count: int = 1) -> None:
        self._lines.append(_Line(dish, count))

    def print_on(self, printer: TextIO) -> None:
        for line in self._lines:
            print(f"{line.count} {line.dish}", file=printer)


asha = Customer("Asha")
order = Order(asha)
order.add("thali", 2)
order.print_on(sys.stdout)
```

Find the three bonds. The **customer** existed before the order, and is handed in and kept: association. A **line** is created inside, and nobody outside ever holds one: composition. The **printer** comes in for one call and is forgotten: dependency.

::: note The hollow diamond says little
What exactly aggregation means was never agreed on. Martin Fowler quotes James Rumbaugh, one of the authors of UML, who called it a *modelling placebo*: it feels like information, and it is not. In code it looks the same as an association. If in doubt, draw a plain arrow and write a verb on it. The filled diamond, on the other hand, makes two real promises: **a part has one owner at a time**, and **it normally goes when the owner goes**.
:::

## How many? | multiplicity | 1, 0..1, 1..* and *: each one is a different attribute

At both ends of a line you may write how many objects can stand there.

```class alt="A Customer has any number of Orders, an Order has exactly one Customer. An Order owns one or more Lines. An Order has no Rider or one." gx=110 gy=84
class Customer @0,0
class Order @1,0
class Line @2,0
class Rider @1,1
Order --> Customer "for" {a=0..* b=1}
Order *-- Line {a=1 b=1..*}
Order --> Rider "carried by" {a=0..* b=0..1}
```

Read a line like a sentence, and start it with "one": **one** customer places **any number of** orders, and **one** order belongs to **exactly one** customer. The number always stands at the end of the thing it counts. Each number becomes code:

| At the other end | Attribute | What the code must do |
| --- | --- | --- |
| `1` | `customer: Customer` | demand it in the constructor |
| `0..1` | `rider: Rider \| None` | handle "nobody yet" everywhere |
| `0..*` or `*` | `lines: list[Line]` | handle the empty list |
| `1..*` | `lines: list[Line]` | refuse the empty list |

The last one is a rule that a type cannot express. Somebody has to check it: an order without lines may exist while the customer is choosing, but `place()` must refuse it.

## Who can reach whom? | direction | an arrow means: I hold you, you do not know me

In the code above the order knows its customer. The customer does not know the orders. That is a decision. One direction is enough far more often than one thinks, and it is cheap: only one side has to be kept right.

::: gadbad Both sides hold the other
"Let the customer have a list of orders, too!" So `order.customer` and `customer.orders` both exist. Then somebody moves an order to another customer with `order.customer = ravi`. What does the program believe now?
---
```py run wrong
class Customer:
    def __init__(self, name: str) -> None:
        self.name = name
        self.orders: list[Order] = []


class Order:
    def __init__(self, customer: Customer) -> None:
        self.customer = customer
        customer.orders.append(self)


asha, ravi = Customer("Asha"), Customer("Ravi")
order = Order(asha)
order.customer = ravi
print("the order says:", order.customer.name)
print("Asha has", len(asha.orders), "order, Ravi has", len(ravi.orders))
```
One fact, "whose order is it?", is stored in two places, and the two disagree. If you really need both directions, make **one** method that changes both sides (`order.move_to(ravi)`) and let nobody touch the attributes. Often it is better to keep one direction and to *look up* the other: "all orders of Asha" is a question for the database.
:::

Look what happens when the same model goes into tables. The arrow turns around:

```er alt="Table customers with id and name. Table orders with id and customer_id. Table order_lines with order_id that points to orders."
table customers @0,0
id bigint PK
name text
table orders @1,0
id bigint PK
customer_id bigint FK
table order_lines @2,0
order_id bigint PK FK
dish text PK
count int
customers 1--0..* orders "places"
orders 1--1..* order_lines "owns"
```

In memory the order holds its lines. In a [table](@data-model) each line holds its order, because a column has room for one value and not for a list. The bond is the same, only the reference sits at the other end.

## Who ends it? | lifetime | the owner creates, the owner deletes

Draw the lives as bars, and the bonds become visible.

```time alt="Bars over the months. Asha lives from month 0 to 12. Her order lives from month 3 to 5, its lines exactly as long. The rider lives from month 1 to 9." unit=months max=12
"Customer Asha" 0..12 "stays" n
"Order 81" 3..5 "order" g
"its lines" 3..5 "same life" y
"Rider Ravi" 1..9 "was there before, stays after" b
```

The lines live **exactly** as long as their order: composition. The customer and the rider live on a different calendar: association. One question decides most cases: **if I delete the whole, should the part be deleted too?** Yes: filled diamond, usually created inside, and in SQL `on delete cascade`. No: arrow, given from outside, and the database should refuse to delete a customer who still has orders.

::: bhola Ravi works for two
"Ravi now also rides for my cousin's kitchen in the evening." So far, `Kitchen` created its riders itself and each rider had `self.kitchen`. Which marks in the drawing change, and what does that do to the code?
---
```class alt="Before: Kitchen owns Riders with a filled diamond, one to many. After: Kitchen and Rider with an open arrow, many to many." gx=130
class K1 @0,0 "Kitchen"
class R1 @1,0 "Rider"
class K2 @0,1 "Kitchen"
class R2 @1,1 "Rider"
K1 *-- R1 "before" {a=1 b=0..*}
K2 --> R2 "after" {a=1..* b=0..*}
```
The filled diamond has to go: a part has only one owner, and Ravi must not vanish when one kitchen closes. So riders are created **outside** and handed in with `kitchen.hire(ravi)`. The `1` on the left becomes `1..*`, so a single `rider.kitchen` cannot be right any more. In tables you now need a third one, `works_for(kitchen_id, rider_id)`, and it is the right home for "from when to when".
:::

::: draw The cinema
A cinema has several halls, a hall has seats. A customer makes a booking for a show, for one or more seats. Draw the classes, choose the right line for each pair, and write the numbers at both ends. Which parts disappear if a hall is torn down?
---
```class alt="Cinema owns Halls, Hall owns Seats. A Show takes place in one Hall. A Booking is for one Show, reserves one or more Seats and belongs to a Customer." gx=70 gy=76
class Cinema @0,0
class Hall @1,0
class Seat @2,0
class Customer @3,1
class Booking @2,1
class Show @1,1
Cinema *-- Hall {a=1 b=1..*}
Hall *-- Seat {a=1 b=1..*}
Show --> Hall {a=0..* b=1}
Booking --> Show {a=0..* b=1}
Booking --> Seat {a=0..* b=1..*}
Booking --> Customer {a=0..* b=1}
```
The seats go with the hall. Bookings do not: money was paid, so somebody has to give it back, and the model should make you think of it. Notice that a seat is not "taken". It is taken **for a show**, and that fact belongs to the booking.
:::

::: quiz A playlist holds songs. You delete the playlist. Which line did you draw between the two?
- [ ] A filled diamond, because the playlist consists of songs
- [x] An arrow, because the songs live on without it
- [ ] A dashed arrow, because it uses them
---
"Consists of" sounds like ownership, but the test is the end of life. The same song sits in many playlists, and a part with a filled diamond may have only one owner.
:::
