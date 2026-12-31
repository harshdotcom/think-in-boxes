---
title: "Design the ordering of Dabba, all of it"
key: Dabba in code
lead: "Cart, offers, payment, the life of an order, the kitchen's ticket and the message to the customer. One program in five pieces that run, and nearly every lesson of this book has a place in it."
hook: "One lunch passes many hands. Each does one thing, hands on the box and forgets it. Only the order remembers how far it has come."
links: "d-payments: the same payment, seen from outside; layers: the rules in the middle and the world around them; aggregates: why the order guards its own life; o-scheduler: used by Bhola's last wish; capstone: the whole company, drawn by you"
terms: "use case = one thing that somebody wants from the program, from the first check to the last save; order line = one dish, how many, and its price at that moment; outbox = events stored together with the change that caused them, and sent afterwards; at least once = each event arrives, perhaps twice"
docs: "Idempotent requests, Stripe API | https://docs.stripe.com/api/idempotent_requests; Hexagonal architecture, Alistair Cockburn | https://alistair.cockburn.us/hexagonal-architecture/"
---
```scene alt="A kitchen counter with four stations in a row: cart, pay, cook, tell. A lunch box travels along the counter. Juhi stands at the left end with the pencil, Bhola at the right end with a ticket in his hand."
const g=room({lamp:0}); const t=table(92,g,296,{h:60}); [['cart','b'],['pay','y'],['cook','o'],['tell','v']].forEach(([w,c],i)=>{ box(104+i*70,66,62,30,w,{fill:c,size:16}); line(135+i*70,96,135+i*70,112,{c:'soft',w:2.5}); }); dabba(135,t,{n:1,k:.8}); dabba(205,t,{n:2,k:.8}); dabba(275,t,{n:3,k:.8}); dabba(345,t,{n:3,k:.8,code:'42'}); [[155,185],[225,255],[295,325]].forEach(([a,b])=>arrow([a,t-14],[b,t-14],{c:'soft',head:7})); juhi(48,g,{look:'r',mood:'happy',pose:'up'}); bhola(430,g,{look:'l',mood:'proud',pose:'hold',hold:'42'});
```

::: why
A single class can be judged by looking at it. A program can't: its quality lies in the **borders** between the parts, and these show only when something changes or breaks. So this last design is not harder in any single place than the ones before. The difficulty is that a cart, a bank, a cook and a telephone have nothing in common, and still must agree on one lunch. What holds them together must be small, and it must know none of them too well.
:::

## From wish to parts | ask | rules inside, the world outside, one order in the middle

| Question | Answer |
| --- | --- |
| What does the customer do? | fills a cart from **one** kitchen, sees the price, pays |
| Offers? | several exist, the best **one** counts |
| Until when can one cancel? | until the cook begins, with the money back |
| Who hears of a new order? | the kitchen gets a ticket, the customer a message |
| What if the bank does not answer? | nobody loses money, nobody pays twice |
| **Left out** | riders, the menu's own life, accounts, several cities |

First sort the words by **what can change them**. Offers change every week, by marketing. The bank and the way messages are sent change by contract. The life of an order hardly ever changes. What changes slowly goes into the middle, and the rest is plugged in: [ports and adapters](@layers).

```arch alt="In the middle the ordering use cases with order, cart and price rules. On the left the app. Around it, behind interfaces: offers, payments and orders store. From the store a log of events leads to the kitchen tickets and messages." gx=66
group "rules: no import of anything outside" : u o c
a: client "Customer app" @0,1
u: app "Ordering" "use cases" @1,1 {c=y}
o: app "Order" "guards its life" @2,1 {c=y}
c: app "Cart, Price" "values" @1,0 {c=y}
f: tool "Offers" "change weekly" @0,0
p: ext "Payments" "the bank" @1,2
s: db "Orders" "order + events" @2,2
k: worker "Kitchen ticket" @3,1.5
m: worker "Message" @3,2.5
a -> u "place, cancel"
u -> o
u -> c
c -> f "asks"
u -> p "charge"
u -> s "save"
s ~> k {from=r to=l}
s ~> m {from=r to=l}
```

## What does it cost? | cart and price | the offers compete, the best one wins

```py run as=cart type hl="class Offer(Protocol) || return min(prices || class Price"
from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True)
class Dish:
    name: str
    paise: int


@dataclass(frozen=True)
class Line:
    dish: Dish
    count: int

    @property
    def paise(self) -> int:
        return self.dish.paise * self.count


class Cart:
    def __init__(self, kitchen: int) -> None:
        self.kitchen = kitchen
        self._counts: dict[Dish, int] = {}

    def add(self, dish: Dish, count: int = 1) -> None:
        if count < 1:
            raise ValueError("at least one")
        self._counts[dish] = self._counts.get(dish, 0) + count

    def lines(self) -> tuple[Line, ...]:
        return tuple(Line(d, n) for d, n in self._counts.items())


class Offer(Protocol):
    @property
    def name(self) -> str: ...
    def saves(self, food: int, delivery: int) -> int: ...


@dataclass(frozen=True)
class PercentOff:
    name: str
    percent: int
    at_most: int

    def saves(self, food: int, delivery: int) -> int:
        return min(food * self.percent // 100, self.at_most)


@dataclass(frozen=True)
class FreeDelivery:
    name: str
    above: int

    def saves(self, food: int, delivery: int) -> int:
        return delivery if food >= self.above else 0


@dataclass(frozen=True)
class Price:
    food: int
    delivery: int
    saved: int = 0
    because: str = ""

    @property
    def total(self) -> int:
        return self.food + self.delivery - self.saved


def price(cart: Cart, delivery: int, offers: list[Offer]) -> Price:
    food = sum(line.paise for line in cart.lines())
    prices = [Price(food, delivery)] + [
        Price(food, delivery, offer.saves(food, delivery), offer.name)
        for offer in offers
    ]
    return min(prices, key=lambda price: price.total)


thali, lassi = Dish("thali", 120_00), Dish("lassi", 45_50)
OFFERS: list[Offer] = [
    PercentOff("10% off", 10, at_most=50_00),
    FreeDelivery("free delivery", above=250_00),
]
for thalis in (1, 2, 5):
    cart = Cart(kitchen=7)
    cart.add(thali, thalis)
    cart.add(lassi)
    cost = price(cart, 40_00, OFFERS)
    print(f"{thalis} thali: {cost.total / 100:7.2f} ({cost.because})")
```

Each offer is a [strategy](@strategy) that answers one question: *how much would you save?* None of them knows the others. "Only the best one counts" is a rule about **all** offers, so it stands outside of them, in one line. If marketing says tomorrow "two may be added up", this one line changes and no offer does.

The [money](@value-objects) is counted in whole paise, and the price is a **value**. It is worked out once, written into the order, and never again asked for. If the thali costs ₹130 tomorrow, this order still says 120.

## The life of an order | the order | one table says what may follow what

```state alt="An order begins as paying, then paid, cooking, ready, delivered. From paying and paid it can be cancelled." gx=60
[*] @0,0
p: state "Paying" "money asked for" @1,0 {c=y}
a: state "Paid" @2,0
c: state "Cooking" @3,0
r: state "Ready" @4,0
d: final "Delivered" @4,1
x: bad "Cancelled" @2,1
[*] -> p
p -> a "yes"
a -> c "start"
c -> r "done"
r -> d "hand over"
p -> x "bank says no" {from=b to=l}
a -> x "cancel"
```

```py run as=order after=cart hl="NEXT = || def move || self._news"
from enum import StrEnum


class Status(StrEnum):
    PAYING = "paying"
    PAID = "paid"
    COOKING = "cooking"
    READY = "ready"
    DELIVERED = "delivered"
    CANCELLED = "cancelled"


NEXT = {
    Status.PAYING: {Status.PAID, Status.CANCELLED},
    Status.PAID: {Status.COOKING, Status.CANCELLED},
    Status.COOKING: {Status.READY},
    Status.READY: {Status.DELIVERED},
}


@dataclass(frozen=True)
class Event:
    order: int
    status: Status


class Order:
    def __init__(
        self, number: int, key: str, cart: Cart, cost: Price
    ) -> None:
        self.number, self.key = number, key
        self.kitchen, self.lines = cart.kitchen, cart.lines()
        self.cost, self.status = cost, Status.PAYING
        self._news: list[Event] = []
        if not self.lines:
            raise ValueError("an empty order")

    def move(self, to: Status) -> None:
        if to not in NEXT.get(self.status, set()):
            raise ValueError(f"{self.status} to {to}: not possible")
        self.status = to
        self._news.append(Event(self.number, to))

    def take_news(self) -> list[Event]:
        news, self._news = self._news, []
        return news
```

"Cancel only until the cook begins" is not written as an `if` anywhere. It is an arrow that does **not** exist in the table. The order also notes what has happened to it, and tells nobody: it does not know that kitchens and telephones exist. Whoever saves it takes the news along.

::: trade A class for each state, or a table?
- [State objects](@state) | each state can behave in its own way | six small classes, and the overview is lost | states with really different behaviour, such as a machine with buttons
- A table of allowed steps | the whole life on ten lines, and it is the drawing | only says what is allowed, not what is done | the states differ only in what may follow, as here
:::

## Money and memory | the use case | write down, ask the bank, write down again

Now the most dangerous stretch of the program: between our store and somebody else's bank. The order is saved **before** the bank is asked, as "paying", together with a key that the app made up for this press of the button.

```seq alt="The app places an order with a key. Ordering saves it as paying and asks the bank. The answer gets lost and the order stays in paying. A minute later the watcher asks the bank again with the same key, hears yes, and the order is paid."
actors: a "App" client, u "Ordering" app, s "Orders" db, b "Bank" ext
a -> u: place(key k1, cart)
u -> s: save, "paying"
u -> b: charge(k1, 331)
b -> b: takes the money
b --x u: yes (lost)
u --> a: we are checking your payment
... a minute later
u -> s: who is still "paying"?
u -> b: charge(k1, 331)
b --> u: yes, k1 is paid. Not taken again
u -> s: save, "paid", with the event
```

```py run as=app after=order hl="if old := || except NoAnswer || self.log += "
from copy import deepcopy


class NoAnswer(Exception):
    pass


class Payments(Protocol):
    """The same key is never charged twice."""

    def charge(self, key: str, paise: int) -> bool: ...
    def refund(self, key: str) -> None: ...


class Orders(Protocol):
    def new_number(self) -> int: ...
    def get(self, number: int) -> Order: ...
    def all(self) -> list[Order]: ...
    def save(self, order: Order) -> None: ...


class Ordering:
    def __init__(
        self, orders: Orders, payments: Payments, offers: list[Offer]
    ) -> None:
        self._orders, self._payments = orders, payments
        self._offers = offers

    def place(self, key: str, cart: Cart) -> Order:
        if old := [o for o in self._orders.all() if o.key == key]:
            return old[0]  # the same press of the button
        cost = price(cart, 40_00, self._offers)
        order = Order(self._orders.new_number(), key, cart, cost)
        self._orders.save(order)
        self._charge(order)
        return order

    def _charge(self, order: Order) -> None:
        try:
            paid = self._payments.charge(order.key, order.cost.total)
        except NoAnswer:
            return  # stays "paying", nobody knows more yet
        order.move(Status.PAID if paid else Status.CANCELLED)
        self._orders.save(order)

    def check_open(self) -> None:
        for order in self._orders.all():
            if order.status is Status.PAYING:
                self._charge(order)

    def cancel(self, number: int) -> None:
        order = self._orders.get(number)
        if order.status is Status.PAYING:
            raise ValueError("the bank has not answered yet")
        order.move(Status.CANCELLED)  # refuses if it is too late
        self._orders.save(order)
        self._payments.refund(order.key)

    def move(self, number: int, to: Status) -> None:
        order = self._orders.get(number)
        order.move(to)
        self._orders.save(order)


class Memory:
    """Orders for tests. Order and events are saved in one step."""

    def __init__(self) -> None:
        self._orders: dict[int, Order] = {}
        self.log: list[Event] = []

    def new_number(self) -> int:
        return len(self._orders) + 1

    def get(self, number: int) -> Order:
        return deepcopy(self._orders[number])

    def all(self) -> list[Order]:
        return [deepcopy(order) for order in self._orders.values()]

    def save(self, order: Order) -> None:
        self.log += order.take_news()
        self._orders[order.number] = deepcopy(order)
```

`Ordering` never says *Stripe*, *SQL* or *SMS*. It names what it needs in its own words, and the outside fits itself to that. `except NoAnswer: return` is the most important line. A silent bank does not mean no. It means **we do not know**, and "paying" is the honest name for not knowing. That is also why `cancel` refuses while an order is paying: otherwise we would cancel an order whose money the bank may already have taken, and nobody would give it back. Real payment companies support the key: Stripe answers a repeated request with the result of the first one, and keeps a key for at least a day. So "paying" must be settled within hours, not weeks.

(In the database `key` is a unique column, since two presses may arrive at two servers in the same moment. The search in `place` alone would not stop that.)

One hole is left, and you may have found it: in `cancel`, the program can stop **after** the save and **before** the refund. Then the order is cancelled and the money is still with us. The cure is already in the design. Take the refund out of `cancel` and let a listener do it when it hears "cancelled": the event is stored together with the order, so it can't be forgotten, and with the key a second refund does no harm.

## Those who listen | the listeners | each reads the log at its own place

The kitchen and the customer hear of an order through the log. Each listener remembers **how far it has read**. If the ticket printer is out of paper, only the tickets wait.

```py run as=desk after=app hl="self._read += 1 || if event.order in self.printed"
from collections.abc import Callable


class Reader:
    def __init__(self, name: str, hear: Callable[[Event], None]) -> None:
        self.name, self._hear, self._read = name, hear, 0

    def catch_up(self, log: list[Event]) -> None:
        while self._read < len(log):
            try:
                self._hear(log[self._read])
            except OSError as error:
                print(f"   {self.name} waits: {error}")
                return
            self._read += 1


class Tickets:
    def __init__(self, orders: Orders) -> None:
        self._orders, self.has_paper = orders, True
        self.printed: dict[int, str] = {}

    def hear(self, event: Event) -> None:
        if event.status is not Status.PAID:
            return
        if event.order in self.printed:
            return  # heard before
        if not self.has_paper:
            raise OSError("no paper")
        lines = self._orders.get(event.order).lines
        text = ", ".join(f"{x.count} {x.dish.name}" for x in lines)
        self.printed[event.order] = text


TEXTS = {
    Status.PAID: "Thank you! The kitchen knows.",
    Status.READY: "Your lunch is on its way.",
    Status.CANCELLED: "Cancelled. You pay nothing.",
}


def message(event: Event) -> None:
    if event.status in TEXTS:
        print(f"   to customer {event.order}: {TEXTS[event.status]}")
```

Now the whole kitchen at once, with a bank that takes the money and loses its voice:

```py run after=desk hl="self.taken.setdefault || sum(bank.taken.values())"
class Bank:
    """A stand-in: takes the money and may lose the answer."""

    def __init__(self) -> None:
        self.taken: dict[str, int] = {}
        self.silent = False

    def charge(self, key: str, paise: int) -> bool:
        self.taken.setdefault(key, paise)
        if self.silent:
            raise NoAnswer
        return True

    def refund(self, key: str) -> None:
        self.taken[key] = 0


orders, bank = Memory(), Bank()
app, tickets = Ordering(orders, bank, OFFERS), Tickets(orders)
readers = [Reader("tickets", tickets.hear), Reader("messages", message)]


def step(text: str) -> None:
    print(text)
    for reader in readers:
        reader.catch_up(orders.log)


cart = Cart(kitchen=7)
cart.add(thali, 2)
cart.add(lassi, 2)

bank.silent = True
first = app.place("k1", cart)
again = app.place("k1", cart)  # an impatient thumb
step(f"order {first.number}, again {again.number}: {first.status}")

bank.silent, tickets.has_paper = False, False
app.check_open()
step("the bank speaks again")
tickets.has_paper = True
step("new paper")
print("tickets:", tickets.printed, "taken:", sum(bank.taken.values()))

app.move(1, Status.COOKING)
try:
    app.cancel(1)
except ValueError as error:
    step(f"too late: {error}")
second = app.place("k2", cart)
app.cancel(second.number)
step("the second one is cancelled")
print("tickets:", len(tickets.printed), "taken:", sum(bank.taken.values()))
```

Follow the money: food and delivery make ₹371, free delivery brings it to ₹331, and that is taken **once**, although the bank was asked twice. Follow the paper: the message went out while the ticket was waiting. And look at the last line, it hides something.

::: gadbad Two tickets, one lunch
The second order was paid and cancelled before anybody read the log. The readers then see "paid" and "cancelled", one after the other. How many tickets were printed, and what does the cook do?
---
Two. The ticket reader hears "paid", prints, and does not care for "cancelled". The cook cooks a lunch that nobody pays for. An event tells what **was** true when it was written, and a slow reader hears it late.

Two cures, and you need both. Before printing, ask the order how it stands *now*: if it is no longer paid, print nothing. And listen to "cancelled": if the ticket is out already, print a second one that says STOP. The rule for every listener: an event is a reason to **look**, not the truth of this moment.
:::

## Tomorrow at half past twelve | the wish | count the places that you must touch

::: bhola Order today, eat tomorrow
"The office wants to order **now** for tomorrow, 12:30! They pay now. But if the ticket comes today, my cook cooks it today." Before you look: which parts change?
---
The order gets one more fact, `wanted`, and only the ticket reader cares. It does not print, it makes an appointment with the [scheduler](@o-scheduler).

```py run after=desk hl="self._wanted || self._plan"
from heapq import heappop, heappush


class TimedTickets(Tickets):
    COOKING_TIME = 45

    def __init__(self, orders: Orders, wanted: dict[int, int]) -> None:
        super().__init__(orders)
        self._wanted = wanted  # in real life a field of the order
        self._plan: list[tuple[int, int]] = []

    def hear(self, event: Event) -> None:
        if minute := self._wanted.get(event.order):
            if event.status is Status.PAID:
                due = minute - self.COOKING_TIME
                heappush(self._plan, (due, event.order))
        else:
            super().hear(event)

    def tick(self, now: int) -> None:
        while self._plan and self._plan[0][0] <= now:
            _, number = heappop(self._plan)
            if self._orders.get(number).status is Status.PAID:
                super().hear(Event(number, Status.PAID))


class Yes:
    def charge(self, key: str, paise: int) -> bool:
        return True

    def refund(self, key: str) -> None:
        pass


orders = Memory()
app = Ordering(orders, Yes(), [])
tickets = TimedTickets(orders, wanted={1: 750, 2: 750})
reader = Reader("tickets", tickets.hear)
cart = Cart(kitchen=7)
cart.add(thali, 20)
for key in ("mon", "tue", "now"):
    app.place(key, cart)
app.cancel(2)
reader.catch_up(orders.log)
print("at once:  ", list(tickets.printed))
tickets.tick(now=704)
print("at 11:44: ", list(tickets.printed))
tickets.tick(now=705)
print("at 11:45: ", list(tickets.printed))
```
Order 2 was cancelled in the meantime, and it is not printed, because the ticket asks how the order stands *now*. Cart, offers, payment, the life of an order and the messages stayed closed. The appointments lie in memory here. In real life they are rows with a due time, so that a restart does not eat tomorrow's lunch.
:::

::: draw Where did you see this before?
Take a sheet, draw the program from memory, and write next to each part the name of the lesson that it comes from. Eight or more are good. Then mark in red the two places where a **new bank** would touch the code.
---
```arch alt="The parts of the program, each with the idea it comes from: offers strategy, price value object, order aggregate and state table, ordering use case, payments port and idempotency, orders repository and outbox, readers observer with a place in the log." gx=34 gy=36
a: tool "Offers" "strategy" @0,0
b: app "Price, Line" "value objects" @1,0
c: app "Order" "aggregate, states" @2,0 {c=y}
d: app "Ordering" "use case, injected" @1,1 {c=y}
e: ext "Payments" "port, idempotency" @0,1 {hot}
f: db "Orders" "repository, outbox" @2,1
g: log "Log" "events" @3,1
h: worker "Tickets" "observer, own pace" @3,0
i: worker "Messages" "observer" @4,1
d -> b
d -> c
d -> e
d -> f
b -> a
f -> g
g ~> h
g ~> i
```
A new bank is one new class that fulfils `Payments`, and one line at the place where all parts are put together. If you marked `Ordering` too, look for the word that knows too much. There is a second lesson in this drawing: none of these names was needed to *write* the program. They are needed to **talk** about it.
:::

::: ask Why not one transaction around everything, the bank included?
Because the bank does not take part in it. Our database can take back our rows, but not a charge at another company. And while we wait for the bank, the transaction would hold its locks, for seconds. So: a short transaction before, the call outside, a short one after, and a state for the time between. With more than two such partners it becomes a [saga](@sagas).
:::

::: ask Which test would you write first?
The one with the lost answer. It is the only place where real money can vanish, and the fake bank makes it cheap. After it a random one: place, cancel, silence, retry in any order, and at the end the law *money taken = the total of all orders that are paid and not cancelled*. Pictures of the screen come last.
:::

::: ask Is this too much for one kitchen with 40 orders a day?
The files are, the borders are not. With one kitchen `Memory` could be a SQLite file and the readers two function calls. But "paying" as a state, the key and the price inside the order are needed with the **first** order. Leave out machines when you are small. Do not leave out truth.
:::

::: quiz The message service is broken for an hour. What happens to orders and tickets?
- [ ] New orders fail, since not all listeners can be told
- [ ] Orders work, but the messages of this hour are lost
- [x] Orders and tickets go on, and the messages come an hour late
---
The order is complete as soon as it is saved with its event. Each reader has its own place in the log, so one that stands still holds up nobody. Afterwards it reads on where it stopped. Whether a message "your lunch is on its way" should still be sent an hour late is a fair question: a good listener looks at the time as well.
:::
