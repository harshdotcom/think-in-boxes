---
title: "Tell, don't ask: rules live with their data"
key: "Tell, don't ask"
lead: "Do not pull data out of an object, decide outside and push the result back. Tell the object what you want. It knows its own data, and its rule then stands in one place."
hook: "The dispatcher wants to know whether the scooter can make the trip, and reaches past the rider into the tank. The rider could have answered in one word."
links: "encapsulation: hidden fields are the first half, this is the second; coupling: every dot in a chain is one more thing you depend on; objects: an object is data with the work that belongs to it; db-locks: check and change from outside is also a race between two threads; layers: when plain data without behaviour is right"
terms: "tell, don't ask = give an object the task, not the questions; law of Demeter = a method talks only to its own object, its parts, its parameters and what it created; train wreck = a chain like a.b.c.d that walks through other people's objects; anemic model = objects that only hold data, while all rules live in services"
docs: "Law of Demeter, Northeastern University | https://www2.ccs.neu.edu/research/demeter/demeter-method/LawOfDemeter/LawOfDemeter.htm; Tell Don't Ask, Martin Fowler | https://martinfowler.com/bliki/TellDontAsk.html; Anemic Domain Model, Martin Fowler | https://www.martinfowler.com/bliki/AnemicDomainModel.html"
---
```scene alt="A dispatcher stretches a very long arm past a surprised rider and into the tank of a scooter. The rider says: you could ask me."
const g=room({lamp:366}); scooter(366,g,{look:'r',rider:false}); person(222,g,{i:1,look:'l',mood:'doubt',pose:'hips',say:'You could\nask me!'}); person(66,g,{i:0,look:'r',mood:'happy',hr:[346,g-32]}); text(66,g+22,'dispatcher',{size:14,c:'soft'}); text(222,g+22,'rider',{size:14,c:'soft'});
```

::: why
An object is a promise that certain data and certain rules stay together. If you take the data out and decide outside, the rule is now where you are, and not where the data is. The next one who needs the same decision writes it again. Then the data changes its form, and all these outside places are wrong, although nobody can say where they are. A decision that is made next to its data can be changed there, once.
:::

::: talk
bhola proud: Two hundred electric scooters! Clean and quiet.
juhi worried: Where in the code do we look into the tank?
gadbad love: Everywhere.
:::

## A chain of dots | the train wreck | every dot is one more thing you depend on

The dispatcher gives an order to a rider only if the petrol is enough. One litre lasts 40 km in this example.

```py run as=train wrong hl="rider.scooter.tank.litres"
from dataclasses import dataclass


@dataclass
class Tank:
    litres: float


@dataclass
class Scooter:
    tank: Tank


@dataclass
class Rider:
    name: str
    scooter: Scooter


def can_send(rider: Rider, km: float) -> bool:
    return rider.scooter.tank.litres * 40 > km


meena = Rider("Meena", Scooter(Tank(litres=0.5)))
print(can_send(meena, 12))
```

It is short and it works. Now count what `can_send` has to know: that a rider has a scooter, that a scooter has a tank, that a tank counts in litres, and that a litre is 40 km. Four facts about other people's insides, for one yes or no. Such a chain is called a **train wreck**, because it looks like wagons pushed together.

::: predict The first electric scooter
The new scooter has a battery and no tank. `can_send` stays as it is. What happens?
```py error="AttributeError" after=train
@dataclass
class ElectricScooter:
    charge: float


ravi = Rider("Ravi", ElectricScooter(charge=0.9))  # type: ignore
print(can_send(ravi, 12))
```
---
The dispatcher crashes, although nothing about dispatching has changed. And it is not alone. The map screen draws the same half litre, and the nightly report adds up tanks. Each of them walks the same chain, and each has the number 40 inside.
:::

## Talk to your neighbours | law of Demeter | yourself, your parts, your parameters, what you made

The rule against such chains is old: it was proposed in 1987 by Ian Holland at Northeastern University, in a project called Demeter. A method should send messages only to

- its own object,
- the objects that are direct parts of it,
- its parameters,
- objects it has created itself.

In short: **talk to your friends, not to strangers.** In `can_send` the rider is a friend, because it is a parameter. The scooter is a stranger, and the tank is a stranger's stranger. So ask the friend, and let the friend ask its own friends:

```seq alt="The dispatcher asks the rider: can you go 12 km? The rider asks the scooter how far it goes. The scooter looks at its own battery. The answers come back."
actors: d "can_send" app, r "Rider" app, s "Scooter" app
d -> r: can_go(12)?
r -> s: range_km()?
s -> s: looks at its own battery
s --> r: 72 km
r --> d: yes
```

```py run as=told hl="class Scooter(Protocol): || self.scooter.range_km() > km"
from dataclasses import dataclass
from typing import Protocol


class Scooter(Protocol):
    def range_km(self) -> float: ...


@dataclass
class Petrol:
    litres: float

    def range_km(self) -> float:
        return self.litres * 40


@dataclass
class Electric:
    charge: float

    def range_km(self) -> float:
        return self.charge * 80


@dataclass
class Rider:
    name: str
    scooter: Scooter

    def can_go(self, km: float) -> bool:
        return self.scooter.range_km() > km


for rider in (Rider("Meena", Petrol(0.5)), Rider("Ravi", Electric(0.9))):
    print(rider.name, rider.can_go(12), rider.can_go(50))
```

The number 40 stands next to the litres, the only place where it means something. The electric scooter is a new class, and dispatcher, map and report did not notice.

::: bhola Never with the last drop
"I want riders to keep 5 km in reserve, always." In how many places do you change that, before and after?
---
Before: in every place that walks into the tank, if you find them all. After: one line in `Rider.can_go`, `range_km() - 5 > km`. And notice how clear it is **where** it belongs. A reserve is a rule about riders, not about engines, so it goes into `Rider` and not into both scooters.
:::

## Give the task away | tell | check and change belong in one method

The chain was about *whom* you talk to. The second half is about *what* you say. Customers of Dabba have a wallet with money in it.

```py run wrong
class Wallet:
    def __init__(self, rupees: int) -> None:
        self.rupees = rupees


def pay_lunch(wallet: Wallet, price: int) -> None:
    if wallet.rupees >= price:
        wallet.rupees -= price


def pay_tip(wallet: Wallet, tip: int) -> None:
    wallet.rupees -= tip


asha = Wallet(200)
pay_lunch(asha, 180)
pay_tip(asha, 50)
print(asha.rupees)
```

The rule *a wallet never goes below zero* was written in one caller and forgotten in the other. The wallet could not defend itself, because nobody asked **it**. Tell it instead:

```py run type hl="def take || if amount > self._rupees:"
class Wallet:
    def __init__(self, rupees: int) -> None:
        self._rupees = rupees

    def take(self, amount: int) -> bool:
        if amount > self._rupees:
            return False
        self._rupees -= amount
        return True


asha = Wallet(200)
print("lunch", asha.take(180))
print("tip  ", asha.take(50))
```

Now there is no way to take money and forget the check. And when [two threads](@races) pay at the same moment, there is one method to protect with a lock, not every caller.

## Objects without work | anemic model | all data here, all rules there

If a whole program is written in the first style, you get classes that are only fields with getters, and beside them big *services* that know everything. Martin Fowler called it an **anemic domain model** in 2003: from far away it looks like objects, but the blood is missing.

```class cap="Before: three services, and each must know how a wallet works." alt="Wallet has only fields. LunchService, TipService and RefundService all read and write it."
class LunchService @0,0 {c=r}
class TipService @1,0 {c=r}
class RefundService @2,0 {c=r}
class Wallet @1,1
+ rupees: int
+ blocked: bool
LunchService ..> Wallet "get, set"
TipService ..> Wallet
RefundService ..> Wallet
```

```class cap="After: the rules moved to their data. What is left of the services only decides the order of the steps." alt="Wallet has private fields and the methods take, put back and block. Checkout uses it."
class Checkout @0,0
+ pay(order)
class Wallet @1,0
- rupees: int
- blocked: bool
+ take(amount) -> bool
+ put_back(amount)
+ block(reason)
Checkout --> Wallet "tells"
```

::: exercise Move the rule home
A parking service contains this line: `if spot.size >= car.size and spot.car is None: spot.car = car`. Three other places contain something similar. Write the class `Spot` so that the line becomes `spot.park(car)`.
---
```py run
from dataclasses import dataclass


@dataclass(frozen=True)
class Car:
    plate: str
    size: int


class Spot:
    def __init__(self, size: int) -> None:
        self._size = size
        self._car: Car | None = None

    def park(self, car: Car) -> bool:
        if self._car is not None or car.size > self._size:
            return False
        self._car = car
        return True


spot = Spot(size=2)
print(spot.park(Car("MH 01", 3)), spot.park(Car("MH 02", 2)))
print(spot.park(Car("MH 03", 1)))
```
The truth *free and large enough* now has one home. You will need it in [the parking design](@o-parking).
:::

## When asking is right | the limit | data that is only data may be read

This rule is easily overdone. Fowler writes that he does not use it himself as a rule, because he has seen people chase away every getter. Asking is right when

- the thing **is** only data: a JSON message, a row in a report, a point with x and y. It has no rule to protect.
- you want to **show** something. A wallet that draws itself on a phone, prints itself and writes itself into a table has [three reasons to change](@srp).
- the decision needs **two** objects as equals. *Which of these riders is nearest?* cannot be answered by any one rider.

And do not count dots. `" Asha ".strip().lower()` has two, and it talks to a string all the time: each call returns the same kind of thing. What counts is **how many different kinds of insides** you must know.

::: trade Where does the decision go?
- Into the object with the data | one place, the rule is protected | the class grows with each rule | the rule is about this data alone
- Into a service that asks | many objects can be compared | the rule can be repeated elsewhere | several objects have an equal part in it
- A chain through the parts | no new method | you depend on everybody's insides | plain data, such as a parsed file
- A method on each neighbour that only passes on | no chains at all | rows of methods without work | the chain is used in several places
:::

::: trap The clerk who only passes on
If `Rider` gets `tank_litres()`, `tank_size()` and `tank_colour()`, each of them one line that asks the scooter, the chain is gone and nothing is better: you still think in tanks. This is called a **middle man**. Do not translate the chain. Ask what the caller *wants to know in the end*, here `can_go(km)`.
:::

::: draw Who gets the free dessert?
`Checkout` contains: `if order.customer.membership.level == "gold" and order.customer.membership.until > today: order.items.append(dessert)`. Draw the classes with their methods, so that every class talks only to its neighbours.
---
```class alt="Checkout tells Order to add gifts for today. Order asks Customer whether it is gold. Customer asks its Membership whether it is valid."
class Checkout @0,0
class Order @1,0
+ add_gifts(today)
class Customer @1,1
+ is_gold(today) -> bool
class Membership @0,1
- level: str
- until: date
+ is_gold(today) -> bool
Checkout --> Order "tells"
Order --> Customer "asks"
Customer *-- Membership
```
`Membership` compares its own date. `Order` puts in its own dessert. `Checkout` no longer knows that levels exist. `Customer.is_gold` only passes the question on, and here that is worth it, because an order should not know how membership is kept.
:::

::: quiz Which of these is the clearest violation of the law of Demeter?
- [ ] `text.strip().lower().split(",")`
- [ ] `self.wallet.take(50)`
- [x] `order.rider.scooter.tank.litres`
---
The first stays with strings and a list, values that you may use freely. The second talks to a part of your own object. The third walks through three strangers, and a change in any of them reaches you.
:::
