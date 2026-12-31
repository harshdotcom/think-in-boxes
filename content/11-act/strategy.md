---
title: "Strategy: swap the rule, keep the machine"
key: Strategy
lead: When one step of a job can be done in several ways, put each way into its own object. The rest of the code then calls "the rule" and never asks which one it is.
hook: "Same till, different price card. Bhola changes the card, and nobody has to open the till."
links: "ocp: a new rule is a new class, not a change; state: looks the same in a drawing, but there the object changes the rule by itself; template-method: the same goal with inheritance; factory-method: who picks the rule"
terms: "strategy = an object or function that holds one way of doing a step; context = the object that uses a strategy and does not know which one"
docs: "Design Patterns: Elements of Reusable Object-Oriented Software, the publisher's page | https://www.informit.com/store/design-patterns-elements-of-reusable-object-oriented-9780201633610; typing.Protocol, Python documentation | https://docs.python.org/3/library/typing.html#typing.Protocol"
---
```scene alt="In the lamp-lit kitchen, Bhola pushes a new price card into a till. Juhi holds two other cards. The till has one slot for a card."
const g=room({lamp:250}); bhola(80,g,{look:'r',mood:'happy',pose:'give',say:'Rain today!'}); table(170,g,170,{h:46}); box(205,g-113,100,60,'TILL',{fill:'steel',size:17}); box(222,g-129,66,18,'',{fill:'dark',r:3}); box(136,g-96,64,26,'+ ₹20',{fill:'y'}); juhi(410,g,{look:'l',pose:'give',mood:'happy'}); box(330,g-80,56,24,'per km',{fill:'b',size:13.5}); box(330,g-108,56,24,'free',{fill:'g',size:13.5});
```

::: why
Every program is made of parts that change **at different speeds**. How an order becomes a bill has been the same for years. How delivery is priced changes with the weather, the festival and Bhola's mood. If both live in one function, each new idea about prices means opening code that already works, and every opening is a chance to break it. So cut along the line between slow and fast: keep the slow part whole, and give the fast part a socket.
:::

::: talk
bhola happy: Delivery is ₹40. Simple!
bhola: Oh, and per kilometre outside the centre.
bhola proud: And free on Fridays above ₹500. And when it rains...
juhi think: I am going to need a different drawing.
:::

## The if that keeps growing | the smell | one function, one more elif per idea

This is how it starts. It even works.

```py run wrong
def delivery_fee(kind: str, km: float, total: int) -> int:
    if kind == "flat":
        return 40
    elif kind == "per_km":
        return round(12 * km)
    elif kind == "friday" and total >= 500:
        return 0
    elif kind == "friday":
        return 40
    raise ValueError(f"unknown kind {kind}")


print(delivery_fee("per_km", 3.5, 220))
```

Three things are wrong with it, and none of them is speed. Every new rule changes this function. Every rule gets arguments that only another rule needs. And you cannot test Friday without carrying the rain along.

## One rule, one object | the socket | the context sees only the interface

```class alt="Checkout has a FeeRule. FeeRule is an interface with one method. Flat, PerKm and FreeAbove implement it."
class Checkout @0,0
- rule: FeeRule
+ bill(order) -> int
interface FeeRule @1,0
+ fee(order: Order) -> int
class Flat @0,1
- amount: int
class PerKm @1,1
- rate: int
class FreeAbove @2,1
- limit: int
- otherwise: FeeRule
Checkout --> FeeRule "asks"
Flat ..|> FeeRule
PerKm ..|> FeeRule
FreeAbove ..|> FeeRule
```

`Checkout` is called the **context**. It knows that there is a rule and what to ask it, and nothing else. Follow the arrows: they all point **to** the interface. No arrow leads from `Checkout` to `Flat`.

```py run type as=fees hl="class FeeRule || order: Order) -> int: ... || self.rule.fee"
from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True)
class Order:
    total: int
    km: float


class FeeRule(Protocol):
    def fee(self, order: Order) -> int: ...


@dataclass(frozen=True)
class Flat:
    amount: int

    def fee(self, order: Order) -> int:
        return self.amount


@dataclass(frozen=True)
class PerKm:
    rate: int

    def fee(self, order: Order) -> int:
        return round(self.rate * order.km)


@dataclass(frozen=True)
class FreeAbove:
    limit: int
    otherwise: FeeRule

    def fee(self, order: Order) -> int:
        return 0 if order.total >= self.limit else self.otherwise.fee(order)


class Checkout:
    def __init__(self, rule: FeeRule) -> None:
        self.rule = rule

    def bill(self, order: Order) -> int:
        return order.total + self.rule.fee(order)


small, large = Order(total=220, km=3.5), Order(total=640, km=3.5)
rules: list[FeeRule] = [Flat(40), PerKm(12), FreeAbove(500, PerKm(12))]
for rule in rules:
    till = Checkout(rule)
    print(f"{rule!s:52} {till.bill(small)}  {till.bill(large)}")
```

`FreeAbove` holds another rule inside it. That was not planned, it fell out of the design: because every rule has the same shape, rules can be put together like tiers.

## Bhola wants rain | the test | a new wish is a new class

::: bhola It rains
"When it rains, everything costs ₹20 more. Any rule. But only when it rains." Add this without touching a single line of the code above.
---
```py run after=fees
@dataclass(frozen=True)
class RainExtra:
    inner: FeeRule
    raining: bool

    def fee(self, order: Order) -> int:
        return self.inner.fee(order) + (20 if self.raining else 0)


till = Checkout(RainExtra(FreeAbove(500, Flat(40)), raining=True))
print(till.bill(small), till.bill(large))
```
One new class, and no line of the old code was opened, so what was tested stays as it was. (A rule that wraps another rule is also a [Decorator](@decorator). Patterns meet often.)
:::

## When a function is enough | lighter | one method and no data: pass a function

In Python, Go, JavaScript and many other languages a function is a value. A rule with one method and nothing to remember does not need a class.

```py run after=fees
from collections.abc import Callable

Rule = Callable[[Order], int]


def bill(order: Order, rule: Rule) -> int:
    return order.total + rule(order)


print(bill(small, lambda order: 40))
print(sorted(["idli", "dosa", "pav bhaji"], key=len))
```

You have used this pattern for a long time: `sorted(..., key=len)` is a strategy. The sorting is the machine, `key` is the socket.

::: trade How do you make a step swappable?
- if / elif | everything in one place, easy to read | each new way opens tested code | two ways, and you know there will never be a third
- A function | almost no code | no room for settings or a second method | one step, nothing to remember
- Strategy objects | settings, names in logs, tests for each one | more files and one more jump for the reader | the ways grow, or have data of their own
- [Template method](@template-method) | shared steps live in one parent | tied to one parent class for good | the ways differ in small pieces of a fixed recipe
:::

::: trap A strategy that asks who you are
If `Checkout` contains `if isinstance(rule, FreeAbove)`, the socket is broken: the context knows its rules again. The cure is to ask the rule for what you need, for example `rule.label()`, instead of looking at its type.
:::

::: draw Pay by card, UPI or cash
Draw the class diagram for paying at Dabba: `Payment` can be done by card, by UPI or in cash to the rider. Which box is the context, which one is the interface, and where do the arrows point?
---
```class alt="Bill points to the interface PayMethod. Card, Upi and Cash implement it."
class Bill @0,0
- method: PayMethod
+ settle() -> Receipt
interface PayMethod @1,0
+ pay(amount: Money) -> Receipt
class Card @0,1
- token: str
class Upi @1,1
- address: str
class Cash @2,1
- rider: RiderId
Bill --> PayMethod "asks"
Card ..|> PayMethod
Upi ..|> PayMethod
Cash ..|> PayMethod
```
If you drew an arrow from `Bill` to `Card`, take it out: that arrow is the `if` in disguise.
:::

::: quiz In the drawing of a strategy, which arrow must not exist?
- [ ] From the strategies to the interface
- [ ] From the context to the interface
- [x] From the context to one of the strategies
---
As soon as the context names a concrete strategy, adding a new one means opening the context again, and that is what the pattern was meant to prevent.
:::
