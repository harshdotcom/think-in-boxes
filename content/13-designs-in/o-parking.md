---
title: "Design a parking garage"
key: Parking garage
lead: "Cars come in at four gates at once, each needs a spot that fits, and each pays for its time. A classic of class design interviews: it is small, everyone has been inside one, and it hides three real difficulties."
hook: "One spot is left, and two gates have given it away in the same second. Everything else in this design is easier than this picture."
links: "lld-method: the seven steps used here; strategy: the price is a rule that you can swap; thread-locks: four gates, one list of spots; transactions: the same promise, kept by the database; o-seats: when the customer picks the place"
terms: "grace time = the minutes after paying in which you may still leave for free; best fit = take the smallest free place that is large enough; property test = a test that checks a rule for many inputs instead of one answer for one input; partial index = an index over only those rows that meet a condition"
docs: "Accessible parking, how many spaces, US Access Board | https://www.access-board.gov/ada/guides/chapter-5-parking/; Partial indexes, PostgreSQL | https://www.postgresql.org/docs/current/indexes-partial.html; heapq, Python documentation | https://docs.python.org/3/library/heapq.html"
---
```scene alt="In the middle one marked parking spot, A7. A scooter waits on each side of it. Both riders hold a ticket that says A7."
const g=room({lamp:240}); box(186,g-78,108,78,'A7',{fill:'y',size:30}); text(240,g+22,'the last free spot',{size:15,b:1}); scooter(48,g); scooter(432,g,{look:'l'}); person(130,g,{i:0,look:'r',mood:'happy',pose:'give',hold:'A7',say:'Mine!'}); person(350,g,{i:3,look:'l',mood:'happy',pose:'give',hold:'A7',say:'Mine!'});
```

::: why
A garage sells one thing: a piece of floor for some time. A piece of floor can hold one vehicle, and no more, whatever the program believes. So the program must keep a promise about the real world: **one spot, one vehicle**. Two facts make that hard. Vehicles arrive at several gates at the same moment, and nobody at one gate can see the other. And the price depends on *how long*, which nobody knows until the driver is back. Everything else is a list of spots.
:::

::: talk
bhola proud: I have bought the garage under the office tower. The rent pays for the rice.
juhi: How many gates?
bhola: Four! All open at nine.
gadbad love: All at nine.
:::

## Ask, then say what is out | ask | sizes, gates, how the price grows, what is left out

| Question | Bhola's answer | What follows |
| --- | --- | --- |
| Which vehicles? | bikes, cars, vans | three sizes, with an order |
| May a bike stand in a car spot? | yes, if no bike spot is free | first the smallest size that fits |
| Then it pays for a car? | no, a bike pays for a bike | the price follows the **vehicle**, not the spot |
| Who picks the spot? | the gate, nearest to the door first | one place decides |
| Spots for disabled drivers? | only for cars with a permit | never given away "because it was free" |
| How do they pay? | at a machine, then 15 minutes to drive out | paying and leaving are two events |
| How large? | 300 spots, 4 gates | a list in memory is enough |
| **Left out** | cameras, booking ahead, the barrier's motor | |

The permit question is worth asking aloud. In the United States a garage with 300 spaces needs at least 7 accessible ones, and the number is counted for each garage, not for the whole site. If the program fills them with other cars, they exist only on paper.

Now count, as you would for a large system. 300 vehicles in the hour before nine is one every 12 seconds. Looking at 300 spots one by one takes well under a millisecond, even in Python. **Speed is not the problem here.** If you begin with a clever data structure, you solve a problem that nobody has.

## Name the objects | the boxes | a spot knows if you fit, a ticket knows what you owe

Nouns: garage, spot, vehicle, size, ticket, price, gate, machine. For each verb, who has the knowledge?

- *Do I fit here?* The **spot**: it knows its size, its permit rule, and whether it is taken.
- *Which spot is mine?* Needs all spots: the **garage**.
- *How much is owed now?* The **ticket** knows when you came and what you paid. How minutes become rupees changes every season, so that is [a rule of its own](@strategy).
- Gates and machines only press buttons. They are callers, not classes.

```class alt="Garage owns one or more spots and any number of tickets. A ticket has one spot, and is handed a FeeRule when it calculates. PerHour implements FeeRule." gx=100 gy=75
class Garage @0,0
- spots: list[Spot]
- tickets: dict[int, Ticket]
- rule: FeeRule
- lock: Lock
+ enter(vehicle, now) -> Ticket
+ due(number, now) -> int
+ pay(number, amount, now)
+ leave(number, now)
class Spot @1,0
+ name: str
+ size: Size
+ permit: bool
+ taken: bool
+ fits(vehicle) -> bool
class Ticket @0,1
+ number: int
+ vehicle: Vehicle
+ spot: Spot
+ entered: int
+ paid: int
+ paid_at: int or None
+ due(rule, now) -> int
class Vehicle @2,0 {c=y}
+ plate: str
+ size: Size
+ permit: bool
interface FeeRule @1,1
+ fee(size, minutes) -> int
class PerHour @2,1
- rates: dict[Size, int]
Garage *-- Spot {a=1 b=1..*}
Garage *-- Ticket {a=1 b=0..*}
Spot ..> Vehicle
Ticket ..> FeeRule
PerHour ..|> FeeRule
```

One thing is missing on purpose: a class `BikeSpot`, a class `CarSpot`, a class `VanSpot`. They would differ in **one value** and in no behaviour. A value is a field.

```py run as=spots hl="def fits || min(free, key"
from dataclasses import dataclass
from enum import IntEnum


class Size(IntEnum):
    BIKE = 1
    CAR = 2
    VAN = 3


@dataclass(frozen=True)
class Vehicle:
    plate: str
    size: Size
    permit: bool = False


@dataclass
class Spot:
    name: str
    size: Size
    permit: bool = False
    taken: bool = False

    def fits(self, vehicle: Vehicle) -> bool:
        allowed = vehicle.permit or not self.permit
        return allowed and not self.taken and vehicle.size <= self.size


def choose(spots: list[Spot], vehicle: Vehicle) -> Spot | None:
    free = [spot for spot in spots if spot.fits(vehicle)]
    return min(free, key=lambda spot: spot.size, default=None)


near_first = [
    Spot("P1", Size.CAR, permit=True),
    Spot("A1", Size.VAN),
    Spot("A2", Size.CAR),
    Spot("A3", Size.CAR),
    Spot("B1", Size.BIKE),
]
for plate in ("bike 1", "bike 2", "bike 3", "bike 4", "bike 5"):
    spot = choose(near_first, Vehicle(plate, Size.BIKE))
    print(plate, "->", spot.name if spot else "full")
    if spot:
        spot.taken = True
```

`min` keeps the **first** of several equal ones, and the list is sorted by the walk to the door. So one line gives both wishes: the smallest size that fits (**best fit**), and the nearest among those. P1 stays free although bike 5 is sent away.

::: trade May a small one take a large place?
- Always | nobody is sent away while there is room | at nine, bikes stand where vans could pay more | bikes and vans rarely come together
- Never | each size has its own fixed number | a half-empty garage that says "full" | sizes are sold separately
- Only while more than, say, ten large ones are free | room for both | one more number that somebody must set and explain | the mix changes during the day
:::

## The price is a rule | the price | started hours, a daily limit, and it never falls

"₹40 an hour" is not yet a price. Is the first minute free? Are 61 minutes one hour or two? What does a night cost? Bhola decides: ten minutes free, every **started** hour counts, and no day costs more than eight hours.

```py run as=fees after=spots type hl="-(-rest // 60) || min(hours, self.cap)"
from typing import Protocol


class FeeRule(Protocol):
    def fee(self, size: Size, minutes: int) -> int: ...


@dataclass(frozen=True)
class PerHour:
    rates: dict[Size, int]  # rupees
    free: int = 10  # minutes
    cap: int = 8  # hours paid for one day

    def fee(self, size: Size, minutes: int) -> int:
        if minutes <= self.free:
            return 0
        days, rest = divmod(minutes, 24 * 60)
        hours = -(-rest // 60)  # rounds up
        return self.rates[size] * (days * self.cap + min(hours, self.cap))


rule = PerHour({Size.BIKE: 10, Size.CAR: 40, Size.VAN: 70})
for minutes in (10, 11, 60, 61, 8 * 60, 24 * 60, 24 * 60 + 1):
    print(f"{minutes:5} minutes  ₹{rule.fee(Size.CAR, minutes)}")
```

```chart x="hours in the garage" y="rupees for a car" max=720 xmax=36 h=260 alt="The price climbs in steps of 40 rupees to 320 in the eighth hour, stays flat until 24 hours, and climbs again to 640."
fn b 0..36: 40*(8*Math.floor(x/24)+min(8,Math.ceil(x%24))) "the price"
at y 320 "one day" g
at x 24 "24 h"
```

How do you test this? Seven examples are good, but the mistakes sit where you did not look. So test a **property**, something that must hold for *every* time: **whoever stays longer never pays less.**

```py run after=fees hl="fees[i] > fees[i + 1] || class Tempting"
def falls_at(rule: FeeRule, days: int = 3) -> list[int]:
    fees = [rule.fee(Size.CAR, m) for m in range(days * 24 * 60)]
    return [i for i in range(len(fees) - 1) if fees[i] > fees[i + 1]]


class Tempting:
    """₹40 an hour, but a full day costs ₹300."""

    def fee(self, size: Size, minutes: int) -> int:
        days, rest = divmod(minutes, 24 * 60)
        return days * 300 + 40 * -(-rest // 60)


print("PerHour falls at", falls_at(rule))
print("Tempting falls at", falls_at(Tempting())[:1])
print(Tempting().fee(Size.CAR, 1439), "then", Tempting().fee(Size.CAR, 1440))
```

`Tempting` looks like a kind offer. It charges ₹960 for a day without its last minute, and ₹300 for the full one. A test of 4,320 minutes finds it at once.

## Enter, pay, leave | the ticket | paid is not a word, it follows from the clock

Paying and leaving are two events, and between them a driver can talk to a colleague for an hour. Draw the life of a ticket before you code it.

```state alt="A ticket starts as parked. Pay leads to may leave. From there leave within 15 minutes ends it, and when 15 minutes are over it is parked again and owes the difference." gx=130
[*] @0,0
in: state "Parked" "owes something" @1,0
ok: state "May leave" "for 15 minutes" @2,0
out: final "Gone" "the spot is free" @3,0
[*] -> in "enter"
in -> ok "pay" {from=t to=t}
ok -> in "15 minutes over" {from=b to=b}
ok -> out "leave"
```

(In the ten free minutes a car may leave without paying. The drawing leaves that out.)

The tempting solution is a field `status` and a timer that sets it back after 15 minutes. Then you have 300 timers, and one that does not ring. Look closer: both states **follow** from two facts that never go stale: how much was paid, and when. So store the facts and compute the rest.

```py run as=garage after=fees hl="if self.paid_at is not None || with self._lock: || if amount > 0"
from contextlib import AbstractContextManager
from itertools import count
from threading import Lock

GRACE = 15  # minutes


class Full(Exception):
    pass


class NotPaid(Exception):
    pass


@dataclass
class Ticket:
    number: int
    vehicle: Vehicle
    spot: Spot
    entered: int  # minutes, from the garage's clock
    paid: int = 0
    paid_at: int | None = None

    def due(self, rule: FeeRule, now: int) -> int:
        if self.paid_at is not None and now - self.paid_at <= GRACE:
            return 0
        stayed = now - self.entered
        return rule.fee(self.vehicle.size, stayed) - self.paid


class Garage:
    def __init__(
        self,
        near_first: list[Spot],
        rule: FeeRule,
        lock: AbstractContextManager[object] | None = None,
    ) -> None:
        self._spots, self._rule = near_first, rule
        self._tickets: dict[int, Ticket] = {}
        self._numbers = count(1)
        self._lock = lock or Lock()

    def enter(self, vehicle: Vehicle, now: int) -> Ticket:
        with self._lock:
            spot = choose(self._spots, vehicle)
            if spot is None:
                raise Full
            spot.taken = True
            ticket = Ticket(next(self._numbers), vehicle, spot, now)
            self._tickets[ticket.number] = ticket
            return ticket

    def due(self, number: int, now: int) -> int:
        with self._lock:
            return self._tickets[number].due(self._rule, now)

    def pay(self, number: int, amount: int, now: int) -> None:
        with self._lock:
            ticket = self._tickets[number]
            if amount != ticket.due(self._rule, now):
                raise ValueError("the price has changed, ask again")
            if amount > 0:  # paying nothing buys no new 15 minutes
                ticket.paid += amount
                ticket.paid_at = now

    def leave(self, number: int, now: int) -> None:
        with self._lock:
            ticket = self._tickets[number]
            if owed := ticket.due(self._rule, now):
                raise NotPaid(owed)
            ticket.spot.taken = False
            del self._tickets[number]


garage = Garage([Spot("A1", Size.CAR)], rule)
asha = garage.enter(Vehicle("MH 01 1234", Size.CAR), now=0)
garage.pay(asha.number, garage.due(asha.number, now=55), now=55)
print("minute 70, owes", garage.due(asha.number, now=70))
print("minute 71, owes", garage.due(asha.number, now=71))
try:
    garage.leave(asha.number, now=71)
except NotPaid as owed:
    print("the barrier stays down:", owed)
```

At minute 70 Asha is already in her second hour and still leaves for free, because she paid 15 minutes ago. One minute later she owes the second hour, but not the first one again. Nobody had to change her ticket. **The time is handed in**, so this test takes no 71 minutes. And look at `if amount > 0`: without it, a driver who presses *pay* every quarter of an hour owes 0, pays 0, gets 15 new minutes each time, and parks all day for the price of the first hour.

::: draw The forgotten bag
Asha has paid ₹40 at minute 55 and walks to her car. She remembers her bag and comes back at minute 90. Draw the sequence: driver, machine, garage, exit gate. Which calls are made, with which answers?
---
```seq alt="At minute 90 the exit gate asks to leave and gets NotPaid 40. The driver goes back to the machine, pays 40, and leaves at minute 95."
actors: d "Asha" person, m "Machine" client, g "Garage" app, x "Exit gate" gate
d -> x: ticket 1, minute 90
x -> g: leave(1, 90)
g --> x: NotPaid(40)
x --> d: "₹40 at the machine, please"
d -> m: ticket 1
m -> g: due(1, 93)
g --> m: 40
d -> m: pays
m -> g: pay(1, 40, 93)
d -> x: ticket 1, minute 95
x -> g: leave(1, 95)
g --> x: up with the barrier
```
Fee for 93 minutes: ₹80, minus the ₹40 already paid. If your drawing asks for ₹80 at the end, the ticket has forgotten its first payment.
:::

## Four gates at nine | the lock | choosing and taking is one step

`choose` looks, `spot.taken = True` acts. Between them another gate can look too: the [check-then-act](@races) from part 12, with a car instead of a lunch box. Usually it goes well, so a normal test is green even without the lock. We need a test that **brings on the bad moment**: a spot that is slow to answer.

```py run after=garage hl="class SlowSpot || nullcontext()"
from concurrent.futures import ThreadPoolExecutor
from contextlib import nullcontext
from time import sleep


class SlowSpot(Spot):
    def fits(self, vehicle: Vehicle) -> bool:
        answer = super().fits(vehicle)
        sleep(0.01)  # the other gates look now
        return answer


def rush(garage: Garage) -> str:
    def gate(number: int) -> str | None:
        try:
            car = Vehicle(f"car {number}", Size.CAR)
            return garage.enter(car, now=0).spot.name
        except Full:
            return None

    with ThreadPoolExecutor(4) as gates:
        got = [name for name in gates.map(gate, range(4)) if name]
    return f"{len(got)} tickets for one spot"


print("no lock:", rush(Garage([SlowSpot("A7", Size.CAR)], rule, nullcontext())))
print("lock:   ", rush(Garage([SlowSpot("A7", Size.CAR)], rule)))
```

This test can fail, and you have seen it fail. `nullcontext()` is a `with` that does nothing, handed in where the lock should be. A test for threads that was never red proves only that you were lucky.

::: predict One lock, or one for each floor?
The garage gets three floors. Somebody proposes one lock for each floor, "so that the gates do not wait for each other". Is it a good idea?
---
Not here. The lock is held for the time of one look through 300 spots, well under a millisecond, once in 12 seconds. Hardly anybody ever waits. Three locks bring new questions instead: a car that finds floor 1 full must go to floor 2, and the sign "free: 14" needs all three at once. Split a lock when you have **measured** that threads wait for it.
:::

::: bhola Three spots with a plug
"I am putting in chargers! Three car spots get a plug. Only electric cars may stand there, or the petrol cars will block them all." Which classes do you open?
---
```py run after=garage hl="class PlugSpot || isinstance(vehicle, Electric)"
@dataclass(frozen=True)
class Electric(Vehicle):
    pass


class PlugSpot(Spot):
    def fits(self, vehicle: Vehicle) -> bool:
        return isinstance(vehicle, Electric) and super().fits(vehicle)


spots = [PlugSpot("E1", Size.CAR), Spot("A1", Size.CAR)]
garage = Garage(spots, rule)
print("petrol  ", garage.enter(Vehicle("P", Size.CAR), now=0).spot.name)
print("electric", garage.enter(Electric("E", Size.CAR), now=0).spot.name)
```
`Garage`, `Ticket` and the prices stay closed, because the garage only ever asked "does it fit?" and never looked inside a spot. (In your own code, give `Vehicle` a field `electric` with the default `False` instead of the subclass. It is one value, like the permit. The example leaves the old class alone so that you can see what is new.)
:::

## What they may ask next | defend | lost tickets, slow banks, a crash at noon

::: ask A driver has lost the ticket. What now?
Look for the car's number plate. That needs `plate` to be unique among the cars inside, and a second dict from plate to ticket, changed under the same lock. If the plate was never typed in, Bhola needs a rule: for example the price of one full day. Notice that this is a question for the owner and not for the programmer.
:::

::: ask The bank needs four seconds to confirm a card. Do you hold the lock?
Never. All gates would stand still for each payment. Ask for the price (lock, quick), talk to the bank (no lock), then write down the payment (lock, quick). In between, the price may have grown by an hour. So freeze the offer: the machine sends the minute at which it asked, and the garage accepts it if it is not older than a few minutes. And send the ticket number **and that minute** with the charge as its key, so that a second press [does not charge twice](@idempotency), while a later payment for the same ticket still counts as a new one.
:::

::: ask What if it were 50,000 spots, and a car every millisecond?
Then the look through the list counts. Keep one **heap** of free spots for each size, ordered by the walk to the door. The smallest is always on top, and taking one or giving one back costs about log₂ 50,000 ≈ 16 steps instead of 50,000. You ask at most three heaps, the car's own size first, then the larger ones, and one more for each size if spots with a permit are kept apart.
:::

::: ask The program crashes at noon. Who is inside?
With lists in memory: nobody knows. Put the tickets into a database, and let **it** keep the promise about the floor. An index over the open tickets only, a **partial index**, does it in one line:

```sql run fails
create table tickets (
  id int primary key, spot text not null, left_at timestamptz);
create unique index one_car_per_spot on tickets (spot)
  where left_at is null;

insert into tickets values (1, 'A7', now());
insert into tickets values (2, 'A7', null);
insert into tickets values (3, 'A7', null);
```

Ticket 1 is history and does not count. Ticket 3 is refused, whichever gate, thread or server it came from.
:::

::: quiz Why does the ticket have no field `status` with the values *parked* and *may leave*?
- [ ] Because an enum would need more memory
- [ ] Because the garage already stores it in the spot
- [x] Because the status follows from the payment and the clock, and a stored copy could be wrong
---
After 15 minutes nothing happens, no call and no event, and still the answer changes. A stored word would need somebody to change it at that moment. What can be computed from facts should not be stored a second time.
:::
