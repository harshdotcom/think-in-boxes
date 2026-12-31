---
title: "Composite: a group that behaves like one"
key: Composite
lead: "Some things are made of things of the same kind: a plan is made of plans, a folder of folders, a box of boxes. If the group answers the same questions as a single one, the caller never has to ask which of the two it holds."
hook: "Bhola asks one box for its price. It asks the boxes inside it, and they ask theirs. He hears one number and never learns how deep it went."
links: "relationships: an owner and its parts, now with the owner as a possible part; iterator: how to walk through the tree you build here; visitor: new questions for the same tree; decorator: a composite with one child that adds something; d-drive: folders in folders, for millions of people"
terms: "composite = an object that holds children with the same interface as itself; leaf = an object of that interface without children; component = the interface that both share; cycle = a path that leads from a node back to itself; safe composite = only the group has methods to add children"
docs: "email.message, Python documentation | https://docs.python.org/3/library/email.message.html; DOM Standard, node tree and mutation algorithms | https://dom.spec.whatwg.org/#mutation-algorithms"
---
```scene alt="A large open box on a table contains a small box and another open box, which itself contains two small boxes. Bhola on the left asks: how much? The big box answers 260."
const g=room({lamp:300}); bhola(74,g,{look:'r',mood:'happy',pose:'give',say:'How much?'}); box(168,62,284,g-62,'',{fill:'wood',r:8}); box(178,72,264,g-82,'',{fill:'dark',r:5}); box(194,122,62,56,'₹60',{fill:'steel',size:18}); box(274,84,156,106,'',{fill:'wood',r:7}); box(282,92,140,90,'',{fill:'dark',r:4}); box(292,124,54,50,'₹80',{fill:'steel',size:17}); box(358,124,54,50,'₹120',{fill:'steel',size:17}); text(352,112,'₹200',{size:15,c:'y',b:1}); text(224,102,'₹260',{size:19,c:'y',b:1});
```

::: why
We deal with large things by grouping small ones, and then we group the groups. A meal has courses, a course has steps, a step may have steps of its own. Nobody knows beforehand how deep it goes. A program that treats *one* and *many* differently must ask at every level, *is this a single thing or a group?*, and then write a loop. But the questions we ask are the same at each level: how long does it take, what does it cost. A group can work out its answer **from the answers of its parts**. If it does so itself, the number of levels stops mattering.
:::

::: talk
bhola: How long does a thali take?
juhi: Rice 20 minutes, dal 25, cutting 10, frying 8.
bhola: So 63 minutes!
gadbad laugh: Do you cook the rice, and then stand there and watch it?
:::

## The question at every level | the pain | one or many? asked again in each function

A cooking plan has single steps. Some come one after the other, some run at the same time. With lists in lists, the first version looks like this:

```py run wrong
plan = ["cut", 10, ["dal", 25, "rice", 20], "plate", 3]


def minutes(plan: list) -> int:
    total = 0
    for part in plan:
        if isinstance(part, int):
            total += part
        elif isinstance(part, list):
            inner = [p for p in part if isinstance(p, int)]
            total += max(inner)
    return total


print(minutes(plan))
```

It is right for this plan. But it knows exactly two levels, and it has decided that a list in a list means *at the same time*. Let something be done in order *inside* the parallel part, and it is wrong. And the function for the shopping list, and the one that prints the plan, will each contain the same two questions.

## Same face for one and for many | the pattern | a leaf answers itself, a group asks its children

```class alt="Plan is the component interface with minutes. Step is the leaf. InOrder and AtOnce are composites: each implements Plan and holds many Plans."
class Kitchen @0,0 "Kitchen (client)"
interface Plan @1,0 "Plan (component)"
+ minutes() -> int
class Step @0,1 "Step (leaf)"
- name: str
- takes: int
+ minutes() -> int
abstract Group @2,1 "Group (composite)"
- parts: tuple[Plan, ...]
class InOrder @1.4,2
+ minutes() -> int
class AtOnce @2.6,2
+ minutes() -> int
Kitchen --> Plan "asks"
Step ..|> Plan
Group ..|> Plan
Group o-- Plan "parts" {b=* from=t to=r}
InOrder --|> Group
AtOnce --|> Group
```

See the line that goes from `Group` **up to** `Plan`, and not to `Step`. A group holds *plans*, whatever they are. In this one line lies the whole depth of the tree.

```py run as=plan type hl="sum(p.minutes() || max((p.minutes() || class Plan(Protocol)"
from dataclasses import dataclass
from typing import Protocol


class Plan(Protocol):
    def minutes(self) -> int: ...


@dataclass(frozen=True)
class Step:
    name: str
    takes: int

    def minutes(self) -> int:
        return self.takes


@dataclass(frozen=True)
class InOrder:
    parts: tuple[Plan, ...]

    def minutes(self) -> int:
        return sum(p.minutes() for p in self.parts)


@dataclass(frozen=True)
class AtOnce:
    parts: tuple[Plan, ...]

    def minutes(self) -> int:
        return max((p.minutes() for p in self.parts), default=0)


sabzi = InOrder((Step("cut", 10), Step("fry", 8)))
pots = AtOnce((Step("rice", 20), Step("dal", 25), sabzi))
thali = InOrder((Step("wash", 5), pots, Step("plate", 3)))
print(sabzi.minutes(), pots.minutes(), thali.minutes())
```

```tree alt="The thali as a tree. In order, 33 minutes: wash 5, at once 25, plate 3. At once has rice 20, dal 25 and an in-order group of 18 with cut 10 and fry 8."
in order: 5 + 25 + 3 = 33 {y}
  wash {g} : 5
  at once: longest of 20, 25, 18 = 25 {y}
    rice {g} : 20
    dal {g} : 25
    in order: 10 + 8 = 18 {y}
      cut {g} : 10
      fry {g} : 8
  plate {g} : 3
```

The question runs down to the leaves, and the answers come back up. Each group knows only one small rule: **add** or **take the longest**. No function in this program knows that the tree has three levels. The clock shows the same plan:

```time unit=min max=33 alt="The plan on a clock. Wash from 0 to 5. Rice from 5 to 25, dal from 5 to 30, cut from 5 to 15 and fry from 15 to 23. Plate from 30 to 33."
"wash" 0..5 "5" b
"rice" 5..25 "20" g
"dal" 5..30 "25, the longest" y
"sabzi" 5..15 "cut 10" g
"sabzi" 15..23 "fry 8" g
"plate" 30..33 "3" b
```

::: predict How many hands?
A second question for the same plan: how many people does it need at the same moment, if each step needs one? For minutes, *in order* adds up and *at once* takes the largest. What do the two do for hands, and what comes out for the thali?
---
Exactly the other way round. *In order* takes the **largest**, because one person can do one step after the other. *At once* **adds up**. So sabzi needs 1, the pots need 1 + 1 + 1 = 3, and the thali max(1, 3, 1) = **3**. (To be exact, adding gives an upper limit: two parts of a group may have their busy moments at different times.) If you see that every question needs one rule for the leaf and one for each kind of group, you have understood the pattern. In code it is one more method in three classes.
:::

## What can go wrong in a tree | the traps | cycles, shared parts, leaves that cannot add

::: gadbad The plan that contains itself
Our plans are frozen. Now imagine a group with an `add` method, and Gadbad writes `thali.add(thali)`, or, less visible, it adds the thali to the pots that are inside it. What happens at the next `minutes()`? Where should it be stopped?
---
```py error="RecursionError" hl="day.parts.append(day)"
class Group:
    def __init__(self) -> None:
        self.parts: list["Group"] = []

    def minutes(self) -> int:
        return 1 + sum(p.minutes() for p in self.parts)


day = Group()
day.parts.append(day)
day.minutes()
```
Asking never ends, until Python gives up. The tree has a **cycle**, so it is no tree any more. The right place to stop it is `add`: go up from the group to the top, and refuse if the new part is one of those above. Browsers do precisely this. The DOM standard says that inserting a node into itself, or into something inside itself, throws a `HierarchyRequestError`. With frozen parts, as in our code, the problem cannot arise: you can only put in what is already finished.
:::

**Shared parts.** You may use the same `sabzi` object in two groups, and with frozen objects that is fine and saves memory. But "the whole weighs 2 kg" counts it twice. Ask whether that is meant. For minutes it is. For *how many different things do I have to buy?* it is not.

**Who has `add`?** The book discusses two ways. If `add` stands in `Plan`, client code can treat all things alike, but `Step("rice", 20).add(...)` has no meaning and must raise an error at run time. That is the **transparent** way. If only groups have `add`, a wrong call is found by the type checker, and to build a tree you must know that you hold a group. That is the **safe** way, and today it is the usual advice: *asking* is common to all, *building* is not. It is the [substitution rule](@lsp) again.

**Deep trees and many questions.** Each question walks through the whole tree. For a hundred parts that is nothing. For a million parts asked at every keystroke, store the answer in the group, and throw it away on the way *up* when something below changes.

## Where you meet it | in the wild | mail in mail, elements in elements, tests in tests

A mail with an attachment is not a text. Python's documentation says it exactly: the payload of a message is either a text or bytes, **or a list of messages**.

```py run hl="mail.walk() || is_multipart()"
from email.message import EmailMessage

bill = EmailMessage()
bill["Subject"] = "Your bill for December"
bill.set_content("Dear Asha, the bill is attached.")
bill.add_alternative("<p>Dear Asha, ...</p>", subtype="html")
bill.add_attachment(b"%PDF", maintype="application", subtype="pdf")

mail = EmailMessage()
mail.set_content("Bhola, please look at this one.")
mail.add_attachment(bill)

for part in mail.walk():
    kind = "group" if part.is_multipart() else "leaf "
    print(kind, part.get_content_type())
```

A mail inside a mail, forwarded, with its own attachments. `walk` goes through all of them [depth first](@iterator), and nobody wrote a line for "a forwarded mail with a PDF".

The same shape is in every web page (an element contains elements), in every drawing program (a group of shapes moves like one shape), in `unittest.TestSuite` and in the [tree of a language](@interpreter).

::: bhola The dough must rest
"Naan! The dough must rest for 40 minutes, and nobody has to stand there. And for the wedding, do the pots four times, one after the other." Add both, and change neither `InOrder` nor `AtOnce`.
---
```py run after=plan hl="class Rest || class Times"
@dataclass(frozen=True)
class Rest:
    takes: int

    def minutes(self) -> int:
        return self.takes


@dataclass(frozen=True)
class Times:
    count: int
    part: Plan

    def minutes(self) -> int:
        return self.count * self.part.minutes()


knead, bake = Step("knead", 10), Step("bake", 6)
naan = InOrder((knead, Rest(40), bake))
wedding = AtOnce((Times(4, pots), naan))
print(naan.minutes(), wedding.minutes())
```
A new leaf and a new group, and both can stand wherever a plan can stand. For `minutes` a `Rest` is like a `Step`. The difference shows in the question about hands, where it answers 0.
:::

## Data and one function | lighter | a union of types, and match

You can turn it round. The classes hold only data, and each question is one function that looks at the kind:

```py run hl="type Plan || match plan"
from dataclasses import dataclass


@dataclass(frozen=True)
class Step:
    name: str
    takes: int


@dataclass(frozen=True)
class InOrder:
    parts: tuple["Plan", ...]


@dataclass(frozen=True)
class AtOnce:
    parts: tuple["Plan", ...]


type Plan = Step | InOrder | AtOnce


def hands(plan: Plan) -> int:
    match plan:
        case Step():
            return 1
        case InOrder(parts):
            return max((hands(p) for p in parts), default=0)
        case AtOnce(parts):
            return sum(hands(p) for p in parts)


pots = AtOnce((Step("rice", 20), Step("dal", 25)))
print(hands(InOrder((Step("wash", 5), pots))))
```

The tree is the same. What has moved is the place of the rules. Now a new **question** is one new function, and a new **kind** of part means opening all of them. With methods it is the other way round. Which is better depends on what will grow, and the lesson on the [visitor](@visitor) is about this choice.

::: trade How do you keep things that contain things?
- A flat list with a level number | fits in a table, quick to print | every question must find the borders of the groups again | one or two fixed levels, reports
- Composite with methods | callers never ask one or many, new kinds are cheap | each new question touches all classes | kinds grow, questions are few
- Data and `match` | a question is one page, read from top to bottom | each new kind touches all questions | kinds are few and fixed
- Rows with `parent_id` | lives in a [database](@data-model), many users | walking needs a recursive query | the tree is stored and shared
:::

::: trap Everything in one class
`Node(kind="step" | "in_order" | "at_once", takes=..., parts=...)` looks shorter. Then each method begins with `if self.kind == ...`, a step has an empty list of parts, a group has a `takes` that must be ignored, and nothing prevents a step with children. The kinds are real. Give them names.
:::

::: draw Who approves a budget?
A company has people and departments, and departments contain people and departments. Question 1: what do the salaries of a department add up to? Question 2: who is the head? Draw the class diagram. Which of the two questions belongs in the common interface?
---
```class alt="Unit is an interface with cost. Person and Department implement it. Department holds many Units and points to one Person as its head."
interface Unit @1,0 "Unit (component)"
+ cost() -> Money
class Person @0,1 "Person (leaf)"
- salary: Money
+ cost() -> Money
class Department @2,1 "Department (composite)"
- members: list[Unit]
+ cost() -> Money
Person ..|> Unit
Department ..|> Unit
Department o-- Unit "members" {b=* from=t to=r}
Department --> Person "head" {b=1}
```
`cost` makes sense for both: common. The head makes sense only for a department. If you put `head()` into `Unit`, a person must return themselves or nothing, and every caller has to think about it. Only questions that have an honest answer for **both** belong at the top.
:::

::: quiz In the class diagram of a composite, what makes any depth possible?
- [ ] The group inherits from the leaf
- [ ] The client holds a list of groups
- [x] The group holds parts of the common type, so a part may be a group
---
If `Group` held a list of `Step`, there would be exactly two levels. Because it holds `Plan`, and is a `Plan` itself, groups fit into groups without end.
:::
