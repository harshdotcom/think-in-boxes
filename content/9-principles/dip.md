---
title: "Dependency inversion: rules must not know their tools"
key: Inversion
lead: "The important part of a program, its rules, should not import the replaceable part, its tools. Put an interface between them, let the rules own it, and hand the tools in from outside."
hook: "The recipe on the left names one stove, and that stove is broken. The recipe on the right asks for heat. It works in every kitchen that has some."
links: "interfaces: the thing in the middle; isp: how wide it should be; testable: what you win first; adapter: the class that fits a foreign tool to your interface; layers: this principle, used for a whole program"
terms: "dependency inversion principle (DIP) = high-level rules and low-level tools both depend on an abstraction, and the abstraction does not depend on the tools; dependency injection = handing an object the things it needs instead of letting it make them; composition root = the one place, near the start of the program, where real objects are made and joined; flow of control = who calls whom while the program runs"
docs: "The Dependency Inversion Principle, Robert C. Martin, 1996 | https://cs.utexas.edu/~downing/papers/DIP-1996.pdf; Inversion of Control Containers and the Dependency Injection pattern, Martin Fowler, 2004 | https://www.martinfowler.com/articles/injection.html; Composition Root, Mark Seemann, 2011 | https://blog.ploeh.dk/2011/07/28/CompositionRoot/"
---
```scene alt="Left: a recipe that says stove AGNI 3, beside a broken stove with a red cross. Right: a recipe that says medium heat, and Bhola cooks happily on another stove."
const g=room({lamp:0}); const flame=(x,y,k)=>{path(`M${x-9*k} ${y} Q${x-12*k} ${y-14*k} ${x} ${y-28*k} Q${x+12*k} ${y-14*k} ${x+9*k} ${y} Z`,{fill:'o'}); path(`M${x-4*k} ${y} Q${x-5*k} ${y-8*k} ${x} ${y-14*k} Q${x+5*k} ${y-8*k} ${x+4*k} ${y} Z`,{fill:'y'});}; paper(20,64,108,74,0); text(74,90,'RECIPE',{size:14,b:1,c:'dark'}); text(74,116,'stove AGNI 3',{size:14,c:'r',b:1}); box(140,g-54,72,54,'AGNI 3',{fill:'steel',size:14}); cross(176,g-76,14); line(238,0,238,g,{c:'edge',w:5}); paper(256,64,108,74,0); text(310,90,'RECIPE',{size:14,b:1,c:'dark'}); text(310,116,'medium heat',{size:14,c:'dark',b:1}); box(318,g-48,66,48,'',{fill:'steel'}); circle(351,g-24,7,{fill:'dark'}); flame(351,g-50,1); bhola(432,g,{look:'l',mood:'happy',hl:[384,g-72]});
```

::: why
In every program some parts are the reason it exists, and some are there to serve them. *A late order gets its money back* is the reason. The company that sends the text messages is a servant. Servants are replaced: prices change, companies close, a new one is better. Now look at which file mentions which. Without care, the reason mentions the servant by name, because it has to call it. Then replacing the servant means opening the reason. That is upside down, and it can be turned round without changing who calls whom.
:::

::: talk
bhola: The text messages are too expensive. New company, from Monday!
juhi: Then I have to open the refund rules.
bhola shock: What have refunds to do with text messages?
juhi think: Nothing. That is the problem.
:::

## The rule that knows a brand | the wrong way | important code imports replaceable code

```py run as=before wrong hl="QuickSms() || self.sms.push"
class QuickSms:
    """Belongs to the SMS company. Every call costs money."""

    def push(self, mobile: str, body: str, sender: str) -> None:
        print(f"[real message, paid] {mobile}: {body}")


class LateOrders:
    def __init__(self) -> None:
        self.sms = QuickSms()

    def check(self, mobile: str, minutes_late: int) -> int:
        refund = 100 if minutes_late > 30 else 0
        if refund:
            self.sms.push(mobile, f"Sorry! ₹{refund} back.", "DABBA")
        return refund


print(LateOrders().check("98200 00000", 45))
```

Try to test the rule *more than 30 minutes is ₹100*. You cannot do it without sending a paid message to somebody. Try to change the company: `LateOrders` has to be opened, and with it every other rule that sends messages. The rule makes its own tool, and so it is tied to it.

## Two kinds of arrows | two arrows | one says who calls, the other says who knows whom

There are two different arrows between two pieces of code, and most confusion about this principle comes from mixing them.

- **Flow of control**: at run time, who calls whom? The rule must call the messenger. That will never change.
- **Source dependency**: in the text of the program, who mentions whom? This is the `import` line. This one is your choice.

```arch gx=90 gy=40 alt="Step one: orders calls sms and also imports it. Step two: an interface Notify stands beside orders, sms imports it, and orders still calls sms."
step "Before. Both arrows run the same way: the rule calls the tool, and the rule knows the tool."
o: pack "orders" "the rules" @0,0 {c=g}
s: pack "sms" "a tool" @2,0 {dy=8}
o -> s "calls"
o ~> s "imports" {from=b to=b mid=26 c=r till=1}
step "After. The rule writes down what it needs. The tool imports that, and fits itself to it. The call still goes to the right, the knowledge now goes to the left."
n: pack "Notify" "interface, owned by orders" @0,1 {c=b}
o -- n "owns"
s ~> n "imports" {from=b to=r c=g}
```

One of the two arrows has turned round. That is the whole **inversion**, and it gave the principle its name.

## Who owns the interface | the inversion | the rule writes it, the tool fits itself to it

Robert C. Martin's wording from 1996 has two halves. High-level modules should not depend on low-level modules, both should depend on abstractions. And abstractions should not depend on details, details should depend on abstractions. The second half is forgotten more often. Here it is in three files:

```py plain file=orders.py hl="class Notify || def tell(self, mobile: str, words: str) -> None: ... || notify: Notify"
from typing import Protocol


class Notify(Protocol):
    def tell(self, mobile: str, words: str) -> None: ...


class LateOrders:
    def __init__(self, notify: Notify) -> None:
        self.notify = notify

    def check(self, mobile: str, minutes_late: int) -> int:
        refund = 100 if minutes_late > 30 else 0
        if refund:
            self.notify.tell(mobile, f"Sorry! ₹{refund} back.")
        return refund
```

```py plain file=sms.py
from orders import Notify


class SmsNotify(Notify):
    def tell(self, mobile: str, words: str) -> None:
        print(f"[QuickSms, sender DABBA] {mobile}: {words}")
```

Look at the words in the interface. It says `tell(mobile, words)`, in the language of the rule. The sender name and `push` belong to the company and stay in `sms.py`. An interface that copies the brand, `push(mobile, body, sender)`, would have the right shape and the wrong owner: with the next company it would change, and the rule with it.

```py run with=orders.py,sms.py hl="LateOrders(SmsNotify())"
import ast
from pathlib import Path

from orders import LateOrders
from sms import SmsNotify


def main() -> None:
    late = LateOrders(SmsNotify())
    print(late.check("98200 00000", 45))


main()
for name in ("orders.py", "sms.py"):
    tree = ast.walk(ast.parse(Path(name).read_text()))
    seen = [n.module for n in tree if isinstance(n, ast.ImportFrom)]
    print(name, "knows", seen)
```

The last lines read the `import` lines out of the two files. `orders.py` has never heard of text messages. You can delete `sms.py`, and the rules still load.

## Somebody has to say new | composition root | one place makes the real objects and joins them

If `LateOrders` may not make its messenger, who does? The outermost place of the program: `main`, the start of the web server, the first line of a job. Mark Seemann called it the **composition root**. It knows everybody and is known by nobody.

```seq alt="At the start main creates SmsNotify and gives it to LateOrders. Later an order arrives late and LateOrders calls tell."
actors: m "main" client, l "LateOrders" app, n "SmsNotify" ext
m -> n: make it, with the account key
m -> l: make it, and here is your messenger
... the program is running
m -> l: check(45 minutes)
l -> n: tell("Sorry! ₹100 back.")
n --> l: sent
l --> m: 100
```

Handing it in like this is **dependency injection**, a name from an article by Martin Fowler in 2004. It is a big word for a parameter. In Python the constructor is enough. Frameworks that build large object graphs for you are called *containers*, and you need one only when `main` gets too long to read.

::: note Three words that are not the same
**Inversion** is about the direction of an import. **Injection** is about how an object gets its tools. A **container** is a library that does the injecting. You can inject a concrete `QuickSms`, and nothing is inverted. You can invert without any library, as you have seen.
:::

::: bhola From Monday, and on festivals
"New company from Monday. And for Diwali, send it by WhatsApp too." Do it, and count the lines of `orders.py` that you change.
---
```py run with=orders.py,sms.py
from orders import LateOrders, Notify
from sms import SmsNotify


class WhatsApp:
    def tell(self, mobile: str, words: str) -> None:
        print(f"[WhatsApp] {mobile}: {words}")


class All:
    def __init__(self, *each: Notify) -> None:
        self.each = each

    def tell(self, mobile: str, words: str) -> None:
        for one in self.each:
            one.tell(mobile, words)


late = LateOrders(All(SmsNotify(), WhatsApp()))
late.check("98200 00000", 45)
```
None. The new company is a new class like `SmsNotify`, and `main` names it. `All` is a messenger made of messengers, a shape you will meet again as [Composite](@composite).
:::

::: trap Asking a cupboard instead of being given
`registry.get("notify")` inside `LateOrders` also removes the import. It is called a **service locator**. But now you cannot see from outside what `LateOrders` needs: the constructor looks empty, and the error comes at midnight, from the first late order. With a parameter it comes at the start, or from the type checker.
:::

## What you leave alone | the limit | invert what is replaced or slow, not what is stable

If every import were turned round, nobody could follow a program. Ask one question about each thing you depend on: **what would make me replace it?**

```quad x="never changes|often replaced" y="fast, no side effects|slow, costs money" alt="Four fields. Strings and dates are stable and fast: use them directly. A tax table changes but is only data. The clock lies in between. The database and the SMS company are slow or replaced: put an interface in front."
"str, list, date" .1 .12 g
"json, math" .3 .24 g
"tax table" .72 .2 y
"clock" .32 .62 v
"database" .55 .84 r
"SMS company" .88 .9 r
```

Down on the left, import directly. Up on the right, put an interface that you own. In between, decide: the clock never gets replaced in production, but [tests need to hold it still](@testable).

::: trade How does a rule reach its tool?
- Make it inside | shortest, nothing to wire | tied to one tool, no test without it | a script, or a stable tool
- Get the concrete class as a parameter | you see what is needed | the import stays | one tool, and it is quick and harmless
- Get an interface that you own | tool can be swapped, rule tested alone | one more name, one more jump | slow, paid, foreign or replaced
- Get a function | the same, with less | only one operation | the rule needs one call, such as `tell`
:::

::: draw The invoice and the PDF maker
`Invoicing` (rules) uses `PdfMaker` (a bought library) and `PostgresOrders` (your class for the database). Draw the boxes, with source dependencies only. Which arrows point at the rules?
---
```class alt="Invoicing depends on the interfaces Orders and Document. PostgresOrders implements Orders, PdfDocument implements Document and uses the library PdfMaker."
class Invoicing @1,0
interface Orders @0,1
+ of_month(month) -> list
interface Document @2,1
+ add_line(text)
class PostgresOrders @0,2
class PdfDocument @2,2
class PdfMaker @3,2 {c=n}
Invoicing --> Orders
Invoicing --> Document
PostgresOrders ..|> Orders
PdfDocument ..|> Document
PdfDocument ..> PdfMaker "bought"
```
`Orders` and `Document` belong to the package of `Invoicing`. So every arrow that crosses the border points **to** the rules. The bought library cannot implement your interface, because it does not know you. `PdfDocument` stands between them, an [adapter](@adapter).
:::

::: quiz `LateOrders` gets its `QuickSms` object through the constructor, with the type `QuickSms`. What do you have?
- [ ] Dependency inversion, because it is handed in from outside
- [ ] Neither injection nor inversion
- [x] Dependency injection, but no inversion
---
It is handed in, which is injection. But the file of the rules still imports the name of the company, so the source arrow has not turned. Inversion needs an interface that belongs to the rules.
:::
