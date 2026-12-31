---
title: "The method: from a paragraph to code in 45 minutes"
key: LLD method
lead: "Seven steps that turn a few sentences of wishes into classes that run: ask, find the nouns, share out the verbs, draw, play one story, write it, and then change it on purpose. Walked through once, from beginning to end."
hook: "Bhola talks. Juhi lets the words fall into boxes: things on the left, actions on the right. The boxes with nothing in them stay behind."
links: "what-lld: what a good result looks like; hld-method: the same walk, one storey higher; objects: CRC cards, used here in step three; o-parking: the next problem, with less help; interview-lld: against a real clock"
terms: "candidate = a noun from the task that may become a class; happy path = the one story in which nothing goes wrong; change test = inventing a likely new wish and counting the places it touches; YAGNI = you aren't gonna need it, do not build for wishes nobody has"
docs: "A Laboratory For Teaching Object-Oriented Thinking, Beck and Cunningham, OOPSLA 1989 | https://c2.com/doc/oopsla89/paper.html; Yagni, Martin Fowler, 2015 | https://martinfowler.com/bliki/Yagni.html; What to look for in a code review, Google Engineering Practices | https://google.github.io/eng-practices/review/reviewer/looking-for.html"
---
```scene alt="Bhola speaks. Words float from him into two boxes. The yellow box is labelled things and catches locker, box and code. The blue one is labelled actions and catches deliver and collect. Juhi stands behind the boxes with her pencil."
const g=room({lamp:250}); bhola(62,g,{look:'r',mood:'happy',pose:'give',say:'Lockers! With\na code!',sx:22}); [[170,78,'locker'],[186,112,'code'],[286,72,'deliver'],[298,108,'collect']].forEach(([x,y,t])=>box(x,y,72,26,t,{fill:'paper',size:14,r:4})); box(160,150,100,80,'things',{fill:'y',size:17}); box(284,150,100,80,'actions',{fill:'b',size:17}); arrow([206,140],[208,150],{head:7}); arrow([332,136],[334,150],{head:7}); juhi(432,g,{look:'l',mood:'happy',pose:'point'});
```

::: why
A blank page is hard because every decision depends on every other one. Which classes? That depends on the methods. Which methods? That depends on the classes. A method breaks the circle: it says what to decide **first**, with little knowledge, so that the next decision has something to stand on. And because a first decision is often wrong, each step also checks the one before it. The steps are not a law. They are a handrail for the moment when you are nervous.
:::

::: talk
bhola: Offices have no time to wait for the rider. Put a wall of lockers there! The rider puts a box in, the customer gets a code and takes it out. There are small and large ones.
juhi: Give me 45 minutes.
gadbad grin: I will bring a clock.
:::

```time alt="A plan of 45 minutes: ask 0 to 5, nouns 5 to 9, verbs 9 to 14, class diagram 14 to 21, one story 21 to 26, code 26 to 40, change test 40 to 45." unit=min max=45
"1 Ask" 0..5 "5" n
"2 Nouns" 5..9 "4" y
"3 Verbs" 9..14 "5" y
"4 Draw" 14..21 "7" b
"5 One story" 21..26 "5" b
"6 Code" 26..40 "14" g
"7 Change it" 40..45 "5" r
```

## Ask, then say what is out | 1 ask | who, how many, what if, and what we leave out

Bhola's paragraph has holes. Ask about **people**, **sizes**, **limits** and **trouble**, and write each answer down where both of you can see it.

| Question | Answer |
| --- | --- |
| Who uses it? | a rider puts in, a customer takes out |
| How many lockers? | about 40 at one office, two sizes |
| May a small box go into a large locker? | yes, if no small one is free |
| May two boxes share a locker? | no |
| What if all are full? | the rider is told and brings it to the desk |
| What if the code is wrong? | nothing opens, and nothing is revealed |
| **Left out** | paying, sending the code by SMS, opening the metal door |

The last line is the most valuable one. It turns a week into 45 minutes. "Forty lockers" also decides something: a plain list is fast enough, and no one needs an index.

## Nouns and verbs | 2 + 3 words | nouns become candidates, verbs become responsibilities

Underline the nouns. Each is a **candidate**, and most candidates fall out. Keep a noun if it has data of its own **and** something to decide.

| Noun | Verdict | Why |
| --- | --- | --- |
| locker | class | knows its size and whether it is taken, decides whether a box fits |
| box | value | a name and a size, never changes |
| size | enum | two fixed values, with an order |
| code | text, for now | nothing to do except to be compared |
| wall of lockers | class `Station` | knows all lockers and which code opens which |
| rider, customer | outside | they press buttons, the program stores nothing about them |
| office, door | left out | nobody asks them anything |

Now the verbs, as on [CRC cards](@objects). For each verb: **who has the knowledge for it?**

- *Does this box fit?* The **locker** knows its size and whether it is empty.
- *Find a free one.* Needs all lockers, so the **station**.
- *Make a code, remember it.* The **station**: a code is only useful together with all the others.
- *Take out and make free.* The **locker** does it, the **station** forgets the code.

::: trap The manager who knows everything
`LockerManager.find_locker()`, `LockerManager.is_locker_free(locker)`, `LockerManager.open_locker(locker)`: three methods about lockers, and `Locker` itself is an empty shell. The word *manager* is a warning. Ask of each of its methods: whose data does it use? Move it there.
:::

## Draw it | 4 classes | three or four boxes, the lines, the numbers

::: draw Your drawing first
Four boxes: `Station`, `Locker`, `Box`, `Size`. Put in the attributes and methods that the last step gave you, choose the lines and write the numbers. Take five minutes, on paper.
---
```class alt="Station owns one or more Lockers. A Locker holds no Box or one. Locker and Box have a Size." gx=120 gy=60
class Station @0,0
- lockers: list[Locker]
- by_code: dict[str, Locker]
+ deliver(box) -> code
+ collect(code) -> Box
class Locker @1,0
+ number: int
+ size: Size
- box: Box or None
+ fits(box) -> bool
+ put(box)
+ take() -> Box
class Box @2,0 {c=y}
+ label: str
+ size: Size
enum Size @1.5,1
SMALL
LARGE
Station *-- Locker {a=1 b=1..*}
Locker --> Box "holds" {b=0..1}
Locker ..> Size
Box ..> Size
```
The station **owns** its lockers: no station, no lockers. A locker only **holds** a box: the box was there before and lives on afterwards. If you have more than five boxes, cross out the ones without a method.
:::

## Play one story | 5 story | walk the happy path through the boxes before you code

Take the most important story and push it through the drawing. If an arrow has nowhere to go, you have found the mistake for the price of a pencil line.

```seq alt="The rider's screen asks the station to deliver a box. The station asks each locker whether it fits, chooses the smallest, puts the box in, makes a code and returns it. Later the customer's code opens it."
actors: r "Rider's screen" client, s "Station" app, l "Locker 3" app, c "Customer's screen" client
r -> s: deliver(box)
loop each locker
s -> l: fits(box)
l --> s: True
end
s -> s: choose the smallest, make a code
s -> l: put(box)
s --> r: "482913"
... one hour later
c -> s: collect("482913")
s -> l: take()
l --> s: the box
s --> c: the box
```

The story asks a question that nobody asked before: may the station hand out a code that is **already in use**? With six digits it is rare, and it will happen. The second box would then hide the first one for ever. That goes into the code.

## Write it, inside out | 6 code | small parts first, then the one that uses them

Begin with the class that needs no other one. Then every piece can be tried at once.

```py run as=lockers type hl="def fits || box, self._box = || min(free || in self._by_code"
from collections.abc import Callable
from dataclasses import dataclass
from enum import IntEnum


class Size(IntEnum):
    SMALL = 1
    LARGE = 2


@dataclass(frozen=True)
class Box:
    label: str
    size: Size


class Locker:
    def __init__(self, number: int, size: Size) -> None:
        self.number, self.size = number, size
        self._box: Box | None = None

    def fits(self, box: Box) -> bool:
        return self._box is None and box.size <= self.size

    def put(self, box: Box) -> None:
        if not self.fits(box):
            raise ValueError(f"locker {self.number} cannot take it")
        self._box = box

    def take(self) -> Box:
        if self._box is None:
            raise ValueError(f"locker {self.number} is empty")
        box, self._box = self._box, None
        return box


class StationFull(Exception):
    pass


class WrongCode(Exception):
    pass


class Station:
    def __init__(
        self, lockers: list[Locker], new_code: Callable[[], str]
    ) -> None:
        self._lockers, self._new_code = lockers, new_code
        self._by_code: dict[str, Locker] = {}

    def deliver(self, box: Box) -> str:
        free = [locker for locker in self._lockers if locker.fits(box)]
        if not free:
            raise StationFull
        while (code := self._new_code()) in self._by_code:
            pass
        locker = min(free, key=lambda locker: locker.size)
        locker.put(box)
        self._by_code[code] = locker
        return code

    def collect(self, code: str) -> Box:
        if code not in self._by_code:
            raise WrongCode
        return self._by_code.pop(code).take()
```

Two decisions are worth saying aloud. `put` checks `fits` **again**, although the station has asked already: the locker guards [its own rule](@encapsulation) and trusts nobody. And the maker of codes is handed in, because random codes are hard to test. In the shop it is `lambda: f"{secrets.randbelow(10**6):06}"`.

Now the story, and then what may go wrong:

```py run after=lockers hl="codes = iter"
codes = iter(["111", "111", "222", "333"])
wall = [Locker(1, Size.LARGE), Locker(2, Size.SMALL)]
station = Station(wall, new_code=lambda: next(codes))

asha = station.deliver(Box("Asha", Size.SMALL))
ravi = station.deliver(Box("Ravi", Size.SMALL))
print("codes:", asha, ravi)
try:
    station.deliver(Box("Meena", Size.SMALL))
except StationFull:
    print("no room for Meena")
print("out comes:", station.collect(asha).label)
try:
    station.collect(asha)
except WrongCode:
    print("the code works only once")
print("Meena gets", station.deliver(Box("Meena", Size.SMALL)))
```

The list hands out 111 twice on purpose, and Ravi still gets his own code. A test that cannot fail proves nothing, so test the places where you were afraid.

## Change it on purpose | 7 change | invent the next wish and count the places

::: bhola Not older than three hours
"Food must not stay in there for ever! After three hours the code stops working, and the rider gets a list of the boxes to throw away." Before you look: which classes change, and which stay closed?
---
A new fact has appeared: **since when**. It belongs neither to the box nor to the locker, but to this one stay of a box in a locker. A fact without a home is a new class.

```py run after=lockers hl="class Stay || def is_old || def overdue"
@dataclass(frozen=True)
class Stay:
    locker: Locker
    since: int  # minutes, from the station's clock

    def is_old(self, now: int) -> bool:
        return now - self.since > 180


class FoodStation:
    def __init__(self, lockers: list[Locker]) -> None:
        self._lockers = lockers
        self._stays: dict[str, Stay] = {}

    def deliver(self, box: Box, code: str, now: int) -> None:
        locker = next(x for x in self._lockers if x.fits(box))
        locker.put(box)
        self._stays[code] = Stay(locker, now)

    def collect(self, code: str, now: int) -> Box:
        stay = self._stays.get(code)
        if stay is None or stay.is_old(now):
            raise WrongCode
        del self._stays[code]
        return stay.locker.take()

    def overdue(self, now: int) -> list[int]:
        old = [s for s in self._stays.values() if s.is_old(now)]
        return [stay.locker.number for stay in old]


station = FoodStation([Locker(1, Size.SMALL), Locker(2, Size.SMALL)])
station.deliver(Box("Asha", Size.SMALL), "111", now=0)
station.deliver(Box("Ravi", Size.SMALL), "222", now=100)
print("after 200 minutes, clear out locker", station.overdue(now=200))
print(station.collect("222", now=200).label, "still gets lunch")
```
`Locker`, `Box` and `Size` were not touched. `Station` keeps a `Stay` where it kept a `Locker`, and time is handed in, so that a test need not wait three hours. (The choice of locker and code is shortened here.)
:::

If a likely wish touches five classes, go back to step 3 and move a responsibility. But only **likely** wishes count. Martin Fowler's reminder is called **YAGNI**, "you aren't gonna need it": a feature for a wish that nobody has costs time to build, delays what is needed, and must be carried along. He adds that this is no excuse for code that is hard to change.

::: trade Your time is nearly up. What do you show?
- All classes, half of the methods | the design is visible | nothing runs, so nobody knows if it holds | the interviewer said "design only"
- One story, complete and running | proves that the parts fit | some wishes are only spoken of | the usual best choice
- Everything, in haste | much to look at | the first question finds a hole | never on purpose
:::

::: ask Two riders press the button at the same moment. What then?
Both could find the same free locker before either has put a box in. The check and the change must be one step that nobody can interrupt: a lock around `deliver`. How to do that is the subject of [part 12](@races). In an interview, say it before you are asked.
:::

::: ask Can a stranger guess a code?
With six digits and 40 boxes, one try hits with a chance of 40 in 1,000,000, so 1 in 25,000. A machine that may try without end gets in. Count wrong tries at the screen and stop after five for some minutes. That counter belongs to the screen or the station, not to the locker.
:::

::: quiz You find the noun "receipt" in a task. When does it become a class?
- [ ] Always, since every noun is a candidate
- [ ] When the drawing still has room for a box
- [x] When it has data and rules of its own that somebody asks for
---
A receipt that is only printed is the result of a method, a piece of text. A receipt that can be sent again, cancelled and found by its number has a life of its own, and it needs a class.
:::
