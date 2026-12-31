---
title: "Class diagrams, every mark"
key: Class diagram
lead: "One drawing that shows which classes there are, what they hold and who depends on whom. It takes ten minutes to learn completely, and then you can read the design of a program you have never seen."
hook: "One box, three shelves: the name on top, below it what the thing knows, and at the bottom what it can do."
links: "relationships: what the lines mean; interfaces: the dashed line with the triangle; behaviour-diagrams: what this drawing can never show; data-model: the drawing for tables, and how it differs; pattern-map: 23 of these drawings to recognise"
terms: "class diagram = a drawing of classes, their contents and their lasting connections; UML = Unified Modeling Language, the standard for these drawings; compartment = one of the three shelves of a class box; visibility = who may use an attribute or method; realization = the line that says a class keeps the promise of an interface; generalization = the line that says a class is a kind of another"
docs: "UML 2.5.1, the standard, Object Management Group, 2017 | https://www.omg.org/spec/UML/About-UML/; UML class diagrams, graphical notation reference | https://www.uml-diagrams.org/class-reference.html; UML as sketch, Martin Fowler, 2003 | https://martinfowler.com/bliki/UmlAsSketch.html"
---
```scene alt="A tall cupboard with three shelves in lamp light. The top shelf carries the name Order, the middle one says knows, the bottom one says can do. Juhi writes on it with her pencil."
const g=room({lamp:200}); box(110,54,180,42,'Order',{fill:'g',size:20,r:4}); box(110,96,180,58,'',{fill:'paper',r:2}); box(110,154,180,66,'',{fill:'paper',r:2}); text(122,121,'knows',{size:14,anchor:'start',b:1,c:'b'}); text(122,142,'lines, customer',{size:15,anchor:'start',c:'dark',quiet:1}); text(122,180,'can do',{size:14,anchor:'start',b:1,c:'o'}); text(122,202,'add, total, place',{size:15,anchor:'start',c:'dark',quiet:1}); juhi(360,g,{look:'l',mood:'happy',pose:'point'});
```

::: why
Code is a long line of text. You read it from top to bottom, one file at a time. But the thing it describes is not a line, it is a **net**: everything is connected to several other things. A net on paper can be seen at once. That is all a class diagram does, and it only works if both people read the marks in the same way. In UML, the shape of an arrow head changes what a drawing says as much as a "not" changes a sentence.
:::

::: talk
bhola: This arrow has a black diamond, this one a white triangle. Decoration?
juhi: The black one means: throw away the order, and its lines go too.
bhola shock: And the white one?
juhi: Is a promise. Take care which one you draw on my wall.
:::

## One box, three shelves | the box | name, what it knows, what it can do

```class alt="The class Order with private attributes id, lines and placed, and public methods add, total and place. Notes explain the minus and the plus sign."
class Order @1,0
- id: OrderId
- lines: list[Line]
- placed: bool = False
+ MAX_LINES: int = 20
+ add(dish: Dish, count: int)
+ total() -> Money
- check_open()
n1: note "attributes\nname: type = first value" @0,0 {dy=-24}
n2: note "methods\nname(arguments) -> result" @2,0 {dy=30}
n1 .. Order {straight}
n2 .. Order {straight}
```

The sign in front says who may use it, the **visibility**:

| Sign | Name | Who may use it | In Python |
| --- | --- | --- | --- |
| `+` | public | everybody | `total` |
| `-` | private | this class alone | `_lines`, by agreement |
| `#` | protected | this class and its children | `_customer`, by agreement |
| `~` | package | the same package or module | no sign for it |

The standard writes a result with a colon, `total(): Money`. In this course you see `-> Money`, because the code is Python. Four more marks:

- *Italics*, or the word `abstract`: an abstract class or method, no object can be made of it yet.
- <u>Underlined</u>: it belongs to the class and not to one object (static). `MAX_LINES` should be underlined. An **object** also has its name underlined.
- `«interface»`, `«enumeration»` (here short: `«enum»`) above the name: what kind of box this is.
- `{...}`: a rule in words, for example `{total is never negative}`.

## Six lines, six meanings | the lines | look at the head, then at the dashes

```class alt="Six pairs of boxes, one for each line. Inheritance has a solid line and a hollow triangle at the parent. Realization has a dashed line and a hollow triangle at the interface. Composition has a filled diamond at the owner. Aggregation has a hollow diamond at the whole. Association has a solid line with an open arrow. Dependency has a dashed line with an open arrow." gx=120 gy=24
class CardPayment @0,0
class Payment @1,0
class Sms @0,1
interface Channel @1,1
class Order @0,2
class Line @1,2
class Fleet @0,3
class Rider @1,3
class Trip @0,4
class Customer @1,4
class Report @0,5
class Printer @1,5
CardPayment --|> Payment "inheritance"
Sms ..|> Channel "realization"
Order *-- Line "composition"
Fleet o-- Rider "aggregation"
Trip --> Customer "association"
Report ..> Printer "dependency"
```

| Line | Say it aloud | In Python |
| --- | --- | --- |
| Solid, hollow triangle | is a kind of | `class CardPayment(Payment)` |
| Dashed, hollow triangle | keeps the promise of | has all methods of the `Protocol` |
| Solid, filled diamond | owns, and takes it along | `self._lines = []`, filled inside |
| Solid, hollow diamond | has, but does not own | an attribute, given from outside |
| Solid, open arrow | knows | an attribute |
| Dashed, open arrow | uses for a moment | a parameter, a call, an import |

Three rules help you never to mix them up. **Solid lines last**: they are attributes or family. **Dashed lines are light**: a promise or a passing use. **The arrow head stands at the one who is known**, and who usually does not know back. The triangle is the same: the child knows its parent, the parent does not know its children. Only the diamonds stand at the other end, at the whole.

::: note The exact words of the standard
In UML, a line without any arrow head does **not** say "both directions". It says that the direction was left open. A small cross at one end says "not reachable". Few people use the cross, so ask when it matters.
:::

## Numbers, names and roles | the ends | how many, and in what role

```class alt="A Cook has a line to itself, labelled learns from. An Order is cooked by no cook or one. An Order is linked to Address twice, once as deliver to and once as bill to. An enum Status lists New, Paid and Sent." gx=150
class Cook @0,0
- name
class Order @1,0
- status: Status
class Address @2,0
+ street
enum Status @1,1
NEW
PAID
SENT
Order --> Cook "cooked by" {a=0..* b=0..1}
Order --> Address "deliver to" {a=0..* b=1}
Order --> Address "bill to" {b=0..1}
Order ..> Status
Cook --> Cook "learns from"
```

- A **number** at an end counts the objects at that end: `1`, `0..1`, `1..*`, `*`, or any range such as `2..5`. No number means "not said", not "one".
- A **role** at an end becomes the name of the attribute: `deliver_to`, `bill_to`. Two lines between the same boxes are fine if each has its own role.
- A line may lead back to **its own class**: a cook learns from a cook.

::: predict Read it before you look at the code
A class `Trip` has: a line with a filled diamond at `Trip` to `Stop`, number `2..*`; an open arrow to `Rider`, `0..1`; a dashed line with a triangle to the interface `Priced`. Write the constructor of `Trip` in your head. What must it refuse?
---
```py run hl="if len(streets) < 2 || rider: Rider | None || def price"
from typing import Protocol


class Priced(Protocol):
    def price(self) -> int: ...


class Stop:
    def __init__(self, street: str) -> None:
        self.street = street


class Rider:
    pass


class Trip:
    def __init__(self, *streets: str) -> None:
        if len(streets) < 2:
            raise ValueError("a trip needs a start and an end")
        self._stops = [Stop(street) for street in streets]
        self.rider: Rider | None = None

    def price(self) -> int:
        return 20 * (len(self._stops) - 1)


def show(thing: Priced) -> None:
    print(f"₹{thing.price()}")


show(Trip("Fort", "Bandra", "Juhu"))
```
`2..*` becomes a check, `0..1` becomes `None`, the filled diamond becomes "made inside". The triangle left **no trace** in the class `Trip`: with a `Protocol`, only the method shows that the promise is kept.
:::

## Draw to be understood | selectivity | leave out what the reader can guess

Nobody forces you to fill all three shelves. Martin Fowler calls the useful way **UML as sketch**: the drawing shows the few classes that matter for one question, and is allowed to be incomplete. A drawing of all 200 classes, printed by a tool, answers no question at all.

::: trade How exact should the drawing be?
- Names and lines only | drawn in two minutes, everybody follows | no contents, so many questions stay open | the first ten minutes at the whiteboard
- Main attributes and methods | one can start to code from it | half an hour, and it gets old when the code changes | an interview, a design review
- Everything, made from the code | never wrong | nobody can read it | finding out what an old program looks like
:::

::: trap Five mistakes that everybody makes once
- **The arrow points the wrong way.** People draw parent to child, because the parent was there first. It must go from the child to the parent: whoever *knows* is at the tail.
- **Drawn twice.** `customer: Customer` on the shelf **and** a line to `Customer`. Take the line for your own classes, the shelf for plain values such as text, numbers and dates.
- **Verbs as classes.** A box `PayOrder` with one method is a function that got lost.
- **An id instead of a line.** `rider_id: int` hides the most important thing, that these two are connected. Even if the code keeps only an id, draw the line.
- **Everything has a diamond.** If you can't say what happens to the part when the whole goes, use the arrow.
:::

::: bhola A box may have two riders
"Big orders need two riders, one drives and one carries." Which marks change in a drawing where `Order --> Rider` has the number `0..1`? Draw the new version.
---
```class alt="Order has two lines to Rider, one with the role driver and one with the role helper, both 0..1." gx=130
class Order @0,0
+ assign(driver, helper)
class Rider @1,0
- name
Order --> Rider "driver" {b=0..1}
Order --> Rider "helper" {b=0..1}
```
You could write `0..2` at the end. Then the code gets a list, and nobody knows who drives. Two lines with roles say more: `order.driver` and `order.helper`. Choose the list when the two are **interchangeable**, and roles when they are not.
:::

::: draw From words to boxes
"A menu consists of sections, for example Drinks. Each section has at least one dish. Every dish has a price. Some dishes are combos, which are made of two or more other dishes and are cheaper than the sum. The kitchen prints the menu on any printer." Draw all of it. The combo is the interesting part.
---
```class alt="Menu owns Sections, Section has Dishes, Combo is a kind of Dish and refers to two or more Dishes. Menu depends on the interface Printer." gx=76 gy=66
class Menu @0,0
+ print_on(printer)
class Section @1,0
- title
class Dish @2,0
- name
- price: Money
+ cost() -> Money
interface Printer @0,1
+ line(text)
class Combo @2,1
- saving: Money
+ cost() -> Money
Menu *-- Section {a=1 b=1..*}
Section o-- Dish {b=1..*}
Menu ..> Printer "uses"
Combo --|> Dish
Combo --> Dish "made of 2..*" {from=l to=b fo=0 mid=-10}
```
A combo **is** a dish (it can stand in a section and has a cost) and **has** dishes. Two lines between the same two classes, with different meanings. If you found that by yourself, you have found the pattern [Composite](@composite). `Section` to `Dish` got a hollow diamond because the same lassi may stand in two sections. A plain arrow would be right, too.
:::

::: quiz You see a dashed line with a hollow triangle from `Tablet` to `Screen`. What does it say?
- [ ] A tablet owns a screen
- [x] A tablet can be used wherever a `Screen` is asked for
- [ ] A tablet uses a screen from time to time
---
Dashed with a triangle is realization: `Screen` is an interface, and `Tablet` keeps its promise. Owning would be a filled diamond at `Tablet`, using would be a dashed line with an open arrow.
:::
