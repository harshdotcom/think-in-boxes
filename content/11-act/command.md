---
title: "Command: put the wish on paper"
key: Command
lead: "A call is gone as soon as it is made. Turn it into an object, and you can keep it, count it, put it in line, send it away, do it again, and take it back."
hook: "Nobody shouts into this kitchen. Each wish is a slip on the rail. A slip can wait, be read twice, or be taken down again."
links: "memento: undo by keeping the old state instead of the opposite step; composite: a macro is a command made of commands; queues: commands that wait for a worker; event-sourcing: a log of what happened as the only truth; idempotency: when the same command arrives twice"
terms: "command = an object that stands for one call, with everything needed to do it later; receiver = the object on which the command acts; invoker = the one who runs commands and keeps them, without knowing what they do; macro = a command made of several commands; undo stack = the commands that were done, the last one on top; replay = doing all stored commands again, in order, to get the state back"
docs: "QUndoStack, Qt 6 documentation | https://doc.qt.io/qt-6/qundostack.html; QUndoCommand, Qt 6 documentation | https://doc.qt.io/qt-6/qundocommand.html; Redis persistence, append only file | https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/"
---
```scene alt="A steel rail hangs across the kitchen with three paper slips: idli 45, no vada, pav 90. Juhi hangs up the fourth one. Bhola reads the first slip."
const g=room({lamp:0}); line(120,58,372,58,{c:'steel',w:7}); [['idli\n₹45','y'],['vada\nout','paper'],['pav\n₹90','paper']].forEach(([t,f],i)=>{ const x=138+i*62; box(x,58,52,54,t,{fill:f,r:3,size:15}); circle(x+26,58,5,{fill:'r'}); }); bhola(70,g,{look:'r',mood:'happy',pose:'point',hr:[128,104]}); juhi(420,g,{look:'l',mood:'happy',hl:[352,98]}); box(324,70,44,42,'+1',{fill:'g',r:3,size:16});
```

::: why
When you call a method, three things happen in the same moment: somebody **decides** that it should be done, somebody **does** it, and the knowledge of it **disappears**. Often you want these apart. Decide now, do it tonight. Do it now, and know it tomorrow. Do it, and take it back. A call cannot be kept, because it is an event and not a thing. So make a thing out of it: an object that contains the name of the action and everything it needs. Things can be stored.
:::

::: talk
bhola: Raise the idli to 45! Vada is out! No wait, vada is back.
juhi: And the idli?
bhola worried: What did it cost before?
:::

## The change that forgot itself | the pain | after the call, nobody knows what it was

```py run wrong
prices = {"idli": 40, "vada": 30, "pav bhaji": 80}

prices["idli"] = 45
del prices["vada"]
prices["pav bhaji"] = 90

print(prices)
```

It works, and the past is gone. Undo needs the old price of the idli and what the vada cost. A log needs *who* and *when*. "Do this on Monday" needs something that can lie in a drawer until Monday. Every one of these wishes is about the **change itself**, and in this program the change is not a thing.

## A call becomes an object | the pattern | the object knows what to do, and how to take it back

```class alt="History, the invoker, holds many Commands. SetPrice and Remove implement Command with do and undo, and act on Menu, the receiver."
class History @0,0 "History (invoker)"
- done: list
- undone: list
+ run(Command)
+ undo()
+ redo()
interface Command @1,0
+ do(menu)
+ undo(menu)
class Menu @2,0 "Menu (receiver)"
+ prices: dict
class SetPrice @0,1 "SetPrice (concrete command)"
- dish, price
- before
class Remove @1,1
- dish
- before
History o-- Command {b=*}
SetPrice ..|> Command
Remove ..|> Command
Command ..> Menu "changes"
```

```py run as=commands type hl="self._before = || def undo"
from typing import Protocol

Menu = dict[str, int]


class Command(Protocol):
    def do(self, menu: Menu) -> None: ...
    def undo(self, menu: Menu) -> None: ...


class SetPrice:
    def __init__(self, dish: str, price: int) -> None:
        self.dish, self.price = dish, price

    def do(self, menu: Menu) -> None:
        self._before = menu[self.dish]
        menu[self.dish] = self.price

    def undo(self, menu: Menu) -> None:
        menu[self.dish] = self._before
```

`SetPrice` notes the old price **when it runs**, not when it is created. Between the two, somebody else may have changed the price, and then the note would be wrong.

The object that runs the commands is the **invoker**. It knows only `do` and `undo`, and nothing about prices:

```py run after=commands as=history hl="self._undone.clear()"
class Remove:
    def __init__(self, dish: str) -> None:
        self.dish = dish

    def do(self, menu: Menu) -> None:
        self._before = menu.pop(self.dish)

    def undo(self, menu: Menu) -> None:
        menu[self.dish] = self._before


class History:
    def __init__(self, menu: Menu) -> None:
        self._menu = menu
        self._done: list[Command] = []
        self._undone: list[Command] = []

    def run(self, command: Command) -> None:
        command.do(self._menu)
        self._done.append(command)
        self._undone.clear()

    def undo(self) -> None:
        command = self._done.pop()
        command.undo(self._menu)
        self._undone.append(command)

    def redo(self) -> None:
        command = self._undone.pop()
        command.do(self._menu)
        self._done.append(command)


menu = {"idli": 40, "vada": 30}
history = History(menu)
history.run(SetPrice("idli", 45))
history.run(Remove("vada"))
print(menu)
history.undo()
history.undo()
print(menu)
history.redo()
print(menu)
```

## Two stacks | undo and redo | done on one pile, undone on the other

```cells alt="Four rows show the two stacks. After three changes, done holds A, B, C. After two undos, done holds A and undone holds C and B. After redo, done holds A and B. After a new change D, undone is empty."
 | done {w=3} | undone {w=2}
run A, B, C | A {g} | B {g} | C {g} | _ | _
undo, undo | A {g} | _ | _ | C {y} | B {y}
redo | A {g} | B {g} | _ | C {y} | _
run D | A {g} | B {g} | D {g} | _ {r} | _
> the last row is the surprise: a new change empties the right side
```

::: predict Where did C go?
In the last row, C has disappeared for good. Why does `run` empty the pile of undone commands? What could happen if it did not?
---
C was made for a world in which D had not happened. If C is `SetPrice("idli", 50)` and D is `Remove("idli")`, then redoing C after D raises an error. If C fits by accident, it is worse: the menu gets into a state that nobody ever chose. So almost every editor throws the old future away. Qt's undo stack does the same: when a command is pushed, all commands that had been undone are deleted. (Some editors keep both futures as branches of a tree. That is correct too, and harder to show on a screen.)
:::

What makes undo hard is not the two piles. It is that **each command must take back exactly what it did**. Three rules help. All changes go through commands, because one direct `menu["idli"] = 0` in between makes every note wrong. A command that deletes must keep what it deleted. And what cannot be taken back, such as an SMS that was sent, must not pretend: give it no undo, or an honest opposite, *send a correction*.

## Several as one | macros | done together, taken back together in reverse

::: bhola Festival prices, one button
"For Diwali everything is ₹10 dearer. One button to switch it on. And one undo, not forty!" And a question from Gadbad: what if the third of forty changes fails?
---
A list of commands is again a command. It is a [Composite](@composite), and the history does not notice:

```py run after=history hl="reversed(self._parts) || done.append(part) || raise"
class Together:
    def __init__(self, parts: list[Command]) -> None:
        self._parts = parts

    def do(self, menu: Menu) -> None:
        done: list[Command] = []
        try:
            for part in self._parts:
                part.do(menu)
                done.append(part)
        except Exception:
            for part in reversed(done):
                part.undo(menu)
            raise

    def undo(self, menu: Menu) -> None:
        for part in reversed(self._parts):
            part.undo(menu)


menu = {"idli": 40, "vada": 30, "thali": 120}
history = History(menu)
dearer: list[Command] = [SetPrice(d, p + 10) for d, p in menu.items()]
history.run(Together(dearer))
print(menu)
history.undo()
print(menu)

try:
    history.run(Together([*dearer, SetPrice("sushi", 400)]))
except KeyError as missing:
    print("no", missing, "so nothing changed:", menu)
```
Undo runs **backwards**, because a later part may rest on an earlier one. If a part fails, the finished ones are taken back, so the menu is never half festival. `History` and `SetPrice` were not opened.
:::

The opposite wish exists too. If you type *hello*, you do not want to press undo five times. Then neighbouring commands are **merged** into one. Qt gives a command the method `mergeWith` for this: if it answers yes, the new command disappears into the last one.

## Keep it, send it, do it later | commands as data | a stored wish can wait, travel and be replayed

As long as a command is a Python object, it lives and dies with the program. Write down its **name and its values**, and it can be stored in a file, put in a queue, or sent to another machine.

```py run hl="json.loads(line) || case {"
import json

log = [
    '{"do": "price", "dish": "idli", "to": 45, "by": "Bhola"}',
    '{"do": "remove", "dish": "vada", "by": "Bhola"}',
    '{"do": "price", "dish": "idli", "to": 50, "by": "Asha"}',
]


def apply(menu: dict[str, int], line: str) -> None:
    match json.loads(line):
        case {"do": "price", "dish": str(dish), "to": int(price)}:
            menu[dish] = price
        case {"do": "remove", "dish": str(dish)}:
            menu.pop(dish, None)
        case unknown:
            raise ValueError(f"cannot do {unknown}")


menu = {"idli": 40, "vada": 30}
for line in log:
    apply(menu, line)
print(menu)
print("Bhola changed", sum('"Bhola"' in line for line in log), "things")
```

Start from the first menu, do everything in the log again, and you have today's menu. This is **replay**, and it is how Redis can keep its data on disk: its *append only file* holds each command that changed something, and after a restart Redis runs through the file. Such a file grows for ever, so from time to time Redis writes a new, shorter one with the fewest commands that give the same result.

::: trap The command that gives another result tomorrow
`{"do": "price", "dish": "idli", "add": 5}` looks harmless. If it arrives twice, the idli costs 10 more. And `{"do": "discount", "until": "tomorrow"}` means another day when it is replayed next week. Before you store a command, put in what was decided: the final price, the date, the random number. Then doing it again gives the same.
:::

```arch alt="A screen makes a command. It goes to the history, which does it now, or to the queue, where a worker does it later. A copy goes into a log." gy=50
u: person "Bhola's screen" "makes the command" @0,1
h: app "History" "do now, undo" @1,0
q: queue "Queue" "do it later" @1,1
l: log "Log" "who, what, when" @1,2
m: db "Menu" @2,0
w: worker "Worker" @2,1
u -> h
u -> q
u -> l
h -> m
q -> w
w -> m
```

## A function is a small command | lighter | a callable, or one that returns its own undo

If you never undo and never store, a command is only *something to call later*. Every language with functions as values has that: `lambda: menu.pop("vada")`, `functools.partial`, a callback behind a button. And undo has a short form too. Let each action **return its opposite**:

```py run hl="return back || undo = "
from collections.abc import Callable

menu = {"idli": 40}


def set_price(dish: str, price: int) -> Callable[[], None]:
    before = menu[dish]
    menu[dish] = price

    def back() -> None:
        menu[dish] = before

    return back


undo = [set_price("idli", 45), set_price("idli", 50)]
undo.pop()()
print(menu)
```

What you give up: a function cannot tell its name for the menu entry *Undo "set price"*, and it cannot be written into a file.

::: trade How do you take something back?
- A command with undo | stores only the difference, and gives a readable history | an opposite must be written and tested for each command | many small changes to a large document
- Keep the old state ([memento](@memento)) | nothing to write for each action | memory for every step | the state is small, or the opposite is hard to calculate
- Replay the log without the last line | always right if replay is right | slow when the log is long | the log exists anyway
- A new, opposite action | works for mail, money and everything in the outside world | the first one stays visible | it has already left the building
:::

Do not mix up three neighbours. A **strategy** says *how* to do something, and is asked again and again. A **command** says *what* to do, and stands for one wish. An **event** says what *has happened*: `SetPrice` may be refused, `PriceWasSet` may not. If you name your classes, commands sound like orders and events like news.

::: draw The remote control
A remote for the dining room has three buttons, *light*, *fan*, *music*, and one button *undo*. A fourth button, *evening*, dims the light, starts the music and stops the fan. Draw the classes. Who is the invoker, who are the receivers, and what is *evening*?
---
```class alt="Remote holds Commands. DimLight, RunFan and Together implement Command. DimLight changes Light, RunFan changes Fan. Together has many Commands."
class Remote @0,0 "Remote (invoker)"
+ press(button)
+ undo()
interface Command @1,0
+ do()
+ undo()
class DimLight @0,1
class RunFan @1,1
class Together @2,1 {c=y}
- parts: list
class Light @0,2 "Light (receiver)"
class Fan @1,2 "Fan (receiver)"
Remote o-- Command
DimLight ..|> Command
RunFan ..|> Command
Together ..|> Command
Together o-- Command "parts" {from=t to=r}
DimLight --> Light
RunFan --> Fan
```
(Music is left out: it looks like the fan.) The remote knows no lamp. *Evening* is a macro, the yellow box, and it needs no new class of its own: it is a `Together` with three parts.
:::

::: quiz A user presses undo twice and then makes a new change. What should *redo* do now?
- [ ] Bring back the first of the two undone changes
- [ ] Repeat the new change once more
- [x] Nothing, there is nothing to redo any more
---
The new change starts another future. The undone commands belong to the old one, and their notes about "before" may no longer be true. So the pile for redo is emptied each time something new is done.
:::
