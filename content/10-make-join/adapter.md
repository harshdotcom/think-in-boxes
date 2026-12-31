---
title: "Adapter: right thing, wrong shape"
key: Adapter
lead: "You have a part that does what you need, but its names, its units and its errors are not the ones your code speaks. An adapter is one small class that translates, so that nothing else has to learn the foreign language."
hook: "The new mixer is excellent. Its plug has two flat pins and the wall has three round holes. Nobody rebuilds the mixer, and nobody opens the wall."
links: "dip: your code owns the interface, the foreign thing is fitted to it; layers: a whole program with adapters at its border; facade: also stands before foreign code, but to make many calls into one; decorator: keeps the shape and adds something, an adapter does the opposite; gateway: speaks one language outside and another inside, for whole services"
terms: "adapter = an object that gives an existing thing the interface that a client expects; target = the interface that the client wants to call; adaptee = the existing thing with the wrong interface; contract test = one set of tests that every implementation of an interface has to pass"
docs: "functools.cmp_to_key, Python documentation | https://docs.python.org/3/library/functools.html#functools.cmp_to_key; InputStreamReader, Java SE 21 documentation | https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/io/InputStreamReader.html; The GeoJSON Format, RFC 7946 | https://www.rfc-editor.org/rfc/rfc7946"
---
```scene alt="On the wall is a socket with three round holes. Bhola holds a cable with a plug that has two flat pins. Juhi holds a yellow piece between them that has flat holes on one side and round pins on the other."
const g=room({lamp:0}); box(18,66,72,72,'',{fill:'paper',r:8}); circle(54,86,7,{fill:'dark'}); circle(38,114,6,{fill:'dark'}); circle(70,114,6,{fill:'dark'}); text(54,52,'round',{size:15,c:'soft'}); line(132,84,106,84,{c:'ink',w:8}); line(132,112,106,112,{c:'ink',w:8}); box(130,68,64,62,'',{fill:'y',r:8}); box(178,80,12,9,'',{fill:'dark',r:1}); box(178,108,12,9,'',{fill:'dark',r:1}); text(160,54,'adapter',{size:16,b:1,c:'y'}); juhi(238,g,{look:'l',mood:'happy',hr:[184,134]}); line(318,88,292,88,{c:'soft',w:7}); line(318,112,292,112,{c:'soft',w:7}); box(316,74,50,52,'',{fill:'steel',r:8}); text(334,60,'flat',{size:15,c:'soft'}); path('M366 100 C392 104 366 160 398 160',{c:'soft'}); bhola(432,g,{look:'l',mood:'happy',pose:'give'});
```

::: why
Two pieces of code that were written by different people, at different times, will not fit together. That is the normal case. Often you may not change either of them: one belongs to a company, the other is used in forty places and works. But the work itself, *how long does the ride take?*, is the same in both. Only the **form** of the question differs. Translation between two forms is a job of its own, so give it a place of its own. Otherwise it gets done everywhere, a little differently each time.
:::

::: talk
bhola happy: The new map company costs half!
juhi: What do they want to know from us?
bhola: The same as the old one. Where from, where to.
juhi doubt: In which order? And in which units?
:::

## Two maps, one question | the pain | the foreign shape spreads into every caller

Dabba asks a map how long a ride takes. The old one answers in minutes. The new one speaks another dialect:

```py run as=vendors hl="lat1: float, lon1: float || "duration": 612.4 || "NoRoute""
from typing import Any

Point = list[float]


class OldMap:
    def drive(
        self, lat1: float, lon1: float, lat2: float, lon2: float
    ) -> tuple[float, int]:
        """Gives (kilometres, minutes)."""
        return 3.5, 11


class QuickWay:
    def route(self, points: list[Point]) -> dict[str, Any]:
        """Points are [lon, lat], times are in seconds."""
        if not all(-90 <= lat <= 90 for _, lat in points):
            return {"code": "InvalidInput"}
        if any(lat > 60 for _, lat in points):
            return {"code": "NoRoute"}
        return {"code": "Ok", "routes": [{"duration": 612.4}]}


print(OldMap().drive(19.02, 72.85, 19.07, 72.87))
print(QuickWay().route([[72.85, 19.02], [72.87, 19.07]]))
```

The quick way out is an `if vendor == "quickway"` where the ride is asked for. But it is asked for in three places: the promise to the customer, the pay of the rider, the circle in which a kitchen may deliver. Three places learn that this company counts in seconds and puts the longitude first. Look at what has to be translated. It is more than names:

| | Old map | QuickWay | Goes wrong as |
| --- | --- | --- | --- |
| name | `drive` | `route` | an error at once: harmless |
| shape | four numbers | a list of pairs | an error at once: harmless |
| **order** | latitude, longitude | longitude, latitude | a wrong place |
| **unit** | minutes | seconds | "arrives in 612 minutes" |
| **failure** | an exception | a word inside the answer | `KeyError`, far away |

The lower three are dangerous, because the types are right. And the order is no whim of one company: the standard for map data, **GeoJSON**, puts longitude first.

::: gadbad The rider in the sea
Gadbad swaps the two numbers of the Dabba kitchen, latitude 19.07 and longitude 72.87. Where does the rider go? Would a type checker notice? Would the map?
---
To latitude 72.87 and longitude 19.07: into the sea, north of Norway. The type checker sees two `float` and is content. The map sees a legal place, because 72.87 is below 90, and says that there is no road. For a kitchen in Kolkata, longitude 88.4, it is the same. For Tokyo, longitude 139.7, the map would complain about the number. So this bug is loud or quiet *depending on the city*. Two cures: give the pair a type with names, `Place(lat, lon)`, and turn it round in **one** place only.
:::

## One class that translates | the pattern | your interface outside, the foreign one inside

First write down what **you** want to ask, in your own words. That is the **target**. Then one class for each foreign thing.

```class alt="Promise, the client, points to the interface Roads, the target. OldMapRoads and QuickWayRoads implement it. Each holds one foreign class, the adaptee, drawn in grey."
class Promise @0,0 "Promise (client)"
interface Roads @1,0 "Roads (target)"
+ minutes(a, b) -> int
class OldMapRoads @0,1 "OldMapRoads (adapter)" {c=y}
+ minutes(a, b) -> int
class QuickWayRoads @2,1 "QuickWayRoads (adapter)" {c=y}
+ minutes(a, b) -> int
class OldMap @0,2 "OldMap (adaptee)" {c=n}
+ drive(lat1, lon1, ...)
class QuickWay @2,2 "QuickWay (adaptee)" {c=n}
+ route(points)
Promise --> Roads "asks"
OldMapRoads ..|> Roads
QuickWayRoads ..|> Roads
OldMapRoads --> OldMap
QuickWayRoads --> QuickWay
```

```py run after=vendors as=roads type hl="class Roads(Protocol) || [[p.lon, p.lat] || seconds / 60 || raise NoWay"
from dataclasses import dataclass
from math import ceil
from typing import Protocol


@dataclass(frozen=True)
class Place:
    lat: float
    lon: float


class NoWay(Exception):
    """There is no road between these two places."""


class Roads(Protocol):
    def minutes(self, a: Place, b: Place) -> int: ...


class QuickWayRoads:
    def __init__(self, api: QuickWay) -> None:
        self._api = api

    def minutes(self, a: Place, b: Place) -> int:
        answer = self._api.route([[p.lon, p.lat] for p in (a, b)])
        if answer["code"] == "NoRoute":
            raise NoWay(a, b)
        if answer["code"] != "Ok":
            raise RuntimeError(f"map refused: {answer['code']}")
        seconds = answer["routes"][0]["duration"]
        return ceil(seconds / 60)


kitchen, customer = Place(19.02, 72.85), Place(19.07, 72.87)
roads: Roads = QuickWayRoads(QuickWay())
print(roads.minutes(kitchen, customer), "minutes")
```

Names, order, unit and failure: all four are translated in these few lines, and the word *duration* stands nowhere else in the program.

```seq alt="Promise asks the adapter for minutes between two places. The adapter calls route with longitude first and gets 612.4 seconds. It answers 11. In a second call the map says NoRoute, and the adapter raises NoWay."
actors: p "Promise" app, a "QuickWayRoads" gate, q "QuickWay" ext
p -> a: minutes(kitchen, customer)
note a: lon first
a -> q: route([[72.85, 19.02], ...])
q --> a: Ok, 612.4 seconds
note a: up to whole minutes
a --> p: 11
... a customer on an island
p -> a: minutes(kitchen, island)
a -> q: route(...)
q --> a: code: NoRoute
a --> p: error: NoWay
```

An adapter that **holds** the foreign object, as here, is an **object adapter**. The book also has the **class adapter**, which inherits from both sides. It saves one attribute, and then every method of the foreign class is visible on your object too. So hold it.

## One test for all of them | the contract | same questions to every adapter, same answers

Your code now trusts that all `Roads` mean the same. A type checker compares the shapes, not the meaning: an adapter that forgets to divide by 60 has a perfect shape. So write the promise down as a **contract test**, once, and run it against each adapter.

```py run after=roads as=both hl="for roads in (OldMapRoads"
class OldMapRoads:
    def __init__(self, api: OldMap) -> None:
        self._api = api

    def minutes(self, a: Place, b: Place) -> int:
        _km, minutes = self._api.drive(a.lat, a.lon, b.lat, b.lon)
        return minutes


def check(roads: Roads) -> None:
    ride = roads.minutes(kitchen, customer)
    assert 5 <= ride <= 40, f"{ride} is no city ride in minutes"
    print("ok", type(roads).__name__)


for roads in (OldMapRoads(OldMap()), QuickWayRoads(QuickWay())):
    check(roads)
```

Run it against the real service too, once a night. Foreign interfaces change without asking you, and then the test turns red in one file, not the customer in the app.

## In your standard library | in the wild | bytes to letters, comparison to key

**Java** has a class whose whole job is this. `InputStreamReader` reads *bytes* from a stream and offers *characters*. Python's `io.TextIOWrapper` is the same thing, and `open()` gives you one when you open a file as text.

A finer example is `functools.cmp_to_key`. Old code compares **two** things and says less, equal or greater. Python's `sorted` wants a **key** for one thing. How do you make a key out of a comparison?

::: predict The biggest number
Put the numbers 3, 34, 9 and 5 next to each other so that the number is as big as possible. No key for a single number does it, a comparison of two does: which order is larger, `a + b` or `b + a`? What is printed?
```py run hl="key=Key || def __lt__"
class Key:
    def __init__(self, text: str) -> None:
        self.text = text

    def __lt__(self, other: "Key") -> bool:
        return better(self.text, other.text) < 0


def better(a: str, b: str) -> int:
    """Below 0 when a should stand first."""
    return int(b + a) - int(a + b)


print("".join(sorted(["3", "34", "9", "5"], key=Key)))
```
---
The result is 95343. `sorted` asks only one question of its keys: *is this one smaller?* `Key` answers it by calling the comparison. It is an adapter from "a function of two things" to "an object that can be compared". `cmp_to_key(better)` does the same for you: in Python's source it is a class called `K` with one such method for each of the signs <, >, ==, <= and >=.
:::

If the target is one function, an adapter can be **one function** too: `lambda a, b: old.drive(a.lat, a.lon, b.lat, b.lon)[1]`. You need the class when there is something to remember (a key, a connection) or more than one method.

## What an adapter must not do | the limit | translate only: no rules, no leaks

::: trap The foreign words leak out
The adapter returns the raw answer "because somebody may need the rest". Two weeks later somebody reads `answer["routes"][0]["legs"]` on a page, and the next company is again a change in ten places. Exceptions leak in the same way: a caller that catches `quickway.HttpError` has imported QuickWay. Nothing of the foreign side may pass, in either direction: no types, no units, no exceptions.
:::

The second danger is good intentions: "while we are here, add five minutes when it rains." That is a rule of Dabba. Hidden in an adapter, it disappears with the company. An adapter is boring. If it is interesting to read, part of it belongs elsewhere.

And be honest about what cannot be translated. If your interface promises traffic and the old map knows none, the adapter should say so, not invent a number.

::: bhola Cheap, but not on Mondays
"The new one is half the price. But last Monday it did not answer for an hour! Then take the old one." Who has to know about that? Add it without opening the promise, the pay or the two adapters.
---
```py run after=both hl="class FirstThatAnswers"
class FirstThatAnswers:
    def __init__(self, first: Roads, then: Roads) -> None:
        self._first, self._then = first, then

    def minutes(self, a: Place, b: Place) -> int:
        try:
            return self._first.minutes(a, b)
        except NoWay:
            raise
        except Exception:
            return self._then.minutes(a, b)


class Down(QuickWay):
    def route(self, points: list[Point]) -> dict[str, Any]:
        raise TimeoutError


new, old = QuickWayRoads(Down()), OldMapRoads(OldMap())
print(FirstThatAnswers(new, old).minutes(kitchen, customer))
```
One new class with the same shape as the others. This works only **because** both adapters speak minutes and raise the same `NoWay`. That "no road" is a true answer and not a breakdown, so there is no reason to ask the second map. (Catching every `Exception` keeps the example short, but it also hides your own mistakes. A real adapter turns the timeout into an error of yours, and you catch only that one.) In production, also count the failures and stop asking for a while: that is a [circuit breaker](@circuit-breakers).
:::

::: trade The foreign shape does not fit. What now?
- Call it directly | no extra class, all its abilities | its words are in your code | one place, a stable library, no plan to swap: nobody wraps `json`
- An adapter | the rest never learns the foreign language, tests need no network | one more jump, and only what your interface offers can be used | services you pay for, or may replace
- Change one of the two sides | the best fit, nothing in between | you must own it, and all its callers | both sides are yours
- Copy the foreign data model into your own | quick at first | their next version is your problem | rarely a good idea
:::

It is confused with three neighbours. An adapter changes the **shape** and keeps the meaning. A [decorator](@decorator) keeps the shape and adds behaviour. A [proxy](@proxy) keeps the shape and controls the way to the thing. A [facade](@facade) offers a new, smaller shape for many things, because the old ones are too many, and not because a client demands that shape.

::: draw The scale that speaks
Bhola buys a kitchen scale. Its driver has one method, `read() -> str`, which gives text such as `"ST  1.250 kg"`, or `"US  0.310 kg"` while the pointer still moves (*unstable*). Your code wants `Scale.grams() -> int`. Draw the classes with their roles. What are the translations, and what do you do with `US`?
---
```class alt="Portioning points to the interface Scale with grams. DriverScale implements it and holds the ScaleDriver, whose read gives text."
class Portioning @0,0 "Portioning (client)"
interface Scale @1,0 "Scale (target)"
+ grams() -> int
class DriverScale @1,1 "DriverScale (adapter)" {c=y}
- driver: ScaleDriver
+ grams() -> int
class ScaleDriver @0,1 "ScaleDriver (adaptee)" {c=n}
+ read() -> str
Portioning --> Scale "asks"
DriverScale ..|> Scale
DriverScale --> ScaleDriver
```
Text to number, kilogram to gram (with whole numbers, not with 1.25 × 1000 in floating point). And `US` needs a decision: read again a few times, then raise an error of **your own**, for example `NotStill`. If you returned the shaky number, the danger would have passed through the adapter unseen.
:::

::: quiz An adapter for a new payment company passes the type checker. Which mistake can still be inside?
- [ ] A missing method
- [ ] A parameter with the wrong name
- [x] It hands over rupees where the company expects paise
---
Both are numbers, so the shape is right and the meaning is wrong. Units, order and failures are the real work of an adapter, and only a test against the promise finds them.
:::
