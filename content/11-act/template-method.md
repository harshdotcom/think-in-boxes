---
title: "Template method: a recipe with one empty line"
key: Template method
lead: "When several jobs have the same steps in the same order, and only a few steps differ, write the recipe once in a parent class and leave gaps. Each child fills the gaps and leaves the order alone."
hook: "The form is printed: wash, spice, cook, close. One line is empty. Each cook writes something there, and nobody can skip the washing."
links: "composition: why a parent is a strong bond, and when it is worth it; strategy: the same goal with parts instead of a parent; lsp: a child must keep the promise of the recipe; factory-method: a gap that is filled with \"which object?\"; smells: two long methods that are almost equal"
terms: "template method = a method in a parent class that fixes the order of the steps and leaves some of them to the children; hook = a step with an empty or simple default that a child may fill; primitive operation = a step without a default, that a child must fill; Hollywood principle = do not call us, we call you: the framework calls your code"
docs: "Call Super, Martin Fowler, 2005 | https://martinfowler.com/bliki/CallSuper.html; unittest, setUp and tearDown, Python documentation | https://docs.python.org/3/library/unittest.html#unittest.TestCase.setUp; socketserver, Python documentation | https://docs.python.org/3/library/socketserver.html; collections.abc, abstract and mixin methods, Python documentation | https://docs.python.org/3/library/collections.abc.html"
---
```scene alt="On the wall hangs a printed form with four lines: 1 wash, 2 an empty yellow line, 3 cook, 4 close. Juhi and Bhola each hold a card, mint and chilli, that fits into the empty line."
const g=room({lamp:0}); box(165,28,150,170,'',{fill:'paper',r:5}); [['1  wash',0],['3  cook',2],['4  close',3]].forEach(([t,i])=>text(182,62+i*38,t,{size:18,b:1,c:'dark',anchor:'start'})); text(182,100,'2',{size:18,b:1,c:'dark',anchor:'start'}); box(204,82,96,26,'',{fill:'y',dash:1,c:'dark',r:4}); const j=juhi(80,g,{look:'r',mood:'happy',pose:'point'}); box(104,g-100,58,26,'mint',{fill:'g',size:15}); const b=bhola(405,g,{look:'l',mood:'proud',pose:'give'}); box(330,g-90,58,26,'chilli',{fill:'r',size:15});
```

::: why
A procedure has two kinds of knowledge in it: **the steps**, and **the order of the steps**. The order is often the more valuable part. *Check before you save. Close the file whatever happens. Log at the end.* Somebody learned it from an accident. If every variation of the job writes the whole procedure again, that order is copied each time, and one day a copy lacks a line. So keep the order in one place that nobody can edit from outside, and let the variations fill in only what is theirs.
:::

::: talk
bhola: Three suppliers send me price lists. Each one looks different.
juhi: But we do the same with all of them?
bhola: Read it, throw out nonsense, save it, tell me how many.
gadbad grin: In one of the three, "throw out nonsense" is missing. Guess which.
:::

## Two copies of one recipe | the pain | same order, copied, and one copy lost a line

```py run wrong
import csv
import json

prices: dict[str, int] = {}


def import_fresh(text: str) -> int:
    rows = [(name, int(p)) for name, p in csv.reader(text.splitlines())]
    rows = [(name, p) for name, p in rows if p > 0]
    prices.update(rows)
    return len(rows)


def import_dairy(text: str) -> int:
    rows = [(item["name"], item["price"]) for item in json.loads(text)]
    prices.update(rows)
    return len(rows)


print(import_fresh("onion,38\ntomato,0\n"))
print(import_dairy('[{"name": "paneer", "price": 0}]'))
print(prices)
```

Only the first line of each function is really different. The rest is one recipe, written twice, and in the second copy the check for nonsense is missing. Paneer now costs nothing. No test was red, because nobody writes a test for a line that is not there.

## The recipe in the parent | the pattern | the parent fixes the order, the child fills gaps

```flow alt="The recipe run has four steps: parse, throw out nonsense, save, report. Parse is a gap that each child must fill. Report is a gap with a default. The others are fixed."
a: start "run(text)" @0,0
b: io "parse" "gap: must be filled" @1,0 {c=y}
c: step "throw out\nnonsense" "fixed" @2,0
d: step "save" "fixed" @3,0
e: io "report" "gap: may be filled" @4,0 {c=y}
a -> b
b -> c
c -> d
d -> e
```

```py run as=recipe type hl="@final || self.parse(text) || self.report(good) || @abstractmethod"
from abc import ABC, abstractmethod
from typing import final

Row = tuple[str, int]


class PriceImport(ABC):
    def __init__(self, prices: dict[str, int]) -> None:
        self.prices = prices

    @final
    def run(self, text: str) -> int:
        rows = self.parse(text)
        good = [(name, price) for name, price in rows if price > 0]
        self.prices.update(good)
        self.report(good)
        return len(good)

    @abstractmethod
    def parse(self, text: str) -> list[Row]: ...

    def report(self, rows: list[Row]) -> None:
        pass
```

`run` is the **template method**. It is written once and marked `@final`, so the type checker complains if a child overrides it. (Python itself would let it pass.) `parse` is a **primitive operation**: no default, so a child without it cannot even be created. `report` is a **hook**: it does nothing, and a child may use it.

```py run after=recipe as=children
import csv
import json
from typing import override


class FreshImport(PriceImport):
    @override
    def parse(self, text: str) -> list[Row]:
        return [(name, int(p)) for name, p in csv.reader(text.splitlines())]


class DairyImport(PriceImport):
    @override
    def parse(self, text: str) -> list[Row]:
        return [(item["name"], item["price"]) for item in json.loads(text)]

    @override
    def report(self, rows: list[Row]) -> None:
        print("dairy:", ", ".join(name for name, _ in rows) or "nothing")


prices: dict[str, int] = {}
FreshImport(prices).run("onion,38\ntomato,0\n")
DairyImport(prices).run('[{"name": "paneer", "price": 0}]')
print(prices)
```

The missing check cannot be missing any more. There is one copy of it, and the children never see it.

```class alt="PriceImport is abstract with the final method run, the abstract method parse and the hook report. FreshImport and DairyImport inherit from it."
abstract PriceImport @0.5,0 "PriceImport (abstract class)"
+ prices: dict
+ run(text) -> int
+ parse(text) -> list
+ report(rows)
class FreshImport @0,1 "FreshImport (concrete class)"
+ parse(text) -> list
class DairyImport @1,1 "DairyImport (concrete class)"
+ parse(text) -> list
+ report(rows)
FreshImport --|> PriceImport
DairyImport --|> PriceImport
```

## Who calls whom? | upside down | the parent calls the child, never the other way

In ordinary code your code calls a library. Here it is turned around. You write `parse`, but you never call it. The recipe calls it when its moment comes. People call this the **Hollywood principle**: *do not call us, we call you*. It is also what separates a **framework** from a library.

```seq alt="The job calls run on a DairyImport. The parent's part of the object calls parse in the child, does its own checks and saves, then calls report in the child, and returns a number."
actors: j "Nightly job" cron, p "the parent's part" app, c "the child's part" app
j -> p: run(text)
p -> c: parse(text)
c --> p: rows
p -> p: throw out nonsense
p -> p: save
p -> c: report(good)
c --> p: nothing to say
p --> j: 0
note p,c: one object, two authors
```

You use it whenever you write a test. The recipe of a test is fixed in `unittest`: prepare, test, clean up. You fill three gaps.

::: predict The test fails in the middle
Which lines are printed, and in which order? And would "turn it off" also appear if `setUp` itself had failed?
```py run hl="self.fail"
import unittest


class Stove(unittest.TestCase):
    def setUp(self) -> None:
        print("light the stove")

    def test_rice(self) -> None:
        print("cook rice")
        self.fail("burnt")

    def tearDown(self) -> None:
        print("turn it off")


result = unittest.TestResult()
Stove("test_rice").run(result)
print(len(result.failures), "failure")
```
---
All three, in this order, although the test failed. You wrote no `try` and no `finally`: the recipe has them. If `setUp` fails, neither the test nor `tearDown` runs. The documentation says so: `tearDown` is only called if `setUp` succeeds. The stove was never lit, so nobody needs to turn it off. That is the kind of knowledge a good recipe carries for you.
:::

Python's `socketserver` is built in the same way. Its recipe for one request calls `verify_request`, whose default always says yes, then `process_request`, and in the handler `setup`, `handle` and `finish`, whose defaults do nothing. And `collections.abc` turns it into a gift: fill in the two gaps `__getitem__` and `__len__` of a `Sequence`, and you receive `in`, loops, `reversed`, `index` and `count`, which are written once in terms of your two.

## Few gaps, and never "call me first" | good gaps | small, named, and no duty to call super

::: trap "Remember to call super()"
Suppose the parent offers one method `save`, which children override, and the manual says: *always call `super().save()` first, or the check is skipped.* Sooner or later somebody forgets. Martin Fowler calls this the **Call Super** smell: whenever you have to remember to do something every time, the interface is bad. The cure is this pattern. The parent keeps the public `save` with everything that must happen, and calls an empty hook, `after_save`, for the extras. What must not be forgotten may not be left to memory.
:::

Three more habits keep the gaps honest. **Few gaps**: each one is a promise that the parent can never take back. **Names from the job**: `parse`, not `step2`. **A clear contract**: may `parse` return an empty list? May it raise? The recipe must say it, because the author of the child cannot see the loop around it.

::: bhola The fish market sends a text
"The fish market sends a message like `pomfret 420; prawns 610`. From tonight." And one week later: "Prices from the fish market are per *kilo*, all others per 100 grams. And Fresh wants its report by e-mail, Dairy by SMS." Which of these wishes does the design take well?
---
The first one is one new class with one method. Check, saving and counting come for free:

```py run after=children
class FishImport(PriceImport):
    @override
    def parse(self, text: str) -> list[Row]:
        words = [part.split() for part in text.split(";")]
        return [(name, int(price)) for name, price in words]


print(FishImport(prices).run("pomfret 420; prawns 610"), prices)
```

The second message shows the limit. Format, unit and way of reporting vary **independently**. With 3 formats, 2 units and 2 ways to report, children for all combinations would be 12 classes. One parent gives you one direction to vary. When a second one appears, turn the gaps into [parts](@composition).
:::

## Without a parent | lighter | pass the steps in as functions

A gap is a place for behaviour, and behaviour can be an argument. The recipe is then a function, and nobody inherits anything.

```py run as=light hl="parse: Callable || report: Callable"
from collections.abc import Callable

Row = tuple[str, int]


def silent(rows: list[Row]) -> None:
    pass


def run_import(
    text: str,
    prices: dict[str, int],
    parse: Callable[[str], list[Row]],
    report: Callable[[list[Row]], None] = silent,
) -> int:
    good = [(name, price) for name, price in parse(text) if price > 0]
    prices.update(good)
    report(good)
    return len(good)


def fish(text: str) -> list[Row]:
    words = [part.split() for part in text.split(";")]
    return [(name, int(price)) for name, price in words]


prices: dict[str, int] = {}
print(run_import("pomfret 420; prawns 610", prices, fish, report=print))
```

The order is as safe as before, and each step can be tested alone: `fish("pomfret 420")` needs no object around it. Any `parse` now goes with any `report`. In languages where functions are values, this is often the better form, and it is really [Strategy](@strategy) with two sockets. If only the *beginning and end* of the recipe are fixed (open and close, lock and unlock), a context manager with `with` is lighter still.

::: trade A fixed recipe with changing steps
- Template method | everything about one variant sits in one class, gaps may share data through `self` | one parent for life, one direction to vary, and you read up and down between two files | a framework that calls other people's code
- Strategy objects | steps combine freely and can change while running | more objects to join together | several steps vary independently
- Functions as arguments | shortest, and each step is tested alone | many arguments when there are many steps | one to three gaps without shared data
- Two separate functions | each can go its own way | the common order is copied | the likeness is an [accident](@dry-kiss-yagni)
:::

::: draw Tea and coffee
Boil water, brew, pour into a cup, add extras. Tea steeps in the pot and gets milk, coffee drips through a filter and gets sugar, and some guests want nothing extra. Draw the class diagram, and mark which step is fixed, which one is a primitive operation and which one is a hook.
---
```class alt="HotDrink has the final method make, the fixed steps boil and pour, the abstract step brew, and the hook extras. Tea and Coffee fill brew and extras."
abstract HotDrink @0.5,0
+ make()
- boil()
# brew()
- pour()
# extras()
class Tea @0,1
# brew()
# extras()
class Coffee @1,1
# brew()
# extras()
Tea --|> HotDrink
Coffee --|> HotDrink
```
`make` is the template method. `boil` and `pour` are fixed, and private, so that nobody is tempted to change them. `brew` is a primitive operation: there is no sensible default. `extras` is a hook, because *nothing* is a sensible default. Did you draw a class `BlackCoffee`? Then ask whether "no sugar" is a new kind of drink or only a setting.
:::

::: quiz In a template method, what can a child class **not** do?
- [ ] Add something at a hook
- [ ] Fill in a step that the parent has left open
- [x] Do the steps in another order
---
The order is what the parent protects. If a new variant needs another order, it does not belong to this recipe. Bending the parent with flags until it fits is the usual way in which such a class is ruined.
:::
