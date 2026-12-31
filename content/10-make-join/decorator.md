---
title: "Decorator: one more layer, same handle"
key: Decorator
lead: "Put an object around another one that has the same interface, does the same job, and adds a little before or after it. You can stack as many as you like, in any order, and the caller notices nothing."
hook: "A box, then a cloth around it, then a ribbon around the cloth. It is still carried by the same handle, and whoever carries it need not know how many layers there are."
links: "composition: hold a part, do not extend a parent; chain: the same row of objects, but there a link may stop the call; proxy: the same drawing, there to control and not to add; composite: a decorator is a group of exactly one; gateway: the layers around a whole system"
terms: "decorator = an object that wraps another one of the same interface and adds something to it; wrapper = another word for an object around an object; higher-order function = a function that takes a function or gives one back; closure = a function that remembers the variables of the place where it was made"
docs: "functools.wraps, Python documentation | https://docs.python.org/3/library/functools.html#functools.wraps; FilterOutputStream, Java SE 21 documentation | https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/io/FilterOutputStream.html; gzip, Python documentation | https://docs.python.org/3/library/gzip.html"
---
```scene alt="Three lunch boxes in a row. The first is plain. The second has a yellow cloth around it. The third has the cloth and a red ribbon. All three have the same handle. Juhi ties the ribbon."
const g=room({lamp:0}); const y=table(24,g,330,{h:34}); dabba(76,y,{k:1.05,code:'7',n:3}); arrow([112,y-40],[136,y-40],{c:'soft'}); box(150,y-62,62,60,'',{fill:'y',r:12}); dabba(181,y,{k:1.05,code:'7',n:3}); box(153,y-46,56,46,'',{fill:'y',r:8}); arrow([218,y-40],[242,y-40],{c:'soft'}); dabba(290,y,{k:1.05,code:'7',n:3}); box(262,y-46,56,46,'',{fill:'y',r:8}); line(290,y-46,290,y,{c:'r',w:7}); line(262,y-24,318,y-24,{c:'r',w:7}); circle(281,y-52,8,{fill:'r'}); circle(299,y-52,8,{fill:'r'}); juhi(408,g,{look:'l',mood:'happy',hr:[324,y-26]}); text(76,60,'box',{size:16}); text(181,60,'+ cloth',{size:16,c:'y'}); text(290,60,'+ ribbon',{size:16,c:'r'});
```

::: why
A thing that works tends to collect small wishes: count it, compress it, write it down, try it again. None of them belongs to the thing itself, and hardly any two users want the same ones. If you put them all inside, everybody carries everything. If you write a child class for each combination, you get [the exploding tree](@composition). But look at what a caller really needs: only that the calls it makes are answered. So the extra can sit **outside**, in an object that answers the same calls and passes them on. And because it answers the same calls, another one can sit around it.
:::

::: talk
bhola: The accountant wants all orders as a file.
juhi: Done.
bhola: Smaller, please. And with a check that nothing is missing. And how big is it?
juhi think: Three wishes, and tomorrow somebody wants only two of them.
:::

## The flags inside | the pain | one class, and an if for each extra

```py run wrong
import zlib


class Export:
    def __init__(self, squeeze: bool = False, count: bool = False):
        self.squeeze, self.count = squeeze, count
        self.data, self.bytes_in = b"", 0

    def write(self, piece: bytes) -> None:
        if self.count:
            self.bytes_in += len(piece)
        self.data += piece

    def close(self) -> None:
        if self.squeeze:
            self.data = zlib.compress(self.data)


out = Export(squeeze=True, count=True)
out.write(b"thali;120\n" * 1000)
out.close()
print(out.bytes_in, "in,", len(out.data), "out")
```

With two flags, there are four ways through this class, with three there are eight. Each flag is an `if` in each method. And one question has no answer: does `count` mean the bytes before squeezing or after? The class decided it. The caller cannot.

## Around, not inside | the pattern | same interface, holds one inside, adds and passes on

```class alt="Sink is the component with write and close. Memory is the concrete component. Layer is the decorator: it implements Sink and holds one Sink. Counted and Squeezed inherit from Layer."
class Report @0,0 "Report (client)"
interface Sink @1,0 "Sink (component)"
+ write(piece: bytes)
+ close()
class Memory @0,1 "Memory (concrete component)"
+ write(piece)
+ close()
class Layer @2,1 "Layer (decorator)"
- inner: Sink
+ write(piece)
+ close()
class Counted @1.4,2
+ size: int
+ write(piece)
class Squeezed @2.6,2
+ write(piece)
+ close()
Report --> Sink "writes to"
Memory ..|> Sink
Layer ..|> Sink
Layer o-- Sink "inner" {b=1 from=t to=r}
Counted --|> Layer
Squeezed --|> Layer
```

`Layer` is a `Sink` **and has** a `Sink`. These two lines are the whole pattern: *is* one, so that it fits everywhere, *has* one, so that the work gets done.

```py run as=layers type hl="self._inner.write(piece) || self._inner.close() || self._z.flush()"
import zlib
from typing import Protocol


class Sink(Protocol):
    def write(self, piece: bytes) -> None: ...
    def close(self) -> None: ...


class Memory:
    def __init__(self) -> None:
        self.data = b""

    def write(self, piece: bytes) -> None:
        self.data += piece

    def close(self) -> None:
        print("stored", len(self.data), "bytes")


class Layer:
    """Passes everything on. Children add their part."""

    def __init__(self, inner: Sink) -> None:
        self._inner = inner

    def write(self, piece: bytes) -> None:
        self._inner.write(piece)

    def close(self) -> None:
        self._inner.close()


class Counted(Layer):
    size = 0

    def write(self, piece: bytes) -> None:
        self.size += len(piece)
        super().write(piece)


class Squeezed(Layer):
    def __init__(self, inner: Sink) -> None:
        super().__init__(inner)
        self._z = zlib.compressobj()

    def write(self, piece: bytes) -> None:
        super().write(self._z.compress(piece))

    def close(self) -> None:
        super().write(self._z.flush())
        super().close()


def report(out: Sink) -> None:
    for _ in range(1000):
        out.write(b"thali;120\n")
    out.close()


report(Memory())
report(Squeezed(Memory()))
```

`report` has not changed and does not know. Look at `close` in `Squeezed`. A compressor holds back data until it is worth packing, so at the end there is a rest inside. The layer must hand out its rest **first** and close the inner one **afterwards**. A decorator has to fit **every** method of the interface, also the dull ones. Most bugs in decorators are in `close`.

```seq alt="Report writes a piece to Squeezed, which keeps it. After many pieces it writes a packed block to Memory. On close, Squeezed first writes the rest to Memory and then closes it."
actors: r "Report" client, s "Squeezed" app, m "Memory" db
r -> s: write(piece)
note s: keeps it, packs later
r -> s: write(piece) ...
s -> m: write(packed)
r -> s: close()
s -> m: write(the rest)
s -> m: close()
m --> s: stored
s --> r: done
```

## The order is part of the meaning | the order | the outer layer sees it first

::: predict Two numbers from the same file
We put a counter outside the squeezer and another one inside. The report is 1000 lines of 10 bytes. Which one shows 10000? Which number do you need for the bill of the storage company?
```py run after=layers hl="Counted(Squeezed(inside))"
inside = Counted(Memory())
outside = Counted(Squeezed(inside))
report(outside)
print("outside:", outside.size, " inside:", inside.size)
```
---
The outer one, because it sees the data first, before they are packed. The storage company counts what arrives, so you need the inner one. With flags this question could not even be asked. With layers, you answer it by the **place** of the layer.
:::

Sometimes only one order is right. Encrypted data look like noise, and noise cannot be packed. So first squeeze, then encrypt:

```py run after=layers hl="Squeezed(Scrambled || Scrambled(Squeezed"
import random


class Scrambled(Layer):
    """A toy to show the order. NOT real encryption."""

    def __init__(self, inner: Sink) -> None:
        super().__init__(inner)
        self._noise = random.Random(7)

    def write(self, piece: bytes) -> None:
        noise = self._noise.randbytes(len(piece))
        super().write(bytes(a ^ b for a, b in zip(piece, noise)))


report(Squeezed(Scrambled(Memory())))
report(Scrambled(Squeezed(Memory())))
```

The first line squeezes first. The second scrambles first, and its result is even a little larger than the 10000 bytes that went in. Nothing warns you: both are legal stacks. So give a stack with a fixed order a name, for example a function `packed_and_locked(sink)`, and let nobody build it by hand. (Security people add a warning: if a stranger can slip their own text into the data, the packed *length* can betray a secret. Then do not pack at all.)

## Python's @ is the same idea | functions | a function goes in, one with the same calls comes out

In a language where functions are values, a layer can be a function around a function. Python has a sign for it:

```py run hl="def retry[ || @wraps(work) || @retry(times=3)"
from collections.abc import Callable
from functools import wraps


def retry[**P, R](
    times: int,
) -> Callable[[Callable[P, R]], Callable[P, R]]:
    def around(work: Callable[P, R]) -> Callable[P, R]:
        @wraps(work)
        def again(*args: P.args, **kwargs: P.kwargs) -> R:
            for left in range(times - 1, 0, -1):
                try:
                    return work(*args, **kwargs)
                except TimeoutError:
                    print("  no answer, tries left:", left)
            return work(*args, **kwargs)

        return again

    return around


answers = iter([TimeoutError(), TimeoutError(), "11 minutes"])


@retry(times=3)
def ask_map(street: str) -> str:
    """Asks the map company."""
    answer = next(answers)
    if isinstance(answer, TimeoutError):
        raise answer
    return f"{street}: {answer}"


print(ask_map("Hill Road"))
print(ask_map.__name__, "|", ask_map.__doc__)
```

Read `@retry(times=3)` as `ask_map = retry(times=3)(ask_map)`. Three functions sit in each other because there are three moments: the settings (`times`), the wrapping (`work`), and each call (`args`). This is a favourite question in Python interviews.

`wraps` copies the name and the text of the inner function to the outer one. Without it, every wrapped function in your logs would be called `again`. It also keeps the original in `__wrapped__`.

One difference to the pattern in the book: `@` wraps **once, for all**, at the moment the function is defined. Objects are wrapped one by one, while the program runs: this export squeezed, that one not.

## What a layer cannot do | the limits | inner calls, identity, and methods of its own

::: gadbad The calls that nobody counted
`Kitchen` has `cook` and `cook_all`, and `cook_all` calls `self.cook`. Around it sits a layer that counts. We cook three dishes with `cook_all`. What does the counter say?
---
```py run wrong hl="self.cook(dish)"
class Kitchen:
    def cook(self, dish: str) -> None: ...

    def cook_all(self, dishes: list[str]) -> None:
        for dish in dishes:
            self.cook(dish)


class CountedKitchen:
    def __init__(self, inner: Kitchen) -> None:
        self._inner, self.count = inner, 0

    def cook(self, dish: str) -> None:
        self.count += 1
        self._inner.cook(dish)

    def cook_all(self, dishes: list[str]) -> None:
        self._inner.cook_all(dishes)


kitchen = CountedKitchen(Kitchen())
kitchen.cook_all(["thali", "dosa", "idli"])
print(kitchen.count)
```
Zero. `self` in the inner object is the **inner** object. It does not know that something stands around it. With inheritance it was the opposite: there the child was called *too often*. A layer sees only what comes from **outside**. So count in `cook_all` too, or cut the interface so that there is one method that all pass through.
:::

Two more limits. **Identity**: a wrapped object is another object. `isinstance(x, Memory)` is false, `x is original` is false. Code that asks for the class instead of the interface breaks as soon as you wrap something. **Extra methods**: `Counted` has `size`, but once `Squeezed` stands around it, nobody can reach it from outside. That is why the example kept the name `inside`.

In the wild you find the pattern where data flow. Java's `FilterOutputStream` is the `Layer` of its library: it passes all calls to the underlying stream, and children override what they need. Its `close` first flushes and then closes the inner one, as ours does. Python's `gzip.GzipFile(fileobj=...)` wraps any file and is written to like a file. (Its `close` does **not** close the inner file. The manual says so, because you may want to go on writing there. Read it before you trust it.)

::: bhola Only for the big ones
"The accountant can open packed files. But for the small ones it is silly!" Squeeze only if more than 500 bytes come in, and leave `Squeezed`, `Memory` and `report` alone.
---
```py run after=layers hl="class WhenLarge"
class WhenLarge(Layer):
    """Chooses the layer when it knows enough."""

    def __init__(self, plain: Sink, limit: int) -> None:
        super().__init__(plain)
        self._first, self._limit = b"", limit
        self._decided = False

    def write(self, piece: bytes) -> None:
        if self._decided:
            return super().write(piece)
        self._first += piece
        if len(self._first) > self._limit:
            self._decided = True
            self._inner = Squeezed(self._inner)
            super().write(self._first)

    def close(self) -> None:
        if not self._decided:
            super().write(self._first)
        super().close()


report(WhenLarge(Memory(), limit=500))
small = WhenLarge(Memory(), limit=500)
small.write(b"idli;40\n")
small.close()
```
One new layer. It waits, decides, and then puts another layer inside itself. That is possible because the inside can be exchanged while the program runs, and an inherited parent cannot.
:::

::: trade How do you add something to a thing?
- A flag inside | all in one place | an `if` in each method, one fixed order | one or two extras that everybody understands
- A child class | short, sees the inner calls too | one class for each combination | a single extra, a parent made to be extended
- A decorator | any combination, any order, added while running | many small objects, long stack traces, inner calls escape it | extras that are independent, narrow interfaces
- A function around a function | almost no code | for the whole program at once, one function each | logging, retries, limits on calls
:::

::: trap An interface with thirty methods
A layer must pass on every method that it does not change. With `write` and `close` that is a pleasure. With thirty methods it is thirty lines that say nothing, and the day a thirty-first comes, all layers are broken. Decorators need [small interfaces](@isp). If yours is large, first cut it.
:::

::: draw The price of a gift box
A box costs ₹100. A ribbon adds ₹5, a card adds ₹15, and a *festival* layer takes 10% off **everything inside it**. All have `price()` and `text()`. Draw the objects for: festival around card around ribbon around box. What is the price? And what is it if the festival sits between card and ribbon?
---
```class alt="Four objects in a row: festival holds card, card holds ribbon, ribbon holds box."
object f @0,0 "f : Festival"
price = 108
object c @1,0 "c : Card"
price = 120
object r @2,0 "r : Ribbon"
price = 105
object b @3,0 "b : Box"
price = 100
f --> c "inner"
c --> r "inner"
r --> b "inner"
```
Festival outside: 100 + 5 = 105, + 15 = 120, minus 10% is **₹108**. Festival inside the card: 105 minus 10% is 94.50, + 15 is **₹109.50**. The card was not reduced. The order is a decision of the business, so ask Bhola, and write a test with his answer. In the [composition](@composition) lesson the ribbon was a word in a list. That is still better as long as an extra only has a price: layers are for extras that **do** something.
:::

::: quiz What makes it possible to put a second decorator around the first?
- [ ] The decorator inherits from the class that it wraps
- [x] The decorator has the same interface as the thing inside it
- [ ] The inner object knows its decorator and can call it
---
Whoever accepts a `Sink` accepts a wrapped `Sink`, and that includes the next decorator. The inner object must not know anything about its layers. That is also why its own inner calls escape them.
:::
