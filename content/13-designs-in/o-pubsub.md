---
title: "Design publish and subscribe in one process"
key: Publish, subscribe
lead: "One part of the program says what has happened, and whoever is interested hears it, each at their own speed. The short version is ten lines. The version that survives a sleeping listener has to answer three uncomfortable questions."
hook: "Bhola calls out once. Two people read their notes at once, the third is asleep, and the notes pile up. Whose problem is that?"
links: "observer: the same idea without threads, where the speaker waits for everybody; producer-consumer: one mailbox, built by hand; fan-out: the same picture with thousands of machines; event-logs: when the messages must survive a restart; backpressure: what to do with too much work"
terms: "topic = a named subject to which messages are published; subscriber = somebody who gets a copy of each message of a topic; mailbox = the queue that belongs to one subscriber; slow consumer = a subscriber that reads more slowly than others write; retained message = the last message of a topic, kept for those who come later"
docs: "Slow consumers, NATS documentation | https://docs.nats.io/learn/resilient-clients/slow-consumers; Client handling and output buffer limits, Redis documentation | https://redis.io/docs/latest/develop/reference/clients/"
---
```scene alt="Bhola on the left calls out: dosa is sold out. Three letter boxes stand in a row, each with a person. Two are awake and hold a note. The third sleeps, and paper spills out of the box."
const g=room({lamp:300}); bhola(56,g,{look:'r',pose:'cheer',mood:'happy',say:'No more dosa!',sx:26}); [[150,0],[262,1],[372,2]].forEach(([x,i])=>{ box(x,g-62,44,62,'',{fill:i===2?'r':'b',r:6}); box(x+8,g-50,28,6,'',{fill:'dark',r:2}); }); person(218,g,{i:0,look:'l',mood:'happy',pose:'hold',hold:'!'}); person(330,g,{i:3,look:'l',mood:'happy',pose:'hold',hold:'!'}); person(446,g,{i:4,look:'l',mood:'sleep'}); [[372,-74,-8],[384,-80,6],[396,-88,-4],[366,-86,4],[388,-98,2]].forEach(([x,y])=>paper(x,g+y,26,16,2)); text(398,72,'z z z',{size:18,b:1});
```

::: why
When an order is paid, the kitchen, the rider, the invoice and the statistics want to know. If the order calls each of them, it must know them all, wait for each, and suffer when one breaks. So let it say **once** what happened, and let others listen. That cuts the first dependency, the one on *who*. But listeners have different speeds. Between a quick speaker and a slow listener something must give way: the speaker waits, the message waits, or the message is lost. No design can take this choice away. A good one makes it **visible**.
:::

::: talk
bhola: I call it out once, and everybody knows!
juhi: And if somebody is asleep?
bhola: Then I call louder.
gadbad laugh: Until the kitchen stands still.
:::

## Ask, then say what is out | ask | whom may a slow listener hurt: nobody but itself

| Question | Answer | What follows |
| --- | --- | --- |
| Who hears a message? | everybody who has subscribed to its topic | a list for each topic, a **copy** for each listener |
| What if nobody listens? | it is gone | no storage |
| May a slow listener slow down the others? | never | each one has a mailbox and a thread of its own |
| May the mailbox grow for ever? | no | it has an end, and a rule for that case |
| What if a listener throws an error? | the next message comes all the same | catch, count, go on |
| In which order? | everybody sees the same order in one topic | the most expensive line in this table |
| **Left out** | messages that survive a restart, other machines | that is [an event log](@event-logs) |

The simple [Observer](@observer) calls its listeners one after the other, in the thread of the speaker. That is fine for three quick listeners. Here we pay for threads and queues to get one thing: **nobody waits for anybody**.

## A mailbox with an opinion | the mailbox | when it is full: drop the old, drop the new, or end it

```cells alt="A mailbox with room for three. Message 1 is being worked on, 2, 3 and 4 wait. Message 5 arrives. Drop oldest leaves 3, 4, 5. Drop newest leaves 2, 3, 4. Kick leaves 2, 3, 4 and closes the box." cw=62
before 5 comes | 2 | 3 | 4
drop the oldest | 3 | 4 | 5 {g}
drop the newest | 2 | 3 | 4 | 5 {r}
kick out | 2 | 3 | 4 | closed {r w=1.3}
```

::: trade The mailbox is full. What now?
- Drop the oldest | the listener is up to date again soon | holes in the past | prices, positions, temperatures: only the newest counts
- Drop the newest | what is there gets done, in order | the listener lives further and further in the past | rarely right, but often the default
- End the subscription | no hidden holes: the listener **knows** that it must start again | somebody has to notice and subscribe again | the listener builds up a state from *all* messages
- Let the speaker wait | nothing is lost | one sleeper stops everybody | work that must be done, and then a [queue](@producer-consumer) is the better tool
:::

Real systems chose as well. Redis closes the connection of a subscriber whose unsent messages pass 32 MB, or stay above 8 MB for 60 seconds. With NATS, most client libraries drop the message and report it, and the server ends the connection of a client that does not read fast enough.

```py run as=box type hl="self._items.popleft() || self._cond.wait_for || return False"
from collections import deque
from dataclasses import dataclass
from enum import StrEnum
from threading import Condition


class Full(StrEnum):
    DROP_OLDEST = "drop oldest"
    DROP_NEWEST = "drop newest"
    KICK = "kick out"


@dataclass(frozen=True)
class Message:
    number: int  # counts within one topic
    body: str


class Mailbox:
    def __init__(self, room: int, when_full: Full) -> None:
        self._room, self._when_full = room, when_full
        self._items = deque[Message]()
        self._open, self._cond = True, Condition()

    def put(self, message: Message) -> bool:
        """Never waits. False: this box is closed, forget it."""
        with self._cond:
            if self._open and len(self._items) == self._room:
                match self._when_full:
                    case Full.DROP_OLDEST:
                        self._items.popleft()
                    case Full.DROP_NEWEST:
                        return True
                    case Full.KICK:
                        self._open = False
            if not self._open:
                self._cond.notify_all()
                return False
            self._items.append(message)
            self._cond.notify_all()
            return True

    def take(self) -> Message | None:
        """Waits for a message. None: closed and empty."""
        with self._cond:
            self._cond.wait_for(lambda: self._items or not self._open)
            return self._items.popleft() if self._items else None

    def close(self) -> None:
        with self._cond:
            self._open = False
            self._cond.notify_all()
```

Why not `queue.Queue`? Because *throw out the oldest and put in the new one* has to be **one step**. With `Queue` it would be two calls, and another thread fits in between.

## Topics, subscribers, threads | the parts | the topic copies, the subscriber works

```class alt="Broker owns topics. A topic has any number of subscriptions. Each subscription owns one mailbox and calls a handler." gx=70 gy=85
class Broker @0,0
- topics: dict[str, Topic]
+ topic(name) -> Topic
class Topic @1,0
- number: int
- boxes: list[Mailbox]
- lock: Lock
+ add(box)
+ publish(body)
class Mailbox @2,0
- room: int
- when_full: Full
+ put(message) -> bool
+ take() -> Message
+ close()
class Subscriber @2,1
- handler: Handler
- thread: Thread
+ failed: int
+ stop()
Broker *-- Topic {a=1 b=0..*}
Topic o-- Mailbox {a=1 b=0..*}
Subscriber *-- Mailbox {a=1 b=1}
```

The topic knows **mailboxes** and nothing about threads and handlers. So in a test a mailbox is enough, and there is no thread at all.

```py run as=topic after=box hl="with self._lock: || if box.put(message) || self._thread.join() || except Exception:"
from collections.abc import Callable
from contextlib import AbstractContextManager
from threading import Lock, Thread, current_thread
from typing import Protocol


class Puts(Protocol):
    def put(self, message: Message) -> bool: ...


class Topic:
    def __init__(
        self, lock: AbstractContextManager[object] | None = None
    ) -> None:
        self._lock = lock or Lock()
        self._boxes: list[Puts] = []
        self._number = 0

    def add(self, box: Puts) -> None:
        with self._lock:
            self._boxes.append(box)

    def publish(self, body: str) -> None:
        with self._lock:
            self._number += 1
            message = Message(self._number, body)
            self._boxes = [
                box for box in self._boxes if box.put(message)
            ]


class Broker:
    def __init__(self) -> None:
        self._topics: dict[str, Topic] = {}
        self._lock = Lock()

    def topic(self, name: str) -> Topic:
        with self._lock:
            return self._topics.setdefault(name, Topic())


class Subscriber:
    def __init__(
        self,
        topic: Topic,
        handler: Callable[[Message], object],
        room: int = 100,
        when_full: Full = Full.KICK,
    ) -> None:
        self._handler, self.failed = handler, 0
        self._box = Mailbox(room, when_full)
        self._thread = Thread(target=self._run, daemon=True)
        self._thread.start()
        topic.add(self._box)

    def _run(self) -> None:
        while message := self._box.take():
            try:
                self._handler(message)
            except Exception:
                self.failed += 1

    def stop(self) -> None:
        """Finish what is in the box, then end."""
        self._box.close()
        if self._thread is not current_thread():
            self._thread.join()
```

```py run after=topic
broker = Broker()
orders = broker.topic("orders")
kitchen: list[str] = []


def invoice(message: Message) -> None:
    raise ValueError("the printer has no paper")


cook = Subscriber(orders, lambda message: kitchen.append(message.body))
office = Subscriber(orders, invoice)
for order in ("dosa", "idli", "vada"):
    orders.publish(order)
cook.stop()
office.stop()
orders.publish("nobody is here any more")
print(kitchen, " office failed:", office.failed)
```

The broken printer hurts nobody. And after `stop()` you may rely on one thing: the handler **will not be called again**. Without the `join`, a last message could arrive at a listener that is already cleaned up.

Now three listeners that hang, each with another rule. The test holds them still, publishes nine messages, and lets them go:

```py run after=topic hl="gate.wait() || Full.DROP_OLDEST"
from threading import Event

for rule in Full.DROP_OLDEST, Full.DROP_NEWEST, Full.KICK:
    prices, gate, started = Topic(), Event(), Event()
    seen: list[int] = []

    def slow(message: Message) -> None:
        started.set()
        gate.wait()
        seen.append(message.number)

    screen = Subscriber(prices, slow, room=3, when_full=rule)
    prices.publish("₹100")
    started.wait()  # it hangs on message 1 now
    for price in range(101, 109):
        prices.publish(f"₹{price}")
    gate.set()
    screen.stop()
    print(f"{rule:12} saw {seen}")
```

The last two rows look alike, but the third listener's subscription has **ended**, and it can notice. The second one believes that nothing happened.

The **numbers** are what makes a loss visible. In the first row 7 comes after 1, so five messages are missing, and the listener can ask for the whole state again. A message without a number leaves a hole that nobody can see.

## The same order for all | the order | hand out under one lock, or two screens disagree

Two parts of the program publish to the same topic at nearly the same time. What can happen between the copies?

```strip alt="First panel: two notes, 120 rupees and 100 rupees, are on their way to two screens. Second panel: the left screen shows 100, the right one shows 120. Bhola looks from one to the other."
cap: Two threads publish at once. Each copies its note into both mailboxes.
const g=room({y:200,lamp:150}); person(44,g,{i:0,look:'r',mood:'happy',pose:'give',hold:'₹120'}); person(256,g,{i:3,look:'l',mood:'happy',pose:'give',hold:'₹100'}); box(112,58,76,40,'screen A',{fill:'steel',size:14}); box(112,130,76,40,'screen B',{fill:'steel',size:14});
---
cap: A got ₹120 first, B got ₹100 first. The last one wins, and it stays wrong.
const g=room({y:200,lamp:0}); box(18,40,104,60,'₹100',{fill:'dark',size:26}); box(178,40,104,60,'₹120',{fill:'dark',size:26}); text(70,30,'screen A',{size:15}); text(230,30,'screen B',{size:15}); bhola(150,g,{mood:'shock',pose:'shrug',k:.7});
```

No message was lost, and no error appeared. The two screens disagree until the next price comes. The cure is to hand out each message to **all** boxes before the next one begins:

```py run after=topic hl="sleep(0.05) || nullcontext()"
from contextlib import nullcontext
from time import sleep


class Screen:
    def __init__(self, slow: bool) -> None:
        self.slow, self.shown = slow, list[str]()

    def put(self, message: Message) -> bool:
        if self.slow and message.body == "₹120":
            sleep(0.05)  # the other publisher overtakes here
        self.shown.append(message.body)
        return True


def two_publish(topic: Topic) -> str:
    a, b = Screen(slow=False), Screen(slow=True)
    topic.add(a)
    topic.add(b)
    first = Thread(target=topic.publish, args=["₹120"])
    second = Thread(target=topic.publish, args=["₹100"])
    first.start()
    sleep(0.01)
    second.start()
    first.join()
    second.join()
    return f"A shows {a.shown[-1]}, B shows {b.shown[-1]}"


print("no lock:", two_publish(Topic(nullcontext())))
print("lock:   ", two_publish(Topic()))
```

The price: publishers of **one** topic take turns. That is cheap as long as `put` never waits, and now you see why the rule "let the speaker wait" is so dangerous. It would wait *while holding the lock*, and one sleeper would stop the whole topic. And the promise ends at the edge of the topic: between `orders` and `prices` there is no common order. If two messages must keep their order, they belong into the same topic.

::: predict Two threads for one mailbox
A listener is too slow. Somebody gives its mailbox **two** worker threads, and it is twice as fast. What did they lose?
---
The order. Worker 1 takes message 5, worker 2 takes message 6, and 6 may be finished first. For independent work (send this mail, make this picture) that is fine. For "order paid", "order cancelled" it is a disaster. The usual middle way: split by a key. All messages about *one* order go to the same worker, and different orders run side by side.
:::

::: bhola The screen is black in the morning
"I switch on the screen at nine, and it stays empty until the first price changes. At eleven! It should show the last price at once." What changes?
---
The topic keeps its **last** message and gives it to each newcomer. Such a message is called *retained*.

```py run after=topic hl="self._boxes.append(self) || box.put(self._last)"
class KeepsLast(Topic):
    def __init__(self) -> None:
        super().__init__()
        self._last: Message | None = None
        self._boxes.append(self)  # it listens to itself

    def put(self, message: Message) -> bool:
        self._last = message
        return True

    def add(self, box: Puts) -> None:
        with self._lock:
            if self._last is not None:
                box.put(self._last)
            self._boxes.append(box)


prices = KeepsLast()
prices.publish("₹100")
prices.publish("₹120")
box = Mailbox(room=5, when_full=Full.DROP_OLDEST)
prices.add(box)
prices.publish("₹110")
print(box.take(), box.take())
```

The topic has become its own first listener, so `Topic` was not opened, and neither were `Mailbox` and `Subscriber`. Why not write `self._last = ...` after `super().publish(body)`? Because the lock has been given back by then. A newcomer in that gap would get 120, although 110 has been handed out already, and never see 110. Here `put` runs **inside** the lock of `publish`, and `add` takes the same lock. The last value and the start of listening are one step.
:::

## What they may ask next | defend | who got it, ten thousand listeners, and a restart

::: ask How does the publisher know that everybody has received it?
It does not, and that is the point of the design. If it needs an answer, this is not an event but a **call**, and it should be one: `payment.charge(...)`, with a result. A good sign that you mixed them up: the publisher waits for a message on another topic that says "done".
:::

::: ask Ten thousand subscribers. Ten thousand threads?
No. Most of them wait most of the time. Keep the mailboxes and share a small crew of threads, or use [async tasks](@async). One rule must survive the change: only **one** worker at a time on each mailbox, or the order inside it is gone.
:::

::: ask The program restarts in the middle. What about the messages?
Those in the mailboxes are gone, and nobody will notice. If that is not acceptable, write each message to a disk first and let every subscriber remember how far it has read. Then you have built an [event log](@event-logs), and you had better use a finished one.
:::

::: draw One subscriber's life
Draw the states of a subscription with the rule *kick out*: it reads, it falls behind, it is thrown out, it stops by itself. In which state is a handler still called although no new message comes in?
---
```state alt="Reading goes to behind when messages wait. Behind goes back to reading when the box is empty, and to closing when the box is full or on stop. Closing goes to ended when the box is empty. Reading goes to closing on stop." gx=110 gy=50
[*] @0,0
r: state "Reading" "box empty" @1,0
b: state "Behind" "messages wait" @3,0
c: state "Closing" "takes nothing new" @2,1 {c=y}
e: final "Ended" @2,2
[*] -> r "subscribe"
r -> b "message"
b -> r "box empty"
b -> c "box full, or stop" {from=b to=r}
r -> c "stop" {from=b to=l}
c -> e "box empty"
```
*Closing* is the state people forget. The topic gives this subscriber nothing more, and its thread still works through what is left. If you want to end **now**, you must empty the box too, and that is another method with another name.
:::

::: quiz A subscriber adds up all sales of the day from messages. It is sometimes slow. Which rule fits its mailbox?
- [ ] Drop the oldest, because the newest sale is the most important one
- [ ] Drop the newest, because then the order is kept
- [x] Kick it out, so that it knows and starts again from a complete total
---
A sum with holes looks like a sum. For a screen with the latest price a lost message is repaired by the next one, but here it stays wrong until the evening. If every message counts, a loss must be loud.
:::
