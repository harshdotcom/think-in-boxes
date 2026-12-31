---
title: "Small interfaces: one face for each client"
key: Small interfaces
lead: Nobody should have to depend on methods they do not use. Give each client an interface with only what that client needs, even if one big class stands behind all of them.
hook: "The panel can do everything. The rider needs one button, and has to stand in front of all of them. One is called REFUND."
links: "srp: that one cuts the class, this one cuts what a client sees of it; lsp: a small promise is easier to keep; testable: a small interface needs only a small fake; auth: the smallest right that does the job, for people and services; rpc-graphql: a client that asks only for the fields it needs"
terms: "interface segregation principle (ISP) = clients should not be forced to depend on methods they do not use; fat interface = an interface whose methods serve different clients; role interface = a small interface named after what one client needs"
docs: "The Interface Segregation Principle, Robert C. Martin, 1996 | https://cs.utexas.edu/~downing/papers/ISP-1996.pdf; Go Code Review Comments, Interfaces | https://go.dev/wiki/CodeReviewComments; collections.abc, Python documentation | https://docs.python.org/3/library/collections.abc.html"
---
```scene alt="A rider stands puzzled before a large steel panel full of buttons, one of them red with the word refund. On the right another rider presses the only button on a small box."
const g=room({lamp:0}); box(100,52,140,118,'',{fill:'steel',r:8}); const C=['b','g','o','v','y','m']; for(let i=0;i<5;i++)for(let j=0;j<4;j++){ if(j===3) continue; circle(120+i*25,72+j*25,8,{fill:C[(i*3+j*2)%6]}); } box(154,136,76,24,'REFUND',{fill:'r',size:13.5}); person(48,g,{i:1,look:'r',mood:'dizzy',pose:'think'}); line(268,0,268,g,{c:'edge',w:5}); person(330,g,{i:0,look:'r',mood:'happy',hr:[392,128]}); box(388,96,76,62,'',{fill:'steel',r:8}); circle(410,128,14,{fill:'g'}); text(440,118,'my',{size:14,c:'dark',b:1}); text(440,135,'box',{size:14,c:'dark',b:1});
```

::: why
Every name you can see is a name you have to think about, and every method you **can** call is one that somebody one day **will** call. A dependency works in both directions: you break when the other side changes, and the other side can no longer change freely because of you. So what a client does not need is not free. It costs attention, it costs changes, and sometimes it is a right that the client should not have had.
:::

::: talk
bhola proud: One class, `Kitchen`. It can do everything!
juhi: And the rider's phone holds it?
bhola: Of course. For the pick-ups.
gadbad love: Then the rider's phone can also close the month.
:::

## One interface for everybody | the fat interface | methods for different clients under one name

Three programs talk to the kitchen: the rider's screen, the cook's screen and the accountant's monthly run.

```class cap="Before: three clients, one wide interface. Each uses one or two of its methods and depends on all six." alt="Three clients depend on one interface Kitchen with six methods."
interface Kitchen @1,0 {c=r}
+ next_pickup() -> str
+ picked_up(box)
+ to_cook() -> list
+ sold_out(dish)
+ takings() -> int
+ refund(order)
class RiderScreen @0,1
class CookScreen @1,1
class MonthEnd @2,1
RiderScreen ..> Kitchen "2 of 6"
CookScreen ..> Kitchen
MonthEnd ..> Kitchen
```

Such an interface is called **fat**. Not because six is a large number. It is fat because its methods fall into groups, and each group is there for somebody else.

## A new method for one, work for all | the ripple | one client's wish reaches everyone who shares the interface

The rider's screen has a test. It cannot use the real kitchen, so it brings a stand-in. The stand-in has to fill the whole interface, here shortened to three methods:

```py run as=fat
from abc import ABC, abstractmethod


class Kitchen(ABC):
    @abstractmethod
    def next_pickup(self) -> str: ...
    @abstractmethod
    def to_cook(self) -> list[str]: ...
    @abstractmethod
    def takings(self) -> int: ...


class RiderScreen:
    def __init__(self, kitchen: Kitchen) -> None:
        self.kitchen = kitchen

    def show(self) -> str:
        return f"Fetch {self.kitchen.next_pickup()}"


class FakeKitchen(Kitchen):
    def next_pickup(self) -> str:
        return "B7"

    def to_cook(self) -> list[str]:
        raise NotImplementedError

    def takings(self) -> int:
        raise NotImplementedError


print(RiderScreen(FakeKitchen()).show())
```

Two of the three methods in the stand-in are noise. That is ugly, but it is not yet the pain. The pain comes with the next wish of the accountant:

::: predict One more line for the accountant
The accountant needs `close_month()`. Juhi adds it to the interface and to the real kitchen. What happens to the test of the **rider's** screen, which nobody touched? (`SameFakeAsBefore` is the old stand-in, checked against the new interface.)
```py error="TypeError" after=fat
class WiderKitchen(Kitchen):
    @abstractmethod
    def close_month(self) -> int: ...


class SameFakeAsBefore(FakeKitchen, WiderKitchen):
    pass


print(RiderScreen(SameFakeAsBefore()).show())
```
---
It fails, although nothing about riders has changed. With five implementations of the interface, five files are opened for one wish that concerns none of them. Robert C. Martin described this force in 1996: a client pushes on its interface, and the interface passes the push on to all the others.
:::

## Cut by client | role interface | each client writes down what it needs, no more

Turn it around. Do not ask *what can the kitchen do?* Ask each client *what do you need?* The answer is a **role interface**, and it belongs to the client.

```class cap="After: the arrows of the clients end at three different boxes. One class still stands behind them." alt="RiderScreen depends on PickUps, CookScreen on CookList, MonthEnd on Books. The class CityKitchen implements all three."
class RiderScreen @0,0
class CookScreen @1,0
class MonthEnd @2,0
interface PickUps @0,1
+ next_pickup() -> str
+ picked_up(box)
interface CookList @1,1
+ to_cook() -> list
+ sold_out(dish)
interface Books @2,1
+ takings() -> int
+ refund(order)
class CityKitchen @1,2
- orders: list
RiderScreen ..> PickUps
CookScreen ..> CookList
MonthEnd ..> Books
CityKitchen ..|> PickUps
CityKitchen ..|> CookList
CityKitchen ..|> Books
```

```py run type as=slim hl="class PickUps || def next_pickup(self) -> str: ... || pickups: PickUps"
from typing import Protocol


class PickUps(Protocol):
    def next_pickup(self) -> str: ...


class Books(Protocol):
    def takings(self) -> int: ...


class RiderScreen:
    def __init__(self, pickups: PickUps) -> None:
        self.pickups = pickups

    def show(self) -> str:
        return f"Fetch {self.pickups.next_pickup()}"


class OnePickup:
    def next_pickup(self) -> str:
        return "B7"


print(RiderScreen(OnePickup()).show())
```

`Protocol` helps here: `OnePickup` never says that it implements `PickUps`. It has the method, so it fits. The Go project gives the same advice in its review rules: an interface belongs in the package that **uses** it, not in the one that implements it, and it is written when there is a use and not before.

```chart y="methods to write" cap="What a stand-in for the test of the rider's screen must fill, with all six methods." alt="Bars: the stand-in for the rider's test needs six methods with the fat interface and two with the role interface."
bar "fat Kitchen" 6 r "6"
bar "PickUps" 2 g "2"
```

## One object, many faces | the class stays | cut the interface first, the class only if it must be

Look again at the drawing. `CityKitchen` was **not** cut. Only what others see of it was. This is the difference to [single responsibility](@srp): SRP looks at a class from the side of those who change it, ISP from the side of those who use it. Sometimes both ask for the same cut, and often only one does.

And the red button is gone. The rider's screen holds a `PickUps`, so a call to `refund` in it does not pass the type check. (At run time the object behind it still has the method. Against a programmer who makes a mistake this helps. Against an attacker you need [real permissions](@auth).)

::: bhola A screen for the guard
"The guard at the gate must see which rider is expected next. Not the box, not the money. By Friday." What do you add, and which old files do you open?
---
A new role, `ExpectedRiders`, with one method `next_rider()`. A new `GuardScreen` that knows only this. And one new method in `CityKitchen`. No old interface is opened, so no old client and no old stand-in can break. Do not put `next_rider()` into `PickUps`, however well it seems to fit: then the guard gets the boxes too, and the rider's screen gets a method it never calls.
:::

## Small, but whole | the limit | what is always used together stays together

If small is good, is one method for each interface best? Look at how Python's own library does it.

```tree alt="Python's collection interfaces as a tree. Collection stands at the top and joins size, loop and membership. Sequence adds access by position. MutableSequence adds changes."
Collection | size, loop, in
  Sequence | + by position {g}
    MutableSequence | + change, insert, delete {y}
  Set | + is a part of {g}
```

`Sized`, `Iterable` and `Container` have **one** method each (`len`, a loop, `in`), and `Collection` joins the three for those who need all. A function that only loops asks for `Iterable`, and it accepts a list, a file or a generator. A function that writes asks for `MutableSequence`. Small pieces, and also names for the common combinations.

The limit is reached when a client **always** needs two methods together. A lock with `Lockable` and `Unlockable` in two interfaces is nonsense: whoever locks must unlock. Then the cut goes through the middle of a promise, and nobody can write down the whole promise in one place any more.

::: trade How wide should an interface be?
- One wide interface | one name to learn | a wish of one client reaches all, and stand-ins are long | one client, or a published API with a stable set of calls
- One for each client | changes stay where they belong | more names, and two may look alike | several clients with different needs
- One for each method | fits everywhere, short to fake | signatures get long, the meaning of the whole is lost | general pieces of a library
- A plain function | no interface at all | room for one thing only | the client needs one answer, such as `next_pickup`
:::

::: trap Cutting by nouns instead of clients
`OrderReader`, `OrderWriter`, `OrderDeleter` for each table, before anyone has asked: this looks like ISP and is only more files. If every client then takes all three, nothing was won. No client, no cut.
:::

::: draw The printer in the office
A `Machine` has `print`, `scan`, `fax` and `staple`. The invoice job only prints. The archive only scans. A cheap new printer can only print, and its class throws "not supported" three times. Draw the interfaces after the cut. Which **two** principles were broken?
---
```class alt="InvoiceJob depends on Printer, Archive on Scanner. OfficeMachine implements both. CheapPrinter implements only Printer."
class InvoiceJob @0,0
class Archive @2,0
interface Printer @0,1
+ print(pages)
interface Scanner @2,1
+ scan() -> pages
class CheapPrinter @0,2
class OfficeMachine @2,2
InvoiceJob ..> Printer
Archive ..> Scanner
CheapPrinter ..|> Printer
OfficeMachine ..|> Printer
OfficeMachine ..|> Scanner
```
The clients depended on methods they did not use, which is ISP. And the cheap printer broke the promise of its type, which is [LSP](@lsp). They often come together: a fat interface makes promises that some class cannot keep. Fax and staple get no interface, because no client asked for one.
:::

::: quiz A class has 20 methods. One client uses all 20 of them. Which principle is clearly broken?
- [ ] ISP, because 20 methods are too many for one interface
- [x] None is clearly broken, from these facts alone
- [ ] ISP, until every method has an interface of its own
---
ISP is about methods a client does **not** use, and here there are none. The class may still have several reasons to change, but for that you must know who asks for the changes.
:::
