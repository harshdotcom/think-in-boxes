---
title: "Design an elevator system"
key: Elevators
lead: "People press buttons on twenty floors, and three cars must decide who goes where. The code of one car fits on half a page. The thinking behind it, which stop comes next and which car answers, is what this lesson is about."
hook: "Three floors want the same car, and it can go in one direction only. Somebody will wait. The question is how long, and whether we can promise an end."
links: "state: moving, standing, doors open; strategy: the rule for the next stop is a part you can swap; queueing: why the morning is so much worse than the average; o-vending: another machine that lives from events; load-balancing: which of several equal helpers gets the next job"
terms: "hall call = a press on the floor, with a direction but without a goal; car call = a press inside the car, a goal; LOOK = go on in one direction while somebody calls ahead, then turn; starvation = a request that is never served because others keep getting in first; dispatcher = the part that decides which car answers; destination dispatch = passengers type their goal before they get in"
docs: "Hard disk drives, on scheduling and starvation, Operating Systems: Three Easy Pieces | https://pages.cs.wisc.edu/~remzi/OSTEP/file-disks.pdf; Marginalizing out future passengers in group elevator control, Nikovski and Brand, 2003 | https://arxiv.org/abs/1212.2499"
---
```scene alt="A shaft with three floors. On the top floor and the bottom floor somebody waits and waves. The car hangs in the middle with Juhi in it, who looks up and down and cannot decide."
const g=room({y:246,lamp:0}); box(182,14,116,232,'',{fill:'dark',r:3}); line(20,92,182,92,{c:'steel',w:4}); line(298,170,460,170,{c:'steel',w:4}); line(240,14,240,84,{c:'steel',w:3}); box(190,84,100,96,'',{fill:'steel',r:4}); box(198,92,84,80,'',{fill:'y',r:3}); juhi(240,172,{look:'l',mood:'doubt',k:.58}); person(100,92,{i:0,look:'r',pose:'wave',mood:'happy',k:.6}); person(392,170,{i:3,look:'l',pose:'wave',mood:'angry',k:.7}); person(76,g,{i:2,look:'r',pose:'wave',mood:'happy',k:.7}); arrow([318,58],[318,22],{c:'g',w:4}); arrow([164,190],[164,228],{c:'g',w:4}); text(392,60,'who first?',{size:19,b:1});
```

::: why
A car is a machine that can be in one place, and moving it takes seconds. Every second spent on one person is a second of waiting for all the others. If calls are answered in the order in which they came, the car runs from top to bottom and back, past people who stand at the door. If it always goes to the nearest call, it can forget someone far away **for ever**. So we need a rule that uses each trip well *and* guarantees that nobody is forgotten. The same question returns wherever one worker serves many places: a disk arm, a delivery scooter, a warehouse robot.
:::

::: talk
bhola: Three lifts, twenty floors, and at one o'clock everybody wants my lunch.
juhi: Which car should come when you press?
bhola: The nearest!
juhi think: Even if it is going the other way, and full of people?
:::

## Ask, then say what is out | ask | two kinds of buttons, and only one tells the goal

| Question | Answer | What follows |
| --- | --- | --- |
| Which buttons? | in the hall *up* and *down*, in the car the floors | two kinds of calls with different knowledge |
| How large? | 3 cars, 20 floors | a call can be looked at from all sides in no time |
| What is good? | short waits, and nobody forgotten | measure the average **and** the longest wait |
| How fast is a car? | 2 s for a floor, 6 s for a stop | assumptions, given as numbers to the code |
| May a car turn with people inside? | never away from their floor | the rule must know who is inside |
| **Left out** | the motor, the weight of the car, the emergency brake | |

The first line is the most useful one. A **hall call** says "I am on 7 and want to go down". It does not say how far. A **car call** says "I want to go to 3", and it comes only when the person is inside. The program has to decide with half of the knowledge.

Safety is left out **and said aloud**. That a car can't move with open doors is guaranteed by a switch in the hardware. Our code follows the same rule, but nobody's life may hang on it.

## Which stop is next? | the rule | go on while somebody is ahead, then turn

One car stands at floor 4 and has come from below. Four calls came, in this order: 9, 1, 8, 2.

```chart x="floors travelled" y="floor" max=10 xmax=28 h=270 alt="In the order of the calls the car zigzags between 9, 1, 8 and 2 and travels 26 floors. With LOOK it goes up to 8 and 9 and then down to 2 and 1, 13 floors."
line r: 0,4 5,9 13,1 20,8 26,2 "order of the calls"
line g: 0,4 4,8 5,9 12,2 13,1 "LOOK"
```

26 floors against 13, for the same four people. The green rule is called **LOOK**: go on in your direction as long as somebody calls *ahead*, then turn. (Its older brother **SCAN** drives to the very last floor each time before it turns.)

::: sim lift Call the lift yourself
Press floors in a zigzag order and compare the three rules. Then press floors that lie next to each other. When does the order of the calls do well, and what does SCAN pay for touching the ends?
:::

::: predict Always the nearest
"Even better: always go to the **nearest** call. That can't be beaten." The car stands at floor 2. On floors 1 to 4 somebody presses every few seconds, because lunch is served there. One person waits on floor 15. What happens?
---
```py run type hl="def nearest || def look || ahead or calls"
import random
from collections.abc import Callable

type Rule = Callable[[int, int, set[int]], int]


def nearest(floor: int, way: int, calls: set[int]) -> int:
    return min(calls, key=lambda call: abs(call - floor))


def look(floor: int, way: int, calls: set[int]) -> int:
    ahead = {call for call in calls if (call - floor) * way > 0}
    return nearest(floor, way, ahead or calls)


def served_after(rule: Rule, target: int, limit: int = 100_000) -> int | None:
    chance, floor, way, calls = random.Random(1), 2, 1, {target}
    for step in range(limit):
        if step % 3 == 0:
            calls.add(chance.randint(1, 4))
        calls.discard(floor)
        if target not in calls:
            return step
        if calls:
            way = 1 if rule(floor, way, calls) > floor else -1
            floor += way
    return None


print("nearest:", served_after(nearest, 15))
print("LOOK:   ", served_after(look, 15))
```

After 100,000 steps the person on 15 is still there. This is **starvation**. Each single decision was the best one, and the sum of them is cruel. LOOK cannot do that: once it goes up, nobody below can call it back. Disk arms had exactly this trouble, and the textbook of Remzi and Andrea Arpaci-Dusseau calls the cure by its old nickname, the *elevator* algorithm.
:::

## One car, half a page | the car | it stands, moves or has open doors, never two at once

```state alt="A car waits, goes up, goes down or has its doors open. A call leads from waiting to going. Reaching a stop leads to doors open. From there it goes on or waits." gx=130 gy=60
[*] @0,1
w: state "Waits" @1,1
u: state "Goes up" @2.2,0
d: state "Goes down" @2.2,2
o: state "Doors open" "3 ticks" @3.4,1 {c=y}
[*] -> w
w -> u "call above" {vh}
w -> d "call below" {vh}
u -> o "a stop here" {from=r to=t}
o -> u "calls above" {from=l to=b}
d -> o "a stop here" {from=r to=b}
o -> d "calls below" {from=l to=t}
o -> w "no calls" {from=l to=r}
```

Now the rule meets the two kinds of buttons. Going up, a car should stop for those who want **up** and drive past those who want down. It picks them up on the way back, when it is going where they go.

```py run as=car hl="def _ahead || way = -way || if self.floor in here"
from dataclasses import dataclass, field

UP, DOWN = 1, -1
STOP = 3  # ticks for a stop; a tick is 2 s, the time for one floor


@dataclass
class Car:
    name: str
    floor: int = 0
    way: int = 0  # UP, DOWN or 0
    doors: int = 0  # ticks until they are shut
    inside: set[int] = field(default_factory=set)
    hall: dict[int, set[int]] = field(
        default_factory=lambda: {UP: set(), DOWN: set()}
    )

    def _ahead(self, way: int) -> bool:
        calls = self.inside | self.hall[UP] | self.hall[DOWN]
        return any((call - self.floor) * way > 0 for call in calls)

    def tick(self) -> bool:
        """One step. True if the doors open now."""
        if self.doors > 0:
            self.doors -= 1
            return False
        way = self.way or UP
        if not self._ahead(way) and self.floor not in self.hall[way]:
            way = -way
        here = self.inside | self.hall[way]
        if self.floor in here:
            self.inside.discard(self.floor)
            self.hall[way].discard(self.floor)
            self.way, self.doors = way, STOP - 1  # this tick counts
            return True
        self.way = way if self._ahead(way) else 0
        self.floor += self.way
        return False


car = Car("A", floor=2, way=UP, inside={6})
car.hall[UP].add(4)
car.hall[DOWN] |= {5, 9}
stops = []
while car.way or car.doors:
    if car.tick():
        stops.append(f"{car.floor}{'up' if car.way == UP else 'down'}")
print(stops)
```

Follow it: past 5 on the way up, because that person wants down. On 9 nobody is ahead any more, so the car turns **before** it opens, and the arrow over the door shows *down* when the person looks at it. Then 5.

Where is the state? `doors` and `way` together hold it, and no combination of them is forbidden, so no enum is needed. And there is no motor, no clock and no thread in this class. That will pay off in a minute.

## Which car comes? | the dispatcher | ask a copy of each car how long it would take

```class alt="Building owns cars and asks a Dispatcher, which has two implementations: Closest and Soonest. A Car has floor, way and calls." gx=90 gy=85
class Building @0,0
- cars: list[Car]
+ press(floor, way)
+ run(people) -> waits
class Car @0,1
+ floor: int
+ way: int
+ inside: set[int]
+ hall: dict[int, set[int]]
+ tick() -> bool
interface Dispatcher @1.5,0
+ choose(cars, floor, way) -> Car
class Closest @1,1
class Soonest @2,1
Building *-- Car {a=1 b=1..*}
Building --> Dispatcher "asks"
Closest ..|> Dispatcher
Soonest ..|> Dispatcher
```

"The nearest car" is Bhola's first idea and the first idea of most people. But a car one floor below you that is on its way down is *far* away. What you want is the car that is there **soonest**. How do you calculate this, with all its stops and turns? You don't. You already have a program that knows how a car moves. **Copy the car, let the copy run, and count.**

```py run as=group after=car hl="ghost = deepcopy(car) || while not (ghost.tick()"
from copy import deepcopy
from typing import Protocol


class Dispatcher(Protocol):
    def choose(self, cars: list[Car], floor: int, way: int) -> Car: ...


class Closest:
    def choose(self, cars: list[Car], floor: int, way: int) -> Car:
        return min(cars, key=lambda car: abs(car.floor - floor))


def ticks_until(car: Car, floor: int, way: int) -> int:
    ghost = deepcopy(car)
    ghost.hall[way].add(floor)
    ticks = 1
    while not (ghost.tick() and ghost.floor == floor and ghost.way == way):
        ticks += 1
    return ticks


class Soonest:
    def choose(self, cars: list[Car], floor: int, way: int) -> Car:
        return min(cars, key=lambda car: ticks_until(car, floor, way))


a = Car("A", floor=8, way=UP, inside={12, 15, 19})
b = Car("B", floor=2)
for rule in Closest(), Soonest():
    print(type(rule).__name__, "sends", rule.choose([a, b], 7, DOWN).name)
print("A needs", ticks_until(a, 7, DOWN), " B needs", ticks_until(b, 7, DOWN))
```

This works only because `Car` is a plain object without a motor in it. If `tick` had moved real steel, you could not ask *what if*. A [pure core](@testable) is good for more than tests.

The estimate is not the truth. Nobody knows who will press next, and passengers who get in will press floors of their own. Nikovski and Brand (2003) show that in the morning rush the people who have **not come yet** can matter more for the waits than those who have pressed, and that a controller which calculates with them does much better.

::: draw One press in the hall
You press *down* on floor 7. Car A is on 8 on its way up, car B waits on 2. Draw the sequence from the button to the open door. Who asks whom? What does the button know, and what does it never learn?
---
```seq alt="The button tells the building floor 7 down. The building asks the dispatcher, which lets copies of A and B run and chooses B. The call goes to B, B ticks until it opens its doors at 7."
actors: h "Button on 7" client, b "Building" app, d "Dispatcher" tool, c "Car B" app
h -> b: press(7, DOWN)
b -> d: choose(cars, 7, DOWN)
d -> d: run a copy of A: 33 ticks
d -> d: run a copy of B: 6 ticks
d --> b: car B
b -> c: hall[DOWN].add(7)
loop each tick
b -> c: tick()
c --> b: doors open? not yet
end
c --> b: True, on 7, going down
b ->> h: light off
```
The button knows floor and direction. It never learns which car was chosen, and it needs no answer.
:::

## Let a thousand people ride | the test | everybody arrives, and two numbers to compare

A design like this cannot be judged by looking at it. Build the house around it, let people come by chance, and measure. The same run is the test: **everyone must arrive**.

```py run as=house after=group hl="class Building || self.rule.choose || if not people and not waiting"
import random
from statistics import mean


@dataclass(frozen=True)
class Person:
    born: int  # the tick in which they press
    start: int
    goal: int

    @property
    def way(self) -> int:
        return UP if self.goal > self.start else DOWN


class Building:
    def __init__(self, cars: list[Car], rule: Dispatcher) -> None:
        self.cars, self.rule = cars, rule

    def press(self, floor: int, way: int) -> None:
        if not any(floor in car.hall[way] for car in self.cars):
            self.rule.choose(self.cars, floor, way).hall[way].add(floor)

    def run(self, people: list[Person], limit: int = 50_000) -> list[int]:
        waiting: list[Person] = []
        waits: list[int] = []
        for now in range(limit):
            while people and people[0].born <= now:
                waiting.append(people[0])
                self.press(people[0].start, people[0].way)
                people = people[1:]
            for car in self.cars:
                if car.tick():
                    here = (car.floor, car.way)
                    enter = [p for p in waiting if (p.start, p.way) == here]
                    waiting = [p for p in waiting if p not in enter]
                    car.inside |= {p.goal for p in enter}
                    waits += [2 * (now - p.born) for p in enter]
            if not people and not waiting and not any(
                car.inside for car in self.cars
            ):
                return waits
        raise AssertionError("not everybody has arrived")


def crowd(count: int, every: int, lobby: float, seed: int) -> list[Person]:
    chance, out = random.Random(seed), []
    for n in range(count):
        start = 0 if chance.random() < lobby else chance.randrange(1, 20)
        goal = chance.choice([f for f in range(20) if f != start])
        out.append(Person(n * every, start, goal))
    return out


def report(
    name: str, make: type[Car], rule: Dispatcher, lobby: float, every: int = 5
) -> None:
    house = Building([make(c) for c in "ABC"], rule)
    waits = house.run(crowd(1000, every, lobby, seed=7))
    print(f"{name:10} {mean(waits):4.0f} s on average, longest {max(waits)} s")


if __name__ == "__main__":
    report("closest", Car, Closest(), lobby=0.1)
    report("soonest", Car, Soonest(), lobby=0.1)
```

A thousand people, one every ten seconds. Both rules bring everybody to their floor. If a car forgot someone, the run would end in the `AssertionError`.

::: note What this little world leaves out
Cars are never full here, people press at once and get in in no time. The numbers are good for comparing two rules in the **same** world. They say nothing about your office tower.
:::

::: gadbad One finger on the button
Gadbad stands on floor 0 and presses *up* each time the doors have shut. In the car is somebody who wants to go to 9. LOOK never forgets anyone, you said. Does it hold?
---
```py run after=car hl="car.hall[UP].add(0)"
car = Car("A", inside={9})
for _ in range(10_000):
    if not car.doors:
        car.hall[UP].add(0)
    car.tick()
print("after 10,000 ticks the car is on floor", car.floor)
```

The car opens again and again and never leaves. LOOK promises an end only if each **stop** has an end. The cure is one more rule: a car that has opened here once and has somebody to take further goes now, and whoever still presses waits for the next one. At a busy lobby nobody needs to be evil for this. A steady stream of polite colleagues is enough.
:::

::: bhola Nine o'clock
"In the morning they all stand in the lobby, and my three lifts are asleep on floor 14, where the last one got out!" What has to change?
---
A car without work has a choice: stay, or go where the next call is likely. That is a wish about **one state**, *waits*, so it is one small class:

```py run after=house hl="class HomeCar"
class HomeCar(Car):
    def tick(self) -> bool:
        opened = super().tick()
        if not (opened or self.way or self.doors) and self.floor > 0:
            self.floor -= 1  # nobody calls: back to the lobby
        return opened


for name, every in ("half past eight", 10), ("nine", 4):
    print(f"{name}, one person every {2 * every} s")
    report("  stay", Car, Soonest(), lobby=0.9, every=every)
    report("  go home", HomeCar, Soonest(), lobby=0.9, every=every)
```

At half past eight the gain is large. At nine the average hardly moves, because a car is seldom without work, and a rule for idle cars has little to do. A wish can be right and still not help at the hour for which it was made, so measure.

`Building` and the rules did not change, and `Soonest` even estimates the new car correctly, because it asks a **copy of whatever car there is**. In the evening the best place is another one. Then *home* becomes a rule of its own, and real systems switch it by the clock or by what they measure.
:::

## What they may ask next | defend | full cars, typed goals, fire, and threads

::: ask What if the car is full?
A scale in the floor knows the weight. A full car stops only for `inside` and drives past all hall calls. The calls it cannot answer must go back to the dispatcher and be given to somebody else, or people see a full car, and then nothing for a long time. So `hall` calls are not promises. They can be taken away again.
:::

::: ask Some towers have a keypad in the lobby instead of two buttons. What does it change?
This is **destination dispatch**: you type 14, and the screen says "car B". Now the goal is known *before* anybody gets in, and people with the same goal can be put together, so each car makes fewer stops. In our code `press` gets a goal, `ticks_until` runs the ghost to the goal and not only to your floor. The price: whoever doesn't type, but walks in behind a colleague, is invisible to the plan.
:::

::: ask There is a fire alarm.
A mode that outranks all others: drop every call, go to the exit floor without stopping, open the doors, stay there. It is a new state with one way out, a key in the hand of the fire brigade. It must not be one more `if` in the middle of `tick`. Put it first, or give the car [another state object](@state).
:::

::: ask Buttons are pressed at any time. Where are the threads and the locks?
Let the buttons put events into [a queue](@producer-consumer), and let **one** loop own all cars: take the events, tick each car, sleep until the next tick. Then `Car` needs no lock, because one thread touches it. A lock would also work, but one loop is easier to reason about, and 2 seconds are an eternity for a processor.
:::

::: quiz Why can the rule "always the nearest call" be worse than LOOK, although each single trip is shorter?
- [ ] Because it needs more time to calculate the nearest call
- [x] Because new calls nearby can put off a call far away again and again
- [ ] Because it always drives to the last floor before it turns
---
Nothing limits how often somebody else can be nearer. LOOK has such a limit: in each sweep every call ahead gets its turn. A scheduler needs a promise about the longest wait, not only a good average.
:::
