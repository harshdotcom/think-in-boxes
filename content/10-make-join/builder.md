---
title: "Builder: collect first, make once"
key: Builder
lead: "Some objects need many parts, and the parts arrive one after the other, in any order. A builder collects them, checks the whole, and then hands out one finished object that never changes again."
hook: "Two dosas! No, three! And no onions! The notepad takes it in any order. The kitchen gets one clean slip, and only when the table is done."
links: "value-objects: what comes out should never change; encapsulation: a rule is checked at birth, so the birth must wait until all parts are there; abstract-factory: many objects at once, here one object in many steps; prototype: start from a finished one and change a little; indexes: what the query in this lesson costs the database"
terms: "builder = an object that collects the parts of another object and then makes it; product = the finished object; director = code that knows the order of the steps and drives any builder; fluent interface = methods that return the object itself, so that calls can be chained; telescoping constructor = a row of constructors, each with one more argument than the one before"
docs: "HttpRequest.Builder, Java 21 documentation | https://docs.oracle.com/en/java/javase/21/docs/api/java.net.http/java/net/http/HttpRequest.Builder.html; SQLAlchemy glossary, see generative | https://docs.sqlalchemy.org/en/20/glossary.html; Protocol Buffer basics in Java, see builders and messages | https://protobuf.dev/getting-started/javatutorial/"
---
```scene alt="On the left two guests at a table call out: two dosas, and no, three. Juhi stands beside them with a big notepad full of crossed-out lines. On the right, through a kitchen hatch, Bhola receives one clean slip."
const g=room({lamp:0}); person(36,g,{i:1,look:'r',mood:'happy',pose:'up',say:'2 dosas!',sx:4}); person(100,g,{i:3,look:'r',mood:'laugh',pose:'point',say:'No, 3!',sx:26}); juhi(178,g,{look:'l',mood:'think',pose:'hold'}); paper(226,70,70,84,0); text(261,90,'2 dosa',{size:14,c:'dark'}); line(238,86,285,86,{c:'r',w:2.5}); text(261,110,'3 dosa',{size:14,c:'dark'}); text(261,130,'no onion',{size:14,c:'dark'}); text(261,149,'1 lassi',{size:14,c:'dark'}); box(330,40,12,190,'',{fill:'steel',r:0}); box(326,122,20,40,'',{fill:'dark',r:2}); arrow([298,142],[384,142],{c:'y'}); bhola(430,g,{look:'l',mood:'happy',pose:'give',hold:'slip'});
```

::: why
An object should be right from birth, so its rules are checked when it is made. But a constructor is **one moment**, and parts often arrive over time: a filter if the customer ticks a box, one line for each dish, a limit from a setting. You have two bad choices. Make the object early and let it be wrong for a while, or carry ten loose variables around until the last one is there. The third choice is to give the time before birth an object of its own.
:::

## The call that nobody can read | the pain | many options, and the caller counts commas

Customers search for dishes. Seven things can be set, and most of them are not.

```py run wrong as=before hl="search("
def search(
    table: str,
    veg: bool | None,
    max_price: int | None,
    kitchen: int | None,
    order: str | None,
    down: bool,
    limit: int | None,
) -> str:
    sql, more = f"select name from {table}", []
    if veg is not None:
        more.append(f"veg = {int(veg)}")
    if max_price is not None:
        more.append(f"price <= {max_price}")
    if kitchen is not None:
        more.append(f"kitchen = {kitchen}")
    if more:
        sql += " where " + " and ".join(more)
    if order:
        sql += f" order by {order}" + (" desc" if down else "")
    return sql + (f" limit {limit}" if limit else "")


print(search("dishes", True, None, None, "price", False, 5))
```

What does the second `None` mean? Books call the habit a **telescoping constructor**: with each wish comes one more version, with one more argument. In Python, named arguments cure the *reading*: `search("dishes", veg=True, limit=5)`. What they do not cure: a new filter still opens this function, and two filters of the same kind are not possible.

## Collect, then make | the pattern | parts in any order, one check, one finished object

```class alt="Find has a list of tests and methods where, order, first and build. Find makes a Query, which is a frozen value with the text and the arguments. SearchPage uses Find."
class SearchPage @0,0
+ results(ticks) -> list
class Find @1,0
- table: str
- tests: list[str]
- order_by: str
+ where(test, *args) -> Find
+ order(column) -> Find
+ first(n) -> Find
+ build() -> Query
class Query @2,0 {c=y}
+ sql: str
+ args: tuple
SearchPage ..> Find "fills"
Find ..> Query "makes"
```

`Find` is the **builder**. It may be incomplete, and it changes with each call. `Query` is the **product**. It is complete, checked and frozen. Whoever goes through `Find` never holds a half-finished `Query`.

```py run type as=find hl="-> Self: || return self || def build(self) -> Query:"
from dataclasses import dataclass
from typing import Self


@dataclass(frozen=True)
class Query:
    sql: str
    args: tuple[object, ...]


class Find:
    COLUMNS = ("name", "price", "kitchen")

    def __init__(self, table: str) -> None:
        self._table, self._order, self._limit = table, "", 0
        self._tests: list[str] = []
        self._args: list[object] = []

    def where(self, test: str, *args: object) -> Self:
        self._tests.append(test)
        self._args.extend(args)
        return self

    def order(self, column: str) -> Self:
        if column not in self.COLUMNS:
            raise ValueError(f"cannot sort by {column!r}")
        self._order = f" order by {column}"
        return self

    def first(self, n: int) -> Self:
        self._limit = n
        return self

    def build(self) -> Query:
        if self._limit and not self._order:
            raise ValueError("the first 5 in which order?")
        tests = " where " + " and ".join(self._tests) if self._tests else ""
        limit = f" limit {self._limit}" if self._limit else ""
        sql = f"select name from {self._table}{tests}{self._order}{limit}"
        return Query(sql, tuple(self._args))
```

Each method returns `self`, so calls can be chained. That is called a **fluent interface**. It is comfortable, but it is not the point. The point is `build`: the **one moment** in which everything is known, so that rules about the whole can be checked. *The first five* without an order is a question without an answer, and here it cannot leave the building.

```py run as=shop after=find hl="find.where || find.order || run(find.build())"
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("create table dishes (name, veg, price, kitchen)")
db.executemany(
    "insert into dishes values (?, ?, ?, ?)",
    [("thali", 1, 180, 7), ("dosa", 1, 90, 7), ("fish fry", 0, 220, 9)],
)


def run(query: Query) -> list[str]:
    return [name for (name,) in db.execute(query.sql, query.args)]


ticks: dict[str, object] = {"veg = ?": 1, "price <= ?": 200}

find = Find("dishes").first(5)
for test, value in ticks.items():
    find.where(test, value)
find.order("price")

print(find.build())
print(run(find.build()))
db.close()
```

The limit was given **first** and stands **last** in the text. The order in which you know things and the order in which they are needed are two different orders. The builder is the place where one becomes the other.

```state alt="The builder starts empty. where, order and first keep it collecting. build leads to checking, which ends in a finished query or in an error."
[*] @0,0
e: state "Collecting" "may be incomplete" @1,0
q: final "Query" "checked, frozen" @3,0
x: bad "Refused" "says what is missing" @2,1
c: state "Checking" @2,0
[*] -> e "Find(table)"
e -> e "where, order, first"
e -> c "build"
c -> q "complete"
c -> x "no order"
```

::: note The values travel separately
`Query` keeps the question marks and the values apart, and the database puts them together. If you paste a value that a person typed into the SQL text, that person can write SQL. Column names cannot be sent as values, therefore `order` checks them against a list. The text of a test, `price <= ?`, must come from the program and never from a person.
:::

## One recipe, several builders | the director | the steps stay, the result differs

In the book of 1994 the emphasis is a different one. A **director** knows the steps, and different builders make different things from the same steps:

```py run hl="def write_menu(out: MenuBuilder) || out.section || out.dish"
from html import escape
from typing import Protocol


class MenuBuilder(Protocol):
    def section(self, title: str) -> None: ...
    def dish(self, name: str, price: int) -> None: ...


def write_menu(out: MenuBuilder) -> None:
    out.section("Lunch")
    out.dish("thali", 180)
    out.dish("mac & cheese", 210)


class TextMenu:
    def __init__(self) -> None:
        self.lines: list[str] = []

    def section(self, title: str) -> None:
        self.lines.append(title.upper())

    def dish(self, name: str, price: int) -> None:
        self.lines.append(f"  {name:.<16} {price}")


class HtmlMenu:
    def __init__(self) -> None:
        self.parts: list[str] = []

    def section(self, title: str) -> None:
        self.parts.append(f"<h2>{escape(title)}</h2>")

    def dish(self, name: str, price: int) -> None:
        self.parts.append(f"<p>{escape(name)} <b>₹{price}</b></p>")


text, page = TextMenu(), HtmlMenu()
for out in (text, page):
    write_menu(out)
print("\n".join(text.lines))
print("".join(page.parts))
```

`write_menu` is the director. Notice that the two results have nothing in common, neither a type nor a method, so there is no shared `build`. You ask each builder for its own product. This form is right for exporters, report writers and parsers. The chained form above is what most people mean by "builder" today.

## Sharing a builder | the shared base | does a call change this builder, or give you a new one?

::: predict Two searches from one start
```py plain
base = Find("dishes").where("veg = ?", 1).order("price")
cheap = base.where("price < ?", 100)
near = base.where("kitchen = ?", 9)
print(near.build().sql)
```
How many tests has `near`?
---
```py run after=find wrong hl="near = base.where"
base = Find("dishes").where("veg = ?", 1).order("price")
cheap = base.where("price < ?", 100)
near = base.where("kitchen = ?", 9)
print(near.build().sql)
print(cheap is near)
```
Three. `where` changes the builder and returns the **same** one, so `base`, `cheap` and `near` are three names for one notepad.
:::

There are two honest answers, and both exist in well-known libraries. Java's `HttpRequest.Builder` changes itself and says so: each method *returns the same instance*, and there is a `copy()` for a shared start. SQLAlchemy, for Python, returns a **new** object with the addition from each call. Here is the second way for `Find`:

```py run after=find hl="copy.copy(self) || [*self._tests, test]"
import copy


class SafeFind(Find):
    def where(self, test: str, *args: object) -> Self:
        new = copy.copy(self)
        new._tests = [*self._tests, test]
        new._args = [*self._args, *args]
        return new


base = SafeFind("dishes").where("veg = ?", 1)
cheap = base.where("price < ?", 100)
near = base.where("kitchen = ?", 9)
print(cheap.build().sql)
print(near.build().sql)
```

The price: `find.where(...)` on a line of its own now does nothing, and you must write `find = find.where(...)`. (`order` and `first` would need the same care.)

## Do you need one? | lighter | first named arguments, then a list, then a builder

```flow alt="A decision. Are all parts known in one place at one moment? Yes: named arguments and a frozen dataclass. No: is it only a list that grows? Yes: a plain list, then the constructor. No, there are rules between the parts: a builder."
s: start "An object with\nmany parts" @1,0
a: ask "all parts known\nat one moment?" @1,1.1
k: ok "named arguments,\nfrozen dataclass" @2.7,1.1
b: ask "only one list\nthat grows?" @1,2.4
l: ok "a list, then\nthe constructor" @2.7,2.4
c: end "a builder" @1,3.5
s -> a
a -> k "yes"
a -> b "no"
b -> l "yes"
b -> c "no: rules, order,\nmany kinds of parts" {lx=8}
```

Java programmers use builders far more often than Python programmers, and the reason is the language. Java has no named arguments and no default values for them. In Python this is all you need for a parcel with five fields:

```py run hl="kw_only=True"
from dataclasses import dataclass


@dataclass(frozen=True, kw_only=True)
class Parcel:
    to: str
    grams: int
    fragile: bool = False
    cold: bool = False
    gift_text: str = ""

    def __post_init__(self) -> None:
        if self.grams > 5_000 and self.fragile:
            raise ValueError("too heavy to be carried with care")


print(Parcel(to="Bandra", grams=800, cold=True))
```

::: trade How do you make an object with many parts?
- Named arguments with defaults | short, checked at birth, no second class | all parts must be there at one moment | up to ten or so options: the usual choice in Python
- A list or dictionary that you fill, then the constructor | nothing to learn | no rules while you collect | one kind of part, such as lines
- A builder that changes itself | steps in any order, one check at the end | sharing it is dangerous | built and used in one place
- A builder that returns a new one | a common start can be shared | a forgotten result is lost silently, more copying | a library that others use
:::

::: bhola And how many are there?
"Above the list I want to read: *37 dishes found*. With the same filters, of course." The list shows only the first five. Where does this go, and does the search page change its filters?
---
```py run after=shop hl="def build_count"
class CountingFind(Find):
    def build_count(self) -> Query:
        tests = " where " + " and ".join(self._tests) if self._tests else ""
        sql = f"select count(*) from {self._table}{tests}"
        return Query(sql, tuple(self._args))


find = CountingFind("dishes").where("veg = ?", 1).order("price").first(5)
print(find.build().sql)
print(find.build_count().sql)
```
The page collects once and asks twice. The parts are the same, and the products differ: no limit, no order. This is the moment in which the builder earns its place. (In real code the method goes into `Find` itself.)
:::

::: trap A builder without a build
Methods that are chained do not make a builder. If `Order().add(dish).add(dish)` is an order from the first second, it is an ordinary object with a fluent interface. And the reverse: a class with ten setters and a method `is_valid()` that people should call "at the end" is a product that forgot its builder. Somebody will forget to call it.
:::

::: draw The trip
A travel app puts a trip together: flights, hotels, transfers, insurance. The customer adds and removes things for days. Only when they press *Book* must everything fit: no night without a bed, no two flights at the same time. Draw the classes. What is the builder called in the language of the customer?
---
```class alt="TripPlan has items and methods add, remove, problems and book. It makes a Trip, which has a tuple of items and a total." gx=90
class TripPlan @0,0
- items: list[Item]
+ add(item)
+ remove(item)
+ problems() -> list[str]
+ book() -> Trip
class Trip @1,0 {c=y}
+ items: tuple[Item, ...]
+ total: Money
interface Item @0.5,1
+ start() -> datetime
+ end() -> datetime
TripPlan ..> Trip "makes, if no problems"
TripPlan o-- Item {b=0..*}
Trip o-- Item
```
A plan, a draft, a shopping cart. The best builders have a name from the business and not the word *Builder*. And because this one lives for days, it can say what is still missing, with `problems()`, long before *Book*.
:::

::: quiz Which sentence is the best reason for a builder?
- [ ] The class has more than four attributes
- [ ] Chained calls are nice to read
- [x] The parts arrive over time, and the whole must follow rules that can be checked only at the end
---
Many attributes call for named arguments. Chaining is only a style. Time and a rule about the whole are what a constructor alone cannot handle.
:::
