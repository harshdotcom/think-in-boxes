---
title: "Open and closed: add without opening"
key: Open, closed
lead: Build the places where new things will arrive so that you can add them with new code, and leave the tested code alone. You cannot do this everywhere, so the skill is to know where.
hook: "Behind both walls there is the same electricity. Gadbad opens the wall for every new lamp. Juhi has a socket: somebody opened the wall once, and never again."
links: "interfaces: the socket is an interface; strategy: this principle, made into a pattern; visitor: what to do when new questions arrive more often than new kinds; dry-kiss-yagni: the price of a socket that nobody uses; gateway: the same idea between machines, new services behind one door"
terms: "open-closed principle (OCP) = a module can be extended with new behaviour without editing it; extension point = the place where new code plugs in; expression problem = new kinds are cheap or new questions are cheap, rarely both; exhaustiveness check = the type checker proves that every kind is handled"
docs: "The Open-Closed Principle, Robert C. Martin, 2014 | https://blog.cleancoder.com/uncle-bob/2014/05/12/TheOpenClosedPrinciple.html; The Open-Closed Principle, in review, Jon Skeet, 2013 | https://codeblog.jonskeet.uk/2013/03/15/the-open-closed-principle-in-review/; The Expression Problem, Philip Wadler, 1998 | https://homepages.inf.ed.ac.uk/wadler/papers/expression/expression.txt; Unreachable code and exhaustiveness checking, Python typing guide | https://typing.python.org/en/latest/guides/unreachable.html"
---
```scene alt="Left: Gadbad stands before a hole in the wall with torn cables, pliers in its hand. Right: Juhi puts a plug into a clean socket."
const g=room({lamp:0}); line(240,0,240,g,{c:'edge',w:5}); path('M70 84 L104 66 L142 80 L150 118 L126 142 L84 136 L62 112 Z',{fill:'dark'}); cable([84,78],[112,150],{c:'r',sag:6}); cable([128,76],[136,146],{c:'y',sag:4}); spark(112,156,12); gadbad(186,g,{look:'l',mood:'laugh',cut:1,k:1.15}); box(292,118,52,52,'',{fill:'paper',r:9}); circle(310,144,4.5,{fill:'dark'}); circle(326,144,4.5,{fill:'dark'}); juhi(420,g,{look:'l',mood:'happy',hl:[366,150]}); box(344,137,26,16,'',{fill:'y',r:4}); line(330,141,344,141,{c:'steel',w:4}); line(330,149,344,149,{c:'steel',w:4});
```

::: why
Code that has run for a year has earned something: people have used it, its mistakes were found, its edge cases are known. Every time somebody edits it, that trust has to be earned again. But wishes do not stop. So there is a conflict between two good things, *leave it alone* and *let it grow*. It can be solved in one way only: decide beforehand where growth will happen, and put a border there with a fixed shape. New code is written outside the border. Old code does not notice.
:::

::: talk
bhola happy: A new coupon! Half price, but never more than ₹100 off.
juhi: Then I open every function that knows coupons.
bhola doubt: For one coupon?
gadbad grin: She will forget one. I am patient.
:::

## The kind that is asked everywhere | the pain | every new kind opens each place that asks for it

A coupon has a kind. The till asks for it, and so does the receipt.

```py run as=before
def discount(kind: str, value: int, total: int) -> int:
    if kind == "percent":
        return total * value // 100
    return min(value, total)


def label(kind: str, value: int) -> str:
    if kind == "percent":
        return f"{value}% off"
    return f"₹{value} off"


print(label("percent", 10), discount("percent", 10, 640))
print(label("fixed", 50), discount("fixed", 50, 640))
```

::: predict The third coupon
Juhi teaches `discount` the new kind `half_max`: half price, at most ₹100 off. Tests for the amount are green. What does the receipt print?
```py run after=before wrong notype
def discount(kind: str, value: int, total: int) -> int:
    if kind == "percent":
        return total * value // 100
    if kind == "half_max":
        return min(total // 2, value)
    return min(value, total)


print(label("half_max", 100), discount("half_max", 100, 120))
```
---
The customer pays ₹60 less and reads "₹100 off". Nothing crashed. `label` has a last line for "everything else", and the new kind fell into it. The question *which kind are you?* was asked in two places, and only one of them learned the new answer. At Dabba there are more: the app, the monthly report, the support page.
:::

## A socket in the wall | open and closed | new behaviour is added, old code is not edited

Bertrand Meyer wrote in 1988 that a module should be both **open** and **closed**. Open: its behaviour can be extended. Closed: others can rely on it, because it is not edited any more. Robert C. Martin's version is the common one today: extend what a system does without modifying the system. Not everybody likes the words. Jon Skeet criticised them in 2013 and prefers another wording, which says where the work is: find the points where you **predict** change, and put a stable interface around them.

The trick is to turn the question around. Do not ask the coupon for its kind and decide outside. Tell the coupon to do its part.

```class cap="Before: two arrows to a word, and each side must know all the words." alt="Till and Receipt both depend on a class Coupon that holds a kind and a value."
class Till @0,0 {c=r}
+ discount(kind, value, total)
class Receipt @2,0 {c=r}
+ label(kind, value)
class Coupon @1,0
+ kind: str
+ value: int
Till ..> Coupon "kind?"
Receipt ..> Coupon "kind?"
```

```class cap="After: the kinds know what they do. Till and Receipt are closed, the row at the bottom is open." alt="Till and Receipt depend on an interface Coupon. Percent, Fixed and HalfMax implement it. HalfMax is new."
class Till @0,0
class Receipt @2,0
interface Coupon @1,0
+ off(total) -> int
+ label() -> str
class Percent @0,1
- value: int
class Fixed @1,1
- value: int
class HalfMax @2,1 {c=y}
- limit: int
Till ..> Coupon
Receipt ..> Coupon
Percent ..|> Coupon
Fixed ..|> Coupon
HalfMax ..|> Coupon "new"
```

```py run as=coupons type hl="class Coupon || off(self, total: int) -> int: ... || label(self) -> str: ..."
from dataclasses import dataclass
from typing import Protocol


class Coupon(Protocol):
    def off(self, total: int) -> int: ...
    def label(self) -> str: ...


@dataclass(frozen=True)
class Percent:
    value: int

    def off(self, total: int) -> int:
        return total * self.value // 100

    def label(self) -> str:
        return f"{self.value}% off"


def receipt(coupon: Coupon, total: int) -> str:
    off = coupon.off(total)
    return f"{coupon.label():<22} -{off:>3}  = {total - off}"


print(receipt(Percent(10), 640))
```

And now the new wish. It goes under the old code, not into it:

```py run after=coupons
@dataclass(frozen=True)
class HalfMax:
    limit: int

    def off(self, total: int) -> int:
        return min(total // 2, self.limit)

    def label(self) -> str:
        return f"half price, max ₹{self.limit}"


print(receipt(HalfMax(100), 640))
print(receipt(HalfMax(100), 120))
```

If `HalfMax` had no `label`, the type checker would stop you at the call of `receipt`. The forgotten place has become a missing method, and a missing method can be found by a machine.

::: note One line always stays open
Somebody must still write `HalfMax(100)`. There is one place in the program that knows all kinds by name, for example the function that reads a coupon from the database. That is fine. The aim is **one** such place instead of many. See [Factory method](@factory-method).
:::

## Closed against what? | the axis | cheap new kinds, or cheap new questions, not both

No code is closed against everything. Look at the coupons as a table: one row for each kind, one column for each question you can ask.

```cells alt="Objects: a table with the kinds as rows and the questions as columns. A new row is one new class. A new column touches every class."
 | off | label | who pays? {r}
Percent | ok {g} | ok {g} | edit {r}
Fixed | ok {g} | ok {g} | edit {r}
HalfMax | new {y} | new {y} | edit {r}
> one class for each row: a new row is one new file, a new column opens them all
```

With classes, a new **row** is free and a new **column** hurts. With functions and `if`, it is the other way round: a new question is one new function, a new kind opens them all. This has a name, the **expression problem**, from a note by Philip Wadler in 1998. So the useful question is never "is this open and closed?" but "**which of the two will come more often?**"

::: bhola Who pays for the coupon?
"The tax office wants to know for each coupon whether the kitchen pays or Dabba pays. And next month they want something else." How well does the new design take this wish?
---
Badly. `payer()` is a new column, so `Coupon` gets a new method and every class is opened. One such wish is no drama. If questions keep coming while the kinds stay the same, the sockets are on the wrong wall. Then a plain function with a `match` over all kinds is better, or a [Visitor](@visitor).
:::

## When an if is fine | the plain if | few known kinds, and a checker that counts

An `if` is not a mistake. It is the right tool when the kinds are few and settled, and questions are what you add. Python can then do what the interface did before: complain when a kind is forgotten.

```py run after=coupons hl="type Known || assert_never"
from typing import assert_never


@dataclass(frozen=True)
class Fixed:
    value: int


type Known = Percent | Fixed


def payer(coupon: Known) -> str:
    match coupon:
        case Percent():
            return "the kitchen"
        case Fixed():
            return "Dabba"
        case _:
            assert_never(coupon)


print(payer(Percent(10)), "/", payer(Fixed(50)))
```

Add `HalfMax` to `Known` and forget it here, and mypy reports an error in the last line, before the program runs. This is called an **exhaustiveness check**. Rust, Swift, Kotlin and modern Java have the same thing built into the language. The old danger, a silent "everything else", is gone.

```flow alt="A decision: is the choice made in one place only? If yes, a plain if. If no, ask what is added more often: kinds lead to an interface, questions lead to a match with a check."
s: start "A choice between kinds" @1,0
a: ask "asked in more\nthan one place?" @1,1
i: ok "plain if" @0,1
b: ask "what is added\nmore often?" @1,2
k: ok "interface,\none class per kind" @0,2.9
q: ok "match with\nassert_never" @2,2.9
s -> a
a -> i "no"
a -> b "yes"
b -> k "kinds" {from=l to=t}
b -> q "questions" {from=r to=t}
```

::: trap A socket for a lamp that never comes
Interfaces with one implementation, settings nobody sets, a plug-in system for two plug-ins that you wrote yourself. Each socket costs a jump for every reader, and it is often in the wrong place, because you built it before you saw a second lamp. The first kind: write it plainly. The **second** kind shows you where the difference is. Cut there.
:::

::: trade How do you prepare for new kinds?
- Plain if, one place | shortest code, read from top to bottom | the place is edited for each new kind | one place asks, few kinds
- match with a check | new questions are free, forgotten kinds are found | every new kind edits all matches | kinds are settled, like the states of an order
- Interface and classes | new kinds are free, even from another team | a new question edits all classes | kinds keep coming
- Plug-ins loaded at the start | strangers can add kinds without your code | the interface can never change again without breaking them | you have users who write code
:::

::: draw Reports in three formats
`MonthlyReport.export(kind)` has an `if` for `"csv"`, `"pdf"` and `"html"`. The accountant asks for a new format about every half year, and never for anything else. Draw it so that the next format opens nothing. Then mark the one place that still knows all formats.
---
```class alt="MonthlyReport depends on the interface Format. Csv, Pdf and Html implement it. A function choose_format knows the names."
class MonthlyReport @1,0
+ export(format) -> bytes
interface Format @2,0
+ render(rows) -> bytes
class choose_format @0,1 {c=y}
+ (name: str) -> Format
class Csv @1,1
class Pdf @2,1
class Html @3,1
MonthlyReport ..> Format
Csv ..|> Format
Pdf ..|> Format
Html ..|> Format
choose_format ..> Csv
```
`choose_format` is the yellow box: a dictionary from the word in the web address to an object. It gets one more line for each format. (It has arrows to all three classes, only one is drawn.)
:::

::: quiz The three states of a payment, *open*, *paid* and *refunded*, have not changed in years. New reports about them come every month. What fits?
- [ ] An interface with one class for each state, because of OCP
- [ ] A plug-in system, so that states can be added later
- [x] Plain functions with a match over the states, and an exhaustiveness check
---
Questions arrive, kinds do not. With classes each new report would open all three. OCP is not "always use an interface". It says: be closed against the change that really comes.
:::
