---
title: "Layers, ports and adapters: which way the arrows point"
key: Layers and ports
lead: "A program talks to screens, databases and other companies, and in the middle there are rules that belong to none of them. Give each its place, and decide one thing for all: who may know whom."
hook: "The kitchen has sockets in its walls. A phone, a web page or a test can be plugged in on the left, a database or a shoe box on the right. The cooking inside stays the same."
links: "dip: the principle, here for a whole program; adapter: the plug that fits a foreign thing into your socket; repository: the most frequent port of all; testable: why the middle becomes easy to test; services: when a border between modules becomes a border between machines"
terms: "layer = a group of code with one kind of job, which may only call the layers below it; hexagonal architecture = the rules in the middle, everything else plugged in from outside (also: ports and adapters); port = an interface that belongs to the inside and says what it offers or needs; adapter = code that translates between a port and one technology; driving side = whoever starts the conversation, such as a web page; driven side = whoever is called by the application, such as a database"
docs: "Hexagonal architecture, the original 2005 article, Alistair Cockburn | https://alistair.cockburn.us/hexagonal-architecture/; Service Layer, Martin Fowler's catalogue | https://martinfowler.com/eaaCatalog/serviceLayer.html"
---
```scene alt="A six-sided kitchen in the middle with the word rules. On its left side two sockets with a phone and a test sheet plugged in. On its right side two sockets with a database and a shoe box plugged in."
const g=room({lamp:240}); path('M190 70 L290 70 L336 144 L290 218 L190 218 L144 144 Z',{fill:'y'}); text(240,138,'THE RULES',{size:19,b:1,c:'dark'}); text(240,162,'of lunch',{size:15,c:'dark'}); for(const [x,y] of [[158,108],[158,180],[308,108],[308,180]]) box(x,y,14,20,'',{fill:'dark',r:3}); cable([60,118],[158,118],{sag:8}); cable([72,196],[158,190],{sag:8}); cable([322,118],[410,120],{sag:8}); cable([322,190],[400,200],{sag:8}); phone(50,152,'order',{}); paper(22,170,62,50,'test\n  ok',{size:13.5}); ledger(424,150,{k:.9,look:'l',mood:'happy'}); box(396,178,70,42,'shoe box',{fill:'wood',size:13.5});
```

::: why
Look at what changes a program. Bhola changes the **rules**: when an order may be cancelled. Fashion changes the **screens**. The company that hosts you changes the **database**. These three have different reasons, different people and different speeds. If a rule stands inside a web handler next to a line of SQL, then each of the three has to touch the same lines, and you can neither test the rule without the database nor reuse it for the phone app.

Separating them is half of the work. The other half is direction. Two parts that know each other are one part in two files.
:::

## The classic stack | layers | each floor calls only the floor below

The oldest order is a stack. Each layer has one kind of job, and calls go downwards only.

```layers alt="Four layers from top to bottom: presentation, application, domain, infrastructure, each with its job."
"Presentation" "web pages, JSON in and out, status codes" b
"Application" "one use case: load, ask the rules, save, tell" v
"Domain" "the rules: when an order may be cancelled" y
"Infrastructure" "SQL, queues, files, other companies" o
```

A question that sorts nearly every line of code: **who would ask me to change it?** A colour or a field name in the JSON: presentation. The order of the steps, *first charge, then tell the kitchen*: application. The rule itself: domain. The name of a column: infrastructure.

The stack is easy to explain and still in use everywhere. It has one weakness, and you see it if you read the drawing as "depends on". The domain, the reason for the whole program, sits **on top of** the database. It imports it. To test a rule you need the lowest floor.

## Turn the last arrow | ports and adapters | the rules in the middle, all else plugged in

You know the cure from [dependency inversion](@dip): the rules write down what they need as an interface, and the database fits itself to it. Do that at **every** border and you get what Alistair Cockburn described in 2005 as **ports and adapters**, or *hexagonal architecture*. The six corners mean nothing. He wanted room for several sockets, and a drawing without a top and a bottom.

```arch gx=70 alt="The application grows in four steps: first the rules with the use case around them. Then ports on both sides. Then driving adapters on the left, web and command line. Then driven adapters on the right, Postgres and SMS. All arrows of knowledge point to the middle."
step "In the middle: the rules, and the use cases that ask them. No import of anything from outside."
group "inside" : d s i o
d: pack "domain" "Order, its rules" @2,1.2 {c=y}
s: pack "application" "use case: cancel" @2,0 {c=v}
s -> d "asks"
step "Two sockets, both owned by the inside. Left: what I offer. Right: what I need."
i: pack "ports in" "CancelOrder" @1,0 {c=b}
o: pack "ports out" "Orders, Notify" @3,0 {c=b}
s -> i "keeps" {from=l to=r}
s -> o "uses"
step "The driving side starts the conversation. A web handler and a test are equals."
w: pack "web" "JSON to a call" @0,-0.6 {c=g}
t: pack "tests" "straight calls" @0,0.8 {c=g}
w -> i
t -> i
step "The driven side is called. Each adapter knows the port, and the port knows no adapter."
p: pack "postgres" "SQL" @4,-0.6 {c=o}
m: pack "sms" "one company" @4,0.8 {c=o}
p -> o
m -> o
```

Read the arrows as *knows*. All of them point inwards. Left and right look the same here, and that was Cockburn's point: a screen and a database are both **outside**, and the only difference that matters is inside against outside.

Now in code, small enough for one page. First the inside. It imports nothing but Python.

```py run file=domain.py quiet
from dataclasses import dataclass, replace
from typing import Self


class NotAllowed(Exception): ...


@dataclass(frozen=True)
class Order:
    id: int
    mobile: str
    state: str = "placed"

    def cancelled(self) -> Self:
        if self.state != "placed":
            raise NotAllowed(f"order {self.id} is already {self.state}")
        return replace(self, state="cancelled")
```

```py plain file=application.py hl="class Orders(Protocol): || class Notify(Protocol):"
from dataclasses import dataclass
from typing import Protocol

from domain import Order


class Orders(Protocol):
    def get(self, order_id: int) -> Order: ...
    def save(self, order: Order) -> None: ...


class Notify(Protocol):
    def tell(self, mobile: str, words: str) -> None: ...


@dataclass
class CancelOrder:
    orders: Orders
    notify: Notify

    def __call__(self, order_id: int) -> None:
        order = self.orders.get(order_id).cancelled()
        self.orders.save(order)
        self.notify.tell(order.mobile, f"Order {order_id} is cancelled")
```

The use case has three lines, and no `if`. The rule is in the domain, the technology is behind ports. Now the outside, with real adapters: SQLite on the right, something like a web handler on the left.

```py run with=domain.py,application.py hl="def handle || CancelOrder(SqlOrders(db), Printer())"
import sqlite3

from application import CancelOrder
from domain import NotAllowed, Order


class SqlOrders:
    def __init__(self, db: sqlite3.Connection) -> None:
        self.db = db

    def get(self, order_id: int) -> Order:
        sql = "SELECT id, mobile, state FROM orders WHERE id = ?"
        return Order(*self.db.execute(sql, [order_id]).fetchone())

    def save(self, order: Order) -> None:
        sql = "UPDATE orders SET state = ? WHERE id = ?"
        self.db.execute(sql, [order.state, order.id])


class Printer:
    def tell(self, mobile: str, words: str) -> None:
        print(f"SMS to {mobile}: {words}")


def handle(cancel: CancelOrder, path: str) -> tuple[int, str]:
    """The web side: a path comes in, a status goes out."""
    try:
        cancel(int(path.removeprefix("/orders/").removesuffix("/cancel")))
        return 204, ""
    except NotAllowed as reason:
        return 409, str(reason)


db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE orders (id INT, mobile TEXT, state TEXT)")
db.execute("INSERT INTO orders VALUES (7, '98200', 'placed')")
cancel = CancelOrder(SqlOrders(db), Printer())
print(handle(cancel, "/orders/7/cancel"))
print(handle(cancel, "/orders/7/cancel"))
db.close()
```

Notice where the number 409 lives. The domain says *not allowed, because*. Only the web side knows that this is called 409. A phone line would say it in words.

::: predict The same thing without a database
You want to test: *an order that is cooking cannot be cancelled, and then nobody gets an SMS*. Which of the pieces above do you need, and what stands in for the rest?
---
```py run as=boxes with=domain.py,application.py
from application import CancelOrder
from domain import NotAllowed, Order


class Shoebox(dict[int, Order]):
    def get(self, order_id: int) -> Order:  # type: ignore[override]
        return self[order_id]

    def save(self, order: Order) -> None:
        self[order.id] = order


class Heard(list[str]):
    def tell(self, mobile: str, words: str) -> None:
        self.append(words)


box, heard = Shoebox({7: Order(7, "98200", "cooking")}), Heard()
try:
    CancelOrder(box, heard)(7)
except NotAllowed as reason:
    print("refused:", reason)
assert box[7].state == "cooking" and not heard
print("nobody was told")
```
`Order` and `CancelOrder`, untouched. A dict replaces the database, a list the SMS company. The test is one more plug on the left side, two stand-ins on the right.
:::

## Keep it true | the border guard | a test that reads the imports

A drawing on the wall does not stop anybody. On a Friday evening somebody imports `sqlite3` in the domain, because it is quicker. So let a test read the `import` lines. This one is short, and the drawing stays true for years.

```py run hl="MAY_KNOW"
import re

MAY_KNOW = {
    "domain": set[str](),
    "application": {"domain"},
    "web": {"application", "domain"},
    "postgres": {"application", "domain"},
}
FILES = {
    "domain/order.py": "from dataclasses import dataclass",
    "application/cancel.py": "from domain.order import Order",
    "web/handlers.py": "from application.cancel import CancelOrder",
    "domain/refund.py": "from postgres.orders import SqlOrders",
}

for name, text in FILES.items():
    home = name.split("/")[0]
    for other in re.findall(r"^(?:from|import) (\w+)", text, re.M):
        if other in MAY_KNOW and other not in MAY_KNOW[home] | {home}:
            print(f"{name}: {home} must not know {other}")
```

## Small programs, small walls | the price | every border costs a translation

Each border has a price: an interface, a second form of the same data, one more jump for the reader. If the program has rules, you earn it back quickly. If it only copies forms into tables, you never do.

::: trade How many walls does this program need?
- None: handler with SQL inside | written in an hour, read from top to bottom | no test without a database, rules get copied into every handler | a tool for five people, a prototype
- Layers on top of each other | everybody knows them, clear places for code | the rules still hang on the database | mostly reading and writing, few rules
- Ports and adapters | rules tested in milliseconds, tools can be swapped | more names, two forms of the data, new colleagues need the drawing | rules that matter and will live for years
:::

::: trap Floors where nobody works
`OrderController` calls `OrderService.get(id)`, which calls `OrderManager.get(id)`, which calls `OrderDao.get(id)`. Four files, and three of them only pass the call on. A layer that decides nothing is not architecture, it is a corridor. Let simple reading go straight through: a handler may ask a small query object for a list. Keep the full path for what has a rule in it.
:::

There is a second question about folders: do you sort by **kind** (`domain/`, `web/`, `postgres/`) or by **subject** (`orders/`, `kitchens/`, `riders/`)? A wish from Bhola is usually about one subject. So in larger programs cut by subject first, and by kind inside each one. What [changes together stays together](@coupling).

::: bhola Orders from the office, as a file
"A company sends us 60 orders every morning as a CSV file. By nine o'clock they must be in the system. And one of them always wants to cancel ten of them, also by file." What has to be built, and what stays untouched?
---
One more adapter on the **driving** side: a small program that reads a file line by line and calls the same use case. Rules, ports, database and SMS stay as they are.

```py run after=boxes with=domain.py,application.py
import csv
import io


def from_file(text: str, cancel: CancelOrder) -> list[str]:
    problems = []
    for line in csv.DictReader(io.StringIO(text)):
        try:
            cancel(int(line["order"]))
        except NotAllowed as reason:
            problems.append(str(reason))
    return problems


box = Shoebox({7: Order(7, "98200", "cooking"), 8: Order(8, "98200")})
print(from_file("order\n7\n8\n", CancelOrder(box, Heard())))
print("order 8 is", box[8].state)
```
A web handler makes a 409 out of a refusal, this one makes a line in a report. If the rule had been written in the web handler, you would now copy it.
:::

::: draw Where does it belong?
Eight pieces: `FeeRule`, `OrdersPage` (makes JSON), `PlaceOrder` (the steps of ordering), `RazorpayClient` (calls a payment company), `Payments` (interface), `KafkaEvents`, `Money`, `NightlyJob` (starts at two). Draw inside and outside and put each one in its place.
---
```arch alt="Inside: domain with FeeRule and Money, application with PlaceOrder and the port Payments. Left outside: OrdersPage and NightlyJob. Right outside: RazorpayClient and KafkaEvents." gx=60
group "inside" : a d p
l1: comp "OrdersPage" @0,0 {c=b}
l2: comp "NightlyJob" @0,1 {c=b}
a: comp "PlaceOrder" "application" @1,0 {c=v}
d: comp "FeeRule, Money" "domain" @1,1 {c=y}
p: comp "Payments" "port, an interface" @2,0 {c=v}
r1: comp "RazorpayClient" @3,0 {c=o}
r2: comp "KafkaEvents" @3,1 {c=o}
l1 -> a
l2 -> a {hv from=r to=l}
a -> d
a -> p
r1 -> p
```
`NightlyJob` surprises people: a clock that starts something is a driver, like a person with a mouse. And `KafkaEvents` hangs in the air: it needs a port too, `Events`, and nobody has named it. A drawing shows what is missing.
:::

::: quiz In ports and adapters, where does the interface `Orders` (get, save) live?
- [x] Inside, next to the use cases that need it
- [ ] In the package `postgres`, next to the class that implements it
- [ ] In a package `interfaces`, together with all the others
---
The one who needs it owns it. Then the inside can be compiled and tested alone, and the arrow from `postgres` points inwards. In the package of the database, the rules would have to import that package, and nothing would be won.
:::
