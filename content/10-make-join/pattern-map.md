---
title: "The map of patterns"
key: Pattern map
lead: "A design pattern is a problem that keeps coming back, together with a solution that has worked before and a name for both. There are 23 famous ones. Here they are on one map, with the way to find the one you need, and the way to notice that you need none."
hook: "Every tool on the wall has its place and its name. Gadbad has learned one tool, and since then everything looks like a nail."
links: "composition: most of the 23 patterns are parts instead of family trees; smells: the pain comes first, the pattern second; interfaces: the piece that nearly all patterns share; dry-kiss-yagni: why a pattern too early costs more than none; patterns-together: how several of them live in one program; tradeoffs: the same habit of asking for the price, for whole systems"
terms: "design pattern = a named solution to a design problem that keeps coming back, with its price; Gang of Four (GoF) = Gamma, Helm, Johnson and Vlissides, authors of the book Design Patterns from 1994; creational = patterns about making objects; structural = patterns about fitting objects together; behavioural = patterns about sharing out work; intent = the problem that a pattern solves, which tells it apart from others with the same drawing"
docs: "Design Patterns: Elements of Reusable Object-Oriented Software, the publisher's page | https://www.informit.com/store/design-patterns-elements-of-reusable-object-oriented-9780201633610; Design Patterns 15 Years Later, an interview with Gamma, Helm and Johnson, 2009 | https://www.informit.com/articles/article.aspx?p=1404056; Design Patterns in Dynamic Languages, Peter Norvig, 1998 | https://norvig.com/design-patterns/design-patterns.pdf"
---
```scene alt="On the wall hangs a board with three rows of tools, labelled make, join and act. Juhi points at it. On the right Gadbad swings a huge hammer over an egg in an egg cup."
const g=room({lamp:0}); box(22,34,196,132,'',{fill:'wood',r:6}); [['make','b',3],['join','g',4],['act','v',5]].forEach(([w,c,n],i)=>{const y=44+i*40; box(30,y,50,32,w,{fill:c,size:14}); for(let k=0;k<n;k++) box(90+k*24,y+4,17,24,'',{fill:'steel',r:3});}); juhi(258,g,{look:'l',mood:'happy',pose:'point'}); gadbad(352,g,{look:'r',mood:'laugh',k:1.15,hr:[392,166]}); line(390,172,414,112,{c:'wood',w:7}); box(388,88,54,28,'',{fill:'steel',r:4}); path('M424 230 L430 206 H452 L458 230 Z',{fill:'b'}); path('M429 206 C427 178 455 178 453 206 Z',{fill:'paper'});
```

::: why
Software is built from very few pieces: objects, references between them, and calls. With so few pieces, the same knots appear in a bank, in a game and in a kitchen. *This part is fixed and that part changes. This thing has the wrong shape. Many must hear about one event.* Whoever solved such a knot once can solve it again, but cannot easily **hand it on**, because the solution is spread over five classes. A name fixes that. When two people know the word *adapter*, one word replaces ten minutes at the whiteboard.
:::

::: talk
bhola: How many of these do I have to buy?
juhi: None. You come to me with a pain, and I look on the map.
gadbad grin: I have built in all 23. You are welcome.
juhi shock: Where was the pain?
gadbad laugh: It is there now!
:::

## A name, a problem, a solution, a price | what it is | a problem that returns, a known answer, a price

In 1994 Erich Gamma, Richard Helm, Ralph Johnson and John Vlissides published *Design Patterns*. People call the four the **Gang of Four**, or **GoF**. They did not invent the 23 patterns in it. They found them in existing programs and wrote them down. A pattern has four parts, and if you can say all four, you know it:

1. A **name**, so that you can talk about it.
2. A **problem**, and the situation in which it hurts.
3. A **solution**: which objects there are, and who knows whom.
4. The **price**: what gets worse when you use it.

And a pattern is **not** four other things. It is not code that you copy: two adapters may share no line. It is not a library. It is not a rule that must be kept, such as a principle. And it is not a goal: nobody was ever paid for the number of patterns in a program.

You have used several of them before you knew their names:

```py run hl="key=len || iter(menu) || gzip.GzipFile || TestSuite"
import gzip
import io
import unittest

menu = ["thali", "dosa", "pav bhaji"]

# Strategy: the sorting is fixed, the rule is handed in
print(sorted(menu, key=len))

# Iterator: walk through it without knowing how it is stored
walk = iter(menu)
print(next(walk), next(walk))

# Decorator: a file around a file, and both have write()
raw = io.BytesIO()
with gzip.GzipFile(fileobj=raw, mode="wb") as packed:
    packed.write(b"thali " * 100)
print(len(raw.getvalue()), "bytes instead of", 600)

# Composite: a group of tests can be used like one test
test = unittest.FunctionTestCase(lambda: None)
morning = unittest.TestSuite([test, test])
whole_day = unittest.TestSuite([morning, test])
print(test.countTestCases(), whole_day.countTestCases())
```

## Three families | the families | make objects, join objects, share out work

The book sorts the patterns by what they are about. **Creational** patterns make objects, **structural** patterns join them, **behavioural** patterns decide who does what.

```arch gx=26 gy=26 alt="All 23 patterns on one map. Five make objects, seven join objects, eleven share out the work. Factory Method, Adapter, Composite, Decorator, Facade, Proxy, Strategy, State, Observer, Command and Iterator are yellow, because you will meet them most."
group "Make: creational, 5" : fm af bu pr si
group "Join: structural, 7" : ad br co de fa fl px
group "Act: behavioural, 11" : sg st tm ob ch cm md it vi me in
fm: step "Factory\nMethod" @0,0 {c=y}
af: step "Abstract\nFactory" @1,0 {c=b}
bu: step "Builder" @2,0 {c=b}
pr: step "Prototype" @3,0 {c=b}
si: step "Singleton" @4,0 {c=b}
ad: step "Adapter" @0,1.35 {c=y}
br: step "Bridge" @1,1.35 {c=b}
co: step "Composite" @2,1.35 {c=y}
de: step "Decorator" @3,1.35 {c=y}
fa: step "Facade" @0,2.2 {c=y}
fl: step "Flyweight" @1,2.2 {c=b}
px: step "Proxy" @2,2.2 {c=y}
sg: step "Strategy" @0,3.65 {c=y}
st: step "State" @1,3.65 {c=y}
tm: step "Template\nMethod" @2,3.65 {c=b}
ob: step "Observer" @3,3.65 {c=y}
ch: step "Chain of\nResponsib." @4,3.65 {c=b}
cm: step "Command" @0,4.6 {c=y}
md: step "Mediator" @1,4.6 {c=b}
it: step "Iterator" @2,4.6 {c=y}
vi: step "Visitor" @3,4.6 {c=b}
me: step "Memento" @4,4.6 {c=b}
in: step "Interpreter" @0,5.45 {c=b}
```

The yellow ones are my choice: learn these eleven first, because you meet them in ordinary code and in interviews. The borders are not sacred. In an interview in 2009 the authors told how they had tried to sort them again. In that draft the first group is called *Core*, for the ones that matter most, and Flyweight and Interpreter move to a separate corner.

## 23 problems in one line each | the table | find the sentence that sounds like your pain

Read the middle column only. When a sentence sounds like your day at work, follow the link.

| Pattern | Your problem | In Python it is often |
| --- | --- | --- |
| [Factory Method](@factory-method) | This code should make an object without knowing which class | a function or a class handed in |
| [Abstract Factory](@abstract-factory) | Several objects must match, and the whole set gets swapped | a module, or an object with some functions |
| [Builder](@builder) | An object needs many parts, and half-finished ones must not escape | named arguments with defaults |
| [Prototype](@prototype) | I have a good example and want a hundred like it | `copy.replace`, `copy.deepcopy` |
| [Singleton](@singleton) | There must be one, and everybody has to find it | a module, better: one object passed on |
| [Adapter](@adapter) | It does what I need, but its shape is wrong | a small function |
| [Bridge](@bridge) | Two things vary, and I am writing a class for each pair | one object inside another |
| [Composite](@composite) | A thing and a group of things should be used the same way | a list inside an object of the same type |
| [Decorator](@decorator) | Add something around it, sometimes several things, without opening it | a function around a function, `@` |
| [Facade](@facade) | To do one ordinary thing I have to know six classes | a function in a module |
| [Flyweight](@flyweight) | A million objects that are nearly the same fill the memory | a dictionary or a cache of frozen values |
| [Proxy](@proxy) | Something must stand before the object: later, from afar, or not at all | `__getattr__`, a property |
| [Strategy](@strategy) | One step can be done in several ways | a function handed in |
| [State](@state) | What is allowed depends on what has happened | an enum and a table |
| [Template Method](@template-method) | The recipe is fixed, two steps in it differ | functions for the gaps |
| [Observer](@observer) | When this happens, others want to know | a list of functions |
| [Chain of Responsibility](@chain) | Somebody can handle it, I do not know who | a loop over functions |
| [Command](@command) | Do it later, write it down, or undo it | a function, or a frozen dataclass |
| [Mediator](@mediator) | Everybody talks to everybody | one object in the middle |
| [Iterator](@iterator) | Walk through it without knowing how it is built | a generator, `yield` |
| [Visitor](@visitor) | New questions for a fixed set of classes | `match` |
| [Memento](@memento) | Go back to how it was | a frozen copy |
| [Interpreter](@interpreter) | Understand a small language | a tree of small objects |

The right column is not an accident. In 1996 Peter Norvig looked at the 23 in Lisp and Dylan and found that **16 of them** became clearly simpler there than in C++, at least in some of their uses, or could not be seen any more. The reason: in these languages, classes and functions are values that you can pass around. That is true for Python, JavaScript and Go functions too. The problem never goes away. The amount of code does.

## Ask for the pain, not for the pattern | how to find one | where does it hurt, and what will change?

Two questions lead you to most patterns. **What hurts** when I read or change this? And **what will change next**, while the rest stays? The pattern puts a border between the two.

::: sim patterns Find a pattern by its problem
Take something from your own code that annoys you, and answer the questions. Then try "Put something around an object" and compare the two answers.
:::

::: bhola One day, three wishes
Which pattern does each wish smell of? Use the table.

1. "The new payment company is cheaper. But their calls look completely different from the old ones!"
2. "When a box is delivered, the kitchen, the customer and the accountant want to know."
3. "A party menu is made of menus. And I want the price of the whole thing, like for one dish."
---
1. It works, but the shape is wrong: **Adapter**. Only one new class knows the calls of the new company.
2. One event, many who care, and next month one more: **Observer**.
3. A group that is used like a single thing: **Composite**.

Notice the order. The wish came first. If you heard "let us use Observer" before you heard who wants to know what, be careful.
:::

## Same drawing, different reason | intent | the drawing shows how, only the intent tells which

Here is a trap for everybody who learns patterns from drawings. This is one drawing:

```class alt="A Client points to an interface Thing. Real implements it. Around implements it too, and holds another Thing."
class Client @0,0
interface Thing @1,0
+ do(work)
class Real @0.4,1
+ do(work)
class Around @1.8,1 {c=y}
- inner: Thing
+ do(work)
Client --> Thing
Real ..|> Thing
Around ..|> Thing
Around o-- Thing "holds" {from=r to=r}
```

What is it? If `Around` adds a duty, such as a ribbon or a log line, it is a **Decorator**. If it decides whether and when the real one is reached, it is a **Proxy**. If it holds *many* things, it is a **Composite**. And two others look like twins in the same way: [Strategy](@strategy) and [State](@state).

So never name a pattern by its boxes. Name it by the sentence *"we did this because ..."*.

::: predict Which one is it?
A class `SafeKitchen` has the same method `cook(dish)` as `Kitchen` and holds a `Kitchen`. It passes the call on only when the person who asks is on the list of cooks. Decorator or proxy?
---
**Proxy**: it controls the way to the kitchen, and the call may never arrive. Suppose it always passed the call on and wrote the dish into a book. That would be a decorator, with nearly the same code. In a real program you will find things that are half of each, and nothing bad happens. The name is there to help people talk.
:::

## When you need none | over-use | a pattern without a pain is only more code

```py run wrong
from abc import ABC, abstractmethod


class Greeting(ABC):
    @abstractmethod
    def words(self) -> str: ...


class LunchGreeting(Greeting):
    def words(self) -> str:
        return "Enjoy your lunch!"


class GreetingFactory(ABC):
    @abstractmethod
    def make(self) -> Greeting: ...


class LunchGreetingFactory(GreetingFactory):
    def make(self) -> Greeting:
        return LunchGreeting()


class GreetingFacade:
    def __init__(self, factory: GreetingFactory) -> None:
        self._factory = factory

    def greet(self) -> None:
        print(self._factory.make().words())


GreetingFacade(LunchGreetingFactory()).greet()
```

Five classes and two pattern names, for `print("Enjoy your lunch!")`. Everything in it is done "correctly". But no second greeting exists, nobody asked for one, and every reader pays for five jumps.

```flow alt="A decision. Does it hurt today? If no, write it plainly. If yes: does a function, a parameter or a dictionary cure it? If yes, take that. If no, take the pattern, and say what it costs."
s: start "I could use a\npattern here" @1,0
a: ask "does it hurt\ntoday?" @1,1
p: ok "write it plainly" @0,1
b: ask "would a function or\na table cure it?" @1,2.1
f: ok "take that" @0,2.1
k: end "the pattern,\nand say its price" @1,3.4
s -> a
a -> p "no"
a -> b "yes"
b -> f "yes"
b -> k "no"
```

::: trade When do you put a pattern in?
- From the start | the socket is there before the second plug comes | you guess where the change will be, and often guess wrong | you have built this kind of thing before, or others will plug in their code
- With the second case | you see what really differs | one small rebuilding, with [tests to protect you](@testable) | nearly always
- Never | nothing extra to read | the `if` grows in five places | scripts, and code that will be thrown away
:::

::: trap Learning them by heart
"I know all 23" is worth little if you mean the drawings. An interviewer asks: *what got better, what got worse, and what would you have done without it?* Learn for each pattern one pain, one real place where you have met it, and one reason against it. That is how the next lessons are built.
:::

::: draw Your own map
Take a sheet of paper and three columns: make, join, act. Close this page and write down as many of the 23 as you can. Next to each one, write the pain, not the solution. Then open the table and add the missing ones in another colour.
---
```cells alt="An example of a filled sheet. Make: Factory, which class? Builder, too many parts. Join: Adapter, wrong shape. Facade, too many doors. Act: Observer, who wants to know? Strategy, several ways."
make | Factory {b} | which class? | Builder {b} | too many parts
join | Adapter {b} | wrong shape | Facade {b} | too many doors
act | Observer {b} | who must hear? | Strategy {b} | several ways
> the pain next to the name: if you can write only the name, read that lesson again
```
Five names with their pain are worth more than 23 names alone. Do it again after part 11. The sheet with two colours is the best list of what to repeat.
:::

::: quiz Two classes in your program have exactly the class diagram of a Decorator. What do you know?
- [ ] They are a Decorator
- [x] Only how they are connected; the reason decides which pattern it is
- [ ] One of the two is unnecessary
---
Decorator, Proxy and a Composite with one child can look the same. A pattern is a problem **with** a solution, and the problem is not in the drawing. Ask what would hurt if the outer class were not there.
:::
