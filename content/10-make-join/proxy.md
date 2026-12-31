---
title: "Proxy: the one who stands at the door"
key: Proxy
lead: "An object with the same interface as the real one, which stands before it and decides: now or later, you or not you, here or far away, again or from memory. The caller believes that it talks to the real thing."
hook: "Bhola asks for the photo wall. The one at the door knows how many photos there are and how large, and opens the heavy cupboard only when somebody really wants to see one."
links: "decorator: the same drawing, but it adds to the work, a proxy decides whether there is work; adapter: changes the shape, a proxy keeps it; caching: one of the four reasons for a proxy; load-balancing: a reverse proxy is this idea as a machine; rpc-graphql: the stub that a remote call hides behind"
terms: "proxy = an object with the same interface as another, which controls the way to it; virtual proxy = makes or loads the real object only when it is needed; protection proxy = checks who asks before it passes the call on; remote proxy = stands here for an object in another process or on another machine; lazy loading = fetch something at the moment of its first use; N+1 problem = one query for a list and then one more for each of its N rows"
docs: "Relationship loading, SQLAlchemy documentation | https://docs.sqlalchemy.org/orm/queryguide/relationships.html; A Note on Distributed Computing, Waldo, Wyant, Wollrath and Kendall, 1994 | https://waldo.scholars.harvard.edu/publications/note-distributed-computing; types.MappingProxyType, Python documentation | https://docs.python.org/3/library/types.html#types.MappingProxyType; xmlrpc.client, Python documentation | https://docs.python.org/3/library/xmlrpc.client.html"
---
```scene alt="A small green figure stands at the wall with a list in its hand. Bhola asks for the photos. Behind the wall stands a huge steel cupboard full of photos."
const g=room({lamp:0}); box(262,16,14,g-16,'',{fill:'wood',r:2}); bhola(66,g,{look:'r',mood:'happy',pose:'give',say:'The photos?'}); hands(196,g,{n:1,look:'l',mood:'calm'}); paper(130,g-74,38,46,3); box(296,30,166,g-30,'',{fill:'steel',r:6}); for(let i=0;i<4;i++)for(let j=0;j<3;j++){box(308+i*37,42+j*50,31,42,'',{fill:['y','b','g','o','v','r','m'][(i*3+j*2)%7],r:3});} box(296,g-24,166,18,'4 GB',{fill:'dark',size:14,r:3});
```

::: why
To *talk about* a thing is cheap. To *have* it can be expensive, forbidden or far away. A page that lists a thousand photos needs a thousand names and sizes, but only the three on the screen must be loaded. A recipe may be known to exist, and still not everybody may read it. The caller should not carry these worries, because then every caller carries them, and one of them forgets. And the real object should not carry them either: a photo knows nothing about who may look. So the decision lives **between** the two, in an object that looks like the real one from outside.
:::

::: talk
bhola: Why does the page need eight seconds?
juhi: It loads all thousand photos.
bhola: But I see three!
juhi: Nobody told the page.
:::

## All of them, to show three | the pain | the caller pays for what it never uses

```py run as=photos wrong hl="self.data = disk.read(name)"
class Disk:
    reads = 0

    def read(self, name: str) -> bytes:
        self.reads += 1
        return name.encode() * 1000


disk = Disk()


class RealPhoto:
    def __init__(self, name: str) -> None:
        self.name = name
        self.data = disk.read(name)

    def show(self) -> str:
        return f"[{self.name}, {len(self.data)} bytes]"


wall = [RealPhoto(f"kitchen {n}") for n in range(1000)]
for photo in wall[:3]:
    photo.show()
print(disk.reads, "photos read, 3 shown")
```

You could move the loading out: `if photo.data is None: photo.load()` before each use. Then each caller has to remember it, and the class has a state in which it does not work.

## Same face, and a decision behind it | the pattern | the proxy holds the way to the real one

```class alt="Page points to the interface Photo, the subject. RealPhoto and LazyPhoto implement it. LazyPhoto holds a RealPhoto, or nothing yet."
class Page @0,0 "Page (client)"
interface Photo @1,0 "Photo (subject)"
+ name: str
+ show() -> str
class RealPhoto @2,1 "RealPhoto (real subject)"
+ name: str
- data: bytes
+ show() -> str
class LazyPhoto @0,1 "LazyPhoto (proxy)" {c=y}
+ name: str
- real: RealPhoto | None
+ show() -> str
Page --> Photo "shows"
RealPhoto ..|> Photo
LazyPhoto ..|> Photo
LazyPhoto --> RealPhoto "makes and keeps" {b=0..1}
```

```py run after=photos as=lazy type hl="self._real: RealPhoto | None = None || if self._real is None || return self._real.show()"
from typing import Protocol


class Photo(Protocol):
    name: str

    def show(self) -> str: ...


class LazyPhoto:
    def __init__(self, name: str) -> None:
        self.name = name
        self._real: RealPhoto | None = None

    def show(self) -> str:
        if self._real is None:
            self._real = RealPhoto(self.name)
        return self._real.show()


disk.reads = 0
names = [f"kitchen {n}" for n in range(1000)]
photos: list[Photo] = [LazyPhoto(name) for name in names]
print(photos[7].name, "|", disk.reads, "read")
for _ in range(2):
    for each in photos[:3]:
        each.show()
print(disk.reads, "read after showing three photos twice")
```

```seq alt="The page asks for the name, and the proxy answers by itself. The first show makes the proxy load the real photo and pass the call on. The second show goes straight to the photo that is there."
actors: p "Page" client, l "LazyPhoto" gate, r "RealPhoto" app, d "Disk" db
p -> l: name
l --> p: kitchen 7
note l: no need to load
p -> l: show()
l -> r: make it
r -> d: read
d --> r: bytes
l -> r: show()
r --> l: picture
l --> p: picture
p -> l: show(), again
l -> r: show()
r --> l: picture
l --> p: picture
```

The page has not changed. What the proxy knows by itself, it answers by itself. The rest it passes on, **when it decides to**. That sentence is the difference to a [decorator](@decorator), whose drawing is nearly the same.

## Four reasons for a doorkeeper | four kinds | later, may you?, far away, already here

```arch gx=60 gy=30 alt="In the middle the client and the proxy. Behind the proxy four reasons: later, load when needed; may you, check who asks; far away, send it over the network; already here, answer from memory."
c: client "Caller" @0,1.5
p: gate "Proxy" "same interface" @1,1.5 {c=y}
v: blob "Later" "virtual: load it\nwhen it is needed" @2.4,0
s: auth "May you?" "protection: check\nwho asks" @2.4,1
r: ext "Far away" "remote: send it\nover the network" @2.4,2
k: cache "Already here" "caching: answer\nfrom memory" @2.4,3
c -> p
p -> v
p -> s
p -> r
p -> k
```

(The book names the first three. Its fourth is the *smart reference*, which does some bookkeeping at each use, for example it counts how many still need the object. The one that answers from memory came later.)

**Later** you have seen. **May you?** Python has a small ready one. A `MappingProxyType` is a dictionary that you may read and not change, and it stays up to date with the original:

```py error="TypeError" hl="MappingProxyType(prices) || shown["thali"] = 1"
from types import MappingProxyType

prices = {"thali": 120}
shown = MappingProxyType(prices)

prices["dosa"] = 80
print(shown["dosa"], len(shown))
shown["thali"] = 1
```

You hand out `shown`, and nobody outside can change your prices. (In a real application, check rights on the server, not only in an object: whoever has the program can reach the original.)

**Far away.** Python's standard library contains a complete example, which is old and rarely used today, but very clear. `ServerProxy` is an object whose methods do not exist here. Each call becomes a message to a server:

```py run notype hl="shop = ServerProxy || shop.price("thali", 2)"
from threading import Thread
from xmlrpc.client import ServerProxy
from xmlrpc.server import SimpleXMLRPCServer


def price(dish: str, count: int) -> int:
    return {"thali": 120, "dosa": 80}[dish] * count


server = SimpleXMLRPCServer(("127.0.0.1", 0), logRequests=False)
server.register_function(price)
Thread(target=server.serve_forever, daemon=True).start()

host, port = server.server_address[:2]
shop = ServerProxy(f"http://127.0.0.1:{port}")
print(shop.price("thali", 2))

server.shutdown()
server.server_close()
try:
    shop.price("thali", 2)
except OSError as error:
    print("the same line, now:", type(error).__name__)
```

The line `shop.price("thali", 2)` looks like any call. That is the beauty and the danger. The modern form are the generated *stubs* of [gRPC](@rpc-graphql).

::: trap A far thing that looks near
In 1994 four engineers at Sun wrote a paper against exactly this. A remote object must not be treated like a local one, they said, for four reasons: the call is **slower** by four to five powers of ten, you cannot share **memory**, one side can **fail** while the other lives, and calls arrive **at the same time**. So a remote proxy should have the same *shape* but not hide the *fact*. Let its name say it, give it a time limit, let it raise an error of its own kind, and offer calls that do much at once: `prices(["thali", "dosa"])` and not twenty times `price(...)`.
:::

## The price of not telling | what it hides | a small word in the code, a query behind it

::: predict How many questions to the database?
Fifty orders are on a page. Each has a customer, and the customer is loaded lazily, through a proxy, as many database libraries do. How many queries does this loop send?
```py run wrong hl="order.customer.name"
from functools import cached_property

queries: list[str] = []


def ask(sql: str) -> str:
    queries.append(sql)
    return "Asha"


class Customer:
    def __init__(self, number: int) -> None:
        self.number = number

    @cached_property
    def name(self) -> str:
        return ask(f"select name ... where id={self.number}")


class Order:
    def __init__(self, number: int) -> None:
        self.customer = Customer(number)


ask("select * from orders limit 50")
orders = [Order(n) for n in range(50)]
lines = [f"for {order.customer.name}" for order in orders]
print(len(lines), "lines,", len(queries), "queries")
```
---
**51 queries.** One for the list, and one for **each** row: the **N+1 problem**. If a query takes 2 ms there and back (an assumption), the page waits more than 100 ms for something that one query with a join does in a few. The word `order.customer.name` shows nothing of it. SQLAlchemy, a widely used library, describes this problem in its manual, and offers two cures: load the customers together with the orders (*eager loading*), or let a lazy access **raise an error**, so that you notice it in the test.
:::

So being lazy is no virtue in itself. It wins if most things are never used. It loses if all of them are. And it moves the moment of the error: a photo that is missing is now noticed when you look at it, not when you build the page.

## One proxy for everything | lighter | __getattr__ passes on whatever comes

Writing each method twice is dull. Python can catch all names that an object does not have:

```py run notype as=any hl="def __getattr__(self, name)"
class Watched:
    """Passes everything on, and writes down what was used."""

    def __init__(self, real, log):
        self._real, self._log = real, log

    def __getattr__(self, name):
        self._log.append(name)
        return getattr(self._real, name)


log = []
menu = Watched(["thali", "dosa"], log)
menu.append("idli")
print(menu.index("idli"), log)
```

Five lines, for any object. Test tools and libraries for remote calls work like this. What you lose: no type checker and no editor knows the methods any more, and there is a hole.

::: gadbad The list that has no length
Gadbad smiles and types `len(menu)`. There are three dishes in it. What comes out?
---
```py notype after=any error="TypeError" hl="len(menu)"
print(menu.__len__())
print(len(menu))
```
Asked by name, it works. Asked with `len`, it fails. Python looks for the special methods (`__len__`, `__iter__`, `__eq__`, `+`, `[]`) on the **class** and not on the object, so they never reach `__getattr__`. Whoever writes a general proxy has to write each of them by hand. It is one more reason to prefer the small, honest proxy with three methods and a [narrow interface](@isp).
:::

::: bhola My garam masala
"Photos of the recipes are on the wall too now. **Mine** only I may see. The others see: *family secret*." The page and `RealPhoto` and `LazyPhoto` stay as they are.
---
```py run after=lazy hl="class Secret"
class Secret:
    def __init__(self, inner: Photo, owner: str, viewer: str) -> None:
        self.name = inner.name
        self._inner, self._allowed = inner, owner == viewer

    def show(self) -> str:
        if not self._allowed:
            return "family secret"
        return self._inner.show()


disk.reads = 0
recipe = LazyPhoto("garam masala")
for viewer in ("Juhi", "Bhola"):
    secret = Secret(recipe, owner="Bhola", viewer=viewer)
    print(f"{viewer}: {secret.show()}, {disk.reads} read")
```
A second proxy before the first. For Juhi the photo was **not even loaded**, because the question *may you?* comes before the question *load it?* If you put them the other way round, it would still look right on the screen, and it would cost a read, and in a worse case it would leave the secret in a log. Check first, then fetch.
:::

::: trade Something expensive or delicate. Where does the decision live?
- In the caller | visible, no extra class | every caller has to remember it | one caller
- In the object itself | one class | the object knows about loading, rights and networks | a single lazy value: `cached_property`
- In a proxy | caller and object stay clean, can be stacked | the cost is invisible where it arises | many callers, one real reason
- As a machine in the network | works for any language | one more hop and one more thing to operate | [gateways](@gateway), [balancers](@load-balancing), [CDNs](@cdn)
:::

## All seven that join | the difference | shape, number, reason

You now know all seven patterns that fit objects together. In drawings they look alike. Three questions tell them apart:

| Pattern | Shape outside, compared with inside | How many inside | Because |
| --- | --- | --- | --- |
| [Adapter](@adapter) | another one, given by the client | one | it does not fit |
| [Bridge](@bridge) | bigger operations | one, of a second family | both sides grow |
| [Composite](@composite) | the same | many | a group should act like one |
| [Decorator](@decorator) | the same | one | add something |
| [Facade](@facade) | a smaller one, freely chosen | several different ones | too much to know |
| [Flyweight](@flyweight) | does not matter | shared by many | memory |
| Proxy | the same | one, or none yet | decide about the access |

::: draw The kitchen that is asked too often
`Weather.at(place) -> Forecast` calls a service that costs money for each question. Three parts of Dabba ask for the same city every few seconds. Forecasts are good for 10 minutes. Draw the classes, then the sequence for two questions within a minute, and a third one after a quarter of an hour. What does the proxy have to remember?
---
```seq alt="A route planner asks for Mumbai: the proxy asks the service and remembers the answer with the time. The menu asks one minute later: answered from memory. After 15 minutes the answer is too old and the service is asked again."
actors: a "Routes" client, b "Menu" client, p "CachedWeather" cache, w "WeatherService" ext
a -> p: at(Mumbai)
p -> w: at(Mumbai)
w --> p: rain
p --> a: rain
b -> p: at(Mumbai)
p --> b: rain, from memory
... 15 minutes later
a -> p: at(Mumbai)
note p: too old
p -> w: at(Mumbai)
w --> p: dry
p --> a: dry
```
The forecast **and** the time at which it was fetched, for each place. And a clock that comes [from outside](@testable), otherwise the test needs a quarter of an hour. `CachedWeather` implements the same interface as the service. Is it a decorator or a proxy? It decides whether the real one gets asked, so: proxy. If your colleague calls it a caching decorator, both of you will still build the same thing.
:::

::: quiz A class stands before `Printer` with the same interface. Which behaviour makes it a proxy and not a decorator?
- [ ] It prints a frame around each page
- [ ] It counts the pages and passes all of them on
- [x] It passes a job on only if the person has pages left this month
---
It controls the access: a job may never reach the printer. The frame and the counter add something to a job that always arrives. In practice the border is soft, and the reason you give matters more than the name.
:::
