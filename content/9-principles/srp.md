---
title: "Single responsibility: one class, one person who asks"
key: One reason
lead: A class should change for one reason only, and a reason is a person or a group who asks for changes. If two people share a class, a wish of the first can break the work of the second.
hook: "One slip, two readers. The cook crosses out the lassi, because nobody cooks it. The accountant needs the lassi, because somebody paid for it."
links: "coupling: two jobs in one class are coupling that no arrow shows; services: the same cut, made between teams and machines; layers: a cut between rules, screens and storage; smells: divergent change is the smell of a broken SRP; dry-kiss-yagni: when two equal pieces of code should stay two"
terms: "single responsibility principle (SRP) = a module should have one reason to change, that is one group of people whose wishes change it; actor = a person or group who asks for changes; cohesion = how much the parts of one module belong together"
docs: "The Single Responsibility Principle, Robert C. Martin, 2014 | https://blog.cleancoder.com/uncle-bob/2014/05/08/SingleReponsibilityPrinciple.html; Divergent Change, from Refactoring, 2nd edition | https://www.informit.com/articles/article.aspx?p=2952392&seqNum=7; Shotgun Surgery, from Refactoring, 2nd edition | https://www.informit.com/articles/article.aspx?p=2952392&seqNum=8"
---
```scene alt="In the lamp-lit kitchen, Bhola and an accountant pull at the two sides of one paper slip. A line on the slip is crossed out in red."
const g=room({lamp:240}); const b=bhola(92,g,{look:'r',mood:'angry',hr:[176,128],say:'No lassi here!'}); const a=person(388,g,{i:2,look:'l',mood:'shock',hl:[304,128],say:'I need the lassi!'}); paper(178,82,124,112,0); text(240,108,'SLIP 41',{size:16,b:1,c:'dark'}); text(240,134,'thali  180',{size:17,c:'dark'}); text(240,159,'lassi  60',{size:17,c:'dark'}); line(200,155,280,150,{c:'r',w:3}); line(194,172,286,172,{c:'soft',w:2});
```

::: why
Code does not change by itself. Somebody asks: the cook, the accountant, the person who runs the servers. Each of them knows only their own part, and none of them can know what else their wish will touch. If the answers for two people come out of the same lines, then a change made for one of them reaches the other, and nobody asked for it, so nobody looks. You cannot stop people from asking. You can make sure that each wish lands in a place that belongs to one of them.
:::

::: talk
bhola: My ticket should show only what I must cook.
juhi happy: One line. Done before the rice is.
gadbad grin: Such a small line. Who else is reading it?
:::

## One wish, two results | the accident | a change for the cook broke the invoice

`Slip` prints two papers from one order: a ticket for the cook and an invoice for the accountant. Both need "the lines of the order", so somebody wrote one helper for both. It looked tidy.

```py run as=slip hl="def _lines || return self.items"
from dataclasses import dataclass


@dataclass(frozen=True)
class Item:
    dish: str
    price: int
    cooked: bool = True


class Slip:
    def __init__(self, items: list[Item]) -> None:
        self.items = items

    def _lines(self) -> list[Item]:
        return self.items

    def kitchen_ticket(self) -> str:
        return "COOK  " + ", ".join(i.dish for i in self._lines())

    def invoice(self) -> str:
        total = sum(i.price for i in self._lines())
        return f"PAY   ₹{total}"


order = [Item("thali", 180), Item("lassi", 60, cooked=False)]
print(Slip(order).kitchen_ticket())
print(Slip(order).invoice())
```

::: predict The one-line change
Now the wish of the cook: drinks do not belong on the ticket. The change is made in the helper. What do the two papers say?
```py run wrong after=slip
class SlipAfter(Slip):
    def _lines(self) -> list[Item]:
        return [i for i in self.items if i.cooked]


print(SlipAfter(order).kitchen_ticket())
print(SlipAfter(order).invoice())
```
---
The ticket is right. The invoice is ₹60 too low, on every order with a drink. No test for the ticket can find this, and the person who loses the money was never asked.
:::

```strip alt="Three pictures. The cook asks for a ticket without drinks. Juhi changes a line in a shared helper. The accountant finds that money is missing."
cap: Monday. The cook has a small wish.
const g=room({y:200,lamp:0}); bhola(90,g,{look:'r',mood:'happy',say:'No drinks!'}); juhi(220,g,{look:'l',mood:'happy',pose:'think'});
---
cap: Tuesday. One line changes, in a helper that two people use.
const g=room({y:200,lamp:150}); box(80,112,140,46,'_lines()',{fill:'y',mono:1,size:17}); box(16,40,104,34,'ticket',{fill:'g'}); box(180,40,104,34,'invoice',{fill:'r'}); arrow([68,76],[112,110]); arrow([232,76],[188,110]); gadbad(258,g,{look:'l',mood:'grin'}); juhi(44,g,{k:.62,look:'r',pose:'point'});
---
cap: The end of the month. Somebody else pays.
const g=room({y:200,lamp:0}); person(100,g,{i:2,look:'r',mood:'shock',pose:'face',say:'Where is the\nlassi money?'}); paper(180,110,90,80,4,{rot:4}); cross(226,150,16);
```

## Ask who, not what | the actor | a reason to change is a person who asks

"A class should do one thing" is how most people remember the principle, and it does not help: every class does one thing, if you describe it widely enough. *It handles slips.* Robert C. Martin, who gave the principle its name, wrote in 2014 that it is about **people**: a reason to change is a person or a group with one business function. He also gives a second wording, which is the one to keep: put together what changes for the same reason, and separate what changes for different reasons.

So do not ask what the class does. Ask who can send you a wish for it. Such a person or group is called an **actor**.

```usecase alt="Three actors around one class. The cook asks for changes in the ticket, the accountant in the invoice, and the operations team in saving."
c: actor "Cook" @0,0
a: actor "Accountant" @0,1
o: actor "Operations" @0,2
t: case "kitchen_ticket()" @2,0
i: case "invoice()" @2,1
s: case "save()" @2,2
c -- t "what must I cook?"
a -- i "what was sold?"
o -- s "where is it kept?"
```

Three actors, one class: that class has three reasons to change. A second way to see it is to look back. Here are five changes, taken from an invented month at Dabba, and the methods each of them had to touch:

```cells alt="A table of five changes against three methods. The first and fourth touch only the ticket, the second and fifth only the invoice, the third only save."
 | ticket | invoice | save
no drinks | here {g} | _ | _
new tax rate | _ | here {y} | _
new database | _ | _ | here {o}
bigger letters | here {g} | _ | _
tax number | _ | here {y} | _
> no row has two marks: in this month, nothing in the class changed together with anything else
```

A class whose methods never change together has low **cohesion**: its parts only share a file. In the book *Refactoring* this smell is called *divergent change*.

## Cut along the people | the split | give each actor a class of their own

```class cap="Before: three people, one class." alt="Before: one class Slip with three methods for three people. All of them share one helper."
class Slip @0,0 {c=r}
- items: list
- _lines() -> list
+ kitchen_ticket() -> str
+ invoice() -> str
+ save(db) -> None
class Cook @-1.1,1
class Accountant @0,1
class Operations @1.1,1
Cook --> Slip "asks"
Accountant --> Slip
Operations --> Slip
```

```class cap="After: a class for each of them, and the facts in the middle." alt="After: the order holds the facts. KitchenTicket, Invoice and OrderStore each depend on the order and not on each other."
class Order @1,0
+ items: list
class KitchenTicket @0,1
+ text(order) -> str
class Invoice @1,1
+ text(order) -> str
class OrderStore @2,1
+ save(order) -> None
KitchenTicket ..> Order
Invoice ..> Order "reads"
OrderStore ..> Order
```

Look for the arrow that is **not** there: nothing leads from the ticket to the invoice. That is what you paid for.

```py run as=split after=slip hl="if i.cooked"
@dataclass(frozen=True)
class Order:
    items: tuple[Item, ...]


class KitchenTicket:
    def text(self, order: Order) -> str:
        cook = [i.dish for i in order.items if i.cooked]
        return "COOK  " + ", ".join(cook)


class Invoice:
    def text(self, order: Order) -> str:
        return f"PAY   ₹{sum(i.price for i in order.items)}"


today = Order(tuple(order))
print(KitchenTicket().text(today))
print(Invoice().text(today))
```

The rule about drinks now stands where the cook's wishes live. In Python these two could be functions in two modules, `kitchen.py` and `invoicing.py`. The principle speaks of **modules**, that is of any piece with a border. It never asked for more classes.

::: bhola A ticket in Marathi
"The new cook reads Marathi. And print the number of the order in huge letters." Which files do you open, and whom must you ask before the change goes out?
---
`KitchenTicket`, and the cook. The invoice cannot change, because no line of it was opened. That is the test of the split: one wish, one file, one person who can say *yes, this is right*.
:::

## Share facts, not answers | what stays shared | both may read the order, neither owns it

After such a cut people worry about repetition. Both classes walk over `order.items`. Is that bad?

No. What the two share is a **fact**: these dishes were ordered at these prices. The fact is the same for everybody, so it lives once, in `Order`. What they do not share is an **answer**: "which lines belong on my paper?" The two answers happened to be equal in the first week, and that was a coincidence. The helper `_lines()` turned a coincidence into a promise.

::: trap The helper that serves everybody
The dangerous place is seldom the big class. It is the small shared helper with a harmless name, `get_lines`, `format_name`, `working_days`. Before you change one, look at who calls it. Do the callers belong to different people? Then copy it, change the copy, and leave the other person's result alone. More on this in [DRY](@dry-kiss-yagni).
:::

## When one job becomes four files | the limit | what changes together stays together

The cut has a price: more files, more names, one more jump for the reader. Pay it when there are two actors, not when there are two methods. If you split `Invoice` into `InvoiceTotal`, `InvoiceTax`, `InvoiceLines` and `InvoicePrinter`, the next new tax rule touches all four. That is the opposite smell, *shotgun surgery*: one wish, many files.

::: trade How far do you cut?
- One class for everything | one file to read | a wish of one person can break another's result | a script, a first week, one single user
- One module for each actor | a wish lands in one place | more files, and facts must be shared on purpose | two or more people ask for changes
- One class for each step | tiny classes, tested alone | one wish touches many of them | a step has rules of its own that change alone
:::

::: note Let the history decide
You do not have to guess. Take the last twenty changes of a file and write next to each who wanted it. One name: leave the file alone, even if it is long. Three names: you know where to cut.
:::

::: draw The rider's day
A class `RiderDay` knows when a rider started, stopped and which orders were delivered. It has `pay()` for the accountant, `map()` that shows the riders' boss where the rider went, and `late_orders()` for the customer desk. Draw it after the cut. What stays in the middle?
---
```class alt="RiderDay keeps the facts. PayRule, RouteMap and LateReport read it, one for each actor."
class RiderDay @1,0
+ started: time
+ stopped: time
+ deliveries: list
class PayRule @0,1
+ pay(day) -> Money
class RouteMap @1,1
+ draw(day) -> Picture
class LateReport @2,1
+ orders(day) -> list
PayRule ..> RiderDay
RouteMap ..> RiderDay "reads"
LateReport ..> RiderDay
```
The facts stay in the middle: what happened that day. A fact has no actor who wants it different. If your three classes call each other, for example `PayRule` asking `LateReport` which orders were late, stop: now the customer desk can change somebody's pay by changing its report.
:::

::: quiz A class `Menu` has nine methods. All nine change only when the kitchen changes how menus work. What does SRP say?
- [ ] Nine methods are nine responsibilities, so split it
- [x] It has one reason to change, so it may stay whole
- [ ] Split it into reading and writing methods
---
SRP counts the people who ask, not the methods. Nine methods for one actor are one responsibility. The class may still be too long to read comfortably, but that is another question.
:::
