---
title: "Design a logging library"
key: Logging library
lead: "One line in the code, and it appears on the screen, as JSON in a file, and as a message to whoever is on duty. Or nowhere at all, and then it must cost almost nothing. A small library in which every part is a decision."
hook: "One call goes in at the top. Three slots decide for themselves whether they want it and how they write it down."
links: "observability: what logs are good for, beside numbers and traces; chain: a record walks from logger to logger up to the root; composition: parts that you plug together instead of a tree of classes; producer-consumer: the queue inside the asynchronous handler; decorator: a handler around a handler"
terms: "log record = one event as data, before it is turned into text; handler = a place where records go, with its own level and format; formatter = turns a record into text; propagation = a record also goes to the handlers of all parent loggers; asynchronous handler = puts records into a queue and lets another thread write them"
docs: "logging, Python documentation | https://docs.python.org/3/library/logging.html; QueueHandler and QueueListener, Python documentation | https://docs.python.org/3/library/logging.handlers.html#queuehandler; AsyncAppender, Logback manual | https://logback.qos.ch/manual/appenders-async-sift.html"
---
```scene alt="Juhi drops a paper slip into a funnel on a tall box. Three pipes lead from it to a screen, to a thick file, and to a bell. The bell's pipe is shut."
const g=room({lamp:0}); juhi(60,g,{look:'r',mood:'happy',pose:'give',hold:'INFO',hr:[118,100]}); path('M128 88 L204 88 L180 118 L152 118 Z',{fill:'steel'}); box(140,118,52,g-118,'LOG',{fill:'b',size:17}); [[62,'y'],[132,'g'],[200,'r']].forEach(([y,c],i)=>line(192,i===0?140:i===1?160:184,330,y+18,{c:'steel',w:9})); box(332,44,92,52,'screen',{fill:'dark',size:17}); box(332,118,92,52,'file',{fill:'paper',size:17}); box(332,190,92,40,'on duty',{fill:'o',size:16}); cross(270,g-20-14); text(270,60,'all',{size:16,c:'g'}); text(278,138,'as JSON',{size:15,c:'g'}); text(262,226,'errors only',{size:15,c:'r'});
```

::: why
A program that runs on a server has no window. When something goes wrong at night, the only thing you have is what the program wrote down *before* it went wrong. So everybody writes lines, in every part of the code, for different readers: the developer wants everything, the machine wants JSON, the person on duty wants to sleep. The place where a line is **written** cannot know who will read it. The library separates the two: the code says *what happened*, and one place in the program says *who gets to see it and how*.
:::

::: talk
juhi: Why did the order at 13:07 fail?
bhola: I have no idea. Nobody wrote it down.
gadbad happy: And if they write everything, the disk will be full. I'm patient.
:::

## Ask, then say what is out | ask | cheap when off, many readers, never a danger

| Question | Answer | What follows |
| --- | --- | --- |
| How often is it called? | thousands of times a second, mostly switched off | the *no* must be the first and cheapest step |
| Who reads? | people, programs, the one on duty | several handlers, each with its own level and format |
| Who decides? | the start of the program, not the class that logs | loggers have names, and settings go down the tree |
| What if the disk is full? | lunch must still be delivered | an error in the log never reaches the caller |
| What if the disk is slow? | the caller must not wait | a queue, and a rule for what to drop |
| **Left out** | turning files over at midnight, sending over the network | handlers of the same kind, for later |

The fourth line is the most important and the least obvious. A log is a servant. If it can stop the kitchen, it is worse than none.

## A record, and parts that plug together | the parts | level, filters, format and place are four free choices

First idea: `JsonFileLogger`, `PlainScreenLogger`, `JsonScreenLogger`, `JsonFileErrorOnlyLogger`. With 3 formats, 4 places and 4 levels this makes 48 classes. You know [the cure](@composition): give the thing parts. The event itself stays **data** for as long as possible, and becomes text only at the very end.

```class alt="Logger has a parent and handlers. Handler has a level, filters, a format and a write function. Later wraps another handler. Both implement Handles. Record is a value." gx=60
class Logger @0,0
- name: str
- level: Level or None
- parent: Logger or None
+ child(name) -> Logger
+ log(level, text, fields)
interface Handles @1,0
+ handle(record)
class Record @2,0 {c=y}
+ at: float
+ level: Level
+ name: str
+ text: str
+ fields: dict
class Handler @0.4,1
- level: Level
- filters: list[Filter]
- format: Format
- write: Write
class Later @1.6,1
- inner: Handles
- queue: Queue[Record]
+ close()
Logger o-- Handles {a=1 b=0..*}
Handler ..|> Handles
Later ..|> Handles
Handles ..> Record
```

```py run as=log type hl="if record.level < self._level || except Exception: || result = check(record)"
import json
from collections.abc import Callable, Sequence
from dataclasses import dataclass, field, replace
from enum import IntEnum
from typing import Protocol


class Level(IntEnum):
    DEBUG = 10
    INFO = 20
    WARNING = 30
    ERROR = 40


@dataclass(frozen=True)
class Record:
    at: float
    level: Level
    name: str
    text: str
    fields: dict[str, object] = field(default_factory=dict)


type Filter = Callable[[Record], Record | None]
type Format = Callable[[Record], str]


def plain(record: Record) -> str:
    more = " ".join(f"{k}={v}" for k, v in record.fields.items())
    return f"{record.level.name:7} {record.name}: {record.text} {more}"


def as_json(record: Record) -> str:
    line = {"at": record.at, "level": record.level.name, "in": record.name}
    line |= {"text": record.text, "fields": record.fields}
    return json.dumps(line, default=str)


class Handles(Protocol):
    def handle(self, record: Record) -> None: ...


class Handler:
    def __init__(
        self,
        write: Callable[[str], object],
        format: Format = plain,
        level: Level = Level.DEBUG,
        filters: Sequence[Filter] = (),
    ) -> None:
        self._write, self._format, self._level = write, format, level
        self._filters = filters
        self.failed = 0

    def handle(self, record: Record) -> None:
        if record.level < self._level:
            return
        try:
            for check in self._filters:
                result = check(record)
                if result is None:
                    return
                record = result
            self._write(self._format(record))
        except Exception:
            self.failed += 1  # never let the log hurt the caller


order = Record(0.0, Level.INFO, "orders", "paid", {"order": 7, "total": 165})
Handler(print).handle(order)
Handler(print, as_json).handle(order)
Handler(print, level=Level.ERROR).handle(order)
```

Four free choices in one class: from which **level**, through which **filters**, in which **format**, to which **place**. The place is only a function that takes a text: `print`, `file.write`, `list.append` in a test. A filter may drop a record or return a **changed copy**. (Python's own `logging` allows the second since version 3.12.)

`except Exception` with a counter is something that you should [almost never write](@error-design). Here it is right, because the caller can do nothing about a full disk, and losing a line is better than losing an order. But count it, and look at the number.

## Loggers are a tree | the tree | settings go down, records go up

Setting a level for each of 200 classes is hopeless. So loggers have names with dots, and a name without a level of its own asks its parent. You set `INFO` at the top, `DEBUG` for the one part that is sick tonight, and nothing else.

```tree alt="The root has level INFO and two handlers, screen and file. Below it are orders, without a level, and payments with DEBUG. Below payments is upi, without a level, which therefore has DEBUG."
root : INFO, goes to screen and file {y}
  orders : no level, so INFO
    kitchen : no level, so INFO
  payments : DEBUG, set tonight {g}
    upi : no level, so DEBUG {g}
```

```py run as=tree after=log hl="while node.level is None || if level < self._limit(): || node = node._parent"
import time


class Logger:
    def __init__(
        self,
        level: Level | None = Level.INFO,
        clock: Callable[[], float] = time.time,
        name: str = "root",
        parent: "Logger | None" = None,
    ) -> None:
        self.level, self._clock, self._name = level, clock, name
        self._parent = parent
        self._children: dict[str, Logger] = {}
        self.handlers: list[Handles] = []

    def child(self, name: str) -> "Logger":
        if name not in self._children:
            full = name if self._parent is None else f"{self._name}.{name}"
            self._children[name] = Logger(None, self._clock, full, self)
        return self._children[name]

    def _limit(self) -> Level:
        node = self
        while node.level is None and node._parent is not None:
            node = node._parent
        return node.level or Level.DEBUG

    def log(self, level: Level, text: str, /, **fields: object) -> None:
        if level < self._limit():
            return
        record = Record(self._clock(), level, self._name, text, fields)
        node: Logger | None = self
        while node is not None:
            for handler in node.handlers:
                handler.handle(record)
            node = node._parent


root = Logger(clock=lambda: 13.07)
root.handlers.append(Handler(print))
payments = root.child("payments")
upi = payments.child("upi")
upi.log(Level.DEBUG, "asked the bank", ms=212)  # nobody hears it
payments.level = Level.DEBUG
upi.log(Level.DEBUG, "asked the bank", ms=212)
root.child("orders").log(Level.INFO, "paid", order=7)
```

(The `/` lets a field be called `text` or `level` too. Without it, such a field would be an error in the **caller**.) `upi` was not touched, and it began to talk. Two different walks go through this tree. The **level** is looked up from below until somebody has one. The **record** then goes to the handlers of *every* logger on the way up, as in a [chain](@chain) in which everyone gets a turn. That is why a handler that hangs both at `payments` and at the root writes each line twice, the classic surprise of all such libraries.

::: predict Two ways to write the same line
DEBUG is off. A loop runs 1,000 times. Which version is more expensive, and why?
(1) `log.log(DEBUG, f"basket {basket}")` and (2) `log.log(DEBUG, "basket", basket=basket)`.
---
```py run after=tree hl="basket {basket} || basket=basket"
class Basket:
    turned_into_text = 0

    def __str__(self) -> str:
        Basket.turned_into_text += 1
        return "a very long list of dishes"


basket, log = Basket(), Logger(Level.INFO)
for _ in range(1_000):
    log.log(Level.DEBUG, f"basket {basket}")
print("(1)", Basket.turned_into_text)
Basket.turned_into_text = 0
for _ in range(1_000):
    log.log(Level.DEBUG, "basket", basket=basket)
print("(2)", Basket.turned_into_text)
```
The f-string is finished **before** `log` is called, so the text is made a thousand times and thrown away. The second one hands over the object, and nobody asks for its text. It has one more advantage: a computer can search for `order=7`, but in a sentence it has to guess.
:::

## Do not wait for the disk | later | a queue, a thread, and a rule for what may be lost

Writing to a disk or a network usually takes little time and sometimes a second. If the caller waits, a slow disk makes a slow kitchen. So put [a queue](@producer-consumer) in between and let one thread write. This is a handler **around** a handler, and nothing else in the library has to change.

```seq alt="The program calls handle on Later, which puts the record into a queue and returns at once. A writer thread takes it and writes to the slow disk. At the end close waits until the queue is empty."
actors: a "Program" app, l "Later" queue, w "Writer thread" worker, d "Disk" store
a -> l: handle(record)
l --> a: at once
a -> l: handle(record)
l --> a: at once
l ->> w: next record
w -> d: write a line
... the disk thinks
d --> w: done
a -> l: close()
l ->> w: the rest, then stop
w -> d: write a line
l --> a: all written
```

An endless queue only moves the trouble: when the disk stands still, the memory fills. So the queue has an end, and then you must answer the question *what may be lost?*

```py run as=later after=tree hl="self._queue.qsize() >= self._nearly || put_nowait || self._queue.put(None)"
from queue import Full, Queue
from threading import Lock, Thread


class Later:
    def __init__(self, inner: Handles, room: int) -> None:
        self._inner, self._nearly = inner, room * 0.8
        self._queue: Queue[Record | None] = Queue(room)
        self._lock, self.lost = Lock(), 0
        self._thread = Thread(target=self._run, daemon=True)
        self._thread.start()

    def handle(self, record: Record) -> None:
        crowded = self._queue.qsize() >= self._nearly
        if not (crowded and record.level < Level.WARNING):
            try:
                self._queue.put_nowait(record)
                return
            except Full:
                pass
        with self._lock:
            self.lost += 1

    def _run(self) -> None:
        while (record := self._queue.get()) is not None:
            self._inner.handle(record)

    def close(self) -> None:
        self._queue.put(None)
        self._thread.join()
        if self.lost:
            text = "lines lost, the log was too slow"
            fields: dict[str, object] = {"count": self.lost}
            self._inner.handle(Record(0.0, Level.WARNING, "log", text, fields))
```

The last lines of `close` matter. A log with holes is bearable. A log with holes that says nothing about them sends you in the wrong direction. (If the disk never comes back, this `close` waits for ever. A real library gives up after some seconds and counts the rest as lost. It also refuses what is logged after `close`, which nobody here would ever write.)

The one writer thread has a second use: two lines can never run into each other. A `Handler` that several threads call directly needs a lock around `write`, and Python's own handlers have one.

 Now the test. It must be able to hold the disk still, so it brings its own:

```py run after=later hl="stuck.wait() || started.wait()"
from threading import Event

started, stuck, lines = Event(), Event(), list[str]()


def disk(line: str) -> None:
    started.set()
    stuck.wait()  # the disk hangs until the test lets it go
    lines.append(line)


later = Later(Handler(disk), room=5)
root = Logger(clock=lambda: 0.0)
root.handlers.append(later)

root.log(Level.INFO, "line", n=0)
started.wait()  # the writer has taken line 0 and hangs
for n in range(1, 9):
    root.log(Level.INFO, "line", n=n)
root.log(Level.ERROR, "the oven is on fire")
print("the program goes on, lost so far:", later.lost)
stuck.set()
later.close()
print(*lines, sep="\n")
```

From four of five places on, only warnings and errors get in. So chatter is lost and the fire is not. Logback, a logging library for Java, does the same by default: a queue for 256 events, and when 20% of it is left, it drops everything below WARN. When the queue is completely full, its caller **waits**, unless you set `neverBlock`. Ours never waits.

::: trade Who pays when the disk is slow?
- Write at once | every line is there, also in a crash | each caller waits for the disk | audits, small tools, the last words before the end
- A queue, drop when full | the caller never waits | lines are missing exactly when much is going on | web servers, kitchens
- A queue, wait when full | no line is lost while the program lives | a disk that stands still stops the program in the end | the log is more important than the speed
:::

::: gadbad The line that shows the future
An order is logged as `log(INFO, "new order", order=order)`, where `order` is a dict. One line later the program sets `order["state"] = "paid"`. The log says that the **new** order was already paid. How can that be?
---
The queue holds the dict itself, not a picture of it. When the writer turns it into text, the program has already changed it. The advantage of the last section, text as late as possible, has become a trap, because now there is a second thread. Two cures: put only values into fields that never change, or let `Later` make the text **before** the queue. Python's `QueueHandler` does the second: its `prepare` step formats the message first. The price is that the caller pays for the formatting again, though not for the disk.
:::

::: bhola No phone numbers in there
"The inspector was here. There are phone numbers of customers in your files! Take them out. Everywhere!" How many places do you open?
---
One, the start of the program. A filter may return a changed copy:

```py run after=log hl="def no_phones || filters=[no_phones]"
SECRET = {"phone", "card", "password"}


def no_phones(record: Record) -> Record:
    clean = {
        key: "***" if key in SECRET else value
        for key, value in record.fields.items()
    }
    return replace(record, fields=clean)


handler = Handler(print, as_json, filters=[no_phones])
call = {"order": 7, "phone": "98200 12345"}
handler.handle(Record(0.0, Level.INFO, "riders", "called", call))
```

This works because fields have **names**. In `f"called {phone}"` no filter can find the number with certainty. And be honest with Bhola: a filter is a net and not a wall. A person who writes `note="call 98200 12345"` gets through. The files that exist already have to be cleaned as well.
:::

## What they may ask next | defend | who sees what, order numbers, and the end

::: ask How does every line get the order number without passing it through all functions?
Set it once, when the request comes in, in a *context variable* (`contextvars` in Python, a similar thing exists in most languages). Each thread and each async task sees its own value. A filter reads it and adds the field. So the functions in between need not know that there is a log.
:::

::: ask The program is killed. What is lost?
Everything in the queue, up to 256 lines or whatever you chose, and it is the part that would have told you why. That is the true price of the asynchronous handler. Write errors directly, or let a second program do the queueing: the first one prints line by line to its output, and a collector outside takes them. That is common on servers with containers.
:::

::: ask Isn't one global logger a Singleton?
The root usually is one, and it is among the [few harmless ones](@singleton): the program writes into it and never reads its behaviour from it. Still, hand the logger in where a test wants to look at the lines. A library should add **no** handlers of its own, since the program that uses it decides who gets to read.
:::

::: draw The way of a record
Draw the decisions that a call `log(DEBUG, ...)` goes through until a line is written or not. Put the cheapest question first.
---
```flow alt="First: is the level on for this logger? If no, done. If yes, make a record. For each handler: is it above the handler's level? Do the filters let it through? Then format and write." gx=36
a: start "log(DEBUG, ...)" @0,0
b: ask "On for\nthis logger?" @1,0
x: end "Done" "cost: one look\nup the tree" @1,1
c: step "Make a record" "time, name, fields" @2,0
d: ask "High enough for\nthis handler?" @3,0
e: ask "Do the filters\nkeep it?" @3,1
f: ok "Format, write" @2,1
n: end "Next handler" "here, then above" @4,0.5
a -> b
b -> x "no"
b -> c "yes"
c -> d
d -> n "no"
d -> e "yes"
e -> n "no"
e -> f "yes"
```
Everything to the right of the first question happens only for lines that somebody wants. This is why you can leave DEBUG lines in the code.
:::

::: quiz A handler at the root has level ERROR. The root logger itself has level INFO. You call `log(DEBUG, ...)` on a child without a level. What happens?
- [ ] The handler gets the record and refuses it, because DEBUG is below ERROR
- [x] No record is made, because the child takes INFO from the root
- [ ] The line is written, because the child has no level that could forbid it
---
The logger's level is asked first and stops the call before a record exists. The handler's level is a second gate for records that have passed the first. Two gates, two people who may decide: the owner of the code and the owner of the place.
:::
