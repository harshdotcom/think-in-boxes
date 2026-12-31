---
title: "Design a vending machine"
key: Vending machine
lead: "Coins go in, a snack falls out, change comes back. A small design about three things that must agree with each other: a state, a pile of coins and a motor that does not always do what it was told."
hook: "The money is in and the snack hangs in the wire. A good design is one that has an answer for this moment."
links: "state: how to write down the life of a machine; behaviour-diagrams: how to draw it; o-parking: money again, but there it follows from the clock; sagas: take the money, do the work, or give it back; testable: a motor made of three lines"
terms: "escrow = money that is held but not yet taken, so it can still go back; change-making = finding coins that add up to an amount; greedy = always take the largest piece that fits; canonical = a set of coins for which the greedy way always gives the fewest coins; invariant = something that is true before and after every event"
docs: "MDB/ICP 3.0, the bus between the parts of a vending machine | https://archive.org/details/MDB_3.0; Optimal bounds for the change-making problem, Kozen and Zaks | https://www.cs.cornell.edu/~kozen/Papers/change"
---
```scene alt="A tall vending machine with a glass window. A lunch box hangs crooked in the middle, held by a wire. Gadbad sits on the machine and laughs. Juhi stands beside it with an empty hand."
const g=room({lamp:80}); box(176,56,128,g-56,'',{fill:'steel',r:8}); box(188,68,82,104,'',{fill:'dark',r:4}); line(188,102,270,102,{c:'steel',w:3}); line(188,138,270,138,{c:'steel',w:3}); [206,230,254].forEach(x=>box(x-9,86,18,15,'',{fill:'y',r:3})); box(197,122,18,15,'',{fill:'g',r:3}); path('M232 122 l18 6 l-5 15 l-18 -6 z',{fill:'o'}); path('M222 124 q20 -12 32 6',{c:'steel',w:3}); box(276,72,22,16,'',{fill:'b',r:3}); [96,108,120].forEach(y=>circle(287,y+4,4,{fill:'y'})); box(192,184,74,24,'',{fill:'dark',r:4}); gadbad(240,56,{mood:'laugh',k:.62}); juhi(392,g,{look:'l',mood:'shock',pose:'shrug',say:'I have paid!'});
```

::: why
A shop has a person who sees what happens. If the snack does not come, the person takes another one. A machine has no such person, so the program must carry the whole sale, and it deals with **physical things**: a coin in a tube, a spiral that turns, a snack that falls or does not. None of them can be undone by a database. So the order of the steps decides who loses when something goes wrong. The rule is: **do the uncertain thing first, and keep the money only when you know that it worked.**
:::

::: talk
bhola proud: Snacks at night, and nobody at the counter!
juhi: What if it hangs in the wire?
bhola: They can kick the machine.
gadbad happy: They will.
:::

## Ask, then say what is out | ask | coins, change, sold out, and what if nothing falls

| Question | Answer | What follows |
| --- | --- | --- |
| Which coins? | ₹1, ₹2, ₹5, ₹10 and ₹20 | a fixed set of kinds |
| May I put in more than the price? | yes, and I get change | the machine must own coins |
| What if it has no fitting change? | it says so **before** anything moves | plan the change first |
| May I change my mind? | yes, until the motor starts | from there on, *cancel* means nothing |
| How do we know that it fell? | a light beam below the shelf | two answers: fell, or nothing after 5 s |
| What if nothing falls? | the money is still yours, choose again | hold it, do not take it |
| **Left out** | cooling, the display's texts, telling Bhola what to refill | |

Real machines think the same way. In the standard that connects their parts, **MDB**, a banknote can first wait in **escrow**: the reader holds it, and the controller then sends one command, either *stack the bill* or *return it*. The coin changer reports how many coins of each kind are surely in its tubes. We build exactly these two ideas in code.

## Draw its life first | the states | the same button, three different answers

```state alt="From ready a coin leads to credit. In credit more coins may come. Choose leads to moving. If the snack fell, back to ready. If nothing fell, back to credit. Cancel leads from credit to ready." gx=120 gy=80
[*] @0,0
rdy: state "Ready" "holds no money" @1,0
crd: state "Credit" "money, still yours" @2.4,0
mov: state "Moving" "the motor turns" @2.4,1 {c=y}
[*] -> rdy
rdy -> crd "coin" {ly=-2}
crd -> crd "coin"
crd -> rdy "cancel / money back" {from=l to=r}
crd -> mov "choose [enough money]"
mov -> crd "nothing fell" {from=r to=r}
mov -> rdy "fell / keep price, give change" {hv}
```

Drive it, and try to get your money back while the motor turns. You cannot, and that is right: if both happened, somebody would get a snack for nothing. The arrow *nothing fell* leads back to **credit** and not to *ready*. This one arrow is the difference between an honest machine and one that gets kicked.

## Name the objects | the boxes | the machine leads, the till counts, the motor obeys

```class alt="Machine has one or more slots, asks a Purse for money matters and tells a Motor to start. Till implements Purse." gx=90
class Machine @1,0
- state: State
- chosen: str
+ insert(coin)
+ choose(code)
+ cancel() -> coins
+ fell() -> coins
+ nothing_fell()
class Slot @0,0
+ price: int
+ count: int
+ jammed: bool
interface Purse @2,0
+ credit() -> int
+ add(coin)
+ can_settle(price) -> bool
+ settle(price) -> coins
+ give_back() -> coins
interface Motor @0,1
+ start(code)
class Till @2,1
- tubes: Counter
- held: list[int]
Machine *-- Slot {a=1 b=1..*}
Machine --> Purse "asks"
Machine --> Motor "tells"
Till ..|> Purse
```

Note who says what. The machine **calls** `motor.start`, and does not wait for an answer. When the light beam sees something, `fell()` is called **on the machine**. In between, other buttons may be pressed, and that is why there is a state *moving* at all.

## Change is harder than it looks | change | greedy works with endless coins, not with yours

You have to give back ₹6. In the tubes are one 5 and three 2s. The obvious way takes the largest coin that fits, and then the next:

```cells alt="Tubes hold one five and three twos. The greedy way takes the five, and one rupee is missing. The right way takes three twos." cw=70
in the tubes | 5 | 2 | 2 | 2
greedy | 5 {r} | _ | _ | _
right | _ | 2 {g} | 2 {g} | 2 {g}
> greedy still needs ₹1 and gives up, though there was a way
```

```py run as=change type hl="for total, coins in list(best.items()):"
from collections import Counter


def greedy(amount: int, tubes: Counter[int]) -> list[int] | None:
    out = []
    for coin in sorted(tubes, reverse=True):
        for _ in range(min(tubes[coin], amount // coin)):
            out.append(coin)
            amount -= coin
    return out if amount == 0 else None


def fewest(amount: int, tubes: Counter[int]) -> list[int] | None:
    best: dict[int, list[int]] = {0: []}  # sum: coins that make it
    for coin in tubes.elements():
        for total, coins in list(best.items()):
            new = total + coin
            old = best.get(new)
            if new <= amount and (old is None or len(coins) + 1 < len(old)):
                best[new] = [*coins, coin]
    return best.get(amount)


tubes = Counter({5: 1, 2: 3})
print("greedy", greedy(6, tubes), " fewest", fewest(6, tubes))
```

`fewest` takes one coin after the other and notes which sums can be made with the coins so far. Each coin is used at most once. That is at most one step for each coin and each rupee: 200 coins and ₹100 make 20,000 steps, some milliseconds.

Then why do people believe in greedy? Because with **endless** coins it works for India's coins, and for those of most countries. For other coins it does not. Kozen and Zaks proved how far you must look: if greedy fails at all, it fails at some amount below the sum of the two largest coins. So a computer can settle it:

```py run after=change
def greedy_fails_at(kinds: list[int]) -> int | None:
    many = Counter({kind: 50 for kind in kinds})
    for amount in range(1, sum(sorted(kinds)[-2:])):
        a, b = greedy(amount, many), fewest(amount, many)
        if a is None or b is None or len(a) > len(b):
            return amount
    return None


print("1 2 5 10 20:", greedy_fails_at([1, 2, 5, 10, 20]))
print("1 10 25:    ", greedy_fails_at([1, 10, 25]))
```

With 1, 10 and 25, greedy pays ₹30 as 25 + five ones. Three tens are better.

## Write it, and hold the money | the code | plan, move, then settle or go back

The till knows nothing about snacks, and the machine knows nothing about coins.

```py run as=till after=change hl="return fewest(self.credit() - price, self._all()) || self._held.clear()"
from typing import Protocol


class Refused(Exception):
    pass


class Purse(Protocol):
    def credit(self) -> int: ...
    def add(self, coin: int) -> None: ...
    def can_settle(self, price: int) -> bool: ...
    def settle(self, price: int) -> list[int]: ...
    def give_back(self) -> list[int]: ...


class Till:
    def __init__(self, tubes: dict[int, int]) -> None:
        self._tubes = Counter(tubes)
        self._held: list[int] = []

    def _all(self) -> Counter[int]:
        return self._tubes + Counter(self._held)

    def _change(self, price: int) -> list[int] | None:
        return fewest(self.credit() - price, self._all())

    def credit(self) -> int:
        return sum(self._held)

    def add(self, coin: int) -> None:
        if coin not in self._tubes:
            raise Refused(f"no slot for a {coin}")
        self._held.append(coin)

    def can_settle(self, price: int) -> bool:
        return self._change(price) is not None

    def settle(self, price: int) -> list[int]:
        change = self._change(price)
        assert change is not None, "ask can_settle first"
        self._tubes.update(self._held)  # adds
        self._tubes.subtract(change)
        self._held.clear()
        return change

    def give_back(self) -> list[int]:
        coins = list(self._held)
        self._held.clear()
        return coins


till = Till({20: 0, 10: 0, 5: 1, 2: 3, 1: 0})
till.add(20)
print("price 14:", till.can_settle(14), " price 15:", till.can_settle(15))
print("price 12:", till.can_settle(12))
```

The coins you have put in count as change too. The machine cannot give ₹8 back here (5 + 2 leaves one rupee open), and it says so while your coin is still yours.

```py run as=machine after=till hl="def _need || self._motor.start(code) || self._state = State.CREDIT"
from dataclasses import dataclass
from enum import StrEnum


class State(StrEnum):
    READY = "ready"
    CREDIT = "credit"
    MOVING = "moving"


@dataclass
class Slot:
    price: int
    count: int
    jammed: bool = False


class Motor(Protocol):
    def start(self, code: str) -> None: ...


class Machine:
    def __init__(
        self, slots: dict[str, Slot], purse: Purse, motor: Motor
    ) -> None:
        self.slots, self._purse, self._motor = slots, purse, motor
        self._state, self._chosen = State.READY, ""

    def _need(self, *allowed: State) -> None:
        if self._state not in allowed:
            raise Refused(f"not while {self._state}")

    def insert(self, coin: int) -> None:
        self._need(State.READY, State.CREDIT)
        self._purse.add(coin)
        self._state = State.CREDIT

    def choose(self, code: str) -> None:
        self._need(State.CREDIT)
        slot = self.slots[code]
        if slot.jammed or slot.count == 0:
            raise Refused("sold out")
        if (missing := slot.price - self._purse.credit()) > 0:
            raise Refused(f"₹{missing} more, please")
        if not self._purse.can_settle(slot.price):
            raise Refused("no change for that")
        self._chosen, self._state = code, State.MOVING
        self._motor.start(code)

    def fell(self) -> list[int]:
        self._need(State.MOVING)
        slot = self.slots[self._chosen]
        slot.count -= 1
        self._state = State.READY
        return self._purse.settle(slot.price)

    def nothing_fell(self) -> None:
        self._need(State.MOVING)
        self.slots[self._chosen].jammed = True
        self._state = State.CREDIT

    def cancel(self) -> list[int]:
        self._need(State.CREDIT)
        self._state = State.READY
        return self._purse.give_back()


class Spiral:  # the motor of our tests
    def start(self, code: str) -> None:
        print(f"  spiral {code} turns")


slots = {"A1": Slot(25, 3), "A2": Slot(25, 3)}
machine = Machine(slots, Till({20: 2, 10: 2, 5: 2, 2: 0, 1: 0}), Spiral())
machine.insert(20)
machine.insert(20)
machine.choose("A1")
try:
    machine.cancel()
except Refused as no:
    print("cancel:", no)
machine.nothing_fell()
machine.choose("A2")
print("change:", machine.fell())
```

Look at `fell` and `nothing_fell`: they are the only two ways out of *moving*, and each says clearly what becomes of the money. If the snack falls after all, but later than five seconds, `fell` is refused and the customer keeps both. That mistake is rare, and it is on the right side.

::: draw The night of the jam
Asha puts in ₹20 twice and wants A1. It hangs. She takes A2 and gets her change. Draw the sequence with the buttons, the machine, the till and the motor. Mark the moment at which the money changes its owner.
---
```seq alt="Asha inserts 40 rupees and chooses A1. The machine checks the change and starts the motor. Nothing falls, the credit stays. She chooses A2, it falls, the till settles 25 and returns 15."
actors: b "Buttons" client, m "Machine" app, t "Till" keep, x "Motor, beam" ext
b -> m: insert(20), twice
m -> t: add(20), add(20)
b -> m: choose(A1)
m -> t: can_settle(25)?
t --> m: yes
m ->> x: start(A1)
... 5 seconds
x -> m: nothing_fell()
note m,t: still ₹40 of credit
b -> m: choose(A2)
m -> t: can_settle(25)?
t --> m: yes
m ->> x: start(A2)
x -> m: fell()
m -> t: settle(25)
t --> m: 10 + 5
note m,t: now ₹25 belong to Bhola
```
The money changes hands in `settle`, after the beam has seen the snack, and nowhere else.
:::

## Test what must never break | the test | 20,000 random events, and nobody loses a rupee

A story tests one path. A machine at a railway station gets every order of buttons that exists. So let chance press them, and after each event check the books:

> coins put in = coins given back + price of what fell + credit still held

```py run after=machine hl="lost = || class Eager"
import random


class Eager(Machine):
    """Takes the money at once: "the snack will surely fall"."""

    def choose(self, code: str) -> None:
        super().choose(code)
        self._early = self._purse.settle(self.slots[code].price)

    def fell(self) -> list[int]:
        super()._need(State.MOVING)
        self.slots[self._chosen].count -= 1
        self._state = State.READY
        return self._early


class Silent:
    def start(self, code: str) -> None: ...


def loss(kind: type[Machine], seed: int, events: int = 20_000) -> int:
    chance = random.Random(seed)
    till = Till({20: 5, 10: 5, 5: 5, 2: 5, 1: 5})
    slots = {c: Slot(price, 999) for c, price in [("A", 13), ("B", 25)]}
    machine, put_in, back, eaten = kind(slots, till, Silent()), 0, 0, 0
    for _ in range(events):
        code, coin = chance.choice("AB"), chance.choice([5, 10, 20])
        try:
            match chance.choice(["coin", "choose", "beam", "cancel"]):
                case "coin":
                    machine.insert(coin)
                    put_in += coin
                case "choose":
                    machine.choose(code)
                    wanted = slots[code].price
                case "beam" if chance.random() < 0.8:
                    back += sum(machine.fell())
                    eaten += wanted
                case "beam":
                    machine.nothing_fell()
                    slots["A"].jammed = slots["B"].jammed = False
                case "cancel":
                    back += sum(machine.cancel())
        except Refused:
            pass
        lost = put_in - back - eaten - till.credit()
        if lost != 0 and machine._state != State.MOVING:
            return lost
    return 0


print("Machine loses", [loss(Machine, seed) for seed in range(3)])
print("Eager loses  ", [loss(Eager, seed) for seed in range(3)])
```

`Eager` passes every story in which the snack falls. Chance finds the other one. The equation is an **invariant**, and it is worth more than ten examples, because it also covers the case you did not think of.

::: gadbad The power goes out while the motor turns
The lights come back after a minute. The coins are still in the tubes. The program starts with *ready* and no credit. What happened to the customer, and what do you change?
---
They paid, may or may not have a snack, and the machine has forgotten both. State that must survive the dark belongs into memory that keeps it. Write a line for each coin, and one more before `motor.start`: *slot A1, credit 40, moving*. After `settle` or `nothing_fell`, write the end. At the start, look for a line without an end. You then know **that** something is open, but not **whether** the snack fell, because the beam saw nothing in the dark. So somebody must decide in whose favour to err: give the credit back, and lose a snack now and then. It is the same trouble as with [a message without an answer](@partial-failure).
:::

::: bhola Nobody carries coins any more
"They all want to pay with the phone! Hold the money, take exactly the price if it falls, give nothing back." Which classes do you open?
---
None of the old ones. The payment company can **hold** an amount and later take it or let it go. That is a purse:

```py run after=machine hl="class PhoneHold || def tap"
class PhoneHold:
    def __init__(self, amount: int) -> None:
        self._amount = amount

    def credit(self) -> int:
        return self._amount

    def add(self, coin: int) -> None:
        raise Refused("coins or phone, not both")

    def can_settle(self, price: int) -> bool:
        return True

    def settle(self, price: int) -> list[int]:
        print(f"  bank: take ₹{price} of the ₹{self._amount} on hold")
        return []

    def give_back(self) -> list[int]:
        print("  bank: let go of the hold")
        return []


class TapMachine(Machine):
    def __init__(self, slots: dict[str, Slot], till: Till, motor: Motor):
        super().__init__(slots, till, motor)
        self._till = till

    def tap(self, hold: PhoneHold) -> None:
        self._need(State.READY)
        self._purse, self._state = hold, State.CREDIT

    def insert(self, coin: int) -> None:
        if self._state == State.READY:
            self._purse = self._till
        super().insert(coin)


machine = TapMachine({"A1": Slot(25, 3)}, Till({5: 1}), Spiral())
machine.tap(PhoneHold(50))
machine.choose("A1")
print("change:", machine.fell())
```

The first thing a customer does, a coin or a tap, picks the purse for this sale. The states and the shelf stay. *Hold, then take or let go* is what the coins did all along.
:::

## What they may ask next | defend | leaving customers, full tubes, one more screen

::: ask Somebody puts in ₹20 and walks away. How long is that credit?
Ask Bhola. A usual answer is a time limit: after two minutes without an event, the machine does what *cancel* does. So the clock becomes one more sender of events, `idle()`, and the drawing gets one more arrow with the same end. Pass the time in, and the test does not wait.
:::

::: ask Why not a class for each state?
You could. With five events and three states, `_need` at the top of each method says the same in fewer lines, and all of the money logic is on one screen. When the states begin to behave differently, for example a *service mode* with ten commands of its own, move to [state objects](@state).
:::

::: ask What happens when the tube for ₹10 is full?
Extra coins fall into the cash box below. Those are Bhola's, but the machine can no longer give them out. So `Till` needs a limit for each tube, and only what is **in the tubes** may count as change. The machine asks the same question as before, `can_settle`, and does not notice.
:::

::: quiz The machine checks whether it can give change. When is the right moment?
- [ ] When the snack has fallen, because only then the price is final
- [x] Before the motor starts, because until then everything can still be refused
- [ ] When the first coin comes in, because it is too late afterwards
---
At the first coin nobody knows what will be chosen or how much more will be put in. After the fall you cannot refuse any more. The last moment at which *no* costs nobody anything is the moment before the motor.
:::
