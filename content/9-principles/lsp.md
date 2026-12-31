---
title: "Substitution: keep the promise of the parent"
key: Substitution
lead: "If code works with a type, it must also work with every subtype, without knowing. That is about promises, not about methods: a class can have all the right methods and still break them."
hook: "Three boxes of the same shape, with the same lid and the same kind of label. The third one leaks. Nothing on the outside says so, and the one who trusted it finds out."
links: "interfaces: an interface is a list of promises, not only of names; composition: what to do when the promise does not fit; isp: smaller promises are easier to keep; error-design: exceptions are part of the promise; rest-api: a new version of an API must keep the old promises too"
terms: "Liskov substitution principle (LSP) = an object of a subtype can stand in for one of the parent type and nothing that was true becomes false; precondition = what must be true before a call; postcondition = what the method promises to be true after it; invariant = what is true about an object all the time; contract = all of these together"
docs: "A Behavioral Notion of Subtyping, Barbara Liskov and Jeannette Wing, 1994 | https://www.cs.columbia.edu/~wing/publications/LiskovWing94.pdf; java.sql.Timestamp, Java documentation | https://docs.oracle.com/en/java/javase/21/docs/api/java.sql/java/sql/Timestamp.html; Java Collections API Design FAQ | https://docs.oracle.com/javase/8/docs/technotes/guides/collections/designfaq.html"
---
```scene alt="Three lunch boxes stand on a table with the same label. The first two are fine. Under the third there is a red puddle. A rider looks at it in shock, Gadbad laughs."
const g=room({lamp:210}); const t=table(70,g,290,{h:58}); dabba(118,t,{code:'A'}); dabba(210,t,{code:'B'}); dabba(302,t,{code:'C'}); path(`M286 ${t} Q302 ${t+34} 294 ${t+44} Q312 ${t+40} 322 ${t}`,{fill:'r'}); path(`M262 ${g-1} Q298 ${g-12} 336 ${g-1} Z`,{fill:'r'}); tick(118,t-92,11); tick(210,t-92,11); cross(302,t-92,11); person(408,g,{i:1,look:'l',mood:'shock',pose:'face'}); gadbad(34,g,{look:'r',mood:'laugh',k:.9});
```

::: why
A caller cannot look inside the object it was given. It can only trust what the type says: *if you give me this, I will do that*. That trust is what makes one piece of code work with many types, also with types written years later by somebody else. If one of them quietly keeps a different promise, the caller has only two ways out: be wrong, or start asking *what are you really?* And with that question all the kinds are back in the caller, where the interface was meant to keep them out.
:::

::: talk
juhi happy: The new class has every method. The type checker is happy.
gadbad grin: The type checker reads names. I read promises.
:::

## The square that is not a rectangle | the classic | true in geometry, false when it can change

Every square is a rectangle, says geometry. So `class Square(Rectangle)` looks right. Dabba prints labels, and a label can be resized.

```py run as=rect
class Label:
    def __init__(self, width: int, height: int) -> None:
        self._w, self._h = width, height

    def set_width(self, width: int) -> None:
        self._w = width

    @property
    def size(self) -> tuple[int, int]:
        return self._w, self._h


class SquareLabel(Label):
    def __init__(self, side: int) -> None:
        super().__init__(side, side)

    def set_width(self, width: int) -> None:
        self._w = self._h = width
```

::: predict Fit two labels on a strip
The printer makes a label wider and knows that it is still 30 high, because `set_width` sets the width. What happens with a square?
```py run after=rect wrong
def widen(label: Label) -> int:
    """Set the width to 60. How much of 100 is left?"""
    _, height = label.size
    label.set_width(60)
    used = label.size[1]
    print("asked for height", height, "and got", used)
    return 100 - used


print(widen(Label(30, 30)), widen(SquareLabel(30)))
```
---
With the square the height grows too, and less paper is left than the caller has reason to believe. Every method exists, every type fits, mypy is silent. `SquareLabel` keeps its **own** rule, *all sides equal*, and to do that it breaks a promise of the parent: *setting the width changes only the width*.
:::

Which promise is that? It was never written down. It is what every reader understood, and what callers therefore use. That is the hard part of this principle.

If the labels could **not** change, there would be no problem at all. A square that never changes is a perfectly good rectangle. It is `set_width` that makes the difference.

## The contract, line by line | the contract | ask for no more, give no less, break no rule

Barbara Liskov and Jeannette Wing wrote down in 1994 what a subtype has to keep. In plain words, for a method that the child overrides:

| | The rule | The child must not | Memory aid |
| --- | --- | --- | --- |
| **Precondition**: what must be true before | may become weaker | ask for more | accept at least as much |
| **Postcondition**: what is true after | may become stronger | give less | promise at least as much |
| **Exceptions** | no new kinds | surprise the caller | fail in known ways only |
| **Invariant**: what is always true | must be kept | break it | the parent's rules still hold |
| **History**: what can never happen | must be kept | allow it | a fixed thing stays fixed |

The last row is the one people forget. A `FrozenMenu` promises that it never changes. A child with a method `add_dish()` keeps every single method correct and still breaks it.

```time unit=boxes max=40 cap="The caller was promised room for ten. A child may offer more, never less." alt="Three bars. Rider accepts up to 10 boxes, VanRider up to 40, BicycleRider only up to 4. A mark at 10 shows what the caller sends."
"Rider" 0..10 "10" g
"VanRider" 0..40 "accepts more: fine" g
"BicycleRider" 0..4 "4" r
at 10 "the caller sends 10"
```

`BicycleRider` demands more of its caller: *not more than four, please*. Code that was written for a `Rider` packs ten.

```py run as=riders hl="if len(boxes) > self.limit"
class Rider:
    limit = 10

    def carry(self, boxes: list[str]) -> str:
        if len(boxes) > self.limit:
            raise ValueError(f"my limit is {self.limit}")
        return f"{len(boxes)} boxes on the way"


class VanRider(Rider):
    limit = 40


def send(rider: Rider, boxes: list[str]) -> str:
    return rider.carry(boxes)


ten = [f"B{n}" for n in range(10)]
print(send(Rider(), ten))
print(send(VanRider(), ten))
```

```py error="ValueError" after=riders
class BicycleRider(Rider):
    limit = 4


print(send(BicycleRider(), ten))
```

The cure is to make the promise true for all: put `limit` into the contract. *Look at* `rider.limit` *and never give more.* Now four is as honest as forty, and the caller has to ask. It costs the caller something. That is the trade: a weaker promise fits more classes and helps each caller less.

## The signs in real code | the signs | isinstance, "not supported", empty methods

You will seldom see a square. You will see these three:

- A method that says **"not supported"**. In Java, `List.of(1, 2).add(3)` compiles and then throws an `UnsupportedOperationException`. The designers knew it. Their FAQ explains that separate interfaces for every combination would have grown to twenty or so, so they chose a few interfaces that may refuse at run time. It is a documented compromise, and callers pay for it.
- A caller that asks **`isinstance`** before it dares to call.
- A **comment** that warns you. The Java documentation of `java.sql.Timestamp`, a child of `java.util.Date`, says that the relation is inheritance of the *implementation* and not of the *type*. In other words: do not treat it as a `Date`.

::: trap "Is a" is the wrong question
*A square is a rectangle. A bicycle rider is a rider.* The sentence is true in English and says nothing about code. Ask instead: **does it behave like one, for everybody who uses one?** The users of the parent decide, not the dictionary.
:::

::: trade A class cannot keep the promise. What now?
- Weaken the promise of the parent | one type for all | every caller must ask first | the difference is a number, like `limit`
- Split the interface | the checker finds wrong uses | more types | some can do it and some cannot
- [Hold it instead of inheriting](@composition) | only the methods you choose | you write the calls through | you wanted the code of the parent, not its promise
- Throw "not supported" | few types, quick to write | errors at run time, in front of a customer | a library with very many combinations
:::

## Test the promise, not the class | the contract test | one test, run against every subtype

A promise that is only in people's heads will be broken. Write it down as a test that takes **any** object of the type, and run it on all of them.

```py run hl="def keeps_the_promise"
from collections.abc import Callable
from typing import Protocol


class Store(Protocol):
    def put(self, key: str, value: str) -> None: ...
    def get(self, key: str) -> str | None: ...


class InMemory:
    def __init__(self) -> None:
        self._kept: dict[str, str] = {}

    def put(self, key: str, value: str) -> None:
        self._kept[key] = value

    def get(self, key: str) -> str | None:
        return self._kept.get(key)


class Shouting(InMemory):
    def put(self, key: str, value: str) -> None:
        super().put(key, value.upper())


def keeps_the_promise(make: Callable[[], Store]) -> bool:
    store = make()
    store.put("B7", "no onions")
    unknown = store.get("B8") is None
    return unknown and store.get("B7") == "no onions"


for kind in (InMemory, Shouting):
    print(f"{kind.__name__:<10}", keeps_the_promise(kind))
```

`Shouting` has the right methods and the right types, and it changes what it was given to keep. This way of testing pays off whenever you have a real store and a fake one for [tests](@testable): if the fake does not keep the same promise, your tests prove nothing.

::: bhola Riders who do not deliver
"Old Ganpat only trains new riders now. Make him a `Rider` whose `carry()` does nothing, then he still gets his pay." What is wrong, and what do you build?
---
`send(ganpat, boxes)` comes back happily, and ten people get no lunch. An empty method breaks the promise as surely as an error, only more quietly. He shares with riders that he is **paid**, not that he carries. So make a small interface `Paid` for the payroll, and let `Rider` and `Trainer` both have it. A child that must switch off a method of its parent is no child.
```class alt="Paid is an interface with one method. Rider and Trainer both implement it. Only Rider can carry."
interface Paid @1,0
+ pay() -> Money
class Rider @0,1
+ pay() -> Money
+ carry(boxes) -> minutes
class Trainer @2,1
+ pay() -> Money
+ train(rider) -> None
Rider ..|> Paid
Trainer ..|> Paid
```
:::

::: draw Account and fixed deposit
A bank has `Account` with `balance()` and `withdraw(amount)`. A `FixedDeposit` pays more interest, and you may not withdraw before a date. A junior makes it a child of `Account`. Draw a better one. Which promise did you save?
---
```class alt="Account is an interface with balance. Withdrawable extends it with withdraw. Savings implements Withdrawable, FixedDeposit implements Account only."
interface Account @1,0
+ balance() -> Money
interface Withdrawable @0,1
+ withdraw(amount)
class FixedDeposit @2,1
+ ends_on: date
class Savings @0,2
Withdrawable --|> Account
FixedDeposit ..|> Account
Savings ..|> Withdrawable
```
The promise is *if there is enough money, withdraw works*. A fixed deposit cannot keep it, so it does not make it. The cash machine now asks for a `Withdrawable`, and handing it a fixed deposit is an error that the type checker finds.
:::

::: quiz A parent method accepts amounts from 1 to 1,000 and promises an answer within 5 seconds. Which child is a correct subtype?
- [ ] Accepts 1 to 500, answers within 1 second
- [x] Accepts 1 to 5,000, answers within 2 seconds
- [ ] Accepts 1 to 5,000, answers within 10 seconds
---
Ask for no more, give no less. The first child refuses 700, which the parent accepts. The third is slower than promised. The second accepts everything the parent accepts and keeps the five seconds.
:::
