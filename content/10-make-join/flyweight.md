---
title: "Flyweight: share what is the same"
key: Flyweight
lead: "When there are hundreds of thousands of small objects and most of what they carry is equal, keep the equal part once and let all of them point to it. It is the one classic pattern whose only aim is memory."
hook: "Twenty thousand pins on the map, and only three stamps on the table. Each pin remembers where it stands and which stamp it uses. The picture itself exists three times, not twenty thousand times."
links: "value-objects: only something that never changes can be shared without fear; prototype: copies an object, a flyweight avoids the copy; singleton: one for the whole program, here one for each value; caching: the same dictionary, but there an entry may be thrown away and made again; analytics-store: column stores share repeated values in the same way"
terms: "flyweight = a small shared object that holds only what many others have in common; intrinsic state = the part that is the same wherever the object is used, so it can be shared; extrinsic state = the part that belongs to one use, such as a position, and stays outside; interning = keeping one copy of each equal value and handing out references to it"
docs: "Integer objects, C API of Python 3.13 | https://docs.python.org/3.13/c-api/long.html; sys.intern, Python documentation | https://docs.python.org/3/library/sys.html#sys.intern; Integer.valueOf, Java SE 21 documentation | https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Integer.html"
---
```scene alt="On the wall hangs a map with many pins in three colours. On a small table before it stand only three big stamps in the same three colours. Juhi holds one stamp."
const g=room({lamp:0}); box(20,24,270,152,'',{fill:'paper',r:4}); path('M60 176 C90 120 70 80 120 24',{c:'b'}); path('M20 110 C120 90 180 140 290 100',{c:'soft'}); const P=[[44,60,0],[70,142,1],[96,84,2],[112,150,0],[132,58,1],[150,116,0],[168,70,2],[186,148,1],[204,96,0],[222,52,2],[240,130,1],[262,72,0],[264,152,2],[90,44,0],[142,146,2],[210,124,0],[176,40,1],[60,100,2]]; P.forEach(([x,y,k])=>{line(x,y,x,y+13,{c:'dark'});circle(x,y,7,{fill:['r','g','y'][k]});}); text(155,196,'20,000 pins',{size:15}); const t=table(302,g,112,{h:44}); [['r',322],['g',358],['y',394]].forEach(([c,x])=>{box(x-5,t-34,10,20,'',{fill:'wood',r:3});circle(x,t-10,13,{fill:c});}); text(358,t-46,'3 stamps',{size:16,b:1}); juhi(446,g,{look:'l',mood:'happy',k:.9,say:'Enough!'});
```

::: why
Memory is large, but it is not free, and one more fact hides in it. Reading from the processor's own small memory is about [a hundred times faster](@latency) than from the main memory. A million objects of 2 KB are 2 GB, and going through them means waiting for main memory all the time. Now look at what such objects hold. Often most of it is the **same** in thousands of them: the same picture, the same font, the same address of the same kitchen. A program that never changes this part does not need a copy of it. It needs to know **where it is**, and that costs 8 bytes.
:::

::: talk
bhola: I want all kitchens on one map. With nice icons!
juhi: Twenty thousand pins. How many different icons?
bhola: Three. Open, closed, new.
juhi happy: Then I need three pictures, not twenty thousand.
:::

## Twenty thousand copies | the pain | the same picture in every object

Assumption for this lesson: one icon has 2,000 bytes. The simple version loads it for each pin.

```py run as=measure wrong hl="self.icon = load_icon(kind)"
import tracemalloc
from collections.abc import Callable

KINDS = ("open", "closed", "new")
N = 20_000


def load_icon(kind: str) -> bytes:
    return kind[0].encode() * 2000


def bytes_each(make: Callable[[], object]) -> int:
    tracemalloc.start()
    kept = make()
    used, _ = tracemalloc.get_traced_memory()
    tracemalloc.stop()
    del kept
    return round(used / N)


class HeavyPin:
    def __init__(self, x: float, y: float, kind: str) -> None:
        self.x, self.y = x, y
        self.icon = load_icon(kind)


def heavy() -> list[HeavyPin]:
    return [HeavyPin(i / 7, i / 3, KINDS[i % 3]) for i in range(N)]


print(bytes_each(heavy), "bytes for each pin")
```

20,000 pins at more than 2,000 bytes: over 40 MB, to show three different pictures. One could live with that. With a city map of 2,000,000 trees and lamps, it would be 4 GB.

## Cut the object in two | the pattern | shared inside, own part outside

Ask of every attribute: *would it be the same in another place?*

- Same everywhere, and it never changes: **intrinsic**. The picture, the colour.
- Belongs to this one use: **extrinsic**. The position.

The first half becomes an object of its own, the **flyweight**. Somebody has to make sure that each exists only once: the **factory**.

```class alt="Pin has an x and a y and points to one Style, the flyweight. Many pins share one style. Styles, the factory, keeps a dictionary of all styles and gives them out."
class CityMap @0,0 "CityMap (client)"
+ add(x, y, kind)
class Pin @1,0 "Pin (extrinsic state)"
- x: float
- y: float
class Style @1,1 "Style (flyweight)" {c=y}
- kind: str
- icon: bytes
+ draw(x, y) -> str
class Styles @0,1 "style() (factory)"
- made: dict[str, Style]
+ get(kind) -> Style
CityMap *-- Pin "pins" {b=*}
CityMap ..> Styles "asks"
Pin --> Style "looks like" {a=* b=1 lx=34}
Styles o-- Style "3"
```

```py run after=measure as=shared type hl="@dataclass(frozen=True || @cache || self.style = style(kind) || def draw(self, x: float, y: float)"
from dataclasses import dataclass
from functools import cache


@dataclass(frozen=True)
class Style:
    kind: str
    icon: bytes

    def draw(self, x: float, y: float) -> str:
        return f"{self.kind} at {x:.1f}, {y:.1f}"


@cache
def style(kind: str) -> Style:
    print("  loading", kind)
    return Style(kind, load_icon(kind))


class Pin:
    def __init__(self, x: float, y: float, kind: str) -> None:
        self.x, self.y = x, y
        self.style = style(kind)


def light() -> list[Pin]:
    return [Pin(i / 7, i / 3, KINDS[i % 3]) for i in range(N)]


print(bytes_each(light), "bytes for each pin")
pins = light()
print(pins[0].style is pins[3].style, pins[3].style.draw(4, 2))
```

Three pictures were loaded, and never again. The factory here is one line, `@cache`: ask twice for the same kind and you get the **same object**. `draw` receives the position from outside. The flyweight cannot know it, because it is in 6,667 places at once.

```cells alt="Memory before and after. Before, each of three pins holds its own full icon. After, each pin holds a position and an arrow to one of the shared styles, which hold the icons once."
before | x, y | icon 2000 B {r} {w=2} | x, y | icon 2000 B {r} {w=2} | ...
after | x, y | A {y} | x, y | B {y} | x, y | A {y} | ...
styles | A: icon 2000 B {g} {w=3} | B: icon 2000 B {g} {w=3}
> 8 bytes for the letter instead of 2000 for the picture
```

## What is left, and how to go on | the next step | slots, then columns instead of objects

::: predict Where is the rest?
A pin now has two numbers of 8 bytes and one reference of 8 bytes: 24. But we measured far more. Where does it go? Guess, then look at the two smaller versions.
```py run after=shared hl="__slots__ || array("
from array import array


class SlimPin:
    __slots__ = ("style", "x", "y")

    def __init__(self, x: float, y: float, kind: str) -> None:
        self.x, self.y = x, y
        self.style = style(kind)


def slim() -> list[SlimPin]:
    make = SlimPin
    return [make(i / 7, i / 3, KINDS[i % 3]) for i in range(N)]


def columns() -> tuple[array[float], array[float], bytes]:
    xs = array("d", (i / 7 for i in range(N)))
    ys = array("d", (i / 3 for i in range(N)))
    return xs, ys, bytes(i % 3 for i in range(N))


print("slots:  ", bytes_each(slim))
print("columns:", bytes_each(columns))
```
---
In Python every number is an object with a head: 24 bytes for one `float`. The pin has a head too, and room for a table of attributes, because you may add one at any time. And the list needs 8 bytes for each pin. `__slots__` fixes the attributes and saves the table. The columns go the whole way: no pins at all, only two rows of naked numbers and **one byte** for the kind, 0, 1 or 2. That is 8 + 8 + 1 = 17, and the few bytes above it are spare room at the end of the arrays.
:::

```chart h=300 ylog cap="Bytes for each pin, measured above with Python 3.13. The scale is logarithmic." alt="Bars on a log scale: own icon about 2186 bytes, shared icon about 153, with slots about 113, columns about 18."
bar "own icon" 2186 r
bar "shared" 153 y
bar "with slots" 113 y
bar "columns" 18 g
```

The last version is what `numpy`, games and [column stores](@analytics-store) do. It is the flyweight taken to its end: the reference has become a number of one byte into a table of three styles. The price is that there is no `pin.draw()` any more. You have rows, not objects.

## You use it every day | in the wild | small numbers and strings are shared for you

```py run notype hl="a is b, c is d"
a, b = int("256"), int("256")
c, d = int("257"), int("257")
print(a is b, c is d)
print(a == b, c == d)
```

::: deep Why 256 is one object and 257 is two
CPython 3.13 keeps an array of ready-made objects for all whole numbers from -5 to 256. Whoever needs a 7 gets a reference to *the* 7. Larger numbers are made anew. The manual calls this a detail of the implementation, and it has changed: the manual of Python 3.15 names 1024 as the upper end. Java promises the same for its number objects from -128 to 127, and allows more. This is why `==` on two `Integer` objects in Java works in the test with small numbers, and fails with the first large order number. Compare values with `==` in Python and with `equals` in Java. `is` asks a different question: *is it the same thing?*
:::

Strings are shared too. Python does it by itself for names in your code, and for others you can ask with `sys.intern(text)`. If a file has 5 million rows with the same 40 city names, interning keeps 40 strings. The manual gives a second reason: when both keys are interned, a dictionary can compare two pointers and need not compare letters.

## Shared means: hands off | the danger | one change is seen by everybody

::: gadbad One red pin
Gadbad removes `frozen=True`. Then the page wants to highlight the kitchen that you touch, and somebody writes `pin.style.kind = "red"`. What does Bhola see on his map? And why did the test with one pin find nothing?
---
All open kitchens turn red, 6,667 of them. The test had one pin, and with one pin, sharing cannot be seen. A shared object must be **unchangeable**: here `frozen=True`, in general a [value object](@value-objects). That is not a nice addition to the pattern. It is the condition under which it is correct at all. With threads it counts twice: what nobody can change needs no lock.
:::

The factory needs a thought too. `@cache` never forgets. With three kinds that is right. If the key can take any value (a colour with 16 million shades, a text typed by users), the table of shared things grows without end, and it becomes the very problem that it should solve. Then limit the values, or keep them only as long as somebody uses them, with `weakref.WeakValueDictionary`.

::: bhola Two wishes for the map
"One: the pin under my finger should be **bigger**. Two: every kitchen may upload **its own photo** as an icon!" Which of the two fits into the design?
---
The first fits. Size is extrinsic, it belongs to this moment and this one pin. So it comes in from outside:

```py run after=shared
@dataclass(frozen=True)
class ZoomStyle:
    """Draws with a shared style, and one size for this call."""

    style: Style

    def draw(self, x: float, y: float, size: float = 1) -> str:
        return f"{self.style.draw(x, y)}, size {size}"


print(ZoomStyle(pins[3].style).draw(4, 2))
print(ZoomStyle(pins[3].style).draw(4, 2, size=1.6))
```
(In your own code you would give `draw` one more parameter with a default.) The second wish takes away the ground: 20,000 kitchens with 20,000 different photos have nothing in common, so there is nothing to share. Now you need something else: load a photo only when its pin is on the screen, a [proxy](@proxy), and forget the ones not seen for a while, a [cache](@caching). A pattern stands on a fact about your data. When the fact changes, the pattern has to go.
:::

## Is it worth it? | the sum | many times large times equal

::: trade How do you hold a million small things?
- One full object each | nothing to think about | the sum of all copies | some thousands, or small ones
- Flyweight | stays with objects and methods | every attribute must be sorted into inside and outside, nothing may change | many, large equal part, few different values
- Columns or arrays | smallest and fastest for calculations | no objects, less readable code | millions of numbers, reports, maps, games
- Leave them in the database | no memory at all | each look costs a query | you show only 50 at a time
:::

Before you start, do the sum. **Saved = (number of objects − number of different values) × size of the equal part.** For our pins: (20,000 − 3) × 2,000 bytes is about 40 MB. For 2,000 orders that share a kitchen name of 60 bytes it is 0.12 MB, and nobody will ever thank you for it. Measure with `tracemalloc`, as above. It counts what your guess forgets.

::: trap A pool is not a flyweight
A **pool** of database connections also keeps objects and hands them out. But each one is used by *one* caller at a time and has to be given back, and it changes while in use. A flyweight is used by everybody at the same moment, never given back, never changed. Mixing up the two leads to two customers on one connection.
:::

::: draw The seats of a cinema
A ticket program holds all seats of all shows of a month: 50 halls, 200 seats, 6 shows a day, 30 days. A seat has: row, number, class (*front*, *normal*, *sofa*), price rule, a drawing, and whether it is sold. Sort the attributes into three groups: shared by all seats of a class, shared by all shows, own. How many objects of each kind are there?
---
```class gx=90 alt="SeatInShow points to Seat, which points to SeatClass. There are 3 seat classes, 10000 seats and 1.8 million seats in shows."
class SeatInShow @0,0 "SeatInShow: 1,800,000"
- sold: bool
class Seat @1,0 "Seat: 10,000" {c=y}
- row: str
- number: int
class SeatClass @2,0 "SeatClass: 3" {c=y}
- name: str
- drawing: bytes
- rule: PriceRule
SeatInShow --> Seat {a=* b=1}
Seat --> SeatClass {a=* b=1}
```
50 × 200 = 10,000 seats, × 6 × 30 = 1,800,000 seats in shows. Sharing on **two** levels. And what is left for the largest group is one bit, *sold*. So take the last step: no object for it, but for each show one row of 200 bits, 25 bytes. All shows of the month then need 9,000 × 25 bytes, about 0.2 MB.
:::

::: quiz Which attribute must **not** be inside a flyweight for the letters of a text editor?
- [ ] The outline of the letter
- [ ] The width of the letter in this font
- [x] The place of the letter on the page
---
Outline and width are the same wherever an *a* of this font stands. The place is different for each one, so it is extrinsic and has to come from outside. The letters of a text are the example with which the book introduces this pattern.
:::
