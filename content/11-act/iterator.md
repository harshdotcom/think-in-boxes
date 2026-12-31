---
title: "Iterator: one after the other, please"
key: Iterator
lead: "Walk through a collection without knowing how it is stored. The caller says \"next\" until there is nothing left, and the things may come from a list, a tree, a file or a network, even one that never ends."
hook: "Juhi says next, and a box comes through the hatch. How the store behind the wall is arranged, she cannot see and need not know."
links: "composite: the tree that is walked here; encapsulation: the shelf stays a secret; visitor: brings an action to each thing on the way; streams: sequences without an end, between machines; async: waiting for the next one without blocking"
terms: "iterator = an object that gives the next element each time you ask, and remembers where it is; iterable = an object that can give you a fresh iterator; generator = a function with yield, which Python turns into an iterator; lazy = nothing is calculated before somebody asks for it; depth first = go down into a branch before you look at its neighbour; breadth first = finish one level before you go down"
docs: "Iterator types, Python documentation | https://docs.python.org/3/library/stdtypes.html#iterator-types; Functional programming HOWTO, iterators and generators | https://docs.python.org/3/howto/functional.html; std::iter, laziness, Rust documentation | https://doc.rust-lang.org/std/iter/index.html#laziness; Cursors, PostgreSQL documentation | https://www.postgresql.org/docs/current/plpgsql-cursors.html"
---
```scene alt="A wall divides the picture. Left, Juhi says next and takes one lunch box from a hatch in the wall. Right, behind the wall, boxes stand in a wild pile and on shelves, and Bhola looks for the next one."
const g=room({lamp:0}); juhi(90,g,{look:'r',mood:'happy',say:'Next!',hr:[176,g-70]}); dabba(188,g-58,{k:.75,code:'4',n:2}); box(212,20,14,g-20,'',{fill:'wood',r:2}); box(206,g-108,26,58,'',{fill:'dark',r:3}); shelf(262,96,['8','2',null,'6']); dabba(272,g,{k:.8,code:'9',n:3}); dabba(318,g,{k:.8,code:'5',n:2}); dabba(318,g-28,{k:.8,code:'7',n:2,c:'b'}); dabba(462,g,{k:.7,code:'3',n:2}); bhola(400,g,{look:'l',mood:'worried',pose:'think'});
```

::: why
"Do this for every one of them" is perhaps the most common sentence in programming. It joins two jobs that have nothing to do with each other: **what** to do with each thing, and **how to get** to the next one. The first belongs to you. The second depends on the storage: count up an index, follow a pointer, turn a page, ask a server again. If your loop contains the second job, it breaks when the storage changes. And there is one more fact: whoever walks must remember **where they are**. That memory needs a home, and it is better not in your loop.
:::

::: talk
bhola: Show me all orders from this week, please.
juhi: They come from the server in pages of three.
bhola: I did not ask about pages.
:::

## The loop that knew about pages | the pain | the way to the next one sits in every caller

```py run as=server wrong
def fetch(page: int) -> list[str]:
    print(f"  (loading page {page})")
    orders = [f"order {n}" for n in range(1, 8)]
    return orders[(page - 1) * 3 : page * 3]


page = 1
found = 0
while True:
    rows = fetch(page)
    if not rows:
        break
    for order in rows:
        found += 1
    page += 1
print(found, "orders")
```

One line does the work, `found += 1`. All others are about pages. The report has the same loop, and so has the export. When the server later wants a *cursor* and not a page number, all of them have to change, and one of them has surely forgotten the last page.

## Ask for the next | the pattern | next gives one, StopIteration says that was all

```class alt="Orders is iterable: it can create an OrderWalk. OrderWalk is an iterator with next. It keeps the page and the rows. The client knows only the two interfaces."
interface Iterable @0,0 "Iterable (aggregate)"
+ iter() -> Iterator
interface Iterator @2.4,0
+ next() -> item
class Orders @0,1 "Orders (concrete aggregate)"
+ iter() -> OrderWalk
class OrderWalk @2.4,1 "OrderWalk (concrete iterator)"
- page: int
- rows: list
+ next() -> str
Orders ..|> Iterable
OrderWalk ..|> Iterator
Orders ..> OrderWalk "creates"
```

```py run after=server quiet as=walk hl="def __next__ || raise StopIteration || return OrderWalk()"
class OrderWalk:
    def __init__(self) -> None:
        self._page = 0
        self._rows: list[str] = []

    def __iter__(self) -> "OrderWalk":
        return self

    def __next__(self) -> str:
        if not self._rows:
            self._page += 1
            self._rows = fetch(self._page)
        if not self._rows:
            raise StopIteration
        return self._rows.pop(0)


class Orders:
    def __iter__(self) -> OrderWalk:
        return OrderWalk()


print(sum(1 for order in Orders()), "orders")
```

There are **two** objects, and this is the point that is most often missed. `Orders` is the collection. `OrderWalk` is one walk through it, with a finger on the present place. Two walks at the same time have two fingers and do not disturb each other.

The `for` of Python is nothing but this pattern. `for x in orders` calls `iter(orders)` once, then `next(...)` again and again, until `StopIteration` comes. That is why the loop works with lists, files, dictionaries, and with your class.

## Let the language remember | generators | yield: hand one out, stop here, go on later

Writing `__next__` is awkward, because you must store by hand where you are. A **generator** turns this around. You write the walk as if you did it in one go, and `yield` hands out one element and *freezes the function* until somebody wants the next.

```py run after=server type as=gen hl="yield order"
from collections.abc import Iterator


def orders() -> Iterator[str]:
    page = 1
    while rows := fetch(page):
        for order in rows:
            yield order
        page += 1


for order in orders():
    if order == "order 4":
        print("found", order)
        break
```

```seq alt="The for loop asks for next. The generator loads page 1 and yields order 1, then sleeps. Orders 2 and 3 come without loading. For the fourth, it loads page 2. The loop breaks, and page 3 is never loaded."
actors: l "for loop" client, g "orders()" app, s "Server" db
l -> g: next
g -> s: page 1
s --> g: 1, 2, 3
g --> l: order 1
note g: frozen at yield
l -> g: next, next
g --> l: order 2, order 3
l -> g: next
g -> s: page 2
s --> g: 4, 5, 6
g --> l: order 4
note l: break
```

The third page was never loaded, because nobody asked for it. This is called **lazy**. The page number, the rest of the rows and the place in the loop live in the local variables of the frozen function. Compare it with `OrderWalk`: same behaviour, a third of the lines.

## Build a line of small steps | lazy pipelines | nothing happens until somebody pulls

Since a generator takes one and gives one, you can put several in a row. No list is built in between.

::: predict How many pages, and in which order?
A server with a million orders. We want the first two that are divisible by 4. What is printed, and how many pages are loaded?
```py run hl="islice"
from collections.abc import Iterator
from itertools import islice


def numbers() -> Iterator[int]:
    for page in range(1, 333_335):
        print("load page", page)
        yield from range(page * 3 - 2, page * 3 + 1)


def labels(source: Iterator[int]) -> Iterator[str]:
    for n in source:
        print("  label", n)
        yield f"order {n}"


wanted = (n for n in numbers() if n % 4 == 0)
line = labels(wanted)
print("nothing has happened yet")
print(list(islice(line, 2)))
```
---
Three pages out of 333,334. And look at the order: *not* all pages, then all labels. Each number travels through the whole line before the next one starts. `islice` at the end **pulls**, and everybody pulls at the one before.
:::

```arch alt="A line of four boxes: numbers, only every fourth, label, first two. Things travel to the right. The question for the next one travels to the left." gx=70
n: db "numbers" "a million" @0,0
f: tool "n % 4 == 0" "lets some pass" @1,0
l: tool "label" "changes each" @2,0
i: person "first two" "pulls, then stops" @3,0
i ~> l "next?" {from=b to=b}
l ~> f "next?" {from=b to=b}
f ~> n "next?" {from=b to=b}
n -> f {hot}
f -> l {hot}
l -> i {hot}
```

This gives you three things. **Constant memory**: a file of 50 GB passes through a program that holds one line at a time. **An early end**: whoever has enough stops, and the rest is never made. **No need for an end**: `itertools.count()` counts for ever, and that is no problem as long as somebody downstream stops. The price: an error in `numbers` appears only when somebody pulls, perhaps far away from the line where you built it.

Databases do the same. PostgreSQL's manual describes a **cursor** as a way to read the result of a query a few rows at a time, for example so that a large result does not fill the memory. Rust's iterators are lazy too: they do nothing until they are used, and the compiler warns if you build one and never use it.

## What bites | the traps | used once is empty, and do not change what you walk on

::: trap The second loop finds nothing
An iterator goes forward only. When it is through, it stays empty.
```py run wrong
prices = (price for price in [120, 45, 80])
print("total", sum(prices))
print("highest", max(prices, default="nothing there"))
```
No error, only a wrong answer. If a function walks **twice**, ask for a `Sequence` or an `Iterable` that can start again, and not for an `Iterator`. If you need the values several times, make a list.
:::

The other trap is to change the collection while you walk through it. The finger of the iterator points at a place, and you move the shelf.

```py error="RuntimeError" hl="del stock[dish]"
stock = {"idli": 3, "vada": 0, "dosa": 7}

for dish in stock:
    if stock[dish] == 0:
        del stock[dish]
```

A dictionary notices it and stops. A list does **not**: it skips an element without a word. Walk over a copy, `for dish in list(stock)`, or build a new collection with what you want to keep.

::: bhola Menus inside the menu
"Under *Drinks* I want *Hot* and *Cold* now. And under *Cold*, *Lassi* with its own list." The search, the price list and the printer all walk through the menu. What do they notice?
---
Nothing, if they walk with an iterator. Only the walk itself learns to go down. `yield from` hands out everything that another iterator has:

```py run as=tree hl="yield from walk(value)"
from collections.abc import Iterator

type Menu = dict[str, int | Menu]

menu: Menu = {
    "Thali": 120,
    "Drinks": {
        "Hot": {"Chai": 20, "Coffee": 30},
        "Cold": {"Lassi": 45},
    },
    "Idli": 40,
}


def walk(menu: Menu) -> Iterator[tuple[str, int]]:
    for name, value in menu.items():
        if isinstance(value, dict):
            yield from walk(value)
        else:
            yield name, value


print([name for name, price in walk(menu) if price < 50])
```
Before the change, `walk` was a plain `yield from menu.items()`. The callers have not been opened.
:::

::: draw Two ways through a tree
Draw Bhola's menu as a tree. Then write numbers on the leaves: first in the order of `walk`, then for a walk that shows **what is near the top first**. How would you write the second one?
---
```tree alt="The menu as a tree. Menu has Thali, Drinks and Idli. Drinks has Hot and Cold. Hot has Chai and Coffee, Cold has Lassi."
Menu {g}
  Thali {y}
  Drinks
    Hot
      Chai {y}
      Coffee {y}
    Cold
      Lassi {y}
  Idli {y}
```
`walk` gives Thali, Chai, Coffee, Lassi, Idli: it goes down into *Drinks* before it looks at *Idli*. That is **depth first**. Near the top first gives Thali, Idli, Chai, Coffee, Lassi: **breadth first**. It needs a queue in place of the recursion:

```py run after=tree
from collections import deque


def by_level(menu: Menu) -> Iterator[tuple[str, int]]:
    waiting = deque([menu])
    while waiting:
        for name, value in waiting.popleft().items():
            if isinstance(value, dict):
                waiting.append(value)
            else:
                yield name, value


print([name for name, _ in by_level(menu)])
```
Two walks, one tree, and the tree has no idea. This is why the walk is an object of its own and not a method that prints.
:::

::: trade How do you hand over many things?
- A list with everything | can be counted, sorted, walked twice | all of it in memory, and all of it before the first one | hundreds, or a few thousand
- An iterator | starts at once, constant memory, can stop early | once only, no length, errors come late | large, slow or endless sources
- Pages for the caller to turn | works over a network, each side stays without memory of the other | the caller has to loop | an [API](@rest-api): wrap it in an iterator on your side
- A function called for each one | the collection keeps control and can close things safely | stopping early is awkward | the walk must not be interrupted
:::

You will rarely write a class with `__next__` today. Java, C#, Go, Rust, JavaScript and Python all have the pattern built in, and Python, C# and JavaScript have `yield`. What stays useful is the thought: **give out a walk, not the shelf**.

::: quiz A function receives a generator of prices, calculates the average, and then counts how many are above it. The count is always 0. Why?
- [ ] A generator cannot be used in a function
- [x] The first pass used it up, and the second one finds nothing
- [ ] The values are in another order the second time
---
A generator is a walk, not a collection. After the average it stands at the end and stays there. The function should ask for a list, or make one from what it gets.
:::
