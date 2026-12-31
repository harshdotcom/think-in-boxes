---
title: "Code smells and their cures"
key: Smells
lead: "A smell is a sign on the surface that something underneath may be wrong. Each common smell has a name and a known cure, a refactoring: a small change that improves the form and keeps the behaviour."
hook: "The smell does not prove that the food is bad. It says: open this one, and look. Throwing it away unopened would be as foolish as eating it."
links: "srp: divergent change and shotgun surgery are its two smells; dry-kiss-yagni: when a repetition is no repetition; tell-dont-ask: the cure for envy and long chains; testable: without a test no refactoring is safe; tradeoffs: which debt to pay back, and when"
terms: "code smell = a surface sign that often points to a deeper problem; refactoring = changing the structure of code without changing what it does; data clump = values that always travel together; repeated switch = the same choice between kinds, made in several places; characterization test = a test that writes down what the code does today, right or wrong"
docs: "Code Smell, Martin Fowler | https://www.martinfowler.com/bliki/CodeSmell.html; Bad Smells in Code, a chapter of Refactoring, 2nd edition | https://www.informit.com/articles/article.aspx?p=2952392; Catalog of Refactorings | https://refactoring.com/catalog/; Self Testing Code, Martin Fowler | https://www.martinfowler.com/bliki/SelfTestingCode.html"
---
```scene alt="Three lunch boxes on a shelf. Green wavy lines rise from the last one. Bhola covers his nose, Juhi lifts its lid and looks inside."
const g=room({lamp:200}); const t=table(150,g,190,{h:56}); dabba(182,t,{code:'A'}); dabba(302,t,{code:'C'}); dabba(242,t,{code:'B',n:3}); for(const [x,h] of [[290,0],[306,8],[322,0]]) path(`M${x} ${t-82-h} q-7 -9 0 -18 q7 -9 0 -18`,{c:'g',w:4}); const b=bhola(74,g,{look:'r',mood:'worried',hr:[80,g-93],say:'Phew!'}); juhi(396,g,{look:'l',mood:'doubt',pose:'give',hl:[340,t-60]}); box(318,t-66,34,8,'',{fill:'steel',r:4});
```

::: why
Nobody writes bad code on purpose. Code gets worse in small steps, each of them reasonable on its day: one more `if`, one more parameter. You cannot see it happen, because you look at one step at a time. So we need two things. A list of **signs** that can be seen without understanding the whole, and a set of **moves** that are so small that each can be checked at once. Then code can also get better in small steps, on a normal working day.
:::

::: talk
juhi worried: Six parameters, three comments, one letter for each name.
bhola: But it works! Do not touch it!
juhi: You wanted a price for students. I have to touch it.
:::

## The patient | first a net | write down what the code does today, then move

This function makes the line for a delivery. It has been growing for two years.

```py run as=start wrong
type Items = list[tuple[str, int]]


def bill(n: str, items: Items, k: str, s: str, a: str, p: str) -> str:
    # food
    t = 0
    for i in items:
        t += (180 if i[0] == "thali" else 60) * i[1]
    # discount
    if k == "gold":
        t = t * 90 // 100
    elif k == "office":
        t = t * 85 // 100
    # delivery
    if k == "gold":
        d = 0
    elif k == "office":
        d = 20
    else:
        d = 40
    return f"{n}, {s}, {a} {p}: ₹{t} + ₹{d}"


CASES = [
    ("Asha", [("thali", 2)], "gold", "MG Road 4", "Fort", "400001"),
    ("Ravi", [("lassi", 1)], "", "Hill Road 9", "Bandra", "400050"),
    ("Bank", [("thali", 10)], "office", "LBS Marg", "Kurla", "400070"),
]
before = [bill(*case) for case in CASES]
print("\n".join(before))
```

Before you move anything, build a net. `before` holds what the function says **today**, right or wrong. This is called a **characterization test**, and it is enough to tell you after each move whether something changed. From now on we walk in a circle:

```state alt="A circle: green, then one small move, then run the tests. If they pass, green again and commit. If they fail, undo."
[*] @-0.1,0
g: state "all tests green" @1,0
m: state "one small move" @2,0 {dy=8}
r: bad "tests are red" @2,1.1
[*] -> g
g -> m "change one thing"
m -> g "tests pass: commit" {from=t to=t}
m -> r "tests fail"
r -> g "undo, take a smaller step" {from=l to=b}
```

::: exercise Smell it first
Look at `bill` for one minute and write down everything that bothers you. Do not repair anything yet.
---
You may have found: names of one letter (**mysterious name**). Comments that are headings for blocks (**long function**). `s, a, p` that always travel together (**data clump**). A customer kind that is a bare string (**primitive obsession**). The same question about `k` asked twice (**repeated switch**). Prices in the middle of a loop (**magic numbers**). And one real surprise that hides in `else 60`. We come to that.
:::

## Names and blocks | extract function | a comment above a block wants to be its name

The first two moves are the most used of all: **rename**, and **extract function**. Each comment becomes the name of a function.

```py run as=one after=start hl="def food_total || def discounted || def delivery_fee"
PRICES = {"thali": 180, "lassi": 60}


def food_total(items: Items) -> int:
    return sum(PRICES[dish] * count for dish, count in items)


def discounted(total: int, kind: str) -> int:
    percent = {"gold": 90, "office": 85}.get(kind, 100)
    return total * percent // 100


def delivery_fee(kind: str) -> int:
    return {"gold": 0, "office": 20}.get(kind, 40)


def order_line(
    name: str, items: Items, kind: str, street: str, area: str, pin: str
) -> str:
    total = discounted(food_total(items), kind)
    where = f"{street}, {area} {pin}"
    return f"{name}, {where}: ₹{total} + ₹{delivery_fee(kind)}"


assert [order_line(*case) for case in CASES] == before
print("same as before")
```

::: predict Is it really the same?
The test is green. A customer orders one `"vada"`. What did the old function say, and what does the new one do?
```py error="KeyError" after=one
asks = ("Meena", [("vada", 1)], "", "Station Road", "Dadar", "400014")
print(bill(*asks))
print(order_line(*asks))
```
---
The old one sold **everything** it did not know for ₹60. The new one stops. The new behaviour is better, and that is exactly why it is dangerous: it is a **change**, not a refactoring, and no test noticed, because no case had an unknown dish. Add the case, ask Bhola what he wants, and make it a separate step with its own message. A net catches only what it was knotted for.
:::

## Values that travel together | data clump | three values, always together: they are one thing

`street, area, pin` go through every signature hand in hand. Test: take one away. Do the others still make sense? If not, they are one thing without a name.

And `kind` is asked twice, once for the discount and once for the fee. Both questions belong to something that also has no name yet: the **plan** of a customer.

```class cap="Two things that were there all the time get a name." alt="Order has an Address and a Plan. Address can write itself as a line. Plan holds a percent and a fee."
class Order @1,0
+ name: str
+ items: Items
+ total() -> int
+ line() -> str
class Address @0,1
+ street: str
+ area: str
+ pin: str
+ line() -> str
class Plan @2,1
+ percent: int
+ fee: int
Order *-- Address "to"
Order --> Plan "pays by"
```

```py run as=two after=one hl="PLANS = {"
from dataclasses import dataclass


@dataclass(frozen=True)
class Address:
    street: str
    area: str
    pin: str

    def line(self) -> str:
        return f"{self.street}, {self.area} {self.pin}"


@dataclass(frozen=True)
class Plan:
    percent: int
    fee: int


PLANS = {"": Plan(100, 40), "gold": Plan(90, 0), "office": Plan(85, 20)}


@dataclass(frozen=True)
class Order:
    name: str
    items: Items
    plan: Plan
    to: Address

    def total(self) -> int:
        return food_total(self.items) * self.plan.percent // 100

    def line(self) -> str:
        cost = f"₹{self.total()} + ₹{self.plan.fee}"
        return f"{self.name}, {self.to.line()}: {cost}"


after = [
    Order(name, items, PLANS[kind], Address(street, area, pin)).line()
    for name, items, kind, street, area, pin in CASES
]
assert after == before
print("same as before")
```

The usual cure for a repeated switch is one class for each kind, as in [open and closed](@ocp). Here the kinds differ only in two **numbers**. So a small table is enough, and no classes are needed. Take the lightest cure that works. (An unknown kind now stops the program too, where it used to pay the full price. The same question for Bhola as with the vada.)

::: bhola And now the students
"Students pay 80 percent, and ₹10 for delivery." Count the places you open, in the first version and in the last.
---
```py run after=two
PLANS["student"] = Plan(percent=80, fee=10)
home = Address("Hostel 5", "Powai", "400076")
print(Order("Ira", [("thali", 1)], PLANS["student"], home).line())
```
One line in one table. In the first version there were two `if` chains in one function, and in a real program the app, the invoice and the monthly report would have had theirs. The students were the reason to tidy up. **First make room, then make the change**, and keep the two steps apart.
:::

## The names of the others | the list | name the smell, and the cure is half found

| Smell | How you notice it | Cure |
| --- | --- | --- |
| **Divergent change** | one class changes for many different people | extract a class for each, see [SRP](@srp) |
| **Shotgun surgery** | one wish, ten files | move what changes together into one place |
| **Feature envy** | a method uses another object's data more than its own | move it there, see [tell, don't ask](@tell-dont-ask) |
| **Message chain** | `a.b().c().d()` | ask the first one for what you really want |
| **Primitive obsession** | money, phone, date as bare numbers and strings | [a value object](@value-objects) |
| **Long parameter list** | six arguments, and you count commas | join the clumps, or pass the whole object |
| **Speculative generality** | hooks that only tests use | delete, see [YAGNI](@dry-kiss-yagni) |
| **Middle man** | a class whose methods only pass on | call the real one |
| **Refused bequest** | a child that switches off what it inherited | hold it instead, see [LSP](@lsp) |
| **Comments that explain what** | *now add the tax* | make it the name of a function. Comments that explain *why* stay |

Most of these names come from the book *Refactoring* by Martin Fowler, and the list of smells there was written with Kent Beck, who also coined the word. Use the names in reviews: *this looks like feature envy* is easier to hear than *I don't like it*, and it says what to do.

## Where not to tidy | the limit | clean what you must change, leave the rest asleep

A smell is a question, not a verdict. Fowler himself says that some long functions are fine. Two things decide whether it is worth your day: how bad it is, and **how often somebody has to work there**.

```quad x="nobody touches it|changed every week" y="a bit untidy|hard to understand" alt="Four fields. Hard code that changes every week comes first. Hard code that nobody touches can sleep."
"bill()" .85 .85 r
"tax export from 2019" .15 .9 v
"menu page" .8 .25 y
"old logo script" .12 .2 g
```

Top right first. Top left can sleep: it is ugly, it works, and every move there is a risk without a reward.

::: trade When do you refactor?
- Before a change, in that place | the change becomes easy, the reason is clear | the change arrives a little later | almost always
- After a change, while it is fresh | you know now what you should have known | needs discipline at the end of the day | the first version taught you something
- A week of cleaning | large knots can be undone | no visible result, conflicts with everybody else's work | a knot blocks several plans
- Write it new | a clean page | all the quiet lessons in the old code are lost | small parts, or when the old base is dead
:::

::: trap Tidying and changing in one step
A change of 40 files that renames, moves **and** adds a feature cannot be reviewed by anyone, and when something breaks, nobody knows which part did it. Two kinds of work, two commits. The tidying commit has a very pleasant property: the reviewer knows that no result in any test may change.
:::

::: draw Name the smells
`def ship(order, lat1, lon1, lat2, lon2): ... if order.customer.type == "gold": ... order.box.weight * order.box.rate ...` Write each smell next to its place, then draw the classes after the cure.
---
```class alt="Shipping uses two Point objects. Order asks its Box for the cost and its Plan for the discount."
class Shipping @0,0
+ ship(order, start: Point, end: Point)
class Point @0,1
+ lat: float
+ lon: float
+ km_to(other) -> float
class Order @1,0
+ shipping_cost() -> Money
class Box @1,1
- weight: float
- rate: int
+ cost() -> Money
class Plan @2,1
+ discount(cost) -> Money
Shipping ..> Point
Shipping ..> Order
Order *-- Box
Order --> Plan
```
Four numbers in two pairs: a data clump, twice (`Point`). A question about a type: a switch that will be repeated (`Plan`). A calculation with somebody else's data: feature envy (`Box.cost`). And `order.customer.type` is a message chain.
:::

::: quiz You find a function of 80 lines that has not been changed for four years and has no known faults. What do you do today?
- [x] Nothing, until a change leads you there
- [ ] Split it into ten functions, because 80 lines are a smell
- [ ] Rewrite it with modern Python
---
A smell says *look*, and you have looked. Tidying costs time and carries risk, and it pays back only when somebody works in that place. Write yourself a note, and take the first step on the day you need to change it.
:::
