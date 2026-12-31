---
title: "Repository and unit of work: objects in, rows out"
key: Repository
lead: "The rules want orders. The database has rows in three tables. A repository stands between them and behaves like a collection of orders, and a unit of work sees to it that everything you changed is saved together, or not at all."
hook: "Juhi asks for order 7 and gets order 7. That it was lying in three different drawers is the business of the one behind the window."
links: "layers: the repository is the port to the database; transactions: what the unit of work begins and ends; aggregates: how much belongs into one load and one save; db-locks: what happens if two people save the same order; adapter: the same shape, for any foreign thing"
terms: "repository = an object that looks like a collection of domain objects and hides where they are stored; unit of work = keeps track of what was changed in one piece of business and writes it in one transaction; active record = an object that is one row and saves itself; data mapper = a separate class that translates between objects and rows; identity map = a list of what is already loaded, so that one row never becomes two objects; ORM = object-relational mapper, a library that does the translating"
docs: "Repository, Martin Fowler's catalogue | https://www.martinfowler.com/eaaCatalog/repository.html; Unit of Work | https://martinfowler.com/eaaCatalog/unitOfWork.html; Active Record | https://martinfowler.com/eaaCatalog/activeRecord.html; Data Mapper | https://martinfowler.com/eaaCatalog/dataMapper.html"
---
```scene alt="A window in a wall with a clerk behind it. Juhi stands in front and asks for order 7. Behind the clerk Ledger stands beside three drawers, labelled orders, lines and menu."
const g=room({lamp:0}); juhi(66,g,{look:'r',mood:'happy',pose:'give',say:'Order 7,\nplease'}); box(150,70,14,g-70,'',{fill:'wood',r:2}); box(150,70,120,14,'',{fill:'wood',r:2}); text(212,60,'ORDERS',{size:15,b:1}); person(216,g,{i:2,look:'l',mood:'happy',pose:'give',hold:'7'}); table(166,g,100,{h:52}); box(284,92,82,40,'orders',{fill:'o',size:15}); box(284,136,82,40,'lines',{fill:'o',size:15}); box(284,180,82,40,'menu',{fill:'o',size:15}); ledger(420,g,{look:'l',mood:'calm'});
```

::: why
Objects and tables cut the world in different ways. An order in memory is **one** thing: it holds its lines, and you walk from one to the next. In the database it is a row here and three rows there, tied together by a number, because [that is how data stay free of contradictions](@data-model). Objects have behaviour, rows do not. Objects live until the program ends, rows live for years. Two objects with the same data are still two, two rows with the same key are impossible.

Somebody has to translate, in both directions. If everybody does it, the SQL is spread over the whole program, and a new column hurts in thirty places. So let one part do it, and let all others believe that orders lie on a shelf.
:::

## A shelf that forgets nothing | repository | looks like a collection, speaks the domain's words

```py run file=domain.py quiet
from dataclasses import dataclass, field


@dataclass
class Line:
    dish: str
    count: int


@dataclass
class Order:
    id: int
    kitchen: int
    lines: list[Line] = field(default_factory=list)

    def add(self, dish: str, count: int) -> None:
        self.lines.append(Line(dish, count))
```

```class alt="PlaceOrder uses the interface Orders with get, add and waiting_for. SqlOrders implements it with a connection, ShelfOrders implements it with a dict."
class PlaceOrder @0,0
+ run(...)
interface Orders @1,0
+ get(id) -> Order
+ add(order: Order)
+ waiting_for(kitchen) -> list
class SqlOrders @0,1
- connection
class ShelfOrders @2,1
- kept: dict
PlaceOrder --> Orders "asks"
SqlOrders ..|> Orders
ShelfOrders ..|> Orders
```

Read the names in the interface. `waiting_for(kitchen)` is a word of the kitchen. `find_by_status_and_kitchen_id(status, kid)` would be a piece of SQL with a different spelling, and `query(sql)` would be no interface at all. A good repository lets you read the use case aloud.

One more rule: a repository gives out and takes in **whole orders**, never single lines. Who owns what is the subject of [aggregates](@aggregates). For now: one repository for each kind of thing that you load and save as a whole.

## Who knows the SQL? | mapper or record | does the object save itself, or does somebody else do it?

There are two families. In the first the object **is** the row and can save itself. Fowler named it **active record**. Rails made it popular, and Django's models work in the same way.

```py run hl="def save(self)"
import sqlite3
from dataclasses import dataclass

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE dish (name TEXT PRIMARY KEY, price INT)")


@dataclass
class Dish:
    name: str
    price: int

    def save(self) -> None:
        db.execute("REPLACE INTO dish VALUES (?, ?)", [self.name, self.price])

    @staticmethod
    def find(name: str) -> "Dish":
        sql = "SELECT name, price FROM dish WHERE name = ?"
        return Dish(*db.execute(sql, [name]).fetchone())


Dish("dosa", 80).save()
dosa = Dish.find("dosa")
dosa.price += 10
dosa.save()
print(Dish.find("dosa"))
db.close()
```

Short and pleasant. The price: `Dish` cannot exist without a database, and its shape is the shape of a table. In the second family, **data mapper**, the object knows nothing of being stored. A separate class carries it over. Here it is, for an order that lies in two tables:

```py run file=store.py with=domain.py quiet hl="def _to_order"
import sqlite3

from domain import Line, Order

SCHEMA = """
CREATE TABLE orders (id INTEGER PRIMARY KEY, kitchen INT);
CREATE TABLE lines (order_id INT, dish TEXT, count INT);
"""


class SqlOrders:
    def __init__(self, db: sqlite3.Connection) -> None:
        self._db = db

    def add(self, order: Order) -> None:
        self._db.execute(
            "INSERT INTO orders VALUES (?, ?)", [order.id, order.kitchen]
        )
        self._db.executemany(
            "INSERT INTO lines VALUES (?, ?, ?)",
            [(order.id, x.dish, x.count) for x in order.lines],
        )

    def get(self, order_id: int) -> Order:
        sql = """SELECT o.id, o.kitchen, l.dish, l.count
                 FROM orders o JOIN lines l ON l.order_id = o.id
                 WHERE o.id = ?"""
        return self._to_order(self._db.execute(sql, [order_id]).fetchall())

    @staticmethod
    def _to_order(rows: list[tuple[int, int, str, int]]) -> Order:
        if not rows:
            raise LookupError("no such order")
        order = Order(rows[0][0], rows[0][1])
        for _, _, dish, count in rows:
            order.lines.append(Line(dish, count))
        return order
```

```py run with=domain.py,store.py
import sqlite3

from domain import Order
from store import SCHEMA, SqlOrders

db = sqlite3.connect(":memory:")
db.executescript(SCHEMA)
orders = SqlOrders(db)

lunch = Order(id=7, kitchen=3)
lunch.add("dosa", 2)
lunch.add("chai", 1)
orders.add(lunch)

again = orders.get(7)
print(again)
print("equal:", again == lunch, "  the same object:", again is lunch)
db.close()
```

Every order here has at least one line. With this `JOIN`, an order without lines would not be found, so where that is allowed, use a `LEFT JOIN`.

::: trade How do objects get into tables?
- Active record | few lines, quick start, one class for each table | rules and storage in one class, tests need a database | the objects look like the tables, few rules
- Data mapper by hand | the objects follow the rules and not the tables | you write each translation, and each change twice | a small core with important rules
- Data mapper from a library (ORM) | much less typing, it tracks changes | you must know what SQL it writes, or it surprises you | larger programs, a team that knows it
- Plain SQL, results as tuples | exactly the query that you want | no objects, no rules | lists, reports, statistics
:::

## Save it together | unit of work | one piece of business, one transaction

A use case often changes several things: a new order, one portion less in stock. If each repository saved for itself, a power cut in between would leave an order without a portion. Neither of the two repositories can know when the business is **finished**. So somebody above them has to begin and end the [transaction](@transactions). That is the **unit of work**.

```py run with=domain.py,store.py hl="with Work(db) as work: || work.commit()"
import sqlite3
from typing import Self

from domain import Order
from store import SCHEMA, SqlOrders


class Stock:
    def __init__(self, db: sqlite3.Connection) -> None:
        self._db = db

    def take(self, dish: str, count: int) -> None:
        sql = """UPDATE stock SET left = left - ?
                 WHERE dish = ? AND left >= ?"""
        if self._db.execute(sql, [count, dish, count]).rowcount == 0:
            raise LookupError(f"not enough {dish}")


class Work:
    def __init__(self, db: sqlite3.Connection) -> None:
        self._db = db

    def __enter__(self) -> Self:
        self._db.execute("BEGIN")
        self.orders, self.stock = SqlOrders(self._db), Stock(self._db)
        return self

    def commit(self) -> None:
        self._db.execute("COMMIT")

    def __exit__(self, *error: object) -> None:
        if self._db.in_transaction:  # nobody said commit
            self._db.execute("ROLLBACK")


db = sqlite3.connect(":memory:", isolation_level=None)
db.executescript(SCHEMA)
db.execute("CREATE TABLE stock (dish TEXT, left INT)")
db.execute("INSERT INTO stock VALUES ('dosa', 3), ('chai', 0)")


def place(order: Order) -> None:
    with Work(db) as work:
        work.orders.add(order)
        for line in order.lines:
            work.stock.take(line.dish, line.count)
        work.commit()


big = Order(8, kitchen=3)
big.add("dosa", 2)
big.add("chai", 1)
try:
    place(big)
except LookupError as reason:
    print("refused:", reason)
print("orders:", db.execute("SELECT count(*) FROM orders").fetchone()[0])
print("stock: ", db.execute("SELECT * FROM stock").fetchall())
db.close()
```

Two dosas had already been taken when the chai turned out to be sold out. They are back, and the order is gone too. Look at the two ways out of the `with` block: `commit` has to be **said**. Whoever forgets it, or falls out with an error, has changed nothing. The safe way is the lazy way.

```seq alt="The use case begins a unit of work, adds an order, takes stock, and commits. The unit of work sends begin, insert, update and commit to the database."
actors: u "place" app, w "Work" worker, r "Orders, Stock" store, d "Database" db
u -> w: with Work()
w -> d: BEGIN
u -> r: add(order)
r -> d: INSERT ...
u -> r: take("dosa", 2)
r -> d: UPDATE ...
alt all went well
u -> w: commit()
w -> d: COMMIT
else an error flew by
w -> d: ROLLBACK
end
```

A library such as SQLAlchemy calls this object a *session* and does more. It remembers every object it has loaded, notices which ones you changed, and writes only those at the end. For that it keeps an **identity map**: ask twice for order 7 and you get the *same* object, not two that contradict each other.

::: predict Two copies of one order
Our `SqlOrders` has no identity map. In one unit of work, a rule loads order 7 and changes the count of a line. Another rule loads order 7 again, and adds a dessert. Both would be saved at the end. What is stored?
---
Whatever is saved last, and the other change is lost. It is a [lost update](@races) with only one thread, inside one transaction. The usual cures: load once at the top of the use case and hand the object down, or use a unit of work that remembers what it has given out.
:::

## Swap it in a test | the stand-in | a dict for tests, and one test for both

Because the use case knows only the interface, a dict will do for its tests. One danger remains: the stand-in is friendlier than the database. It never refuses a double id. So write **one** test for the promise, and let both classes take it, as in [substitution](@lsp).

```py run with=domain.py,store.py hl="for shelf in"
import sqlite3
from typing import Protocol

from domain import Order
from store import SCHEMA, SqlOrders


class Orders(Protocol):
    def add(self, order: Order) -> None: ...
    def get(self, order_id: int) -> Order: ...


class ShelfOrders:
    def __init__(self) -> None:
        self._kept: dict[int, Order] = {}

    def add(self, order: Order) -> None:
        self._kept[order.id] = order

    def get(self, order_id: int) -> Order:
        return self._kept[order_id]


def refuses_a_second_seven(shelf: Orders) -> bool:
    try:
        shelf.add(Order(7, kitchen=3))
        shelf.add(Order(7, kitchen=4))
    except Exception:
        return True
    return False


db = sqlite3.connect(":memory:")
db.executescript(SCHEMA)
for shelf in (SqlOrders(db), ShelfOrders()):
    print(type(shelf).__name__, refuses_a_second_seven(shelf))
db.close()
```

The stand-in lies. A test with it would be green, and the real program would stop with an error. One `if order.id in self._kept: raise` makes it honest.

::: bhola The ten favourites
"Show me the ten dishes that sold best this month, all kitchens together." Someone writes `for order in orders.all(): ...` and counts in Python. A city has 1.2 million orders a month. What do you do instead?
---
Do not go through the repository at all. It is made for loading **one** order, to change it by its rules. A report changes nothing and needs no rules. Give it its own small class, `Favourites`, with one query and a plain result (the month is left out here):

```sql run
CREATE TABLE lines (kitchen int, dish text, count int);
INSERT INTO lines VALUES
    (3, 'dosa', 2), (3, 'chai', 5), (3, 'dosa', 4), (4, 'thali', 3);

SELECT dish, sum(count) AS sold
FROM lines
GROUP BY dish
ORDER BY sold DESC
LIMIT 10;
```
The database adds up where the data lie, and ten rows travel instead of a million objects. Separating the way of changing from the way of reading has a name, **CQRS**. You need nothing big for it: two classes are enough. For really many rows see [stores for analysis](@analytics-store).
:::

::: trap One repository for everything
`Repository[T]` with `get`, `add`, `update`, `delete`, `find_all`, once for all types. It saves typing, and it takes away what was useful: the names. Now every class can be deleted, although an order never may be, and `find_all` waits for its first million rows. Write the four methods that this thing needs.
:::

::: draw From order to rows
Order 9 has two lines: 1 thali, 3 rotis. Draw the object in memory and the rows in the tables beside each other, and mark what exists on only one side.
---
```er alt="Table orders with id and kitchen. Table lines with order_id, dish and count, and one order has one or more lines."
table orders @0,0
id 9 PK
kitchen 3
table lines @1,0
order_id 9 FK
dish 'thali', 'roti'
count 1, 3
orders 1--1..* lines "found by order_id"
```
```class alt="Object order nine with kitchen 3 holds two line objects, one thali and three rotis."
object order9 @0,0.5 "order9: Order"
kitchen = 3
lines = [ ., . ]
object a @1,0 "line: Line"
dish = "thali"
count = 1
object b @1,1 "line: Line"
dish = "roti"
count = 3
order9 *-- a
order9 *-- b
```
Only in the tables: `order_id`, since a line in memory lies *inside* its order and needs no number to find it. Only in memory: the list with its order. If the order of the lines matters, the table needs a column for it, because a table has no first row.
:::

::: quiz A use case uses two repositories. Who should call `commit`?
- [ ] Each repository, at the end of its own `add`
- [x] The use case, once, through the unit of work
- [ ] The database, after some time
---
Only the use case knows when the business is complete. If each repository commits for itself, there is a moment in which the order is saved and the stock is not, and a crash in that moment stays for ever.
:::
