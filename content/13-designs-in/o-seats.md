---
title: "Design seat booking for a cinema"
key: Cinema seats
lead: "Choose a seat, keep it for eight minutes, pay. Three small steps, and between them people think, telephones die and two fingers land on F7 in the same second. A design about promises that end by themselves."
hook: "Two fingers on seat F7. One gets it, the other must hear no at once, and not after typing in a card number."
links: "races: look first and then leap, the mistake behind double bookings; d-tickets: the same seats with 100,000 people at the door; db-locks: the rule when it moves into the database; o-splitwise: money that belongs to several people; clocks: whose time decides that a hold is over"
terms: "hold = a promise that a seat is kept for one person until a stated time; lazy expiry = nobody clears up, a hold that is over is treated as if it were not there; all or nothing = either every seat of a wish is taken or none; hold token = a name for the hold that only its owner knows"
docs: "Transaction isolation, Read Committed, PostgreSQL documentation | https://www.postgresql.org/docs/current/transaction-iso.html; secrets, Python documentation | https://docs.python.org/3/library/secrets.html"
---
```scene alt="Two rows of cinema seats seen from the front. One seat in the middle, marked F7, glows yellow. A person on the left and a person on the right both point at it. A small clock above the seat shows eight minutes left."
const g=room({lamp:0}); box(150,26,180,14,'',{fill:'paper',r:3}); for(let r=0;r<2;r++) for(let i=0;i<4;i++){ const x=148+i*48,y=104+r*62,hot=r===0&&i===2; box(x,y,40,44,hot?'F7':'',{fill:hot?'y':i===0&&r===1?'r':'v',size:15,r:9}); } person(78,g,{i:0,look:'r',mood:'happy',pose:'point',hr:[238,132],say:'Mine!',sx:-6}); person(406,g,{i:3,look:'l',mood:'happy',pose:'point',hl:[288,120],say:'Mine!'}); clock(264,76,17,-90,0);
```

::: why
A sale needs two agreements: *this seat is mine* and *the money has arrived*. They can't happen in the same moment, since one lives in our program and the other in a bank, with a slow human in between. So there must be a state in the middle, neither free nor sold. And a state in the middle has a danger: people walk away and tell nobody. That is why the promise must carry **its own end**. The idea is older than computers: "I'll keep it for you until six."
:::

::: talk
bhola: It is a cinema. A seat is free, or it is not!
juhi: And while somebody looks for their card?
bhola: Then it is... nearly not free.
gadbad laugh: And I let the battery die.
:::

## The state in the middle | ask | free, held until a time, sold

| Question | Answer |
| --- | --- |
| How many seats, how many films? | 200 seats, a few shows a day |
| How long is a seat kept? | 8 minutes |
| How many seats at once? | up to 6, **all or none** |
| What if the payment comes too late? | seat gone: money back. Seat still there: be kind |
| May one change the choice? | yes: let go and choose again |
| **Left out** | prices, moving the money, several cinemas |

```state alt="A seat is free, then held, then sold. From held it goes back to free when the time is over or the person lets go. From sold it can go back to free with a cancellation." gx=130
[*] @0,0
f: state "Free" @1,0
h: state "Held" "for whom, until when" @2,0 {c=y}
s: final "Sold" @3,0
[*] -> f
f -> h "hold"
h -> s "paid in time"
h -> f "over, or let go"
s -> f "cancel / refund" {from=b to=b}
```

Now the nouns. *Seat* sounds like the class with the most work, and it turns out to have almost none: whether F7 is free depends on the **show**. The same chair is sold tonight and free tomorrow. The thing with a life of its own is the **hold**: it has an owner, an end and a set of seats.

```class alt="A Show owns Holds and sales. A Hold has a token, seats and an end time. Show asks SeatRules whether a choice is allowed." gx=90
class Show @0,0 {c=y}
- seats: set[Seat]
- holds: dict[token, Hold]
- sold: dict[Seat, token]
+ free() -> set[Seat]
+ hold(seats) -> Hold
+ let_go(token)
+ sell(token)
class Hold @1,0
+ token: str
+ seats: set[Seat]
+ until: seconds
+ is_over(now) -> bool
class Seat @1,1
+ row: str
+ number: int
interface SeatRule @0,1
+ objection(wish, free) -> str or None
Show *-- Hold {a=1 b=*}
Hold --> Seat {a=* b=1..6}
Show --> SeatRule "asks"
```

## Nobody clears up | lazy expiry | a hold that is over counts as not there

Who makes a seat free after eight minutes? The first idea is a helper that runs every minute and tidies. But then a seat is kept for up to nine minutes, and if the helper stops, for ever. Better: **nobody has to**. A hold that is over is never counted. Then a broken helper costs memory and not seats.

```py run as=show type hl="if not hold.is_over || if taken := || token_urlsafe"
from collections.abc import Callable
from dataclasses import dataclass
from secrets import token_urlsafe
from threading import Lock
from typing import NamedTuple


class Seat(NamedTuple):
    row: str
    number: int


@dataclass(frozen=True)
class Hold:
    token: str
    seats: frozenset[Seat]
    until: float

    def is_over(self, now: float) -> bool:
        return now >= self.until


class Taken(Exception):
    pass


class TooLate(Exception):
    pass


class Show:
    KEEP = 8 * 60

    def __init__(
        self, seats: set[Seat], clock: Callable[[], float]
    ) -> None:
        self._seats, self._clock = frozenset(seats), clock
        self._holds: dict[str, Hold] = {}
        self._sold: dict[Seat, str] = {}
        self._lock = Lock()

    def _free(self, now: float) -> set[Seat]:
        held = {
            seat
            for hold in self._holds.values()
            if not hold.is_over(now)
            for seat in hold.seats
        }
        return set(self._seats) - held - self._sold.keys()

    def free(self) -> set[Seat]:
        with self._lock:
            return self._free(self._clock())

    def hold(self, seats: set[Seat]) -> Hold:
        with self._lock:
            now = self._clock()
            if taken := seats - self._free(now):
                raise Taken(sorted(taken))
            token = token_urlsafe(16)
            new = Hold(token, frozenset(seats), now + self.KEEP)
            self._holds[token] = new
            return new

    def let_go(self, token: str) -> None:
        with self._lock:
            self._holds.pop(token, None)

    def sell(self, token: str) -> frozenset[Seat]:
        with self._lock:
            if token in self._sold.values():  # asked twice
                return frozenset(
                    s for s, t in self._sold.items() if t == token
                )
            now, hold = self._clock(), self._holds.get(token)
            if hold is None:
                raise TooLate
            del self._holds[token]
            if hold.is_over(now) and hold.seats - self._free(now):
                raise TooLate
            self._sold |= dict.fromkeys(hold.seats, token)
            return hold.seats
```

Read `sell` slowly, it has three small decisions in it.

- **Asked twice, answered twice.** The bank may send its "paid" again. The second time nothing changes and the answer is the same. ([Idempotency](@idempotency).)
- **Late but lucky.** The hold is over, but nobody has taken the seats. Then we sell. The customer has paid, the seats are free, and saying no would help nobody.
- **Late and too late.** Somebody else has them. `TooLate` tells the caller: give the money back.

The **token** is a long random text and not the seat number. If holds were called 1, 2, 3, anybody could let go of a stranger's seats by guessing.

## Two fingers, one seat | the race | look and take under one lock, all or nothing

```seq alt="Asha and Ravi both want F7. Asha's request takes the lock, finds the seat free and gets a hold. Ravi's waits for the lock, then finds the seat taken and hears it at once."
actors: a "Asha" client, s "Show" app, r "Ravi" client
a -> s: hold F7, F8
busy s
r -> s: hold F7
note r,s: waits for the lock
s -> s: free? yes. Note the hold
s --> a: yours until 20:08
free s
s -> s: free? no, F7 is held
s --> r: Taken: F7
```

```py run after=show hl="exactly one || two || late"
from concurrent.futures import ThreadPoolExecutor

now = [0.0]
f = [Seat("F", number) for number in range(1, 11)]
show = Show(set(f), clock=lambda: now[0])


def wants(seats: set[Seat]) -> Hold | None:
    try:
        return show.hold(seats)
    except Taken:
        return None


with ThreadPoolExecutor(50) as pool:
    got = list(pool.map(wants, [{f[6], f[7]}] * 50))
winner = next(hold for hold in got if hold)
print("exactly one of 50:", sum(hold is not None for hold in got) == 1)

print("two seats, one taken:", wants({f[5], f[6]}))
print("so F6 is still free:", f[5] in show.free())

now[0] = 479
print("after 479 s:", f[6] in show.free())
now[0] = 480
print("after 480 s:", f[6] in show.free())
print("late but lucky:", len(show.sell(winner.token)), "seats sold")
print("asked again:   ", len(show.sell(winner.token)))

first = show.hold({f[0]})
now[0] += 500
second = show.hold({f[0]})
try:
    show.sell(first.token)
except TooLate:
    print("too late: money back")
print("the second one:", len(show.sell(second.token)), "seat")
```

Three of these lines would catch a real mistake. The line about F6 proves **all or nothing**: a wish for two seats, of which one is taken, must leave no trace on the other. The lines at 479 and 480 seconds test the **edge**, and not some moment safely in the middle. And the last one makes sure that being kind to the late one does not hurt the one who came after.

::: predict Move the clock call
Somebody writes `now = self._clock()` as the first line of `hold`, **before** `with self._lock`. All tests stay green. What can go wrong on a busy evening?
---
A thread reads the clock and then waits for the lock, say for two seconds. Now it works with an old time. It may see a hold as alive that is over, which is harmless, and it gives a hold that ends two seconds too early, nearly harmless. But in `sell` the direction turns: with an old time a hold that is over still looks good, although in the meantime somebody else may have been given the seat. Read the clock **inside**, after the waiting. Time is a shared value like any other.
:::

## In the database | the row | one UPDATE that finds nothing means no

With two servers the lock no longer helps, and the rule moves into the row. Each seat of a show is one row, and the question and the taking are **one** statement:

```sql file=seats.sql run
CREATE TABLE seats (
    seat text PRIMARY KEY,
    who text,
    until int NOT NULL DEFAULT 0
);
INSERT INTO seats (seat) VALUES ('F6'), ('F7');
```

```sql run sessions with=seats.sql
A> BEGIN;
A> UPDATE seats SET who='asha', until=480 WHERE seat='F7' AND until<=0 RETURNING seat;
B> UPDATE seats SET who='ravi', until=481 WHERE seat='F7' AND until<=1 RETURNING seat;
A> COMMIT;
```

Asha asks at second 0, Ravi at second 1. Ravi's statement waits until Asha's is finished. Then PostgreSQL looks at the condition **again**, on the new row, and it no longer fits: no row comes back. "No row" is the *no*. A sold seat gets an end that never comes. (One show and small numbers keep the example short. In real life the show belongs to the key, and the time is `now()`, so that one clock decides and not ten servers.)

For several seats, update them in one statement and count: if fewer rows come back than seats were wanted, roll back. And take them in a fixed order, otherwise two groups can [wait for each other in a circle](@deadlock).

::: trade Who decides that a hold is over?
- The reader, by comparing times | exact, nothing to run, a crash harms nobody | each question must remember the comparison | the usual base
- A helper that clears up every minute | the table says plainly what is free | late by up to a minute, and a stopped helper blocks seats | in addition, to keep the table small
- A store with a time to live, such as a cache | the end is built in | the hold can vanish in a restart, and the sale is in another store | holds may be lost without harm
:::

## No lonely seat | the wish | a new rule about a choice is a new object

::: bhola One seat stays empty between two couples!
"Look at this row! Here a couple, there a couple, and between them **one** empty seat that nobody will ever buy. Forbid it!" Where does this rule go? And what if it is the last seat of the evening?
---
```cells alt="Row F with seats 1 to 8. Seats 1 to 3 are taken, 4 is empty, 5 and 6 are the wish, 7 and 8 are free. Seat 4 would be alone."
row F | 1 {r} | 2 {r} | 3 {r} | 4 {y} | 5 {g} | 6 {g} | 7 | 8
> The wish is 5 and 6. It would leave seat 4 alone between two taken ones.
```

```py run after=show hl="class NoLonelySeat || objection"
from typing import Protocol


class SeatRule(Protocol):
    def objection(
        self, wish: set[Seat], free: set[Seat]
    ) -> str | None: ...


class NoLonelySeat:
    def objection(
        self, wish: set[Seat], free: set[Seat]
    ) -> str | None:
        def alone(seat: Seat, open_seats: set[Seat]) -> bool:
            left = Seat(seat.row, seat.number - 1)
            right = Seat(seat.row, seat.number + 1)
            return left not in open_seats and right not in open_seats

        for seat in sorted(free - wish):
            if alone(seat, free - wish) and not alone(seat, free):
                return f"{seat.row}{seat.number} would be left alone"
        return None


class CarefulShow(Show):
    rules: tuple[SeatRule, ...] = (NoLonelySeat(),)

    def hold(self, seats: set[Seat]) -> Hold:
        for rule in self.rules:
            if objection := rule.objection(seats, self.free()):
                raise ValueError(objection)
        return super().hold(seats)


row = [Seat("F", number) for number in range(1, 9)]
show = CarefulShow(set(row), clock=lambda: 0.0)
show.hold(set(row[0:3]))
try:
    show.hold({row[4], row[5]})
except ValueError as error:
    print("no:", error)
for wish in ({row[3], row[4]}, {row[5], row[6], row[7]}):
    print("yes:", sorted(seat.number for seat in show.hold(wish).seats))
```
The rule object knows nothing about holds and time, it sees a wish and what is free. `not alone(seat, free)` is the answer to the second question: a seat that was lonely **before** is not our fault, so the last seats can still be sold. (The rule is asked before the lock is taken, so two people at the same moment could still leave a gap. That costs a seat, not a double sale, and we may live with it. Say such a thing aloud.)
:::

::: draw The payment that crosses the eight minutes
Draw what happens when the customer pays at 7:50 and the bank answers at 8:20. Two cases: the seat is still there, and it is not. Who does what, and what does the customer see?
---
```seq alt="The customer pays shortly before the end. The bank confirms after the end. The show sells if the seats are still free, otherwise the checkout asks the bank for a refund and tells the customer."
actors: c "Customer" client, k "Checkout" app, b "Bank" ext, s "Show" app
c -> k: pay (at 7:50)
k -> b: charge, key = token
... half a minute, the hold is over
b --> k: paid (at 8:20)
k -> s: sell(token)
alt nobody took the seats
s --> k: sold, F7 and F8
k --> c: here are your tickets
else somebody has them
s --> k: TooLate
k -> b: refund, key = token
k --> c: sorry, gone. Your money comes back
end
```
Some shops add two minutes to the hold when the payment starts, which makes the second case rare. It can't make it impossible, so the refund must exist, and it must be tested.
:::

::: ask Somebody opens ten windows and holds sixty seats. What do you do?
Holds are free, so they get abused. Limit them for each customer and show, and count at the place where the hold is made. For a famous film, let people through one after the other: that is the [waiting room](@d-tickets), and it belongs in front of this class, not inside it.
:::

::: ask The screen shows F7 as free, and it is not. Is that a bug?
No. The picture is a copy and may be some seconds old, otherwise every finger would need a question to the database. What must never be old is the answer to `hold`. Let the map be quick and roughly right, let the taking be exact, and when it says *taken*, load the map again.
:::

::: quiz The helper that deletes old holds has been broken since yesterday. What do customers notice in this design?
- [x] Nothing
- [ ] Seats stay blocked after eight minutes
- [ ] Two people can get the same seat
---
Whether a hold still counts is decided by comparing its end with the clock, each time somebody asks. The helper only removes rubbish. So look at every background job and ask: is it needed for being *right*, or only for being *tidy*? The first kind wakes you at night.
:::
