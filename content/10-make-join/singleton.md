---
title: "Singleton: one, and everybody can reach it"
key: Singleton
lead: "A class that lets only one object of itself exist, and hands that one to anybody who asks. It is the best-known pattern and the most criticised one. Learn how it is built, why it hurts, and how to have one of something without it."
hook: "One bell, and a cord to it in every room. It rings. Who pulled? Nobody can say, and that is not the fault of the bell."
links: "testable: what the hidden object does to your tests; dip: the composition root, the better home for the one object; races: two threads that both make the only one; locks: one in the whole system, which no class can promise; stateless: why a server should not keep the one truth in its memory; o-logger: a design where people reach for this pattern first"
terms: "singleton = a class with exactly one object and a global way to reach it; global state = data that any code can read and change from anywhere; lazy = made only when somebody first asks; eager = made at the start; double-checked locking = look, take the lock, look again"
docs: "Singletons are Pathological Liars, Miško Hevery, Google Testing Blog, 2008 | https://testing.googleblog.com/2008/08/by-miko-hevery-so-you-join-new-project.html; Design Patterns 15 Years Later, an interview with Gamma, Helm and Johnson, 2009 | https://www.informit.com/articles/article.aspx?p=1404056; Python programming FAQ, sharing globals across modules | https://docs.python.org/3/faq/programming.html#how-do-i-share-global-variables-across-modules; functools.cache, Python documentation | https://docs.python.org/3/library/functools.html#functools.cache"
---
```scene alt="A big bell hangs in the middle under the ceiling. Four cords run from it, to Bhola, to a guest, to Gadbad and to Juhi, who looks up and asks who rang."
const g=room({lamp:0}); path('M212 74 C214 36 266 36 268 74 L280 96 H200 Z',{fill:'y'}); circle(240,102,7,{fill:'dark'}); line(240,20,240,44,{c:'steel',w:5}); cable([206,94],[88,142],{c:'o',sag:10}); cable([222,97],[164,150],{c:'b',sag:8}); cable([258,97],[318,160],{c:'r',sag:8}); cable([274,94],[404,140],{c:'y',sag:10}); spark(290,56,11); spark(190,56,11); bhola(66,g,{look:'r',mood:'happy',hr:[88,142]}); person(146,g,{i:2,look:'r',mood:'calm',hr:[164,150]}); gadbad(330,g,{look:'l',mood:'grin',hl:[318,160]}); juhi(428,g,{look:'l',mood:'doubt',hl:[404,140],say:'Who rang?',sx:-14});
```

::: why
Some things should exist once: the pool of connections to the database, the counter that gives out numbers. If there are two counters, two customers get number 17. So far this is a true need. But the pattern answers **two** questions at once. *How many may there be?* One. And: *how do I get to it?* From anywhere, by its name. The second answer is comfortable, and it is a global variable in good clothes. Most of the trouble comes from the second half, and most people only wanted the first.
:::

::: talk
bhola: Two customers, both with number 17. Both hungry!
juhi: There are two number machines in the program.
bhola: Then allow only one!
gadbad grin: And let everybody press its button. *Everybody.*
:::

## The class guards itself | the classic form | a hidden constructor and one door, instance()

```class alt="The class TicketMachine has a static attribute only, an attribute last, a private constructor, the static method instance and the method next. A line leads from the class back to itself."
class TicketMachine @0,0
- only: TicketMachine
- last: int
- TicketMachine()
+ instance() -> TicketMachine
+ next() -> int
n: note "only and instance() belong to the\nclass, so UML underlines them" @1,0
TicketMachine --> TicketMachine "the one"
n -- TicketMachine
```

```py run as=classic hl="_only: || def instance(cls) || if cls._only is None:"
from typing import ClassVar, Self


class TicketMachine:
    _only: ClassVar[Self | None] = None

    def __init__(self) -> None:
        self.last = 0

    @classmethod
    def instance(cls) -> Self:
        if cls._only is None:
            cls._only = cls()
        return cls._only

    def next(self) -> int:
        self.last += 1
        return self.last


def order_by_phone() -> int:
    return TicketMachine.instance().next()


def order_in_app() -> int:
    return TicketMachine.instance().next()


print(order_by_phone(), order_in_app(), order_by_phone())
```

In Java or C++ the constructor is private, so nobody outside can make a second one. Python has no private constructors. `TicketMachine()` still works here, and people who want to stop it put the check into `__new__`, the method that creates the object **before** `__init__` fills it.

::: predict The machine that forgets
```py plain
class TicketMachine:
    _only = None

    def __new__(cls):
        if cls._only is None:
            cls._only = super().__new__(cls)
        return cls._only

    def __init__(self):
        self.last = 0
```
Now `TicketMachine()` always gives the same object. We draw two numbers, call `TicketMachine()` again somewhere else, and draw one more. Which number comes?
---
```py run wrong notype
class TicketMachine:
    _only = None

    def __new__(cls):
        if cls._only is None:
            cls._only = super().__new__(cls)
        return cls._only

    def __init__(self):
        self.last = 0

    def next(self):
        self.last += 1
        return self.last


a = TicketMachine()
a.next(), a.next()
b = TicketMachine()
print(a is b, b.next())
```
Number 1, a second time. It **is** the same object, but Python calls `__init__` after each `TicketMachine()`, also when `__new__` returned an old one. The one machine is set back to zero by everybody who asks for it. And the usual test, `a is b`, stays green.
:::

## A module is already one | in Python | import runs a module once, so put the object there

The Python FAQ says it directly: there is only one instance of each module, and that is the basis for this pattern in Python. The program needs no trick:

```py plain file=tickets.py
class TicketMachine:
    def __init__(self) -> None:
        self.last = 0

    def next(self) -> int:
        self.last += 1
        return self.last


machine = TicketMachine()
```

```py run with=tickets.py
import tickets
from tickets import machine

machine.next()
print(tickets.machine is machine, tickets.machine.next())
```

The class stays an ordinary class. A test can make its own `TicketMachine()`, and only the name `machine` is global. (Once means once for each name: a file that is started as the program **and** imported runs twice.) If the object is expensive and should be made **late**, when it is first used, a function with `@functools.cache` and no arguments does it:

```py run hl="@cache"
from functools import cache


class Pool:
    def __init__(self) -> None:
        print("opening 10 connections")


@cache
def pool() -> Pool:
    return Pool()


print("started")
print(pool() is pool())
```

## Two hands at the same moment | threads | both see nothing there, both make one

Many programs do several things at once, in **threads**. The threads share the objects of the program, and one can be stopped in the middle of a line of thought while the other goes on. Look at `if cls._only is None`:

```seq alt="Thread A looks for the instance and finds none. Before it stores one, thread B looks and also finds none. Both create one. B's machine replaces A's, and both give out number 1."
actors: a "Thread A" worker, m "TicketMachine._only" cache, b "Thread B" worker
a -> m: is there one?
m --> a: None
b -> m: is there one?
m --> b: None
a -> a: make a machine
b -> b: make a machine
a -> m: store mine
b -> m: store mine
note a,b: two machines, and both begin with number 1
```

```py run hl="time.sleep(0.05) || with _lock: || for get in"
import threading
import time
from collections.abc import Callable

made: list[object] = []
_lock = threading.Lock()


class Pool:
    def __init__(self) -> None:
        time.sleep(0.05)  # opening connections takes a moment
        made.append(self)


_only: Pool | None = None


def careless() -> Pool:
    global _only
    if _only is None:
        _only = Pool()
    return _only


def careful() -> Pool:
    global _only
    if _only is None:
        with _lock:
            if _only is None:
                _only = Pool()
    return _only


def rush(get: Callable[[], Pool]) -> int:
    global _only
    _only = None
    made.clear()
    threads = [threading.Thread(target=get) for _ in range(5)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    return len(made)


for get in (careless, careful):
    print(f"{get.__name__}: {rush(get)} pool(s) for 5 threads")
```

The careful one looks twice: once without the lock, because the lock is only needed the first time, and once more **with** it, because somebody may have been quicker. This is **double-checked locking**. (In Java it is only correct if the field is `volatile`.) `functools.cache` does not help here: the manual says that the function may be called more than once if a second thread asks before the first call has finished.

There is a much better answer: **make it before the threads start**, in the first lines of the program. Then nobody has to look. Other languages have a tool for the late form. In Go it is `sync.Once`, which runs a function exactly once, whoever calls.

## The signature that lies | why it hurts | what a function uses is no longer written in its head

```py run as=lies wrong hl="TicketMachine.instance().next() || def test_"
from typing import ClassVar, Self


class TicketMachine:
    _only: ClassVar[Self | None] = None

    def __init__(self) -> None:
        self.last = 0

    @classmethod
    def instance(cls) -> Self:
        cls._only = cls._only or cls()
        return cls._only

    def next(self) -> int:
        self.last += 1
        return self.last


def confirm(name: str) -> str:
    return f"{name}, your number is {TicketMachine.instance().next()}"


def test_asha() -> None:
    assert confirm("Asha") == "Asha, your number is 1"


def test_ravi() -> None:
    assert confirm("Ravi") == "Ravi, your number is 1"


for test in (test_asha, test_ravi):
    try:
        test()
        print(test.__name__, "ok")
    except AssertionError:
        print(test.__name__, "FAILED")
```

Each test passes when you run it alone. Together the second one fails, and in the other order it is the other one. They are connected by an object that neither of them mentions.

Miško Hevery told a story on Google's Testing Blog in 2008. A new developer writes a test that calls `charge` on a credit card. Alone, the test crashes until three hidden global objects have been set up, in the right order. And each time it runs through, it charges real money, 100 dollars. His point: such functions are **liars**. `confirm(name)` says that it needs a name. In truth it needs a name and a machine. Three things follow:

- **You cannot see** what a function depends on, not even with a type checker.
- **You cannot replace it**, for a test or for a second city.
- **Order matters**, because everybody can change what everybody else sees.

In 2009 Erich Gamma, one of the four authors, said that he would drop Singleton from the book, because its use is almost always a sign of a design problem.

## Make one and pass it on | what to do instead | one at the start of the program, handed to those who need it

Keep the first half of the pattern and throw away the second. The number *one* is a decision of the program, not of the class. So the place that puts the program together makes one:

```py run after=classic hl="tickets: TicketMachine || machine = TicketMachine()"
from dataclasses import dataclass


@dataclass
class Counter:
    tickets: TicketMachine

    def confirm(self, name: str) -> str:
        return f"{name}, your number is {self.tickets.next()}"


def main() -> None:
    machine = TicketMachine()
    phone, app = Counter(machine), Counter(machine)
    print(phone.confirm("Asha"))
    print(app.confirm("Ravi"))


def test_confirm() -> None:
    assert Counter(TicketMachine()).confirm("Asha").endswith("1")


main()
test_confirm()
```

```arch gx=90 gy=34 alt="Step one: phone, app and report all reach by themselves to a global machine. Step two: main makes one machine and hands it to phone and app; the report has no line any more."
step "With the singleton, everybody reaches for it. From outside, you cannot see who does."
p: app "Phone orders" @0,0
a: app "App orders" @0,1
r: app "Report" @0,2
m: box "Ticket machine" "one" @2,1 {c=y}
p ~> m {c=r till=1}
a ~> m {c=r till=1}
r ~> m "why does the report\ndraw numbers?" {c=r till=1 from=r to=b}
step "Now main makes one and hands it on. Still one machine, and every line can be seen in a constructor."
s: start "main" @1,-0.6
s -> m "makes" {from=r to=t}
s -> p "gives it" {from=l to=t}
p -> m
a -> m
```

This is the [composition root](@dip) again. There is one machine, every user is visible, and each test has its own.

::: bhola Pune wants its own numbers
"We open in Pune. Their numbers start at 1 too, and they have nothing to do with Mumbai." What do you change with the singleton? What with the object that is handed on?
---
```py run after=classic
mumbai, pune = TicketMachine(), TicketMachine()
mumbai.next()
print("Mumbai", mumbai.next(), "/ Pune", pune.next())
```
With the object: one more line in `main`. With the singleton: `instance()` becomes `instance(city)`, and every function in the program that calls it must now find out which city it is working for. "There can only ever be one" is a strong promise about the future. It is nearly always wrong for databases, printers, tills and cities.
:::

::: gadbad One, or one in each?
Dabba runs on 3 machines, and each machine runs 4 processes of the program, so that all processor cores have work. `TicketMachine` is a perfect singleton, with a lock. How many ticket machines are there?
---
```cells alt="Three machines with four processes each. In every process there is one ticket machine, twelve in all."
Hands 1 | one {y} | one {y} | one {y} | one {y}
Hands 2 | one {y} | one {y} | one {y} | one {y}
Hands 3 | one {y} | one {y} | one {y} | one {y}
> a singleton is one for each process: here there are twelve, and twelve customers have number 17
```
Twelve. No class can guarantee anything outside its own process. If the number must be unique for the whole company, the one counter has to live where all can see it: in the database, or in one of the ways in [unique ids](@unique-ids). In interviews, this question often follows the first one.
:::

## When it is fine | when it is fine | no state that changes, or nobody looks back at it

- **It never changes.** `None` is the only object of its type, the members of an `Enum` exist once each. Nobody can disturb anybody, because there is nothing to change.
- **Nothing in the program depends on it.** Everybody writes to the log, no rule reads from it. `logging.getLogger("dabba")` returns the same logger everywhere, one for each name.
- **A cache of the same answer**, where the only effect is speed.

::: trade How do you get "only one"?
- Class with `instance()` | known to everybody, made late | hidden dependency, shared by all tests, needs a lock | you extend old code that has it already
- A module with an object in it | no code at all | still global, and made at import | constants, loggers, small tools
- A function with `@cache` | late and short, a test can clear it | may run twice with threads | expensive, harmless things
- One object, made in `main` and passed on | everything visible, easy to replace, two are no problem | constructors get one more parameter | nearly always
:::

::: exercise You inherit 40 calls
A program calls `Pool.instance()` in 40 places. You want to test one function today, and you can't rebuild everything. What is the smallest step?
---
Give the function a parameter with the old behaviour as default:

```py plain
def dishes(kitchen: int, pool: Pool | None = None) -> list[str]:
    pool = pool or Pool.instance()
    ...
```
All callers stay as they are, and the test hands in its own pool. Do this each time you touch one of the 40 places, and then let the callers pass the pool on. When no call without the argument is left, remove the default, and at the end `instance()`.
:::

::: quiz An interviewer asks: "Our program must have exactly one connection pool. Singleton?" What is the best answer?
- [ ] Yes, with double-checked locking
- [ ] No, singletons are always wrong
- [x] One pool, made at the start and passed to those who need it; and it is one per process
---
"Exactly one" is about how many, and `main` can take care of that. The pattern adds global access, which you did not ask for. And it is good to say that several processes have several pools, because the database has to carry the sum of them.
:::
