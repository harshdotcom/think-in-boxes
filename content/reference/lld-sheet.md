---
title: "Low-level design on one page"
key: LLD sheet
lead: "Everything you want in front of you the evening before: the principles in a line each, every UML mark drawn, the 23 patterns with the pain that each one cures, and a checklist for the 45 minutes."
wide: 1
docs: "UML class diagrams, graphical notation reference | https://www.uml-diagrams.org/class-reference.html; UML state machine diagrams | https://www.uml-diagrams.org/state-machine-diagrams.html"
---
## Three questions under every class

1. **What does it know?** If it knows nothing, it is a function. If it knows everything, it is three classes.
2. **What does it do with what it knows?** Give the work to the one who has the data. [Tell, don't ask](@tell-dont-ask).
3. **Whom does it have to know?** Every line in the drawing is a price. Point the lines at what [changes least](@coupling).

And one before all of them: *which rule must never be broken, and who guards it?* ([encapsulation](@encapsulation), [aggregates](@aggregates))

## The principles, a line each

| | In one line | You have broken it when |
| --- | --- | --- |
| **S** [Single responsibility](@srp) | One class answers to one group of people | a wish of the kitchen changes the invoice |
| **O** [Open and closed](@ocp) | New kinds come as new code, tested code stays shut | the same `if kind ==` stands in five places |
| **L** [Substitution](@lsp) | A subtype keeps every promise of its parent | somebody writes `isinstance` to be safe |
| **I** [Interface segregation](@isp) | Nobody depends on methods they do not call | a class has methods that raise "not supported" |
| **D** [Dependency inversion](@dip) | The rules own the interface, the tools fit themselves to it | you need a database to test a discount |
| [DRY](@dry-kiss-yagni) | Every piece of *knowledge* has one home | you mend a mistake and meet it again on Monday |
| [KISS](@dry-kiss-yagni) | Few things to keep in the head before you may change it | a new colleague needs a guide for one function |
| [YAGNI](@dry-kiss-yagni) | Build it when it is needed | a setting has had the same value for three years |
| [Demeter](@tell-dont-ask) | Talk to your neighbours only | `order.customer.address.city.zone` |
| [Composition first](@composition) | Put parts together before you inherit | a child switches off what its parent does |

## Every mark of a class diagram

```class alt="A class box with signs for public, private and protected, an interface, an abstract class and an enum, each with example lines." gx=60
class Order @0,0
- lines: list[Line]
# customer: Customer
+ LIMIT: int = 20
+ total() -> Money
interface PayMethod @1,0
+ pay(amount) -> bool
abstract Report @2,0
+ print()
+ abstract body() -> str
enum Status @3,0
NEW
PAID
SENT
```

`+` everybody, `-` this class only, `#` this class and its children, `~` the same package. *Italics*: abstract. Underlined: belongs to the class, or is an object.

```class alt="Six pairs of boxes, one for each line, with the words is a kind of, keeps the promise of, owns, has, knows, uses for a moment." gx=130 gy=20
class Child @0,0
class Parent @1,0
class Card @0,1
interface PayMethod @1,1
class Order @0,2
class Line @1,2
class Team @0,3
class Player @1,3
class Trip @0,4
class Rider @1,4
class Printer @0,5
class Page @1,5
Child --|> Parent "is a kind of"
Card ..|> PayMethod "keeps the promise of"
Order *-- Line "owns, for life" {a=1 b=1..*}
Team o-- Player "has"
Trip --> Rider "knows" {a=* b=0..1}
Printer ..> Page "uses for a moment"
```

Numbers stand at the end they count: `1`, `0..1`, `*`, `1..*`. Triangle at the parent, diamond at the owner, open head at the one who is known. [The full lesson](@class-diagrams).

## The marks of behaviour

```seq alt="A calls B and waits, B calls itself, answers A. Then A sends a message to C without waiting. A message to C gets lost." still
actors: a "a: Till" app, b "b: Order" app, c "c: Kitchen" app
a -> b: call and wait
busy b
b -> b: call myself
b --> a: answer
free b
opt only if paid
a ->> c: send and go on
end
a -x c: lost
```

Frames: `alt` one of several, `opt` perhaps, `loop` again and again, `par` side by side. In a state drawing, an arrow says `event [guard] / effect`:

```state alt="From the start dot to Open. The event pay with guard amount is enough and effect print receipt leads to Paid. From Paid the event hand over leads to the final state Done." still
[*] @0,0
o: state "Open" @1,0
p: state "Paid" @2,0
d: final "Done" @3,0
[*] -> o
o -> p "pay [enough money]\n/ print receipt"
p -> d "hand over"
```

[Which drawing answers what](@behaviour-diagrams), and [all kinds on one system](@every-diagram).

## The 23 patterns

Find the pain. The last column names the neighbour that looks alike, and the difference.

**They make objects**

| Pattern | The pain | The move | Not to be confused with |
| --- | --- | --- | --- |
| [Factory Method](@factory-method) | "This code must create something, and I do not know which class" | leave the creating to a child or a function | Abstract Factory makes a *set* |
| [Abstract Factory](@abstract-factory) | "A light button with a dark window" | one object makes everything that must match | Builder makes *one* thing |
| [Builder](@builder) | "Twelve parameters, four of them `None`" | collect the parts, check once, then create | a constructor with named arguments, which is often enough |
| [Prototype](@prototype) | "Like this one, but in blue" | copy a finished example | a class, which is a plan and not an example |
| [Singleton](@singleton) | "There must be only one" | the class guards its only object | one object made in `main` and handed on: nearly always better |

**They join objects**

| Pattern | The pain | The move | Not to be confused with |
| --- | --- | --- | --- |
| [Adapter](@adapter) | "It can do it, but the plug does not fit" | translate one shape into another | Facade makes it *less*, Adapter makes it *fit* |
| [Bridge](@bridge) | "Three shapes times four printers, twelve classes" | two families, one holds the other | Strategy swaps one step, Bridge a whole side |
| [Composite](@composite) | "Is it one box or a box of boxes?" | the group has the same methods as the single one | Decorator holds exactly *one* inside |
| [Decorator](@decorator) | "The same, with logging. And with a cache" | wrap it in the same interface | Proxy *controls* the way in, Decorator *adds* |
| [Facade](@facade) | "Six calls in the right order for one lunch" | one door for the usual case | Mediator: there the parts talk back |
| [Flyweight](@flyweight) | "A million objects and no memory" | share what is equal, pass in what differs | a cache, which may forget |
| [Proxy](@proxy) | "Not yet, not you, or not here" | a stand-in with the same face | Decorator, see above |

**They share out the work**

| Pattern | The pain | The move | Not to be confused with |
| --- | --- | --- | --- |
| [Strategy](@strategy) | "One more `elif` for each idea about prices" | put the rule into an object or a function | State changes *itself* |
| [State](@state) | "Every method begins with `if status ==`" | one object for each situation, or a table | Strategy is chosen from outside |
| [Template Method](@template-method) | "Two copies of one recipe, and one has a mistake" | the parent keeps the order, children fill gaps | Strategy does it without inheritance |
| [Observer](@observer) | "The order calls five others that it should not know" | those who are interested sign a list | a queue does it between machines |
| [Chain of Responsibility](@chain) | "Somebody can decide this, I do not know who" | each one answers or passes it on | Decorator: there *all* take part |
| [Command](@command) | "Undo!" | make an object out of the call | Strategy says *how*, Command says *what* |
| [Mediator](@mediator) | "Every field on this form knows every other" | all talk to one in the middle | Observer has no middle with rules |
| [Iterator](@iterator) | "I only want to walk through it" | hand out one after the other | a list, which needs all of it at once |
| [Visitor](@visitor) | "A new question to ten classes, again" | the question is an object, the classes let it in | `match` over a closed set of types |
| [Memento](@memento) | "Take me back to before" | a sealed copy of the state | Command stores the *change*, not the state |
| [Interpreter](@interpreter) | "Bhola wants to write his own rules" | a small tree of objects that can be evaluated | a full language, which you should not build |

How to choose when two of them fit: [the pattern map](@pattern-map). And if there is no pain, there is no pattern.

## Two at once

- **Shared and changing?** Then something can go wrong. Take away one of the two words, and you are safe. ([races](@races))
- **A lock guards a rule, not a line.** All data of one rule under one lock. ([locks](@thread-locks))
- **Two locks?** Always in the same order. ([deadlock](@deadlock))
- **Check, then act** must be one step: `if free: take` is a mistake in every language.
- **In the database** the same: a condition in the `UPDATE`, a version number, or `FOR UPDATE`. ([row locks](@db-locks))

## The 45 minutes

```time unit=min max=45 alt="Five minutes ask, five minutes words, eight minutes drawing, four minutes play a story, fifteen minutes code, eight minutes change and close."
"Ask" 0..5 "5" b
"Name" 5..10 "5" y
"Draw" 10..18 "8" y
"Play" 18..22 "4" v
"Code" 22..37 "15" g
"Change" 37..45 "8" o
```

The minutes are a suggestion, and testing is part of the code. The order is no suggestion: [the method](@lld-method) shows it on a whole example.

| Step | Say or do this | The trap |
| --- | --- | --- |
| **Ask** | "Who uses it? How many? What happens if ...? I leave out payment, is that right?" | starting to draw while they still explain |
| **Name** | nouns to candidates, verbs to jobs; strike out what has no job | a class `Manager` |
| **Draw** | three to six boxes, the lines, the numbers. State aloud who guards which rule | twenty boxes, all with getters |
| **Play** | one story through the boxes, with your finger | finding the missing method only in the code |
| **Code** | the heart first: the rule that makes this problem special. Types on everything | beginning with the menu and the `main` |
| **Test** | one normal case, one at the edge, one that must be refused | "I would test this later" |
| **Change** | "If tomorrow there are two kinds of ..., I add one class here, and nothing else changes" | having no answer to "and if two threads ...?" |

Before you say "done", look for these seven:

- Can I build a **wrong object** with the public methods?
- Is there **one** place for each rule?
- What is `None`, empty, zero, negative, twice?
- Are money and time [types of their own](@value-objects), and does the clock come [from outside](@testable)?
- Which lines break with **two threads**?
- Which arrow in the drawing would I like to remove?
- Did I use a pattern, and can I say **which pain** it cures here?

::: exercise One pain, one name
Say the pattern before you open the answer. (1) "The report should also be sent as a chat message, soon as a voice message. Bhola has three kinds of reports." (2) "Show the last five prices, and let me go back to one." (3) "The library wants kilometres, we have metres, and its method is called `calc2`." (4) "Loading the picture takes a second. Do it when somebody looks." (5) "A ticket: open, assigned, solved, reopened. Each allows other buttons."
---
(1) [Bridge](@bridge): two sides grow, reports and channels. With one kind of report it would be a Strategy. (2) [Memento](@memento), and for five numbers a list of frozen values is all of it. (3) [Adapter](@adapter). (4) [Proxy](@proxy), the lazy kind. (5) [State](@state), most likely as a table.
:::
