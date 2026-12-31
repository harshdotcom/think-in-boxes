---
title: "Memento: a sealed picture of how it was"
key: Memento
lead: "An object writes its own state into a small sealed parcel and can later become again what it was. Whoever keeps the parcel cannot look inside, so the secrets of the object stay its own."
hook: "Before Bhola moves the oven, Juhi puts a sealed box on the shelf: the plan as it is at eleven. She does not need to know what is in it. She only needs to give it back."
links: "command: also takes things back, by the opposite action and not by a picture; encapsulation: the rule that a memento must not break; prototype: a copy to go on with, a memento is a copy to go back to; value-objects: when the state never changes, saving it is free; event-sourcing: keep the changes, and now and then a picture"
terms: "memento = a sealed copy of an object's state at one moment; originator = the object that makes the memento and can return to it; caretaker = whoever keeps mementos and never looks inside; snapshot = everyday word for a memento; structural sharing = a new version reuses all unchanged parts of the old one; savepoint = a mark inside a database transaction to which you can return"
docs: "random.getstate and setstate, Python documentation | https://docs.python.org/3/library/random.html#random.getstate; SAVEPOINT, PostgreSQL documentation | https://www.postgresql.org/docs/current/sql-savepoint.html"
---
```scene alt="On a shelf stand three closed boxes with seals, labelled nine, ten and eleven o'clock. Below, Bhola pushes an oven. Juhi puts the box of eleven o'clock on the shelf."
const g=room({lamp:0}); line(214,104,464,104,{c:'wood',w:7}); [['9:00',250],['10:00',330],['11:00',410]].forEach(([w,x])=>{box(x-30,58,60,43,w,{fill:'y',size:16}); circle(x,58,7,{fill:'r'});}); juhi(372,g,{look:'r',mood:'happy',hr:[408,104]}); box(176,g-74,78,74,'',{fill:'steel',r:5}); box(188,g-44,54,34,'',{fill:'dark',r:4}); circle(196,g-60,4,{fill:'r'}); circle(212,g-60,4,{fill:'r'}); circle(228,g-60,4,{fill:'r'}); bhola(118,g,{look:'r',mood:'happy',pose:'push',say:'Over there!'});
```

::: why
To go back, you must know where you were. Most programs overwrite: the new value goes where the old one stood, and the old one is gone. So somebody has to put it aside **before** the change. Who? The one who wants to go back is usually outside: a history, an *undo* button, a test. But only the object itself knows **what all belongs to its state**, including the parts that nobody outside may see. So split the work. The object writes the parcel and reads it. The outsider keeps it, and decides when.
:::

::: talk
bhola: Put the oven by the window.
juhi: Done. Now the sink does not fit.
bhola: Hm. Then as it was before.
gadbad grin: Before *what*, exactly?
:::

## A copy made from outside | the pain | the outsider forgets what it cannot see

Juhi draws a plan for the new kitchen. The plan knows where things stand, and it also keeps, for speed, a private set of the squares that are taken.

```py run as=plan wrong hl="before = dict(plan.items) || plan.items = before"
class FloorPlan:
    def __init__(self) -> None:
        self.items: dict[str, int] = {}
        self._taken: set[int] = set()

    def put(self, name: str, square: int) -> None:
        if square in self._taken:
            raise ValueError(f"square {square} is taken")
        self.items[name] = square
        self._taken.add(square)


plan = FloorPlan()
plan.put("sink", 1)

before = dict(plan.items)
plan.put("oven", 4)
plan.items = before

print(plan.items)
try:
    plan.put("table", 4)
except ValueError as error:
    print("but:", error)
```

The oven is gone, and its square is still taken. The copy was honest, but **incomplete**. The outsider saved what it could see. If you make `_taken` public so that it can be saved, everybody can break it from now on. Both ways lose.

## The object packs its own parcel | the pattern | who makes it, who keeps it, who may open it

```class gy=60 alt="Tries, the caretaker, holds many Snapshots and does not look inside. FloorPlan, the originator, creates a Snapshot with save and reads it with restore."
class Tries @0,0 "Tries (caretaker)"
- kept: list[Snapshot]
+ before(plan)
+ back(plan)
class FloorPlan @2,0 "FloorPlan (originator)"
- items: dict
- taken: set
+ put(name, square)
+ save() -> Snapshot
+ restore(s: Snapshot)
class Snapshot @1,1 "Snapshot (memento)" {c=y}
- items
- taken
Tries o-- Snapshot "keeps, never opens" {b=* from=b to=l}
FloorPlan ..> Snapshot "writes and reads" {from=b to=r}
```

```py run as=memento type hl="class Snapshot || dict(self._items), frozenset(self._taken) || def restore"
from dataclasses import dataclass


@dataclass(frozen=True)
class Snapshot:
    """Sealed: only FloorPlan may look inside."""

    _items: dict[str, int]
    _taken: frozenset[int]


class FloorPlan:
    def __init__(self) -> None:
        self._items: dict[str, int] = {}
        self._taken: set[int] = set()

    def put(self, name: str, square: int) -> None:
        if square in self._taken:
            raise ValueError(f"square {square} is taken")
        self._items[name] = square
        self._taken.add(square)

    def save(self) -> Snapshot:
        return Snapshot(dict(self._items), frozenset(self._taken))

    def restore(self, s: Snapshot) -> None:
        self._items = dict(s._items)
        self._taken = set(s._taken)

    def __str__(self) -> str:
        return str(self._items)
```

```py run after=memento as=tries hl="self._kept.append(plan.save()) || plan.restore(self._kept.pop())"
class Tries:
    def __init__(self) -> None:
        self._kept: list[Snapshot] = []

    def before(self, plan: FloorPlan) -> None:
        self._kept.append(plan.save())

    def back(self, plan: FloorPlan) -> None:
        plan.restore(self._kept.pop())


plan, tries = FloorPlan(), Tries()
plan.put("sink", 1)
tries.before(plan)
plan.put("oven", 4)
tries.back(plan)
plan.put("table", 4)
print(plan)
```

Three roles. The **originator** makes the parcel and understands it. The **memento** is the parcel. The **caretaker** keeps parcels, orders them, throws old ones away, and never opens one. If the plan gets a third private attribute tomorrow, `save` and `restore` change, both in the same class, and `Tries` does not.

```seq alt="Tries asks the plan to save, and gets a sealed snapshot. The plan changes. Later Tries gives the snapshot back and the plan restores itself."
actors: u "Juhi" person, t "Tries" client, p "FloorPlan" app
u -> t: before the oven
t -> p: save()
p --> t: a sealed snapshot
note t: puts it on the pile
u -> p: put(oven, 4)
u -> t: back
t -> p: restore(snapshot)
note p: opens it, takes over\nboth attributes
t --> u: done
```

## What does it cost? | copy or share | full copies grow, shared parts do not

::: predict The snapshot that changed
Somebody wants to save time and leaves out the copying: `return Snapshot(self._items, frozenset(self._taken))`. What does the plan look like after going back?
```py run after=memento wrong hl="return Snapshot(self._items, frozenset(self._taken))"
class Quick(FloorPlan):
    def save(self) -> Snapshot:
        return Snapshot(self._items, frozenset(self._taken))


plan = Quick()
plan.put("sink", 1)
s = plan.save()
plan.put("oven", 4)
plan.restore(s)
print(plan)
```
---
The oven is still there. The snapshot did not hold a copy but the **same dictionary**, and it went on changing. `frozen=True` freezes the attributes of the parcel, not what they point to. See [what a copy shares](@prototype).
:::

So copy. But a copy costs: a drawing of 5 MB, saved before each of 200 steps, is 1 GB. There are three ways out.

**Keep fewer.** Group small steps: a text editor saves before a *word*, not before a letter. And throw away the oldest.

**Keep only the difference.** Then you are close to [Command](@command): the parcel contains what this one step has overwritten.

**Never change anything.** If the state is made of values that cannot change, a new state **reuses** all parts that stayed the same, and saving is nothing but keeping a reference:

```py run as=frozen hl="replace(menu, drinks= || history.append(menu)"
from dataclasses import dataclass, replace


@dataclass(frozen=True)
class Menu:
    dishes: tuple[str, ...]
    drinks: tuple[str, ...]


menu = Menu(tuple(f"dish {n}" for n in range(500)), ("chai",))
history = [menu]

menu = replace(menu, drinks=("chai", "lassi"))
history.append(menu)

print(history[0].drinks, "->", history[1].drinks)
print("same 500 dishes:", history[0].dishes is history[1].dishes)
```

```cells alt="Three versions of a menu. Each has two references. All three point to the same block of 500 dishes. Only the drinks differ."
version 1 | dishes: A {g} | drinks: B {y}
version 2 | dishes: A {g} | drinks: C {y}
version 3 | dishes: A {g} | drinks: D {y}
blocks | A: 500 dishes {g} {w=2} | B | C | D
> three versions, and the 500 dishes exist once
```

This is **structural sharing**. The pattern dissolves: no `save`, no `restore`, no sealed parcel, because the state itself is a value that anybody may keep and nobody can break. It works best if the state is cut into parts of a sensible size. One tuple with a million entries has to be made anew for each change.

## You have met it | in the wild | the dice of Python, the savepoint of a database

A random generator has an inner state that you should not touch, and tests that want the same dice again. Python's `random` offers precisely the two methods of the pattern, and says of the state only that it is an object which you can give back:

```py run hl="random.getstate() || random.setstate(kept)"
import random

kept = random.getstate()
first = [random.randint(1, 6) for _ in range(5)]

random.setstate(kept)
again = [random.randint(1, 6) for _ in range(5)]
print(first == again, "| the parcel is a", type(kept).__name__)
```

And a database can do it in the middle of a transaction. PostgreSQL calls it a **savepoint**: a mark, and everything after the mark can be taken back while the work before it stays.

```sql run hl="savepoint || rollback to"
create table plan (item text primary key, square int unique);
begin;
insert into plan values ('sink', 1);
savepoint before_oven;
insert into plan values ('oven', 4);
rollback to savepoint before_oven;
insert into plan values ('table', 4);
commit;
select * from plan order by square;
```

No copy of the table is made for that. How a database keeps old versions of rows is told in [transactions](@transactions). You see again that the *wish* of a pattern is one thing and its form another.

## What a picture cannot bring back | the limits | the world outside, and yesterday's format

::: gadbad Undo, and the oven is still ordered
Gadbad adds a line to `put`: whoever places an oven also orders it from the dealer by mail. Juhi places it, looks at it, presses *back*. The plan is as before. And the oven? What would you change in the design?
---
It comes on Tuesday. A memento restores the **state of one object**. It does not reach mails, payments, files, or other objects that have already reacted. So never mix the two: first try things out, on state alone, as long as you like. Then one clear step, *order all this*, which goes outside and is taken back only by another act, a cancellation. If other objects listen to the plan, `restore` must tell them too, or the screen shows an oven that is not there.
:::

The second limit appears when a parcel leaves the memory. A saved game, a draft on disk: next year the class has one more attribute, and the parcel is of last year. Then the memento is a **file format** and needs what every format needs: a version number inside, and code that can read the old ones. Do not use `pickle` for it if the file can come from somebody else. Loading such a file can run foreign code.

::: bhola Three kitchens to choose from
"Make one with the oven by the window, one with the oven by the door, and one without. I want to jump between them!" That is no longer *back*. What has to change?
---
```py run after=tries hl="class Variants"
class Variants:
    def __init__(self) -> None:
        self._kept: dict[str, Snapshot] = {}

    def keep(self, name: str, plan: FloorPlan) -> None:
        self._kept[name] = plan.save()

    def show(self, name: str, plan: FloorPlan) -> None:
        plan.restore(self._kept[name])


plan, variants = FloorPlan(), Variants()
plan.put("sink", 1)
variants.keep("empty", plan)
for name, square in (("window", 4), ("door", 9)):
    variants.show("empty", plan)
    plan.put("oven", square)
    variants.keep(name, plan)

variants.show("window", plan)
print(plan)
```
Only the caretaker. A list with names instead of a pile, and `FloorPlan` does not notice. This is what the split was good for: *when to save, how many, under which name* is a question for the outsider, *what belongs to it* is a question for the plan.
:::

::: trade How do you get back?
- Memento, a full picture | always complete, nothing to think about for each action | memory for each picture | small state, or an opposite that is hard to calculate
- [Command](@command) with an opposite | tiny, knows its name for the menu "undo: move oven" | an opposite must be written and tested for each action | many small actions on a large state
- State that never changes | saving is free, comparing too, safe with threads | the whole program has to work in this style | new code, user interfaces
- A list of all changes, replayed from the start | a full history, and *why* | going back means calculating it all again | [event sourcing](@event-sourcing), with a picture every thousand changes
:::

::: trap The open parcel
As soon as the caretaker writes `snapshot._items["oven"]`, for example to show a list of changes, the seal is broken. From then on the inside of the plan cannot be changed any more without changing the history. If the outsider needs something, a time or a title, give the parcel a **public label** for that, next to the closed part. In Python the seal is only the `_` and good manners. In Java, a private nested class does it properly.
:::

::: draw What belongs in the parcel?
A chess program wants to take back a move. The obvious thing to save is the board: which piece stands on which square. Write down what else belongs to the state of a chess game. (Hint: may the king still castle?) Then draw originator, memento and caretaker.
---
```class gy=60 alt="Game creates Position mementos. MoveList keeps them. Position holds the pieces, the side to move, castling rights, the en passant square, and the counter for the fifty-move rule."
class MoveList @0,0 "MoveList (caretaker)"
class Game @2,0 "Game (originator)"
+ move(m)
+ save() -> Position
+ restore(p)
class Position @1,1 "Position (memento)" {c=y}
- pieces
- side_to_move
- castling_rights
- en_passant_square
- quiet_moves
MoveList o-- Position {b=* from=b to=l}
Game ..> Position {from=b to=r}
```
Whose turn it is. Whether king and rooks have moved before. The square on which a pawn may be taken *en passant*. The counter for the fifty-move rule. And for the rule about a position that occurs three times, the earlier positions, which the caretaker has anyway. None of them can be seen on the board. That is why only the game itself can pack the parcel.
:::

::: quiz Who may read what is inside a memento?
- [ ] The caretaker, because it keeps it
- [x] Only the object that made it
- [ ] Nobody, not even the object that made it
---
The originator writes and reads it. The caretaker holds it, sorts it and gives it back. If the caretaker could read it, the private attributes of the originator would be public by a detour.
:::
