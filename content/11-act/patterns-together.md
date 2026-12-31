---
title: "Patterns together: five in one program, then fewer"
key: Together
lead: "In real programs patterns do not come one by one. Here a single wish of Bhola's leads to five of them, each for a reason. Then we take the same program apart and look which of them needed a class, and which only a function."
hook: "Three kitchens send three kinds of paper. A machine makes them fit, checks them, and shows the changes before it touches the board. Each part is there because somebody once had a pain."
links: "pattern-map: from the pain to the name, now for several at once; dry-kiss-yagni: when to take a pattern out again; lld-method: the order in which a design grows; repository: where the menu would really be kept; hld-method: the same way of growing a design, one storey up"
terms: "pattern language = patterns used together, where one prepares the place for the next; preview = showing what a change would do, without doing it; over-engineering = building for wishes that nobody has; seam between parts = a border at which one side can be replaced without the other"
docs: "Design Patterns 15 Years Later, an interview with Gamma, Helm and Johnson, 2009 | https://www.informit.com/articles/article.aspx?p=1404056; Design Patterns in Dynamic Languages, Peter Norvig, 1998 | https://norvig.com/design-patterns/design-patterns.pdf"
---
```scene alt="A row of machines on a table: papers of different shapes go in on the left, pass through three boxes labelled fit, check and show, and end at a menu board on the wall. Bhola on the right points at the board."
const g=room({lamp:0}); const t=table(16,g,330,{h:42}); paper(22,t-42,30,38,3); box(30,t-66,38,20,'',{fill:'y',r:2}); circle(66,t-20,15,{fill:'b'}); arrow([84,t-26],[104,t-26],{c:'soft'}); box(108,t-56,62,54,'fit',{fill:'b',size:19}); box(184,t-56,68,54,'check',{fill:'g',size:19}); box(266,t-56,68,54,'show',{fill:'v',size:19}); line(170,t-28,184,t-28,{c:'ink',w:4}); line(252,t-28,266,t-28,{c:'ink',w:4}); box(222,16,124,82,'',{fill:'dark',r:5}); text(284,42,'idli 45',{size:17}); text(284,64,'dosa 80',{size:17}); text(284,86,'vada 30',{size:17}); arrow([300,t-60],[300,102],{c:'y'}); bhola(426,g,{look:'l',mood:'happy',pose:'point',say:'Show me\nfirst!'});
```

::: why
A pattern answers **one** question. A real task asks several at once: this comes in many shapes, those rules keep changing, that must be taken back. So a design is not *a* pattern but a handful of decisions, each at its own border. There are two mistakes, and they look like opposites. One is to see no borders, and to write one function that knows everything. The other is to give every border a pattern with interface, parent and factory, because one knows how. Both come from the same place: nobody asked, **for this border**, what hurts and what will change.
:::

::: talk
bhola: A thousand kitchens send me their menus. Every Sunday.
bhola: Some as a table, some as I don't know what.
bhola: Show me first what would change. And if it was wrong: back!
juhi: That was three sentences, and I heard four borders.
:::

## Hear the borders | listen first | each clause of the wish is one place that may change

Do not begin with patterns. Take the wish apart, and write next to each piece what will change there.

| He said | What will change | The question behind it |
| --- | --- | --- |
| "some as a table, some as I don't know what" | new formats, every month | many shapes, one meaning |
| "a thousand kitchens" | size: do not hold everything | one line after the other |
| (he forgot to say) a dish for ₹0, a name of 200 letters | the checks | rules that come and go |
| "show me first", "back!" | what a change is | an action that can wait and be undone |
| "every Sunday" | who calls: a job, a button | one simple entrance |

Now the names come by themselves, one for each pain. Go through the drawing step by step:

```arch gx=46 gy=64 alt="The design grows in five steps. First formats are adapted. Then lines flow one by one. Then checks. Then changes as objects, shown before they are applied. Last a facade in front of all."
step "The files have different shapes. One adapter for each format turns them into the same Line: row, name, price. Pain: every later step would have to know every format."
k: person "Kitchens" "table, JSON, ..." @0,1
a: tool "Source" "Adapter" @1,1 {c=b}
k -> a
step "The lines come one after the other and not as one large list. Pain: some files are long, and the first problem should be seen at once."
l: queue "Lines" "Iterator" @2,1
a -> l
step "Many small checks behave like one. Pain: a new rule each month, and different ones for small kitchens."
c: shield "Checks" "Composite" @3,1 {c=g}
l -> c
step "A change is an object. It can be shown, done and taken back. Pain: show me first, and back."
d: cron "Changes" "Command" @4,1 {icon=file}
m: db "Menu" "" @4,2
c -> d
d ~> m "do, undo"
step "One entrance for the job on Sunday and for the button. Pain: two callers would have to know the order of the four."
f: gate "MenuImport" "Facade" @3,0 {c=y}
f ~> a {from=l to=t}
f ~> c {from=b to=t}
f ~> d {from=r to=t}
```

## The full version | five patterns | each one stands at a border and has a reason

```py run as=source type hl="class Source(Protocol) || yield Line"
import csv
import io
import json
from collections.abc import Iterator
from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True)
class Line:
    row: int
    name: str
    price: int


class Source(Protocol):
    def lines(self) -> Iterator[Line]: ...


class TableSource:
    """name;rupees"""

    def __init__(self, text: str) -> None:
        self._text = text

    def lines(self) -> Iterator[Line]:
        rows = csv.reader(io.StringIO(self._text), delimiter=";")
        for row, (name, rupees) in enumerate(rows, 1):
            yield Line(row, name.strip(), int(rupees))


class PaiseSource:
    """[{"title": ..., "paise": ...}]"""

    def __init__(self, text: str) -> None:
        self._text = text

    def lines(self) -> Iterator[Line]:
        for row, item in enumerate(json.loads(self._text), 1):
            yield Line(row, item["title"], item["paise"] // 100)
```

**Adapter** and **Iterator** share one method here: `lines` translates *and* hands out one at a time. That is normal. Two patterns may live in five lines. (One thing is still missing: a price that is no number stops the whole import here. A real source would hand it on as a problem with its row.)

```py run after=source as=checks hl="class AllOf || yield from check.problems(line)"
class Check(Protocol):
    def problems(self, line: Line) -> Iterator[str]: ...


class HasPrice:
    def problems(self, line: Line) -> Iterator[str]:
        if line.price <= 0:
            yield f"row {line.row}: {line.name} costs {line.price}"


@dataclass(frozen=True)
class ShortName:
    limit: int

    def problems(self, line: Line) -> Iterator[str]:
        if len(line.name) > self.limit:
            yield f"row {line.row}: name longer than {self.limit}"


@dataclass(frozen=True)
class AllOf:
    checks: tuple[Check, ...]

    def problems(self, line: Line) -> Iterator[str]:
        for check in self.checks:
            yield from check.problems(line)
```

```py run after=checks as=full hl="class SetPrice || def undo || def preview || def apply"
type Menu = dict[str, int]


class Change(Protocol):
    def do(self, menu: Menu) -> None: ...
    def undo(self, menu: Menu) -> None: ...


@dataclass
class SetPrice:
    name: str
    price: int
    before: int | None = None

    def do(self, menu: Menu) -> None:
        self.before = menu.get(self.name)
        menu[self.name] = self.price

    def undo(self, menu: Menu) -> None:
        if self.before is None:
            del menu[self.name]
        else:
            menu[self.name] = self.before


class MenuImport:
    def __init__(self, menu: Menu, check: Check) -> None:
        self._menu, self._check = menu, check
        self._done: list[Change] = []

    def preview(self, source: Source) -> tuple[list[Change], list[str]]:
        changes: list[Change] = []
        problems: list[str] = []
        for line in source.lines():
            found = list(self._check.problems(line))
            problems += found
            if not found and self._menu.get(line.name) != line.price:
                changes.append(SetPrice(line.name, line.price))
        return changes, problems

    def apply(self, changes: list[Change]) -> None:
        for change in changes:
            change.do(self._menu)
            self._done.append(change)

    def back(self) -> None:
        while self._done:
            self._done.pop().undo(self._menu)


menu: Menu = {"idli": 40, "dosa": 80}
desk = MenuImport(menu, AllOf((HasPrice(), ShortName(30))))
file = TableSource("idli;45\ndosa;80\nvada;0")
changes, problems = desk.preview(file)
print(changes, problems)
desk.apply(changes)
print(menu)
desk.back()
print(menu)
```

```seq alt="The Sunday job asks MenuImport for a preview. It pulls line after line from the source, asks the checks, and returns changes and problems. Bhola says yes, and apply does the changes to the menu."
actors: j "Bhola" person, f "MenuImport" gate, s "Source" tool, c "Checks" shield, m "Menu" db
j -> f: preview(file)
loop for each line
f -> s: next
s --> f: Line
f -> c: problems(line)
c --> f: none, or some
end
f --> j: 1 change, 1 problem
note j: looks, says yes
j -> f: apply(changes)
f -> m: each change: do
f --> j: done
```

::: predict Which part has to go?
Look at the five patterns again. For which of them does this program, *as it is today*, have only **one** case, so that its interface has a single implementation? What does that tell you?
---
`Change`: there is only `SetPrice`. We built an interface for changes that do not exist yet. Adapter has two formats, the checks have two rules and a group. A pattern that has one case may be right, if the second is certain. But it must be able to answer the question *where is the second one?* In a moment we shall see what happens to it.
:::

## The same, made simpler | keep the borders | functions and data at the same places

The program has eleven classes, and three of them are interfaces. Every border is right. But is a **class** needed at every border? Go through them:

- A source has one method and remembers one text: a **generator function**.
- A check has one method: a **function**. A group of checks: a **list**.
- A change says what it was and what it will be. Then *doing* and *undoing* are the same act with the two swapped. No methods: **data**.
- The facade remembers only what it has done. If `preview` returns the changes, the caller has them already: two **functions**.

```py run as=simple type hl="yield Line || CHECKS || class Change || def swapped"
import csv
import io
import json
from collections.abc import Callable, Iterable, Iterator
from typing import NamedTuple

type Menu = dict[str, int]


class Line(NamedTuple):
    row: int
    name: str
    price: int


class Change(NamedTuple):
    name: str
    before: int | None
    after: int | None


def from_table(text: str) -> Iterator[Line]:
    rows = csv.reader(io.StringIO(text), delimiter=";")
    for row, (name, rupees) in enumerate(rows, 1):
        yield Line(row, name.strip(), int(rupees))


def from_paise(text: str) -> Iterator[Line]:
    for row, item in enumerate(json.loads(text), 1):
        yield Line(row, item["title"], item["paise"] // 100)


def has_price(line: Line) -> str | None:
    return "no price" if line.price <= 0 else None


def short_name(line: Line) -> str | None:
    return "name too long" if len(line.name) > 30 else None


type Check = Callable[[Line], str | None]
CHECKS: list[Check] = [has_price, short_name]


def preview(
    menu: Menu, lines: Iterable[Line], checks: list[Check] = CHECKS
) -> tuple[list[Change], list[str]]:
    changes, problems = [], []
    for line in lines:
        found = [p for check in checks if (p := check(line))]
        problems += [f"row {line.row}: {p}" for p in found]
        before = menu.get(line.name)
        if not found and before != line.price:
            changes.append(Change(line.name, before, line.price))
    return changes, problems


def apply(menu: Menu, changes: Iterable[Change]) -> None:
    for name, _, after in changes:
        if after is None:
            del menu[name]
        else:
            menu[name] = after


def swapped(changes: list[Change]) -> list[Change]:
    return [Change(c.name, c.after, c.before) for c in changes[::-1]]


menu: Menu = {"idli": 40, "dosa": 80}
changes, problems = preview(menu, from_table("idli;45\nvada;0"))
print(changes, problems)
apply(menu, changes)
print(menu)
apply(menu, swapped(changes))
print(menu)
```

```cells alt="For each border: the pattern, the full form and the simple form. Adapter: class with lines, generator function. Iterator: yield, yield. Composite: AllOf, a list. Command: do and undo, a tuple of before and after. Facade: MenuImport, a function."
border | formats {b} | flow {b} | rules {b} | changes {b} | entrance {b}
pattern | Adapter | Iterator | Composite | Command | Facade
full | class | yield | AllOf | do, undo | MenuImport
simple | function {g} | yield {g} | list {g} | data {g} | function {g}
> the first row is the design; the last row is only how much code it takes
```

Read the last drawing from top to bottom. **The borders have stayed.** Formats, checks, changes and the entrance can still be swapped one by one. This is what Norvig meant when he wrote that patterns become simpler, or invisible, in languages where functions are values. Erich Gamma, one of the authors of the book, told in 2009 how it happened to his own test tool JUnit: when Java got annotations, they took over the job of some patterns, and the patterns could no longer be seen in it.

And something was even won. A `Change` that is data can be saved in a table, sent for approval, counted and compared. And because it says what the price was *before*, `apply` can refuse if somebody else has changed it since the preview. (With a real database, all changes of one import go into one [transaction](@transactions), so that half an import never happens.)

::: bhola One more, and one more
"The kitchens at the harbour send lines like `Fish curry 180`, by phone. And nobody may more than double a price without my word!" Add both to the simple version. Which old lines change?
---
```py run after=simple hl="def from_phone || def not_doubled || [*CHECKS, not_doubled(menu)]"
def from_phone(text: str) -> Iterator[Line]:
    for row, line in enumerate(text.splitlines(), 1):
        name, _, rupees = line.rpartition(" ")
        yield Line(row, name.lower(), int(rupees))


def not_doubled(menu: Menu) -> Check:
    def check(line: Line) -> str | None:
        before = menu.get(line.name, line.price)
        return "more than doubled" if line.price > 2 * before else None

    return check


text = "Fish curry 180\nIdli 95\nDosa 85"
changes, problems = preview(
    menu, from_phone(text), [*CHECKS, not_doubled(menu)]
)
print(changes)
print(problems)
```
None. The second wish is a small test of the design: this check needs to **know** something, the menu of today. With functions, a closure remembers it. With classes it would be an attribute. The more such checks need settings, names and descriptions, the closer you are to the point where the class pays again.
:::

::: trade When is the full form the right one?
- One function with everything | ten lines, done today | the third format hurts | a script for one Sunday
- Borders as functions and data | short, each part testable alone | no place for settings or for a second method | one team, one program: start here
- Borders as interfaces and classes | several methods, settings, clear names in errors, others can plug in | more to read, more jumps | many teams, plug-ins from outside, languages without functions as values
:::

## What was left out | the no | a design is also what you decided not to build

::: gadbad Can we have an Observer?
Gadbad has read the whole book. "After the import, the search must be updated. Take an Observer! And a Factory for the sources, and the state of the import as State. And the check for doubled prices could be a visitor!" Answer it, one by one.
---
**Observer**: *one* thing has to happen after the import, and the caller knows it. So the caller calls it: `apply(...)`, then `update_search(...)`. With the third listener, or one from another team, ask again. **Factory**: `{"csv": from_table, "json": from_paise}[ending]` is a dictionary. It is a factory, and it needs no name. **State**: an import is *shown* or *applied*, and nothing behaves differently in between. **Visitor**: there is one kind of line. A pattern is not refused for ever. It is refused *until its pain comes*, and because the borders are clean, it can come later.
:::

::: trap Names in the wrong place
`TableAdapter`, `CheckComposite`, `ChangeCommandFacade`: these names tell the reader about a book, and not about menus. Name things after what they are for the business, `TableSource`, `AllOf`, `Change`. Put the pattern into a comment or into the conversation. The exception is a word that is also an ordinary one in the field, such as *iterator* or *builder*.
:::

## How to talk about it | the interview | the pain, the border, the price, and then the name

In an interview the worst sentence is *"here I use the Strategy pattern"*, if nothing follows. Four steps make it a good one: **pain** ("each kitchen sends another format"), **border** ("so only one part knows a format, and the rest sees lines"), **price** ("one more jump for the reader"), and at the end the **name** ("an adapter, in fact").

::: ask "Which design patterns do you know?"
Do not recite 23 names. Take two that you have really used, and tell the story of each: what hurt, what you did, what got worse. Then add one that you took **out** again. It is the answer that very few people give, and it shows judgement.
:::

::: ask "Why not use a pattern here?"
Say what would have to happen for you to do so. "There is one payment method now. With the second I would put an interface between them, here, and it is a change of an hour, because only this function calls it." So you show that you have seen the border, and that you know the price of waiting.
:::

::: ask "Your colleague's code has a pattern for everything. What do you do?"
Look for interfaces with one implementation, and for classes with one method that is called in one place. Ask what second case is planned. If there is none, fold them together, one at a time, [with the tests running](@smells). And stay kind: every one of them was somebody's care for the future.
:::

::: draw The ticket desk of a cinema
"Customers give tickets back. Up to a day before, all the money. Up to an hour before, half. Later nothing, except for members. The money goes back by card or as a voucher. The manager wants to see each decision, and why." Find the borders, at most four. For each: what changes, which pattern does it smell of, and what is the *smallest* form?
---
```arch gx=44 alt="A ticket goes to the refund function, which asks a list of rules for a decision with a reason. The decision is passed on to one of the pay-back functions and is written to a log."
t: person "Ticket" "bought, member?" @0,0.5
r: gate "refund()" "one entrance" @1,0.5 {c=y}
u: tool "Rules" "a list, first\nanswer wins" @2,0
d: search "Decision" "amount and why:\ndata" @3,0.5 {c=g icon=file}
p: ext "Card or voucher" "one function each" @4,0
w: log "Log" "all decisions" @4,1
t -> r
r -> u {hv}
u -> d {hv}
d -> p
d -> w
```
The **rules** change: first answer wins, a [chain](@chain), smallest form a list of functions. The **way back** of the money: [strategy](@strategy), or an adapter if a payment company is behind it, a function for each. The **decision** should be seen: make it data with amount *and reason*, a small cousin of the command. The **entrance** is one function. No class with a pattern's name in it. If you found more than four borders, ask of each which sentence of the task it comes from.
:::

::: quiz In the simpler version, three patterns no longer have a class. What has happened to the design?
- [ ] It has lost its borders and must be rebuilt when a new format comes
- [x] It is the same design, with functions and data at the same borders
- [ ] It is no longer object-oriented and therefore cannot be tested
---
A new format is still one new thing in one place, and so is a new check. What changed is the amount of code at each border. The border is the design. The class is one way to build it.
:::
