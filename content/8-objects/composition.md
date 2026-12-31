---
title: "Composition over inheritance"
key: Composition
lead: "There are two ways to give an object an ability: be born into the right family, or get a part that has it. Families are for ever and multiply fast. Parts can be counted, swapped and tested one by one."
hook: "On the shelf, one finished box for every combination, and the shelf is full. On the table, three tiers that fit in any order you like."
links: "relationships: what owning a part means; interfaces: the socket into which a part fits; decorator: parts wrapped around parts; strategy: one swappable part; template-method: inheritance used on purpose; lsp: the test for a true family"
terms: "inheritance = a class takes over the data, methods and promise of a parent class; composition over inheritance = build abilities from parts first, and extend a parent only for a good reason; override = write a method again in the child; fragile base class = a parent whose harmless change breaks its children; delegation = passing a call on to a part"
docs: "Design Principles from Design Patterns, an interview with Erich Gamma, 2005 | https://www.artima.com/articles/design-principles-from-design-patterns; java.util.Stack, Java 21 documentation | https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Stack.html; Go FAQ, why is there no type inheritance | https://go.dev/doc/faq"
---
```scene alt="On the left a wall shelf is crammed with eight boxes that carry codes for every combination. Bhola scratches his head below. On the right Juhi stacks three tiers labelled hot, fast and gift into one lunch box."
const g=room({lamp:330}); shelf(16,88,[['HFG','r'],['HF','r'],['HG','r'],['H','r']],{w:43,h:32,size:14}); shelf(16,136,[['CFG','r'],['CF','r'],['CG','r'],['C','r']],{w:43,h:32,size:14}); bhola(246,g,{look:'l',mood:'worried',pose:'think',k:.95}); const t=table(290,g,96,{h:34}); [['gift','y'],['fast','v'],['hot','o']].forEach(([w,c],i)=>box(304,t-28-i*28,68,27,w,{fill:c,size:15,r:5})); juhi(430,g,{look:'l',mood:'happy',pose:'give',hr:[376,112]});
```

::: why
A new class that extends an old one gets everything for free: that is the charm of **inheritance**. The price is hidden in two facts. A class can only stand at **one** place in its family tree, but things in the world differ in **several** ways at once. And a child sees its parent from the inside, so it depends on how the parent works and not only on what the parent promises. The first fact makes trees explode, the second makes them brittle.
:::

::: talk
bhola: Some boxes stay hot. Some stay cold. Two kinds of boxes!
juhi: Two classes. Fine.
bhola happy: And some are express. And some are gifts, with a ribbon!
gadbad laugh: HotExpressGiftBox. ColdExpressBox. ColdGiftBox. Please go on.
:::

## The exploding tree | the explosion | every new option doubles the number of classes

In Python a class names its parent in brackets, `class HotBox(Box)`, and takes over all its methods. In drawings this is a solid line with a hollow triangle, and it reads "is a kind of".

```tree alt="A family tree. Box has the children HotBox and ColdBox. Each has a normal and an express child, and each of those has a plain and a gift child, so there are eight at the bottom. The four gift classes are marked."
Box
  HotBox {o}
    HotNormal {o}
      HotNormal\nPlain
      HotNormal\nGift {y}
    HotExpress {o}
      HotExpress\nPlain
      HotExpress\nGift {y}
  ColdBox {b}
    ColdNormal {b}
      ColdNormal\nPlain
      ColdNormal\nGift {y}
    ColdExpress {b}
      ColdExpress\nPlain
      ColdExpress\nGift {y}
```

Three yes-or-no options, eight classes at the bottom. And where does the code for the ribbon live? In **four** of them, the yellow ones, because the gift branch grows under each other branch. Let the next option come, "with cutlery", and there are sixteen.

```chart x="number of yes-or-no options" y="classes to write" alt="With inheritance the number of classes doubles with each option: 2, 4, 8, 16, 32, 64. With parts it grows by one: 1, 2, 3, 4, 5, 6." h=260
line r: 1,2 2,4 3,8 4,16 5,32 6,64 "one class for each combination"
line g: 1,1 2,2 3,3 4,4 5,5 6,6 "one part for each option"
```

The tree multiplies, 2 × 2 × 2. Parts add up, 1 + 1 + 1. That is the first argument, and it is arithmetic, not taste.

## Give it parts | has a | the box does not become hot, it gets a warmer

Ask what the differences really are. Hot or cold is about **keeping the temperature**. Express is about **speed**. A ribbon is an **extra**. Three questions, three sockets.

```class alt="Box owns a Keeper for the temperature. Minutes and extras are plain values inside the box. Keeper is an interface with the implementations Warm and Cold." gy=76
class Box @1,0
+ keeper: Keeper
+ minutes: int
+ extras: tuple[str, ...]
+ price() -> int
+ label() -> str
interface Keeper @1,1
+ name() -> str
+ price() -> int
class Warm @0,1
+ name() -> str
+ price() -> int
class Cold @2,1
+ name() -> str
+ price() -> int
Box *-- Keeper {a=1 b=1}
Warm ..|> Keeper {from=r to=l}
Cold ..|> Keeper {from=l to=r}
```

```py run as=box hl="keeper: Keeper || self.keeper.price() || self.keeper.name()"
from dataclasses import dataclass
from typing import Protocol


class Keeper(Protocol):
    def name(self) -> str: ...
    def price(self) -> int: ...


class Warm:
    def name(self) -> str:
        return "hot"

    def price(self) -> int:
        return 8


class Cold:
    def name(self) -> str:
        return "cold"

    def price(self) -> int:
        return 12


@dataclass
class Box:
    keeper: Keeper
    minutes: int = 60
    extras: tuple[str, ...] = ()

    def price(self) -> int:
        hurry = 30 if self.minutes < 60 else 0
        return 100 + self.keeper.price() + hurry + 5 * len(self.extras)

    def label(self) -> str:
        words = [self.keeper.name(), f"{self.minutes} min", *self.extras]
        return ", ".join(words)


for box in [Box(Warm()), Box(Cold(), 30, ("ribbon", "cutlery"))]:
    print(f"₹{box.price()}  {box.label()}")
```

The box **delegates**: it does not know how warm things are kept, it passes the question on. And notice that not every option became a class. Speed is a number, a ribbon is a word. A part needs a class only if it has behaviour of its own.

## Why the tree is brittle | the inside | a child depends on how its parent works

Explosion is the visible problem. The second one hides until somebody tidies up.

::: predict How many dishes?
`Basket` works. `CountingBasket` extends it and counts everything that goes in. We add three dishes at once. What does it print?
```py plain
class CountingBasket(Basket):
    def add(self, dish):
        self.count += 1
        super().add(dish)

    def add_all(self, dishes):
        self.count += len(dishes)
        super().add_all(dishes)
```
---
```py run wrong hl="self.add(dish)"
class Basket:
    def __init__(self) -> None:
        self.dishes: list[str] = []

    def add(self, dish: str) -> None:
        self.dishes.append(dish)

    def add_all(self, dishes: list[str]) -> None:
        for dish in dishes:
            self.add(dish)


class CountingBasket(Basket):
    def __init__(self) -> None:
        super().__init__()
        self.count = 0

    def add(self, dish: str) -> None:
        self.count += 1
        super().add(dish)

    def add_all(self, dishes: list[str]) -> None:
        self.count += len(dishes)
        super().add_all(dishes)


basket = CountingBasket()
basket.add_all(["thali", "lassi", "roti"])
print(basket.count, "counted,", len(basket.dishes), "inside")
```
Six. The parent's `add_all` calls `self.add`, and `self` is a `CountingBasket`, so each dish is counted again. You could delete `add_all` in the child. Then it works until somebody writes the parent's `add_all` with `self.dishes.extend(dishes)`, which is faster and correct, and now the child counts zero.
:::

This is the **fragile base class**: a change that is right for the parent breaks a child nobody thought of. Erich Gamma, one of the authors of the book *Design Patterns*, gave this as the reason for its advice to favour composition: a subclass is tightly coupled to its base class, and may quietly assume things about when its methods get called.

With a part, you only see what is promised:

```py run hl="self._basket = || self._basket.add_all(dishes)"
class Basket:
    def __init__(self) -> None:
        self.dishes: list[str] = []

    def add_all(self, dishes: list[str]) -> None:
        self.dishes.extend(dishes)


class CountedBasket:
    def __init__(self, basket: Basket) -> None:
        self._basket = basket
        self.count = 0

    def add_all(self, dishes: list[str]) -> None:
        self.count += len(dishes)
        self._basket.add_all(dishes)


basket = CountedBasket(Basket())
basket.add_all(["thali", "lassi", "roti"])
print(basket.count, "counted")
```

::: note A family you cannot leave
Java's class `Stack` extends `Vector`, a list. So a stack, where only the top should be touched, also has `insertElementAt` and lets you push something into the middle. It has been public for so long that it cannot be repaired. The Java documentation now recommends `Deque` instead. A child inherits **every** public method of its parent, also the ones that make no sense.
:::

## When a family is right | is a, always | true for ever, whole promise, parent made for it

Inheritance is a good tool with a narrow use. Take it when you can say yes three times:

1. **Is it always a kind of the parent?** A box is hot today and cold tomorrow, so no. A `PaymentFailed` is an `Exception` for its whole life, so yes.
2. **Does every method of the parent make sense for the child?** If you want to forbid one, stop.
3. **Was the parent made to be extended?** It says which methods you may write again, and when it calls them. Test classes and web frameworks do this. A normal class does not.

::: trade How does an object get an ability?
- Extend a parent class | shortest code, everything comes along | one parent for ever, tied to its inside, all its methods | a true "is a", or a frame made for it
- Hold a part | any combination, swap at run time, test each part alone | more small classes, calls passed on by hand, somebody must put the parts together | things differ in more than one way
- A plain value (number, word, flag) | no class at all | behaviour cannot live there | the option only changes data
- Inherit only a promise ([interface](@interfaces)) | no code from above, so nothing to break | shared code must live in a part | several kinds, one caller
:::

Go went the whole way: it has no inheritance of types at all, only interfaces and parts placed inside other parts.

::: bhola In summer, switch
"At noon in May the hot boxes should turn into cold ones, on the way." With the tree, what would you have to do? What do you do with parts?
---
An object cannot change its class in any clean way. With the tree you would have to make a new `ColdBox`, copy everything over, and find everybody who holds the old one. With parts it is one line, and it is still the same box:

```py run after=box
box = Box(Warm(), 30, ("ribbon",))
print(box.label())
box.keeper = Cold()
print(box.label())
```
In real code, wrap it into a method such as `box.switch_to(Cold())`, so that the box can check whether this is allowed. An object that changes its behaviour with its situation has a pattern of its own: [State](@state).
:::

::: draw Characters in a game
Knights walk, dragons fly, ducks can walk, swim and fly. Some carry a sword, some breathe fire, most do nothing dangerous. A colleague begins with `class FlyingCharacter(Character)`. Stop them, and draw it with parts.
---
```class alt="Character has one or more Moves and at most one Attack. Walk, Fly and Swim implement Move. Sword and Fire implement Attack." gy=60 gx=30
class Character @2,0
- name
+ go_to(place)
+ fight(other)
interface Move @1,1
+ move(to)
interface Attack @3.5,1
+ hit(other)
class Walk @0,2
class Fly @1,2
class Swim @2,2
class Sword @3,2
class Fire @4,2
Character *-- Move {b=1..*}
Character *-- Attack {b=0..1}
Walk ..|> Move
Fly ..|> Move
Swim ..|> Move
Sword ..|> Attack
Fire ..|> Attack
```
Five small parts and one character class, and a duck is `Character("duck", [Walk(), Swim(), Fly()])`. Where would `FlyingCharacter` have put it, next to `SwimmingCharacter`?
:::

::: quiz You have 3 ways of packing, 4 speeds and 2 payment types, all freely combined. How many classes do you need for one class per combination, and how many for parts?
- [ ] 9 and 24
- [x] 24 and 9
- [ ] 12 and 6
---
Combinations multiply: 3 × 4 × 2 = 24. Parts add: 3 + 4 + 2 = 9, plus the one class that holds them. And often some of the nine are only a number or a word.
:::
