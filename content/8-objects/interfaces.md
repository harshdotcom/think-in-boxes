---
title: "Interfaces: a promise with a name"
key: Interfaces
lead: "An interface lists what one object may ask of another, and says nothing about who will do it. Code that knows only the promise works with every object that keeps it, also with those written next year."
hook: "Say a dish, get a dish. Who cooks behind the hatch today, you do not know, and you do not need to."
links: "encapsulation: the wall, of which this is the door plan; strategy: the pattern that lives from this lesson; lsp: what it takes to really keep a promise; dip: which side should own the promise; rest-api: a promise between two companies"
terms: "interface = a named list of calls that an object promises to answer; contract = the calls together with what they mean, what they need and how they fail; polymorphism = one call, and each object answers in its own way; duck typing = an object is accepted if it has the method that is called; Protocol = in Python, an interface that is checked by shape; abstract base class = a parent that cannot be made into an object until its open methods are filled in"
docs: "PEP 544, Protocols: structural subtyping | https://peps.python.org/pep-0544/; abc, abstract base classes, Python documentation | https://docs.python.org/3/library/abc.html; Go FAQ, types and interfaces | https://go.dev/doc/faq"
---
```scene alt="A wall with a hatch divides the room. On the left a customer says thali. Above the hatch hangs a sign: say a dish, get a dish. On the right behind the wall stand Bhola, another cook and the server Hands."
const g=room({lamp:85}); box(168,0,20,230,'',{fill:'steel',r:0}); box(160,112,36,56,'',{fill:'dark',r:3}); box(206,14,190,30,'say a dish, get a dish',{fill:'y',size:15}); person(80,g,{i:3,look:'r',pose:'give',mood:'happy',say:'Thali!',sx:-6}); bhola(250,g,{look:'l',mood:'happy',pose:'give'}); person(335,g,{i:2,look:'l',mood:'calm'}); hands(422,g,{look:'l',mood:'happy'});
```

::: why
When A calls B, A has to know something about B. Everything it knows is something that can no longer change freely. So the less A knows, the longer both can live. What is the **least** A must know? Not the name of B, not how B works, not what else B can do. Only this: which question may I ask, and what will I get? If that little bit of knowledge gets a name of its own, A can depend on the name, and B can be replaced behind it.
:::

::: talk
bhola: Send the customer a message when the box leaves. By SMS.
juhi: Always by SMS?
bhola: Always! Except in offices, there by e-mail. And my aunt has no phone.
juhi think: So not "send an SMS". "Tell the customer".
:::

## Say what you need, not who does it | the promise | a name for the calls that I need

The checkout needs one thing: somebody who can carry a text to a person. Write exactly that down.

```py run type as=channel hl="class Channel(Protocol) || def send(self, to: str, text: str) -> None: ... || channel: Channel"
from typing import Protocol


class Channel(Protocol):
    def send(self, to: str, text: str) -> None: ...


class Sms:
    def send(self, to: str, text: str) -> None:
        print(f"SMS to {to}: {text[:20]}")


class Email:
    def send(self, to: str, text: str) -> None:
        print(f"Mail to {to}: Dear customer, {text}")


def box_left(customer: str, channel: Channel) -> None:
    channel.send(customer, "your lunch is on its way")


box_left("Asha", Sms())
box_left("Ravi", Email())
```

`Channel` is an **interface**. It has no code, only the shape of a call. `box_left` does not contain the words `Sms` or `Email`, so nothing you do to those classes, and no new class beside them, can break it.

```class alt="Dispatch points to the interface Channel, which has one method send. Sms, Email and DoorBell point up to Channel with dashed lines and hollow triangles."
class Dispatch @0,0
+ box_left(customer)
interface Channel @1,0
+ send(to, text)
class Sms @0,1
+ send(to, text)
class Email @1,1
+ send(to, text)
class DoorBell @2,1
+ send(to, text)
Dispatch --> Channel "asks"
Sms ..|> Channel
Email ..|> Channel
DoorBell ..|> Channel
```

A dashed line with a hollow triangle means **"keeps this promise"**. Look at the direction of the arrows. The caller points to the promise, and the ones who keep it point to it as well. Nobody points down.

## One call, many answers | polymorphism | the object decides what the call does

The same line `channel.send(...)` did two different things. Which code runs is decided **by the object, at the moment of the call**. This is **polymorphism**, "many shapes". It replaces a question you would otherwise ask everywhere:

```py run wrong as=ifs
def box_left_by_type(customer: str, kind: str) -> None:
    text = "your lunch is on its way"
    if kind == "sms":
        print(f"SMS to {customer}: {text[:20]}")
    elif kind == "email":
        print(f"Mail to {customer}: Dear customer, {text}")
    else:
        raise ValueError(kind)


box_left_by_type("Asha", "sms")
```

One such `if` is harmless. But the same chain comes back for the price of a message, for its log, for its longest text, and every new channel must find all of them. With an interface, a new channel is one new class.

## Three ways to check a promise | duck, Protocol, ABC | when do you learn that a method is missing?

Python asks for no promise at all. It looks for the method when the line runs: if it walks like a duck and quacks like a duck, it is a duck. That is **duck typing**. The mistake shows up late:

```py after=channel error="AttributeError" notype
class Pigeon:
    def deliver(self, to: str, text: str) -> None:
        print("flap flap")


box_left("Asha", Pigeon())
```

An **abstract base class** complains earlier, when somebody tries to make the object:

```py error="TypeError" notype hl="@abstractmethod"
from abc import ABC, abstractmethod


class Channel(ABC):
    @abstractmethod
    def send(self, to: str, text: str) -> None: ...


class Pigeon(Channel):
    def deliver(self, to: str, text: str) -> None:
        print("flap flap")


Pigeon()
```

And with a `Protocol`, as in the first example, a type checker such as mypy finds the pigeon before the program runs at all, in the line `box_left("Asha", Pigeon())`.

::: trade How do you write down a promise in Python?
- Duck typing | nothing to write | the promise is only in your head, and errors come at run time | scripts, small private helpers
- `Protocol` | the class need not know about it, also works for classes you did not write; checked before running | needs a type checker, or nobody checks anything | the usual choice in typed code
- `ABC` | fails when the object is made, can bring shared code along | each class must name its parent, and is tied to it | a family you own, with common steps
:::

Other languages chose one of these ways. In Java and C# a class must name its interfaces (Java: `implements`), like the ABC. In Go and TypeScript the shape is enough, like the protocol. The Go FAQ names an advantage: an interface can be added later, without touching the types that already fit.

## The promise is more than the shape | contract | meaning, limits and failure belong to it

The checker compares names and types. It cannot see what a call **means**.

::: gadbad It has the right shape
The new `Sms` class of a supplier passes the type checker. When the network is down it returns `None`, like always, and writes "failed" into its own log file. `box_left` works well in every test. What happens on the day the network goes down?
---
Nobody notices. The customers hear nothing, and Dabba believes that all of them were told. The shape fits, the contract is broken: everybody assumed that *no error* means *it was sent*, and nobody had written it down.

So write it down, and turn it into a test that **every** channel has to pass:

```py run as=contract after=channel hl="Return only when || def check_channel"
class CannotSend(Exception):
    pass


class CarefulChannel(Protocol):
    def send(self, to: str, text: str) -> None:
        """Return only when the message was handed over.
        Raise CannotSend otherwise. The text may be cut at 160 letters."""


class SilentSms:
    def send(self, to: str, text: str) -> None:
        if not to:
            print("(log: failed)")


def check_channel(channel: CarefulChannel) -> str:
    try:
        channel.send("", "nobody lives here")
    except CannotSend:
        return "keeps the promise"
    return "stays silent about a failure"


print(check_channel(SilentSms()))
```
:::

A **contract** therefore has four parts: what the caller must bring, what it gets back, how failure looks, and what else changes. The types cover half of the first two. The rest is words and tests.

## Small, and named by the one who needs it | small | one or two methods, seen from the caller

Which methods belong in an interface? Not everything the class can do. Only what **this caller** needs. `Sms` may also have `balance_left()` and `change_sender()`. The dispatcher has no use for them, so they are not in `Channel`, and an e-mail does not have to invent an answer.

A well-known example is Go's `io.Writer`: one method, `Write`. Files, network connections, compressors and buffers fit it, and so all of them can be plugged into each other.

::: trap An interface for every class
`OrderService` and `IOrderService`, `MenuImpl` and `Menu`: one promise, one keeper, for ever. The reader jumps twice and learns nothing. Wait for a reason: a second implementation, a slow or costly thing that you want to replace in tests, or a border between two teams.
:::

::: bhola If the SMS fails, ring the bell
"When the SMS does not get through, send a mail. If that fails too, somebody rings the door." How do you add this without opening `box_left` or any channel?
---
```py run after=contract hl="class FirstThatWorks || channel.send(to, text)"
class Broken:
    def send(self, to: str, text: str) -> None:
        raise CannotSend("no network")


class FirstThatWorks:
    def __init__(self, *channels: Channel) -> None:
        self._channels = channels

    def send(self, to: str, text: str) -> None:
        for channel in self._channels:
            try:
                channel.send(to, text)
                return
            except CannotSend as problem:
                print("  next one, because:", problem)
        raise CannotSend("nobody could be reached")


box_left("Asha", FirstThatWorks(Broken(), Email()))
```
`FirstThatWorks` **is** a channel, made of channels, and it fails in the way the contract names. The caller cannot tell the difference. Small interfaces can be stacked like tiers, and that is most of what the patterns in parts 10 and 11 do.
:::

::: draw What time is it?
"On Fridays delivery is free." The rule calls `datetime.now()`, so its test passes only on Fridays. Draw a class diagram with an interface that makes the rule testable on a Tuesday. Who points to whom?
---
```class alt="FridayRule points to the interface Clock with the method today. SystemClock and FixedClock keep the promise."
class FridayRule @0,0
+ is_free() -> bool
interface Clock @1,0
+ today() -> date
class SystemClock @0,1
+ today() -> date
class FixedClock @1,1
- day: date
+ today() -> date
FridayRule --> Clock "asks"
SystemClock ..|> Clock
FixedClock ..|> Clock
```
The shop gets a `SystemClock`, the test a `FixedClock(friday)`. For a single method without data you could also pass a plain function, `today: Callable[[], date]`: that is a promise too, the smallest there is.
:::

::: quiz A class has all methods of a `Protocol` with the right types. What does the type checker know?
- [ ] That the class does the right thing
- [x] That the calls fit together
- [ ] That the class was written for this protocol
---
Shape, not meaning. A `send` that throws every message away has a perfect shape. Meaning is written in the contract and proved, as far as possible, by tests that every implementation has to pass.
:::
