---
title: "Capstone: all of Dabba, for ten cities"
key: Capstone
lead: "Now you design the whole company. One plan for the city, one box in running code, one feature with a model in it. Five stages, each with a task, a checklist and a complete solution to compare with."
hook: "All the boxes you have met stand in one line behind Juhi. This time she gives you the pencil."
links: "hld-method: the walk for stages one to three; lld-method: the walk for stage four; regions: how a city becomes a small world; a-eta: a model with two prices, as in stage five; what-next: where to go from here"
terms: "newsvendor problem = how much to make when making too much and too little have different prices; censored data = data in which the true value is cut off, as sales are when the pot is empty; cheapest insertion = put the new stop where it costs the least extra time"
docs: "The C4 model for visualising software architecture, Simon Brown | https://c4model.com/; The Newsvendor Inventory Problem, MIT OpenCourseWare, 2014 | https://ocw.mit.edu/courses/15-772j-d-lab-supply-chains-fall-2014/6952be57b43aa185119c6f114908bcc5_MIT15_772JF14_Newsboy.pdf"
wide: 1
---
```scene alt="At night, Gate, Hands, Sticky, Ledger and Maybe stand in a row before the city. In front Juhi holds out a big yellow pencil to the reader and says: Your turn." h=280
const g=night({y:228,moon:440}); gate(52,g,{k:.82,mood:'happy'}); hands(132,g,{k:.85,mood:'happy'}); sticky(200,g,{k:.85,mood:'proud'}); ledger(268,g,{k:.85,mood:'calm'}); maybe(425,g,{k:.85,mood:'happy',look:'l'}); juhi(345,g,{look:'l',mood:'happy',pose:'up',say:'Your turn!',sx:-6,hold:0}); line(318,g-96,300,g-150,{c:'y',w:9}); line(300,g-150,297,g-160,{c:'dark',w:5});
```

::: why
Each lesson gave you a small problem with its solution nearby. Work is different: many problems at once, and nobody says which lesson they belong to. Putting things together is a skill of its own, because the good answers *disturb each other*. A cache makes menus quick and prices old. A line protects the kitchen and hides that it is overloaded. You learn to feel this only when the whole thing lies on your own table.
:::

## Five stages | the plan | one evening each, then compare, then points

Do not do this in one sitting. One stage is one evening of one to two hours. Keep all your sheets: at the end you give points, and in half a year you will want to see them again.

```time alt="Five evenings: stage one, ask and count; stage two, the city plan; stage three, break it; stage four, one box in code; stage five, one guess." unit=h max=8
"1 Ask, count" 0..1 "1 h" y
"2 City plan" 1..3 "2 h" b
"3 Break it" 3..4 "1 h" r
"4 One box" 4..6 "2 h" g
"5 One guess" 6..7.5 "1.5 h" m
```

This is what Bhola tells you:

::: talk
bhola proud: Ten cities! 20,000 kitchens, 100,000 riders, four million lunches a day.
bhola: You see the menu, you order, you pay. The kitchen cooks. The rider brings it, warm, when I promised it.
bhola worried: And in the evening I throw away so much rice. Can the machine not tell the kitchens how much to cook?
gadbad grin: I will be in all ten cities too.
:::

::: exercise Stage 1: ask and count
Write down: the three or four things the system does; five promises with numbers; what you leave out. Then the sums for orders, reads, rider positions and storage. End with one sentence: *what do the numbers say?*
---
**Does:** show menus, take a paid order, tell the kitchen, bring the food, and show where it is. **Left out:** wages, complaints, the kitchens' own shopping.

**Promises:** a paid order is never lost. Nobody pays twice. A confirmation within 2 seconds for 99 of 100. A city that fails does not take the others with it. 95 of 100 lunches arrive inside the promised window.

```py run
orders, reads = 1_000, 50_000  # a second at the peak
riders, every = 100_000, 4  # one position every 4 seconds
day = 4_000_000

print(f"positions   {riders / every:>8,.0f} a second")
print(f"reads/order {reads / orders:>8,.0f}")
print(f"one city    {orders / 10:>8,.0f} orders a second")
print(f"orders kept {day * 365 * 2 / 1e9:>8.1f} TB a year at 2 kB each")
print(f"positions   {riders / every * 100 / 1e6:>8.1f} MB a second")
```

*The orders are few and precious. The menus are many and may be old. The positions are the most frequent writes, and each is worthless after four seconds.* Three kinds of data, so three ways to keep them. And: a lunch never leaves its city. That is the most useful sentence of the whole project.
:::

## Stage 2: the plan of the city | the city | a city is a small world, menus and money are shared

::: draw Two hours: the big drawing
First one small drawing: the system as **one** box, with the people and companies around it. Then open the box. Go order by order, not technology by technology. Mark which boxes exist once and which exist **once for each city**. Then draw one order from the tap to the kitchen as a sequence.
---
First the one box. Simon Brown's **C4 model** calls this the first level, *software systems*, and the second drawing the level of *containers*:

```arch alt="Dabba as one box in the middle. Around it: customers, kitchens and riders, the payment company, the map company, and the message company."
c: person "Customers" "4 million a day" @0,0
k: person "Kitchens" "20,000" @0,1
r: person "Riders" "100,000" @0,2
d: app "Dabba" "ten cities" @1.5,1 {c=y}
p: ext "Payment company" @3,0
m: ext "Maps" @3,1
s: ext "Text messages" @3,2
c <-> d "order"
k <-> d "cook"
r <-> d "bring"
d -> p "charge, refund"
d -> m "travel times"
d -> s "tell people"
```

Now open it:

```arch alt="The design grows in six steps: the order path, menus from nearby copies, a log of order events, riders and dispatch, a wall around each city, and learning from the past."
step "The precious road: an order is written before the money is asked for, and only then confirmed."
u: client "Customer app" @0,1
g: gate "Gate" "who, how often" @1,1
o*3: app "Order service" "keeps nothing" @2,1
d: db "Ledger" "orders" @3,1
p: ext "Payment\ncompany" @3,0
u -> g
g -> o
o -> d "write first"
o -> p "then charge" {from=t to=l}
step "The busy road: 50 of 51 questions are about menus. Copies nearby answer them, and may be a minute old. The price is checked again at the order."
n: cdn "Copies nearby" "menus, pictures" @0,0
m: app "Menu service" "with its own store" @1,0
u -> n
n -> m "if missing"
step "What happened to an order is told once, in a log. Kitchen and messages read it, and may be away for a while."
q: log "Order events" "from the outbox" @3,2
k: client "Kitchen app" @4,2
t: worker "Messenger" "app, text" @4,1
d ~> q
q ~> k
q ~> t
step "The fleeting road: positions stay in memory only. Dispatch reads them, and the new orders, and makes trips."
r: client "Rider app" @1,3
y: cache "Positions" "newest only" @2,3
x: app "Dispatch" "makes trips" @2,2 {c=y}
r -> y "every 4 s"
x -> r "your trip" {from=l to=t}
y -> x
q -> x
step "Everything on the way of one lunch exists once for each city. A failure in Pune is a failure in Pune."
group "each city" : o d q y x
step "All events go into a history too. At night a model learns from it how much each kitchen will need."
h: store "History" "all events" @3,4
w: model "Portions" "at night" @4,4
q ~> h
h -> w
w -> k "tomorrow: 107"
```

And one order:

```seq alt="The app sends an order with a key. The order service asks the menu for the price, stores the order as paying together with its key, charges, stores paid together with an event, and confirms. The event goes to the kitchen later."
actors: a "Customer app" client, o "Order service" app, d "Ledger" db, p "Payment company" ext, k "Kitchen app" client
a -> o: order, key 5f3c, total 280
o -> o: is 280 still the price?
o -> d: save "paying", key 5f3c
alt the key is known
d --> o: here is the answer from before
else it is new
o -> p: charge 280, key 5f3c
p --> o: paid
o -> d: "paid" and the event, together
o --> a: confirmed
d ->> k: new order, by the log
end
```

| Look at your drawing | Why it matters |
| --- | --- |
| Is there an order in the store before the money moves? | otherwise money without an order |
| Are positions and orders in different stores? | one is worthless in seconds, one must live for years |
| Can the kitchen's tablet be off without an order failing? | it will be off |
| Does a customer's key reach the payment company? | nobody pays twice |
| Can you say for each box whether it is once or ten times there? | the walls between the cities |
| Did you write down who **owns** each piece of data? | two writers, two truths |
:::

::: trade What do the ten cities share?
- Nothing: ten complete copies | a failure stays small, a new version can go to one city first | ten times the running costs of the small parts; customers have ten accounts | the cities belong to different companies
- Orders apart, accounts and menus and payments together | small failures for the thing that hurts most | the shared parts can still stop all ten | the solution above
- All in one large system | one of everything, little to run | one bad minute is everybody's bad minute; the largest store must be split anyway | one to three cities
:::

## Stage 3: let Gadbad in | the bad day | one failure at a time, and say what the customer sees

::: gadbad Three cables at noon
One hour. It is 13:00. I do three things, one after the other. **One:** the payment company answers in 30 seconds and not in one. **Two:** the machine with Pune's orders dies. **Three:** a new version of the menu service shows all prices as zero. For each: what does a customer see, what holds, and what did you forget?
---
**One, the slow payment.** The danger is not the slow customer, it is the crowd. With 100 orders a second in a city and 30 seconds each, 3,000 requests hang at the same time and use up all the servers. So: a time limit of a few seconds, a [breaker](@circuit-breakers), and the state "paying" that already exists. The customer sees: "We are checking your payment, lunch is reserved." A watcher asks later with the same key.

**Two, Pune's store.** A standby takes over in perhaps half a minute. Confirmed orders are there if the copy was written **before** the confirmation, and that costs each order some milliseconds. Nine cities notice nothing. For that half minute Pune can read menus and not order. Is that said on the screen, or does a wheel turn?

**Three, the free lunch.** All machines are healthy, all lights are green. What saves you is that the order service checks the price again, against the same broken service... and so it does not save you. Did you see it? What helps: a rule in the menu store that a price is above zero, a new version in **one city first**, and an alarm on *money for each order*, not only on errors. The worst failures are the ones where everything works.
:::

## Stage 4: one box in code | dispatch | several lunches, one rider, every promise kept

Open the yellow box. A rider can carry four dabbas. Orders from one kitchen go to different houses. If one rider takes three on one round, two others are free. But a round takes longer, and each lunch has a promised minute.

::: exercise Two hours: the box "Dispatch"
Given: a kitchen, the minute at which the food is ready, and a list of drops (order, place, promised minute). Wanted: a list of trips. Find the rule that must never break. Draw the classes, write them, and write a test that does not know the right answer but knows the **laws**.
---
The rule: *no lunch is made late by being put together with another one.* It belongs to the trip, because only the trip knows the order of its stops. Travel time is a guess of its own, so it sits behind an interface.

```class alt="Planner makes Trips from Drops and asks Travel for minutes. City grid implements Travel. A Trip has one to four Drops." gx=70
class Planner @0,0
- travel: Travel
- room: int
+ plan(kitchen, ready, drops) -> list[Trip]
class Trip @1,0 {c=y}
+ start: Place
+ leaves: int
+ drops: list of Drop
+ arrivals(travel)
+ keeps(travel) -> bool
+ with_at(drop, position) -> Trip
class Drop @2,0
+ order: int
+ place: Place
+ promised: int
interface Travel @0.5,1
+ minutes(a, b) -> int
class Grid @1.7,1
- pace: int
Planner ..> Trip "makes"
Trip o-- Drop {a=1 b=1..4}
Planner --> Travel {from=b to=t}
Grid ..|> Travel
```

```py run as=dispatch hl="def keeps || .keeps(self._travel) || options"
from dataclasses import dataclass, replace
from itertools import pairwise
from typing import Protocol

type Place = tuple[int, int]


class Travel(Protocol):
    def minutes(self, a: Place, b: Place) -> int: ...


@dataclass(frozen=True)
class Grid:
    """Streets like a chess board. In real life: the map company."""

    pace: int = 2

    def minutes(self, a: Place, b: Place) -> int:
        return self.pace * (abs(a[0] - b[0]) + abs(a[1] - b[1]))


@dataclass(frozen=True)
class Drop:
    order: int
    place: Place
    promised: int


@dataclass(frozen=True)
class Trip:
    start: Place
    leaves: int
    drops: tuple[Drop, ...]

    def arrivals(self, travel: Travel) -> list[int]:
        stops = [self.start, *(drop.place for drop in self.drops)]
        now, times = self.leaves, []
        for a, b in pairwise(stops):
            now += travel.minutes(a, b)
            times.append(now)
        return times

    def keeps(self, travel: Travel) -> bool:
        times = self.arrivals(travel)
        return all(t <= d.promised for t, d in zip(times, self.drops))

    def with_at(self, drop: Drop, at: int) -> "Trip":
        drops = (*self.drops[:at], drop, *self.drops[at:])
        return replace(self, drops=drops)


class Planner:
    def __init__(self, travel: Travel, room: int = 4) -> None:
        self._travel, self._room = travel, room

    def plan(
        self, kitchen: Place, ready: int, drops: list[Drop]
    ) -> list[Trip]:
        trips: list[Trip] = []
        for drop in sorted(drops, key=lambda drop: drop.promised):
            options = [
                (self._extra(old, new), i, new)
                for i, old in enumerate(trips)
                if len(old.drops) < self._room
                for at in range(len(old.drops) + 1)
                if (new := old.with_at(drop, at)).keeps(self._travel)
            ]
            if options:
                _, i, trips[i] = min(options, key=lambda o: o[:2])
            else:
                trips.append(Trip(kitchen, ready, (drop,)))
        return trips

    def _extra(self, old: Trip, new: Trip) -> int:
        end = new.arrivals(self._travel)[-1]
        return end - old.arrivals(self._travel)[-1]
```

```py run after=dispatch hl="assert"
import random

dice, saved = random.Random(3), 0
travel, kitchen = Grid(), (0, 0)
for _ in range(300):
    drops = []
    for order in range(dice.randint(1, 12)):
        place = (dice.randint(-5, 5), dice.randint(-5, 5))
        promised = 10 + dice.randint(5, 45)
        drops.append(Drop(order, place, promised))
    trips = Planner(travel).plan(kitchen, 10, drops)

    carried = sorted(d.order for trip in trips for d in trip.drops)
    assert carried == list(range(len(drops))), "each lunch exactly once"
    for trip in trips:
        alone = len(trip.drops) == 1
        assert alone or trip.keeps(travel), "sharing made it late"
        assert len(trip.drops) <= 4
    saved += len(drops) - len(trips)
print(f"300 lunchtimes, {saved} rider trips saved, no law broken")
```

This way of adding is called **cheapest insertion**. It is greedy, so it is not always the best plan, and it is quick enough to be done again every few seconds. Some drops can't be in time even alone. They get a trip of their own at once, and the customer should be told *now*.

| Look at your code | |
| --- | --- |
| Can you name the one class that guards the promise? | |
| Does a new way to measure travel open no old class? | |
| Is the choice of rider **not** in here? (It is another question.) | |
| Would the test fail if you removed `keeps`? Try it. | |
:::

## Stage 5: one guess | portions | the price of too few against too many

::: exercise An evening: how much rice?
Each kitchen asks at night: how many thalis tomorrow? A portion too many costs ₹40 of food. One too few costs ₹80: the lost profit and an annoyed customer. Decide: do you need a model? What does it predict, what do you do with the number, and how do you notice that it is wrong? And find the trap in the data.
---
**First without a model.** "As many as last Tuesday" is the measure that every model must beat. **Then** a model that knows the weekday, the weather, holidays, the last weeks.

**It must not predict one number.** If demand is 100 on average and you cook 100, you are too low on about half of the days, and too low is the expensive side. Cook until the chance that the next portion is needed falls below 40 / (80 + 40), one third. In other words: cook the amount that is enough on **two of three** days. This is the **newsvendor problem**, named after the seller who must buy the papers in the morning.

```py run
import random
from statistics import mean

dice = random.Random(4)
demand = [round(dice.gauss(100, 20)) for _ in range(60)]


def cost(cook: int, days: list[int]) -> float:
    few = [80 * max(0, need - cook) for need in days]
    many = [40 * max(0, cook - need) for need in days]
    return mean(few) + mean(many)


average = round(mean(demand))
enough = sorted(demand)[len(demand) * 2 // 3]
print(f"average {average}: costs {cost(average, demand):.0f} a day")
print(f"2 of 3  {enough}: costs {cost(enough, demand):.0f} a day")

cook = 100
for week in range(1, 5):
    sold = [min(need, cook) for need in demand]
    cook = round(mean(sold))
    print(f"week {week}: learned from sales, cook {cook}")
```

```chart x="portions cooked" y="average cost a day in rupees" alt="A curve that falls steeply from 2,389 rupees at 70 portions to 785 at 110 and rises slowly to 1,263 at 130. The lowest point is right of the average." h=260
line y: 70,2389 80,1649 90,1085 100,801 110,785 120,979 130,1263 "cost"
at x 100 "average" b
at x 107 "" g
```

**The trap** is in the last four lines of the output. The data says what was *sold*, not what was *wanted*. When the pot is empty, the sales stop at the size of the pot: the data is **censored**. A model that learns from it advises a little less, sells a little less, and learns again. The kitchen shrinks, and the error report stays beautiful. Write down **when** the pot was empty, and treat such days as "at least so many".

**Around it:** a night job, the number with its reason in the kitchen app, and the cook decides. If the model is silent, last Tuesday's number. Start in one city, and compare with kitchens that do not get the advice: food thrown away and dishes that ran out, **both**.
:::

## Give yourself points | the points | what you had before you looked counts

Now take a red pencil. 0 = missing, 1 = there, 2 = there with a reason, a number or a test. Be strict with yourself: only what was on your paper **before** you opened the solution counts.

| Stage | Two points if... | 0 1 2 |
| --- | --- | --- |
| 1 | the promises have numbers | |
| 1 | the numbers end in a sentence, not in a table | |
| 2 | the first drawing has only one box and its neighbours | |
| 2 | an order survives each single box | |
| 2 | positions, menus and orders are kept in different ways | |
| 2 | you know what exists once for each city | |
| 3 | you said what the customer **sees** in each failure | |
| 3 | you found a failure in which all lights are green | |
| 4 | the rule has one home, and a test that can fail | |
| 4 | a new wish (a cold bag, a bicycle) opens one class | |
| 5 | you measured against "last Tuesday" | |
| 5 | you saw that sales are not demand | |

**Below 10:** good, now you know which lessons to visit again. Do only the stage with the most zeros once more. **10 to 17:** you can lead such a talk at work. **18 to 24:** explain it to somebody for whom it is new. That is the last exam, and the hardest.

::: bhola Dinner!
"Lunch works. Now **dinner**! And restaurants, not only our kitchens. By Diwali." Take your three drawings and mark in red what changes. Fifteen minutes.
---
City plan: almost nothing. A second peak in the evening, and machines that were idle now work. New: restaurants have menus that change during the evening ("no more fish"), so one minute of age may be too old for *sold out*, and that goes over the log. They have several stations, so "ready" is a guess and no longer a plan. Dispatch: `ready` becomes different for each drop, so `Trip.leaves` is the latest of them, and one class changes. Portions: a new model, or none, since Bhola does not cook there. If your red marks are few and you can give a reason for each, your boxes are cut in the right places.
:::

::: quiz Which sentence helped this design the most?
- [ ] "We use a log for the order events"
- [ ] "Positions are kept in memory"
- [x] "A lunch never leaves its city"
---
The first two are good decisions. The third is a fact about the **world**, and many decisions follow from it: how to split the store, where the walls stand, how to try a new version, how far a failure can spread. Look for such sentences first. They are found by asking people, not by knowing products.
:::
