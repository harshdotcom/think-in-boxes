---
title: "Facade: one desk in front of many rooms"
key: Facade
lead: "Behind an everyday task stand several classes that must be called in the right order. A facade is one small, friendly entrance for the ordinary case. It hides nothing by force: whoever needs more can still walk past it."
hook: "Bhola says one sentence at the desk: the month for the accountant. What the four rooms behind it do, and in which order, is not his problem any more."
links: "coupling: a facade lowers the number of names a caller must know; mediator: also in the middle, but its parts talk to it and it knows them all day; adapter: fits one thing to a given shape, a facade invents a smaller one; gateway: the facade of a whole system, over the network; sagas: what to do when one of the steps behind the desk fails"
terms: "facade = one simple entrance to a group of classes, for the ordinary case; subsystem = a group of classes that work together on one job; leaky abstraction = a simple cover through which the complicated inside still shows"
docs: "subprocess, Python documentation | https://docs.python.org/3/library/subprocess.html; zipfile, Python documentation | https://docs.python.org/3/library/zipfile.html"
---
```scene alt="Bhola stands before a reception desk, and Juhi behind it smiles. Behind her are four doors: table, zip, check and mail. Dashed lines go from her to the doors."
const g=room({lamp:0}); [['table','g'],['zip','b'],['check','v'],['mail','o']].forEach(([w,c],i)=>{const x=250+i*60; box(x-25,44,50,72,'',{fill:'wood',r:4}); box(x-22,48,44,22,w,{fill:c,size:14,r:3}); circle(x+15,88,3,{fill:'y'}); line(268,132,x,118,{c:'soft',dash:1});}); juhi(268,g-6,{look:'l',mood:'happy',pose:'give'}); box(196,g-54,150,54,'one desk',{fill:'wood',size:19}); bhola(92,g,{look:'r',mood:'happy',pose:'give',say:'December,\nplease!'});
```

::: why
Good classes are small and do one thing. The other side of that coin is: to reach a *whole* result, one needs several of them, in a certain order, with a certain ending. Whoever built them knows the order. Twenty callers do not, and they do not want to. If each of them learns it, the knowledge is copied twenty times, and every one of them now depends on every class behind the scene. Most callers want the same ordinary thing. So write the ordinary way down **once**, and give it one name.
:::

::: talk
bhola: The accountant gets the orders of December.
juhi: As a table, in a zip, with a check sum, by mail.
bhola angry: I said: the accountant gets December.
juhi laugh: You have described a facade.
:::

## Four classes for one wish | the pain | each caller learns the order of the steps

All parts are in Python's standard library, and all of them are good. Here is what a caller has to know:

```py run as=pain hl="with zipfile.ZipFile || buffer.getvalue()"
import csv
import hashlib
import io
import zipfile
from email.message import EmailMessage

orders = [("B7", "thali", 120), ("C2", "dosa", 80)]

text = io.StringIO()
rows = csv.writer(text)
rows.writerow(["code", "dish", "price"])
rows.writerows(orders)

buffer = io.BytesIO()
with zipfile.ZipFile(buffer, "w") as archive:
    archive.writestr("orders.csv", text.getvalue())
packed = buffer.getvalue()

mail = EmailMessage()
mail["To"] = "accounts@example.com"
mail["Subject"] = "Orders, December"
mail.set_content(f"sha256 {hashlib.sha256(packed).hexdigest()}")
mail.add_attachment(
    packed,
    maintype="application",
    subtype="zip",
    filename="orders.zip",
)
print(mail.get_content_type(), "with", len(orders), "orders")
```

About twenty lines, five modules, and the button *send again*, the job on the first of the month and the test all need them. That is not only long. It is full of small secrets.

::: predict One line too early
In one of the three copies somebody moved `packed = buffer.getvalue()` four spaces to the right, into the `with`. No error comes. What does the accountant get?
```py run wrong hl="too_early = buffer.getvalue()"
import io
import zipfile

buffer = io.BytesIO()
with zipfile.ZipFile(buffer, "w") as archive:
    archive.writestr("orders.csv", "B7,thali,120")
    too_early = buffer.getvalue()

print("in time:  ", zipfile.is_zipfile(buffer))
copy = io.BytesIO(too_early)
print("too early:", zipfile.is_zipfile(copy))
```
---
A file that ordinary programs refuse to open. A zip file has its table of contents at the **end**, and it is written when the archive is closed. The manual says that you must call `close()`, or the essential records will not be written. The person who wrote the first copy knew this. The one who changed the third did not. A facade exists so that only one place has to know.
:::

## One entrance | the pattern | the ordinary case, in the words of the caller

```class alt="MonthlyJob and SendAgain point only to AccountantMail, the facade. It uses csv writer, ZipFile, sha256 and EmailMessage. None of those points back."
class Job @0,0 "MonthlyJob (client)"
class Again @2,0 "SendAgain (client)"
class Books @1,1 "Books (facade)" {c=y}
+ mail_for(month) -> EmailMessage
class Csv @0,2 "csv.writer" {c=n}
class Zip @0.8,2 "ZipFile" {c=n}
class Sha @1.5,2 "sha256" {c=n}
class Mail @2.3,2 "EmailMessage" {c=n}
Job --> Books
Again --> Books
Books ..> Csv {from=b to=t}
Books ..> Zip {from=b to=t}
Books ..> Sha {from=b to=t}
Books ..> Mail {from=b to=t}
```

```py run as=books type hl="def mail_for || def _table || def _pack"
import csv
import hashlib
import io
import zipfile
from email.message import EmailMessage

type Row = tuple[str, str, int]
type Orders = dict[str, list[Row]]


class Books:
    """The orders of a month, ready for the accountant."""

    def __init__(self, orders: Orders, to: str) -> None:
        self._orders, self._to = orders, to

    def mail_for(self, month: str) -> EmailMessage:
        packed = _pack("orders.csv", _table(self._orders[month]))
        mail = EmailMessage()
        mail["To"], mail["Subject"] = self._to, f"Orders, {month}"
        mail.set_content(f"sha256 {_check(packed)}")
        mail.add_attachment(
            packed,
            maintype="application",
            subtype="zip",
            filename=f"{month}.zip",
        )
        return mail


def _table(rows: list[Row]) -> str:
    text = io.StringIO()
    csv.writer(text).writerows([("code", "dish", "price"), *rows])
    return text.getvalue()


def _pack(name: str, text: str) -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        archive.writestr(name, text)
    return buffer.getvalue()


def _check(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()
```

```py run after=books as=used
december: list[Row] = [("B7", "thali", 120), ("C2", "dosa", 80)]
books = Books({"december": december}, to="accounts@example.com")
mail = books.mail_for("december")
note = mail.get_body()
assert note is not None
print(mail["Subject"], "|", note.get_content()[:6], "...")
```

```seq alt="The monthly job makes one call, mail_for December. Books writes the table, packs it, calculates the check sum, and builds the mail. One answer comes back."
actors: j "MonthlyJob" client, b "Books" gate, t "csv" tool, z "zipfile" tool, m "EmailMessage" ext
j -> b: mail_for("december")
b -> t: rows
t --> b: text
b -> z: open, write, close
z --> b: bytes
b -> b: sha256
b -> m: text, attachment
b --> j: one mail
```

What makes it a facade is not that a long function became short. It is the **name and the parameters**. `mail_for(month)` is the language of the business. No word in it says csv or zip. The four parts, called the **subsystem**, do not know that the facade exists: no arrow points back.

Count what a caller had to know: five modules before, one class now. If there are 3 callers and 5 modules, 3 × 5 = 15 dependencies have become 3 + 5 = 8.

## The door beside the desk | not a wall | who needs more may go past it

A facade serves the ordinary case and leaves the rest open. The best example is one that you have probably used. Python's module `subprocess` starts other programs. The full machine is the class `Popen`. The front desk is `run`:

```py run hl="subprocess.run("
import subprocess
import sys

done = subprocess.run(
    [sys.executable, "-c", "print('dosa is ready')"],
    capture_output=True,
    text=True,
    timeout=10,
)
print(done.returncode, done.stdout.strip())
```

If you look into its source, `run` starts a `Popen`, collects both outputs, waits, and when the time is over it kills the program and waits again. With `Popen` you must know, for example, that waiting for a program whose output you do not read can hang for ever, because the pipe between you is full. That is written in the manual, and `run` has taken care of it.

And the manual says both things: use `run` for everything that it can do, **and** for more special cases use `Popen` directly. So a facade is not a wall. If you lock the subsystem away, every special wish becomes a new parameter of the facade, and after two years it has thirty of them.

::: trade How closed should the door be?
- Open: the parts are public too | special cases need no change to the facade | callers may tie themselves to the parts | libraries, tools for programmers
- Agreed: a leading `_`, a rule in review | one can see who went past | it is only a promise | inside one team
- Closed: only the facade can be reached, for example over the network | the inside can be rebuilt at any time | every wish has to go through you | between teams, [services](@services)
:::

## When one of the steps fails | what it hides | one call looks like one step, and is not

::: gadbad The welcome that never came
`Shop.sign_up(name, card)` is a facade: create the account, charge the first month, order the first box, send a welcome mail. One line for the app. Gadbad pulls the plug after the second step. What does the caller know? What does it do next?
---
It knows only: *error*. An app that sees an error offers *try again*, and the second try finds the name taken, or charges the card once more. The facade made four steps **look** like one, and they are not one. Three things help, and all three belong in the facade, because it alone knows the steps:

1. Put what can be done together into one [transaction](@transactions): the account and a note "charge, order and mail are open".
2. Do the outside work afterwards, from that note, with a key that makes a second try [harmless](@idempotency).
3. Say in the error what has been reached: `SignedUpButNotCharged` is more useful than `RuntimeError`.

A simple cover does not make the inside simple. When the inside shows through at the worst moment, people call it a **leaky abstraction**.
:::

## It must stay thin | the limit | it orders the steps, it does not hold the rules

::: trap The desk that does everything
`mail_for` was good. Then came `invoice_for`, `refund`, `staff_list` and `tax_rate`, because "Books is where one goes". Now it has forty methods, every team edits it, and every change can break everybody. It is a **god object** with a friendly name. A facade belongs to **one task of one kind of caller**. Two callers with different wishes get two facades over the same parts. And rules, such as *which orders count for December*, belong in the objects behind the desk, where they can be tested without a mail.
:::

::: bhola The accountant and the tax office
"One. The accountant's program wants semicolons, not commas. Two. The tax office wants December too. No mail, only the file, with the total in the last line!" Which lines change, and who notices?
---
```py run notype after=used hl="delimiter || def tax_file"
def _table(rows: list[Row]) -> str:
    text = io.StringIO()
    out = csv.writer(text, delimiter=";")
    out.writerows([("code", "dish", "price"), *rows])
    return text.getvalue()


def tax_file(rows: list[Row]) -> bytes:
    """The second desk: same parts, another visitor."""
    total: Row = ("total", "", sum(price for *_, price in rows))
    return _pack("tax.csv", _table([*rows, total]))


attached = next(books.mail_for("december").iter_attachments())
data = attached.get_content()
print(attached.get_filename(), len(data), "bytes")
print("tax file", len(tax_file(december)), "bytes")
```
Wish one is a line inside `_table`, and no caller notices. (Here we define `_table` a second time, as in a notebook. In the file you change the old one.) Wish two is **not** a flag `mail_for(month, mail=False, total=True)`. It is another visitor with another wish: a second small function, on top of the same parts.
:::

In Python, a facade is often no class at all, but a **module**: a function `mail_for` in `books.py`, with the helpers behind a leading `_`. Or it is the `__init__.py` of a package, which offers five names and keeps forty files to itself. You need the class only if there is something to remember between calls, such as the address here.

Its neighbours: an [adapter](@adapter) must fit a shape that a client **demands**, a facade is free to choose the nicest one. A [mediator](@mediator) is known by its parts, and they talk *to* it. The parts behind a facade have never heard of it. A [proxy](@proxy) has the same interface as the thing behind it, a facade has a smaller one.

::: draw Evening in the kitchen
At closing time somebody must: switch off the oven, print the sum of the day, lock the medicine cabinet, order vegetables for tomorrow. Four classes exist. Draw a facade with **one** method, and all arrows. Then the hard question: the oven refuses to switch off. Does the method go on?
---
```class alt="NightGuard calls Closing, the facade, with one method close_up. Closing uses Oven, Till, Cabinet and Supplier."
class NightGuard @0,0 "NightGuard (client)"
class Closing @1.5,0 "Closing (facade)" {c=y}
+ close_up(day) -> list[Problem]
class Oven @0,1 {c=n}
class Till @1,1 {c=n}
class Cabinet @2,1 {c=n}
class Supplier @3,1 {c=n}
NightGuard --> Closing
Closing ..> Oven {from=b to=t}
Closing ..> Till {from=b to=t}
Closing ..> Cabinet {from=b to=t}
Closing ..> Supplier {from=b to=t}
```
It should go on: an oven that hangs is no reason to leave the cabinet open. So `close_up` tries all four and **returns the list of problems**, with the oven first. If you decided that it stops at the first error, you had the sign-up in mind, where each step needs the one before. This is what a facade is really for: somebody has thought about it once.
:::

::: quiz A colleague needs, once, a zip with three photos beside the table, which `Books` does not offer. What is a healthy answer?
- [ ] Add a parameter `photos=None` to `mail_for`
- [x] Let this one caller use the parts behind the facade directly
- [ ] Forbid it, because the facade is the only entrance
---
One special case is what the open side door is for. If a second and a third caller come with the same wish, it has become ordinary, and then it deserves a place, or a facade of its own.
:::
