---
title: "Observer: tell everyone who asked to be told"
key: Observer
lead: "Something happens in one object, and others want to react. Let them put their names on a list. The object then tells the list, and never learns who is on it."
hook: "The fridge says one sentence: it is getting warm in here. Who listens, and what they do about it, is not the fridge's business."
links: "coupling: the arrow that this pattern turns around; o-pubsub: the same idea grown into a whole design; fan-out: one message for many readers, between machines; mediator: when the listeners start to talk to each other; delivery: what is promised when a message leaves the process"
terms: "observer = an object that asked to be told when something happens; subject = the object in which it happens, and which keeps the list; push = the message carries the news; pull = the message only says that there is news, and the listener fetches it; lapsed listener = a listener that nobody needs any more and that is still on the list"
docs: "Signals, Django documentation | https://docs.djangoproject.com/en/stable/topics/signals/; DOM Standard, events and listeners | https://dom.spec.whatwg.org/#events; weakref, WeakMethod, Python documentation | https://docs.python.org/3/library/weakref.html#weakref.WeakMethod"
---
```scene alt="A tall steel fridge says minus four. Three cables lead from it to Juhi with a logbook, to Bhola's phone and to a red alarm lamp."
const g=room({lamp:0}); box(30,g-140,78,140,'',{fill:'steel'}); line(30,g-92,108,g-92,{c:'edge',w:3}); box(44,g-126,50,24,'-4',{fill:'r',size:16}); line(98,g-78,98,g-50,{c:'dark',w:4}); bubble(96,34,'Warm in here!',[80,g-142]); cable([108,g-30],[206,g-44],{c:'y',sag:14}); juhi(214,g,{look:'r',mood:'doubt',pose:'hold',hold:'log'}); cable([108,g-20],[318,g-6],{c:'b',sag:8}); bhola(330,g,{look:'r',mood:'shock',pose:'hold'}); phone(366,g-46,'-4 !',{w:34,h:48}); cable([108,g-110],[438,g-132],{c:'r',sag:-74}); box(420,g-120,36,16,'',{fill:'dark',r:3}); circle(438,g-130,14,{fill:'r'}); spark(438,g-132,22,'r');
```

::: why
Whoever causes a change knows **that** something happened. Whoever reacts knows **what to do about it**. These are two kinds of knowledge, and they grow at different speeds: the fridge measures as it did last year, but every month somebody new wants to know. If the fridge calls each of them by name, the stable thing depends on the changing things. So turn the arrow around. The curious ones come to the fridge and sign a list, and the fridge only promises to read the list aloud.
:::

::: talk
bhola: When the fridge gets warm, call me.
bhola: And write it in the book. And sound the alarm.
juhi: Tell the fridge?
bhola: No, tell *me*! Well, all of us.
:::

## The fridge that knows everybody | the pain | the source must be opened for each new listener

```py run wrong
def send_sms(number: str, text: str) -> None:
    print(f"sms to {number}: {text}")


class Fridge:
    def __init__(self) -> None:
        self.log: list[float] = []

    def measure(self, celsius: float) -> None:
        self.log.append(celsius)
        if celsius > -10:
            send_sms("Bhola", f"{celsius} degrees")
            print("ALARM")


Fridge().measure(-4.0)
```

A class that reads a thermometer now depends on the SMS company. A test of the thermometer sends messages. And when Bhola wants a lamp at the door, somebody opens the fridge again.

## Sign the list | the pattern | listeners sign up, the subject reads the list aloud

```class alt="Fridge, the subject, holds many Observers. Logbook and Siren implement Observer and look at the fridge."
class Fridge @0,0 "Fridge (subject)"
+ celsius: float
- observers: list
+ attach(Observer)
+ detach(Observer)
+ measure(celsius)
interface Observer @2,0
+ update(fridge)
class Logbook @0.9,1 "Logbook (concrete observer)"
+ update(fridge)
class Siren @2.9,1 "Siren (concrete observer)"
+ update(fridge)
Fridge o-- Observer "tells" {b=*}
Logbook ..|> Observer
Siren ..|> Observer
```

```py run as=classic hl="for observer in list(self._observers) || observer.update(self)"
from typing import Protocol


class Observer(Protocol):
    def update(self, fridge: "Fridge") -> None: ...


class Fridge:
    def __init__(self) -> None:
        self.celsius = -18.0
        self._observers: list[Observer] = []

    def attach(self, observer: Observer) -> None:
        self._observers.append(observer)

    def detach(self, observer: Observer) -> None:
        self._observers.remove(observer)

    def measure(self, celsius: float) -> None:
        self.celsius = celsius
        for observer in list(self._observers):
            observer.update(self)


class Logbook:
    def update(self, fridge: Fridge) -> None:
        print(f"log: {fridge.celsius}")


class Siren:
    def update(self, fridge: Fridge) -> None:
        if fridge.celsius > -10:
            print("ALARM")


fridge = Fridge()
fridge.attach(Logbook())
fridge.attach(Siren())
fridge.measure(-17.5)
fridge.measure(-4.0)
```

```seq alt="Logbook and Siren attach themselves to the fridge. The fridge measures minus four, then tells Logbook and Siren one after the other. Each asks the fridge for the temperature. The siren rings." still
actors: t "Thermometer" cron, f "Fridge" app, l "Logbook" app, s "Siren" app
l -> f: attach(self)
s -> f: attach(self)
... hours later
t -> f: measure(-4.0)
f -> l: update(fridge)
l -> f: celsius?
f -> s: update(fridge)
s -> f: celsius?
s -> s: ALARM
```

`Fridge` is the **subject**, the others are **observers**. Look at the word `list(...)` in the loop: it reads from a **copy**. If a listener signs off while it is being told, the original list changes under the loop, and somebody else gets skipped. Browsers do the same: the DOM Standard copies the list before it calls the first listener.

## Push or pull? | the message | send the news itself, or only that there is news

In the version above, the message is only *look at me*. The listener asks the fridge for what it needs. That is **pull**. The other way is **push**: the message is a small object that contains the news. In Python the listener can then be any function.

```py run as=push hl="Listener = || celsius: float || return leave || listener(event)"
from collections.abc import Callable
from dataclasses import dataclass


@dataclass(frozen=True)
class Measured:
    celsius: float
    before: float


Listener = Callable[[Measured], None]


class Fridge:
    def __init__(self) -> None:
        self._celsius = -18.0
        self._listeners: list[Listener] = []

    def on_measured(self, listener: Listener) -> Callable[[], None]:
        self._listeners.append(listener)

        def leave() -> None:
            self._listeners.remove(listener)

        return leave

    def measure(self, celsius: float) -> None:
        event = Measured(celsius, before=self._celsius)
        self._celsius = celsius
        for listener in list(self._listeners):
            listener(event)


log: list[Measured] = []
fridge = Fridge()
fridge.on_measured(log.append)
leave = fridge.on_measured(lambda event: print("Bhola hears", event.celsius))
fridge.measure(-17.5)
leave()
fridge.measure(-4.0)
print(log[-1])
```

No class `Observer`, no `update`, and even `log.append` is a listener. `on_measured` gives back a function that signs you off again, so nobody has to keep the listener for that.

::: trade What goes into the message?
- Pull: only "I changed" | one signature for ever, and each listener takes what it wants | the listener must know the subject, and sees its state **now**, not at the moment of the event | drawing a screen: only the latest value counts
- Push: an event object | the listener needs no subject, events can be stored, sent and tested | somebody must decide what is in it, and a new wish means a new field | logs, bills, anything that must hear *every* change
:::

The word **now** is where bugs hide. If the telling is delayed, perhaps through a queue, a pulling listener can hear twice about −4 and never about −17.5. An event that carries its own values cannot be too late.

## Four ways in which it goes wrong | the traps | order, errors, circles, forgotten listeners

::: predict The alarm is broken
Three listeners sign up: the logbook, the alarm, and Bhola's phone. The alarm raises an exception. Who hears about the warm fridge?
```py error="OSError" after=push hl="raise OSError"
def alarm(event: Measured) -> None:
    raise OSError("no power on the siren")


fridge = Fridge()
fridge.on_measured(lambda event: print("log", event.celsius))
fridge.on_measured(alarm)
fridge.on_measured(lambda event: print("Bhola hears", event.celsius))
fridge.measure(-4.0)
```
---
Only the logbook. Bhola hears nothing, and the exception comes out of `measure`, so it looks as if the *thermometer* were broken. The person who added the alarm has broken the phone of somebody they do not know.
:::

**Errors.** Decide what one failing listener means to the others. In Django's signals, `send` lets the error through, and some receivers may never be told, while `send_robust` tells everybody and returns the errors. A browser reports the error and goes on. The careful version is short:

```py run after=push hl="failed.append(error) || return failed"
def tell_all(listeners: list[Listener], event: Measured) -> list[Exception]:
    failed: list[Exception] = []
    for listener in list(listeners):
        try:
            listener(event)
        except Exception as error:
            failed.append(error)
    return failed


def alarm(event: Measured) -> None:
    raise OSError("no power on the siren")


def phone(event: Measured) -> None:
    print("Bhola hears", event.celsius)


print("failed:", tell_all([alarm, phone], Measured(-4.0, before=-18.0)))
```

Whoever gets this list must write it to a log. An error that is caught and dropped is worse than one that stops the program.

**Order.** Most libraries call listeners in the order in which they signed up. Do not build on it, because that order depends on which file was loaded first. If the bill must be written before the mail goes out, that is not two listeners. It is one listener with two steps.

**Circles.** A listener that changes the subject starts a new round of telling, inside the old one. The thermostat cools, the fridge measures, the thermostat hears it, cools... Tell only when a value really changed, and let listeners look, not touch.

**Forgotten listeners.** This one makes no noise at all.

```strip alt="A comic in three panels. A reader takes the newspaper at the door. The reader has moved out. Papers pile up before the empty house and nobody stops the delivery."
cap: Somebody signs up.
const g=night({y:200,moon:0}); path('M14 98L64 60L114 98Z',{fill:'r'}); box(20,98,88,g-98,'',{fill:'o',r:2}); door(50,g); box(80,122,20,22,'',{fill:'y',r:2}); person(175,g,{i:1,look:'l',mood:'happy',pose:'hold'}); paper(140,g-88,34,42,3); 
---
cap: They move out, and tell everybody but the paper.
const g=night({y:200,moon:0}); path('M14 98L64 60L114 98Z',{fill:'r'}); box(20,98,88,g-98,'',{fill:'o',r:2}); door(50,g); box(80,122,20,22,'',{fill:'y',r:2}); person(215,g,{i:1,look:'r',walk:1,mood:'calm'}); box(226,g-60,44,34,'',{fill:'wood'}); 
---
cap: The list still holds the name. The pile grows.
const g=night({y:200,moon:0}); path('M14 98L64 60L114 98Z',{fill:'r'}); box(20,98,88,g-98,'',{fill:'o',r:2}); door(50,g); box(80,122,20,22,'',{fill:'y',r:2}); for(let i=0;i<7;i++) paper(118+(i%2)*6,g-16-i*13,46,14,0); gadbad(232,g,{look:'l',mood:'laugh'});
```

The list in the subject is a **reference**. As long as the fridge lives, everything on its list lives too:

```py run after=push hl="del screen"
import gc
import weakref


class Screen:
    def __init__(self, fridge: Fridge) -> None:
        self.leave = fridge.on_measured(self.show)

    def show(self, event: Measured) -> None:
        print("closed screen still draws", event.celsius)


fridge = Fridge()
screen = Screen(fridge)
watch = weakref.ref(screen)
del screen
gc.collect()
print("still in memory:", watch() is not None)
fridge.measure(-12.0)
```

This is called the **lapsed listener**, and it is one of the common memory leaks in programs with screens. The straight cure: whoever signs up also signs off, for example when the screen closes. The other cure is a list of **weak references**, which do not keep an object alive. Django does that by default, and it brings the opposite surprise: a receiver that nobody else holds, such as a function defined inside another function, can vanish and is then never called.

::: bhola Only if it is serious, and only once
"My phone rang forty times last night! Call me when it goes above −10. And then not again until it was cold in between." Where does this rule go: into the fridge, into the phone, or somewhere else?
---
Not into the fridge, because the logbook wants every value. Put a small filter between the two. It is a listener itself, and it holds the real one:

```py run after=push
class WhenAbove:
    def __init__(self, limit: float, then: Listener) -> None:
        self._limit, self._then = limit, then
        self._warm = False

    def __call__(self, event: Measured) -> None:
        warm = event.celsius > self._limit
        if warm and not self._warm:
            self._then(event)
        self._warm = warm


fridge = Fridge()
fridge.on_measured(WhenAbove(-10, lambda e: print("ring!", e.celsius)))
for celsius in (-12.0, -8.0, -4.0, -3.0, -15.0, -9.0):
    fridge.measure(celsius)
```
Four measurements were too warm, and Bhola's phone rang twice. Fridge, logbook and phone stayed closed.
:::

## Observer, queue, or a plain call | the choice | who may be missing without harm?

You have met it many times: `addEventListener` in the browser, signals in Django, handlers in Python's `logging`. All of them work **inside one process**, and the subject waits until the last listener is finished. If the program stops in the middle, the rest of the list hears nothing, ever.

::: trade How does the news travel?
- A direct call | you can read it, jump to it, step through it | the caller knows the receiver | there is one receiver, and it *must* happen
- Observer | new listeners without opening the source | you cannot see in the code who reacts, and a slow listener slows the source | several independent reactions in one process
- A [queue](@queues) or a [log](@event-logs) | receivers may be slow, dead or in another service | one more machine, and messages may come twice | the reaction must survive a crash
:::

Django's own manual warns about this pattern: signals *look* like loose coupling, but can quickly lead to code that is hard to understand and debug, and if both sides are yours, a direct call is better. A good test is the question **"if this listener were missing, would the action be wrong?"** Taking the money for an order must not be a listener. Ringing a bell may be one.

::: draw A new order at Dabba
When an order is paid, four things happen: the stock goes down, the cook's screen shows it, the customer gets a message, and a counter for today's sales goes up. Draw the boxes. Which of the four are listeners, and which are direct calls?
---
```arch alt="Checkout calls Stock directly. It announces the event order paid. The cook's screen, the message and the sales counter listen, drawn as dashed arrows."
c: app "Checkout" @0,1
s: app "Stock" "must happen" @0,2
e: topic "Order paid" "the event" @1.5,1
k: app "Cook's screen" @3,0
m: app "Message" @3,1
n: app "Sales today" @3,2
c -> s "direct call"
c -> e "tells"
e ~> k
e ~> m
e ~> n
```
Without the stock change, the order itself is wrong: you would sell food that is not there. So `Checkout` calls it by name and sees whether it worked. The other three are reactions, and a fifth one may come tomorrow. Did you worry about the cook's screen? You are right, if it is missing nobody cooks. A real system would let it read from a queue that survives a crash.
:::

::: quiz A window is closed, but the program uses more and more memory each time it is opened. The window listens to a clock that lives as long as the program. What is the most likely reason?
- [ ] The clock pushes too much data in each event
- [x] The clock's list still holds every window that was ever opened
- [ ] The listeners are called in the wrong order
---
The list is a normal reference, so no closed window can be freed. And each one still reacts on every tick, so the program also gets slower. Sign off when the window closes.
:::
