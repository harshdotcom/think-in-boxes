---
title: "Testable code: hand in the clock"
key: Testable
lead: "Code is hard to test when it fetches its inputs in secret: the time, a random number, an answer from the network. Hand them in from outside, keep the decisions pure, and most tests become one line."
hook: "The rule says: after midnight, delivery is free. Juhi does not wait for midnight to test it. The clock on her table is hers to turn."
links: "dip: the interface that lets you hand in a stand-in; error-design: the failures are the part that most needs tests; isp: a small interface needs a small fake; repository: the classic place for an in-memory fake; races: time and order as hidden inputs, in threads"
terms: "seam = a place where you can change what the code does without editing it there; test double = anything that stands in for the real thing in a test; stub = gives prepared answers; spy = remembers how it was called; fake = really works, with a shortcut; mock = knows beforehand which calls must come; pure function = its result depends only on its arguments, and it changes nothing outside"
docs: "Mocks Aren't Stubs, Martin Fowler | https://martinfowler.com/articles/mocksArentStubs.html; Legacy Seam, Martin Fowler, with the definition by Michael Feathers | https://martinfowler.com/bliki/LegacySeam.html; unittest.mock, Python documentation | https://docs.python.org/3/library/unittest.mock.html; Boundaries, a talk by Gary Bernhardt, 2012 | https://www.destroyallsoftware.com/talks/boundaries"
---
```scene alt="Bright day outside the window. Juhi turns the hands of a big clock on the table to midnight."
const g=room({lamp:0}); box(28,40,96,84,'',{fill:'b',r:4}); circle(92,68,15,{fill:'y'}); line(76,40,76,124,{c:'edge',w:4}); line(28,82,124,82,{c:'edge',w:4}); text(76,150,'13:00',{size:20,b:1}); const t=table(190,g,150,{h:48}); clock(264,t-42,40,-90,-93); juhi(392,g,{look:'l',mood:'happy',hl:[270,t-74],say:'Midnight!'}); 
```

::: why
A test asks a question: *with these inputs, does this come out?* That works only if you control the inputs. But many functions take inputs that nobody can see. They look at the clock, throw dice, read a file, ask another machine. Such a function gives a different answer tomorrow, although you called it in the same way. You cannot test what you cannot repeat. So the cure is not a better test. It is a better function: one that is **given** what it depends on.
:::

::: talk
bhola: After midnight, no delivery fee. Test it well!
juhi think: At midnight?
gadbad grin: I'll set the alarm. And on the 29th of February we meet again.
:::

## Inputs that nobody sees | hidden inputs | clock, chance, network, files: they are inputs too

```py run vary wrong hl="datetime.now() || random.random()"
import random
from datetime import datetime


def fee(km: float) -> int:
    hour = datetime.now().hour
    if hour < 5:
        return 0
    lucky = random.random() < 0.01
    return 0 if lucky else round(12 * km)


print(fee(3.5))
```

By its signature, `fee` depends on the distance. In truth it has three inputs, and two came in through the back door.

```arch alt="The function fee in the middle. Distance comes in openly from the left. The clock and the dice come in hidden from below. The result goes out to the right."
k: person "Caller" @0,0
f: app "fee(km)" "decides" @1,0
o: box "a number" @2,0
c: cron "Clock" "hidden input" @0.5,1.1 {c=r}
d: tool "Dice" "hidden input" @1.5,1.1 {c=r}
k -> f "km"
f -> o
c -> f {c=r}
d -> f {c=r}
```

A test for the night rule passes between midnight and five, and fails when the office is full. And one time in a hundred the test for the day fails too, for no reason that anybody can find. Such a test is called **flaky**, and people soon learn to ignore it.

## A place to swap | the seam | change the behaviour without editing it there

Michael Feathers gave the thing we need a name. A **seam** is a place where you can change what a program does without editing in that place. The cheapest seam in the world is a parameter:

```py run type as=fee hl="now: datetime || lucky: bool"
from datetime import datetime


def fee(km: float, now: datetime, lucky: bool = False) -> int:
    if now.hour < 5 or lucky:
        return 0
    return round(12 * km)


night = datetime(2027, 3, 1, 0, 0)
day = datetime(2027, 3, 1, 13, 0)
assert fee(3.5, night) == 0
assert fee(3.5, day) == 42
assert fee(3.5, day, lucky=True) == 0
print("three rules tested, at any time of day")
```

No tool, no stand-in, no waiting. The caller, close to the edge of the program, says `fee(km, datetime.now(), random.random() < 0.01)`. If a class needs the time again and again, give it a function `now: Callable[[], datetime]` in the constructor.

::: bhola And on Sundays until six
"On Sundays the free night lasts until six. Everybody sleeps longer." You change one line. Which tests do you add, and when do you have to be awake?
---
`fee(3.5, datetime(2027, 3, 7, 5, 30)) == 0`, because 7 March 2027 is a Sunday, and the same time on a Monday must cost 42. Two lines, tested on any day. Also test six o'clock itself: the borders are where mistakes live. With `datetime.now()` inside, you would have to wait for Sunday, or not test it, and you know which of the two happens.
:::

## Stand-ins | test doubles | stub answers, spy remembers, fake works, mock expects

Sometimes the thing behind the seam is not a value but a service: the SMS company, the payment, the database. Then a **test double** takes its place. People call them all *mocks*, but there are different kinds, named by Gerard Meszaros and explained by Martin Fowler:

| | What it does | Use it for |
| --- | --- | --- |
| **Dummy** | fills a parameter, is never used | a value the test does not care about |
| **Stub** | gives a prepared answer | *what if the bank says no?* |
| **Spy** | a stub that remembers its calls | *was a message sent, and to whom?* |
| **Fake** | really works, with a shortcut | a store that keeps everything in a dictionary |
| **Mock** | knows beforehand which calls must come | strict rules about the conversation itself |

```py run
from typing import Protocol


class Bank(Protocol):
    def charge(self, rupees: int) -> bool: ...


class Notify(Protocol):
    def tell(self, words: str) -> None: ...


def checkout(total: int, bank: Bank, notify: Notify) -> bool:
    paid = bank.charge(total)
    notify.tell("Lunch is coming" if paid else "Card refused")
    return paid


class RefusingBank:  # a stub
    def charge(self, rupees: int) -> bool:
        return False


class Remember:  # a spy
    def __init__(self) -> None:
        self.told: list[str] = []

    def tell(self, words: str) -> None:
        self.told.append(words)


spy = Remember()
assert checkout(180, RefusingBank(), spy) is False
assert spy.told == ["Card refused"]
print("ok:", spy.told)
```

Ten lines for two doubles, and you can read them. Libraries can make them for you, and that has a trap in it.

::: predict The green test
`remind` has a spelling mistake: it calls `tel` and not `tell`. The test uses a ready-made `Mock`. What does it say?
```py run wrong notype
from unittest.mock import Mock


class SmsNotify:
    def tell(self, words: str) -> None: ...


def remind(notify) -> None:
    notify.tel("Your lunch is waiting")


mock = Mock()
remind(mock)
print("test is green, calls:", mock.method_calls)
```
---
Green. A `Mock` invents nearly every method that anybody asks for, so it accepts `tel` with a smile. In production this line crashes. `create_autospec(SmsNotify)` makes a mock that knows only what the real class has:
```py error="AttributeError"
from unittest.mock import create_autospec


class SmsNotify:
    def tell(self, words: str) -> None: ...


def remind(notify) -> None:
    notify.tel("Your lunch is waiting")


remind(create_autospec(SmsNotify, instance=True))
```
A type checker would have found it too, with `notify: Notify`. A double that knows more than the real thing proves nothing.
:::

## Decide in the middle, act at the edge | pure core | the core returns values, the shell does the work

The best double is the one you do not need. Split the code: a **core** that only decides, and a thin **shell** around it that reads, sends and saves. Gary Bernhardt described it in 2012 as *functional core, imperative shell*.

```arch gx=100 alt="The shell reads the clock and the orders, hands values to the core, gets back a list of messages and sends them. The core touches nothing outside."
db: db "Ledger" "orders" @0,0
ck: cron "Clock" @0,1
sh: app "Shell" "reads, sends" @1,0.5 {c=b}
co: app "Core" "rules only" @2,0.5 {c=g dy=8}
sm: ext "SMS company" @1,1.7
db -> sh
ck -> sh
sh -> co "orders, now"
co ~> sh "messages" {from=b to=b mid=4}
sh -> sm
```

```py run hl="def late_messages || -> list[Message]:"
from dataclasses import dataclass
from datetime import datetime, timedelta


@dataclass(frozen=True)
class Order:
    mobile: str
    due: datetime


@dataclass(frozen=True)
class Message:
    mobile: str
    words: str


def late_messages(orders: list[Order], now: datetime) -> list[Message]:
    limit = timedelta(minutes=30)
    late = [o for o in orders if now - o.due > limit]
    return [Message(o.mobile, "Sorry! ₹100 back.") for o in late]


noon = datetime(2027, 3, 1, 12, 0)
orders = [
    Order("98200 1", noon - timedelta(minutes=31)),
    Order("98200 2", noon - timedelta(minutes=30)),
]
print(late_messages(orders, noon))
```

The core does not send. It returns **what should be sent**, as plain values, and values can be compared with `==`. No spy, no fake. The shell that is left has no `if` worth testing, so one test with the real parts is enough to see that the wires are connected.

## Too many stand-ins | the limit | a test that repeats the code breaks with the code

```layers shape=pyramid alt="A pyramid of tests. Few through the whole system at the top, some with a real database, many of the pure core at the bottom."
"Whole system" "few: slow" r
"With a real database" "some: do the parts fit?" y
"Core, values only" "many: all rules, all borders" g
```

Doubles have a price. A test full of mocks says *first charge is called, then tell is called with these words*. That is the code, written a second time. Change the order of two calls that nobody cares about, and the test is red although nothing is broken. Fowler points out this coupling. And a double may lie: the real database refuses two equal keys, your dictionary overwrites them silently. Run the [same contract test](@lsp) against the fake and the real one.

::: trade What do you put behind a seam?
- The real thing | proves the most | slow, may cost money, needs a set-up | it is quick and harmless, or for a few tests at the edge
- A fake | reads like the real one, many tests share it | you have to keep it honest | stores
- A stub or a spy | small, one test, one answer | says nothing about the real service | failures you cannot order, such as *bank refuses*
- A mock with expected calls | checks the conversation | breaks with each refactoring | the calls themselves are the point, such as *charged exactly once*
- Nothing, a pure core | fastest, no doubles at all | you must cut the code in two | rules of any kind
:::

::: draw The birthday coupon
A nightly job reads all customers, finds those whose birthday is today, makes a random code of six signs, saves it and sends a message. Draw core and shell. What goes into the core as a value, and what comes out?
---
```seq alt="The shell reads the customers and the date, makes random codes, asks the core which coupons to make, then saves and sends."
actors: w "World" ext, s "Shell" gate, c "Core" app
s -> w: customers, today, six-sign codes
w --> s: values
s -> c: coupons(customers, today, codes)
c --> s: list of coupons with their messages
s -> w: save them
s -> w: send them
```
In: the customers, the date, a supply of codes. Out: a list of coupons. The question *what about a birthday on 29 February?* is now one line in a test. If you left `random` in the core, you can still save the design: hand in a `random.Random(7)`, which throws the same dice each time.
:::

::: quiz A test for a discount rule needs a fake database, a stub for the clock and a spy for messages. What does that tell you?
- [ ] The test is thorough
- [ ] You need a better library for mocks
- [x] The rule is mixed with reading and sending, so cut it out
---
A discount rule needs an order and a time, and gives back a number. If its test needs three stand-ins, then the design is speaking to you. Listen before you make the stand-ins more comfortable.
:::
