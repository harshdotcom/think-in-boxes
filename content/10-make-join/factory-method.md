---
title: "Factory method: let somebody else say the class"
key: Factory method
lead: "A piece of code runs a whole job, and in the middle of it a new object has to be made. Leave that one step open, as a method, and each child class or each caller decides what comes into the world."
hook: "Roll, press, bake: the line is always the same. Only the stamp in the press decides what comes out."
links: "template-method: the same trick for any step, this lesson is the case where the step makes an object; abstract-factory: a whole set of objects instead of one; ocp: the one place that may know all the names; dip: why the job must not import the class; o-chess: a board that makes its own pieces"
terms: "factory method = a method whose job is to make an object, so that a subclass can make another kind; creator = the class that needs the object and declares the factory method; product = the interface of what is made; simple factory = one function that picks a class, usually from a table; named constructor = a class method with a speaking name that makes an object of its own class"
docs: "logging, Python documentation, see Logger.makeRecord and setLogRecordFactory | https://docs.python.org/3/library/logging.html; Form handling mixins, Django documentation, see get_form_class | https://docs.djangoproject.com/en/5.2/ref/class-based-views/mixins-editing/; Design Patterns 15 Years Later, an interview with Gamma, Helm and Johnson, 2009 | https://www.informit.com/articles/article.aspx?p=1404056"
---
```scene alt="A baking line. Bhola pushes plain dough in on the left. A press with a star-shaped stamp stands over the belt, and star biscuits leave on the right. Juhi holds a round stamp and a heart is on the wall."
const g=room({lamp:0}); const star=(x,y,r,f)=>{let d='';for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,q=i%2?r*.45:r;d+=(i?'L':'M')+(x+Math.cos(a)*q).toFixed(1)+' '+(y+Math.sin(a)*q).toFixed(1);}path(d+'Z',{fill:f});}; bhola(52,g,{look:'r',mood:'happy',pose:'push'}); box(96,178,280,14,'',{fill:'steel',r:7}); for(const x of [118,170,222,274,326,356]) circle(x,203,8,{fill:'dark'}); circle(120,169,9,{fill:'paper'}); circle(148,169,9,{fill:'paper'}); box(180,44,64,54,'PRESS',{fill:'steel',size:14}); box(200,98,24,22,'',{fill:'dark',r:2}); star(212,136,20,'y'); star(282,164,14,'o'); star(320,164,14,'o'); star(356,164,14,'o'); juhi(432,g,{look:'l',mood:'happy',pose:'up'}); circle(412,92,17,{fill:'b'}); circle(412,92,7,{fill:'dark'}); text(330,60,'other stamps',{size:14,c:'soft'}); arrow([352,68],[390,84],{c:'soft'});
```

::: why
You can call a method without knowing the class of the object, because the object is there and answers for itself. You cannot do that when the object does **not exist yet**. There is nobody to ask. So somewhere in the text of your program a class must be called by its name, `Cow(...)`, and that name is an import, a tie, a decision made for ever. Every interface you have built with so much care ends at the line where the object is made. The question is therefore not *how do I avoid naming it* but *who should be the one who names it?*
:::

## The line that spoils it | the pain | a call can go to any class, making an object names one

Dabba has a small game in its app while you wait: ride the scooter through the city. A level is a job with fixed steps. Put something on the road, again and again, each time a little closer to the one before.

```py run wrong as=before hl="Cow(place)"
class Cow:
    def __init__(self, at: int) -> None:
        self.at = at

    def points(self) -> int:
        return 10


class Level:
    def play(self, length: int) -> int:
        place, gap, score = 0, 40, 0
        while place + gap < length:
            place += gap
            gap = max(15, gap - 5)
            obstacle = Cow(place)
            score += obstacle.points()
        return score


print(Level().play(200))
```

::: talk
bhola happy: In the monsoon I want puddles. And at Diwali, crackers!
juhi: The steps stay the same?
bhola: Exactly the same. Only not cows.
gadbad grin: Copy the class three times! What could go wrong?
:::

Everything in `play` would work for puddles too: they have a place and they give points. **One word** is in the way. If you copy `Level` and change that word, you have three loops, and the next time somebody improves the gaps, two of them are forgotten.

## Leave one hole | the pattern | the parent runs the job, the child makes the object

Cut out the line that makes the object and give it a name of its own. The rest of `play` calls it and works with whatever comes back.

```class alt="The abstract class Level has a method play and an abstract method make_obstacle. MonsoonLevel and FestivalLevel extend it. Level points to the interface Obstacle. Puddle and Cracker implement Obstacle. MonsoonLevel makes a Puddle, FestivalLevel makes a Cracker." gx=70 gy=70
abstract Level @0,0
+ play(length) -> int
# abstract make_obstacle(at)
interface Obstacle @2,0
+ points() -> int
class MonsoonLevel @-0.55,1
# make_obstacle(at)
class FestivalLevel @0.55,1
# make_obstacle(at)
class Puddle @1.6,1 {c=y}
+ points() -> int
class Cracker @2.65,1 {c=y}
+ points() -> int
Level --> Obstacle "works with"
MonsoonLevel --|> Level
FestivalLevel --|> Level
Puddle ..|> Obstacle
Cracker ..|> Obstacle
FestivalLevel ..> Cracker "makes" {from=b to=b}
```

(`MonsoonLevel` makes a `Puddle` in the same way. That arrow is left out.) The four roles have names that you will meet in books:

| Role | Here | What it does |
| --- | --- | --- |
| **Creator** | `Level` | runs the job, declares the factory method |
| **Concrete creator** | `MonsoonLevel` | says which class |
| **Product** | `Obstacle` | what the job needs from the object |
| **Concrete product** | `Puddle` | the object itself |

```py run type as=game hl="@abstractmethod || def make_obstacle(self, at: int) -> Obstacle: ... || self.make_obstacle(place)"
from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Protocol


class Obstacle(Protocol):
    def points(self) -> int: ...


class Level(ABC):
    @abstractmethod
    def make_obstacle(self, at: int) -> Obstacle: ...

    def play(self, length: int) -> int:
        place, gap, score = 0, 40, 0
        while place + gap < length:
            place += gap
            gap = max(15, gap - 5)
            score += self.make_obstacle(place).points()
        return score
```

```py run as=levels after=game
@dataclass(frozen=True)
class Puddle:
    at: int

    def points(self) -> int:
        return 5 + self.at // 50


@dataclass(frozen=True)
class Cracker:
    at: int

    def points(self) -> int:
        return 25


class MonsoonLevel(Level):
    def make_obstacle(self, at: int) -> Obstacle:
        return Puddle(at)


class FestivalLevel(Level):
    def make_obstacle(self, at: int) -> Obstacle:
        return Cracker(at)


for level in (MonsoonLevel(), FestivalLevel()):
    print(type(level).__name__, level.play(200))
```

Follow one call. The parent calls **down** into its own child, although it has never heard of it:

```seq alt="The app calls play on a FestivalLevel. The code of Level runs and calls make_obstacle on itself. The child's method makes a Cracker and returns it. The Level code asks it for points."
actors: a "App" client, l "Level.play\n(the parent's code)" app, f "FestivalLevel\n(same object)" app, c "Cracker" box
a -> l: play(200)
loop for each place on the road
l -> f: make_obstacle(place)
f -> c: Cracker(place)
f --> l: some Obstacle
l -> c: points()
c --> l: 25
end
l --> a: the score
```

::: bhola Mixed roads, and a big one at the end
"In the monsoon every third obstacle is a cow after all. And at the end of each road I want an elephant!" Which of the two wishes needs the parent class? Which does not?
---
```py run after=levels
@dataclass(frozen=True)
class Animal:
    name: str
    worth: int

    def points(self) -> int:
        return self.worth


class LateMonsoonLevel(MonsoonLevel):
    def __init__(self) -> None:
        self.made = 0

    def make_obstacle(self, at: int) -> Obstacle:
        self.made += 1
        if self.made % 3 == 0:
            return Animal("cow", 10)
        return super().make_obstacle(at)


print(LateMonsoonLevel().play(200))
```
The mix is a decision about **what is made**, so it fits into the hole: one new class, and nothing else is opened. The elephant at the end is a new **step** of the job. For that, `play` must be opened, once, for all levels. A factory method protects you from new products, not from a new plot.
:::

## You have met it in a library | in the wild | frameworks run the job and ask you for the object

A framework is a creator that does not know your classes. In Python's `logging`, a logger makes a `LogRecord` for each message. The manual calls `Logger.makeRecord` a *factory method* which subclasses can override. Let us use it to keep card numbers out of the log:

```py run hl="def makeRecord || logging.setLoggerClass(CarefulLogger)"
import logging
import re
import sys
from typing import Any


class MaskedRecord(logging.LogRecord):
    def getMessage(self) -> str:
        return re.sub(r"\d{12}(?=\d{4})", "****", super().getMessage())


class CarefulLogger(logging.Logger):
    def makeRecord(self, *args: Any, **more: Any) -> logging.LogRecord:
        return MaskedRecord(*args[:8])


logging.setLoggerClass(CarefulLogger)
log = logging.getLogger("dabba.payments")
log.addHandler(logging.StreamHandler(sys.stdout))
log.warning("card %s was refused", "4111111111111111")
```

Django cuts the hole in two for web forms: a view calls `get_form()` to make the form, and that asks `get_form_class()` which class to take. You override the second one if the form depends on who is asking. In every collection that you can walk through, `__iter__` is one too: the list makes a list iterator, the dictionary makes its own.

## Hand in the class instead | lighter | a class is a value, so pass it as an argument

The pattern needs a **subclass for each product**. That is a lot, only to say one word. In Python a class can be stored, passed and called like a function. So the hole can be a parameter:

```py run after=levels hl="make: Callable[[int], Obstacle] || play(200, Puddle)"
from collections.abc import Callable


def play(length: int, make: Callable[[int], Obstacle]) -> int:
    place, gap, score = 0, 40, 0
    while place + gap < length:
        place += gap
        gap = max(15, gap - 5)
        score += make(place).points()
    return score


print(play(200, Puddle), play(200, Cracker))
print(play(200, lambda at: Puddle(at) if at < 100 else Cracker(at)))
```

The same numbers, without a family tree. The `logging` library went this way as well: since Python 3.2 there is `logging.setLogRecordFactory(function)`, and nobody has to make a subclass of `Logger` for a new kind of record. And in the interview of 2009, Erich Gamma said that a new edition of the book would widen Factory Method to *Factory*.

::: predict The hole that opens too early
A colleague moves the making of the first obstacle into the constructor of the parent. The child stores the depth of its puddles in its own constructor. What happens?
```py plain
class Level(ABC):
    def __init__(self) -> None:
        self.first = self.make_obstacle(0)


class DeepMonsoon(Level):
    def __init__(self, depth: int) -> None:
        super().__init__()
        self.depth = depth

    def make_obstacle(self, at: int) -> Obstacle:
        return DeepPuddle(at, self.depth)
```
---
```py error="AttributeError"
class Level:
    def __init__(self) -> None:
        self.first = self.make_obstacle(0)

    def make_obstacle(self, at: int) -> object: ...


class DeepMonsoon(Level):
    def __init__(self, depth: int) -> None:
        super().__init__()
        self.depth = depth

    def make_obstacle(self, at: int) -> object:
        return ("puddle", at, self.depth)


DeepMonsoon(depth=9)
```
The parent calls into a child that is only half built: `depth` does not exist yet. Java and C# have the same trap, but there the field is quietly `0`. So never call a method that children override from a constructor. Make the object when it is first needed.
:::

## Four things called factory | which one? | ask who decides, and what comes back

People say "factory" and mean four different things. In an interview, say which one.

| Name | Who decides the class | Example |
| --- | --- | --- |
| **Factory method** | a subclass, by overriding | `Logger.makeRecord` |
| **Simple factory** | one function, from a word in the data | `make_obstacle("puddle", at=40)` |
| **Named constructor** (static factory) | nobody, it is always its own class | `datetime.fromisoformat("2027-03-01")` |
| [Abstract factory](@abstract-factory) | whoever hands in the factory object | a set of matching parts |

The **simple factory** is not one of the 23, and it is the one that you will write most often: a level file says `"puddle"`, and somewhere a word must become a class.

```py run after=levels hl="KINDS: dict || KINDS[kind](at)"
from collections.abc import Callable

KINDS: dict[str, Callable[[int], Obstacle]] = {
    "puddle": Puddle,
    "cracker": Cracker,
    "deep puddle": lambda at: Puddle(at + 100),
}


def make_obstacle(kind: str, at: int) -> Obstacle:
    if kind not in KINDS:
        known = ", ".join(sorted(KINDS))
        raise ValueError(f"no obstacle {kind!r}, only {known}")
    return KINDS[kind](at)


road = [("puddle", 40), ("deep puddle", 75), ("cracker", 105)]
print(sum(make_obstacle(kind, at).points() for kind, at in road))
```

This is the one place that is allowed to know every name, as in [Open and closed](@ocp). Notice the error message: a factory that reads words from outside must say what it does not know.

::: trade Who says the class?
- The constructor, right there | shortest, everybody can read it | tied to one class | there is one class, and no test needs another
- A function or class as a parameter | no subclasses, any mix, a test hands in a fake | the caller has to know what to hand in | one thing varies: the usual choice in Python
- A simple factory with a table | words from a file or a web address become objects | one more line for each new kind | the kind is **data**
- A factory method | the child can also change other steps of the job, and a default can live in the parent | a subclass for every product, tied to the parent | a framework that others extend
:::

::: trap A factory for one product
`OrderFactory().create_order(...)`, which calls `Order(...)` and does nothing else. It hides nothing and decides nothing, and every reader makes one jump more. The habit comes from languages in which a constructor cannot be passed around. Wait for the second class.
:::

::: draw Letters to three countries
`Dispatch.send_all(orders)` sorts the orders, prints an address label for each, and counts them. Labels look different for India, Japan and Germany. The country is a field of the order. Would you draw a factory method, a parameter or a table? Draw it and give your reason.
---
```class alt="Dispatch uses the interface Label. A function make_label with a table from country to class makes IndiaLabel, JapanLabel or GermanyLabel." gx=60
class Dispatch @0,0
+ send_all(orders)
class make_label @1,0 {c=y}
- LABELS: dict
+ (order) -> Label
interface Label @2,0
+ lines() -> list[str]
class IndiaLabel @1,1
class JapanLabel @2,1
class GermanyLabel @3,1
Dispatch --> make_label "make"
make_label ..> Label "returns"
IndiaLabel ..|> Label
JapanLabel ..|> Label
GermanyLabel ..|> Label
```
A **table**. The country changes from order to order, inside one run. With a factory method you would need an `IndiaDispatch` and a `JapanDispatch`, and somebody to sort the orders between them, with an `if`. Subclasses fit when the choice is the same for the whole job.
:::

::: quiz In the factory method pattern, which class contains the name `Cracker`?
- [ ] `Level`, because it plays with crackers
- [ ] `Obstacle`, because it is the parent of all products
- [x] `FestivalLevel`, because it makes them
---
`Level` knows only the interface `Obstacle`. That is the reason for the whole construction: the long, tested code is free of names, and the short child has the one name that will change.
:::
