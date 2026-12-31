---
title: "Visitor: a new question for old classes"
key: Visitor
lead: "You have a fixed set of classes and always new questions to ask them. Put each question into an object of its own, with one method for each class, and let every thing send the visitor to the right method."
hook: "The letter has four kinds of parts, and they never change. Today the web printer comes along the row, tomorrow the one who reads aloud, then the one who counts. Each part says only what it is."
links: "composite: the tree through which a visitor usually walks; ocp: open for kinds or open for questions, not both; iterator: brings you to each thing, a visitor also knows what kind it is; interpreter: a tree of a language, with several questions; strategy: one method that is swapped, a visitor is a whole set of them"
terms: "visitor = an object with one method for each class of a structure, which carries out one operation on all of them; double dispatch = choosing the code by the types of two objects, by way of two calls; accept = the method with which an element sends the visitor to the right place; expression problem = the wish to add both new kinds and new operations without touching old code; exhaustive = all cases are handled, and a tool can prove it"
docs: "The Expression Problem, Philip Wadler, 1998 | https://homepages.inf.ed.ac.uk/wadler/papers/expression/expression.txt; ast.NodeVisitor, Python documentation | https://docs.python.org/3/library/ast.html#ast.NodeVisitor; functools.singledispatch, Python documentation | https://docs.python.org/3/library/functools.html#functools.singledispatch; ElementVisitor, Java SE 21 documentation | https://docs.oracle.com/en/java/javase/21/docs/api/java.compiler/javax/lang/model/element/ElementVisitor.html"
---
```scene alt="On a long table lie three parts of a letter: a title, some text and a picture. Juhi walks along them, points at the first and asks: and you are a ...? Behind her waits Bhola with a paper that says web."
const g=room({lamp:300}); const t=table(196,g,270,{h:44}); box(208,t-44,70,42,'title',{fill:'y',size:18}); paper(294,t-64,58,62,5); box(368,t-62,84,60,'',{fill:'paper',r:3}); path(`M376 ${t-12} L398 ${t-42} L414 ${t-24} L426 ${t-36} L444 ${t-12} Z`,{fill:'g'}); circle(434,t-50,5,{fill:'y'}); juhi(136,g,{look:'r',mood:'happy',pose:'point',say:'And you are a ...?'}); bhola(48,g,{look:'r',mood:'calm',hold:'web'}); text(243,t-54,'"a title"',{size:15,c:'y'});
```

::: why
A program with several kinds of things and several questions about them is a **table**: kinds down, questions across, a piece of code in each cell. Files, however, are not tables. They are lines, and a line goes one way. You may keep each row together (a class with all its answers) or each column (a question with all its cases). Adding along the lines is cheap, adding across them means opening every file. Objects keep the rows together. When it is the *questions* that keep coming, that is the wrong way round, and a visitor turns the table.
:::

::: talk
bhola: The Sunday letter to our customers. On the web, please.
bhola: And as plain text. And read aloud, for Mrs Rao.
bhola: And how many minutes does it take to read?
juhi: The letter has not changed at all. Only your questions.
:::

## Every question opens every class | the pain | kinds are fixed, questions keep coming

The letter has headings, text, pictures and groups of parts. As good objects, each one knows how to show itself:

```py run wrong hl="def html || def plain || def minutes"
from dataclasses import dataclass


@dataclass(frozen=True)
class Heading:
    words: str

    def html(self) -> str:
        return f"<h2>{self.words}</h2>"

    def plain(self) -> str:
        return self.words.upper()

    def minutes(self) -> float:
        return len(self.words.split()) / 200


print(Heading("Mangoes are here").html())
```

And the same three methods in `Text`, in `Picture` and in `Group`. The fourth question means four classes to open. And look at what a heading has to know now: web pages, plain text, and how fast people read. None of it is about headings.

```cells alt="A table with four kinds as rows and four questions as columns. Methods in classes keep a row together, marked green. A new question is a new column in red that crosses all rows."
 | html | plain | minutes | speech
Heading | code {g} | code {g} | code {g} | + {r}
Text | code | code | code | + {r}
Picture | code | code | code | + {r}
Group | code | code | code | + {r}
> green: one class. red: one new question, spread over all of them
```

Philip Wadler gave this a name in 1998, the **expression problem**: how can one add new kinds *and* new operations, without touching old code and with full type checks? Ordinary classes solve one half. Ordinary functions solve the other.

## The question becomes an object | the pattern | one method for each kind, and accept shows the way

```class gy=64 alt="Part, the element, has accept. Heading and Text implement it. Visitor has one method for each of them. Html and Words implement Visitor. Part depends on Visitor."
interface Part @0.5,0 "Part (element)"
+ accept(v: Visitor) -> R
interface Visitor @2.5,0 "Visitor"
+ heading(h: Heading) -> R
+ text(t: Text) -> R
+ group(g: Group) -> R
class Heading @0,1
+ accept(v)
class Text @1,1
+ accept(v)
class Html @2,1 "Html (visitor)"
+ heading, ...
class Words @3,1 "Words"
+ heading, ...
Part ..> Visitor "is visited by"
Heading ..|> Part
Text ..|> Part
Html ..|> Visitor
Words ..|> Visitor
```

(`Group` implements `Part` in the same way. `Picture` is left out from here on, to keep the code short.)

```py run as=letter type hl="return v.heading(self) || return v.text(self) || return v.group(self) || class Visitor[R](Protocol)"
from dataclasses import dataclass
from typing import Protocol


class Visitor[R](Protocol):
    def heading(self, h: "Heading") -> R: ...
    def text(self, t: "Text") -> R: ...
    def group(self, g: "Group") -> R: ...


class Part(Protocol):
    def accept[R](self, v: Visitor[R]) -> R: ...


@dataclass(frozen=True)
class Heading:
    words: str

    def accept[R](self, v: Visitor[R]) -> R:
        return v.heading(self)


@dataclass(frozen=True)
class Text:
    words: str

    def accept[R](self, v: Visitor[R]) -> R:
        return v.text(self)


@dataclass(frozen=True)
class Group:
    parts: tuple[Part, ...]

    def accept[R](self, v: Visitor[R]) -> R:
        return v.group(self)
```

```py run after=letter as=asked hl="p.accept(self) || letter.accept(Html())"
class Html:
    def heading(self, h: Heading) -> str:
        return f"<h2>{h.words}</h2>"

    def text(self, t: Text) -> str:
        return f"<p>{t.words}</p>"

    def group(self, g: Group) -> str:
        return "".join(p.accept(self) for p in g.parts)


class Words:
    def heading(self, h: Heading) -> int:
        return len(h.words.split())

    def text(self, t: Text) -> int:
        return len(t.words.split())

    def group(self, g: Group) -> int:
        return sum(p.accept(self) for p in g.parts)


letter = Group(
    (
        Heading("Mangoes are here"),
        Text("From Ratnagiri, sweet as ever."),
        Group((Heading("On Friday"), Text("Aamras for all."))),
    )
)
print(letter.accept(Html()))
print(letter.accept(Words()), "words")
```

Each question is now one class, and can be read from top to bottom. The parts of the letter have one line each, `accept`, and will never be opened again for a new question.

## Two calls to find the place | double dispatch | first the thing decides, then the visitor

Why this detour, `part.accept(visitor)` and then `visitor.heading(self)`? The code to run depends on **two** types: what kind of part, and which question. A normal method call looks at one object only, the one before the dot. So there are two calls. The first looks at the part, the second at the visitor.

```seq alt="The group visitor method calls accept on a part. The part is a Heading, so it calls heading on the visitor. The visitor is Html, so it returns an h2 line."
actors: c "Caller" client, h "a Heading" app, v "an Html" tool
c -> h: accept(v)
note c,h: first choice: which kind of part? a Heading
h -> v: heading(self)
note h,v: second choice: which question? Html
v --> h: an h2 line
h --> c: an h2 line
```

::: predict Can overloading not do it?
In Java or C# you could give all visitor methods the same name, `visit(Heading h)` and `visit(Text t)`, and then write `for (Part p : parts) visitor.visit(p);`, without any `accept`. The method for the right type gets chosen. Or does it?
---
It does not compile. An overloaded method is chosen by the **compiler**, from the type written in the program, and there `p` is a `Part`. No method takes a `Part`. If there were one, it would be called for *every* part. Inside `Heading.accept`, however, `this` is a `Heading`, and the compiler knows it. So `accept` exists to bring the real type back into view. In Python there is no overloading, so the methods have different names from the start.
:::

## Or say it with match | lighter | one function, and a checker that counts the cases

If a language can look at the kind of a value and take it apart, you need neither `accept` nor a visitor class. Python has `match`, Java, C#, Kotlin, Scala, Rust and Swift have their own form of it.

```py run as=match hl="type Part = Heading | Text | Group || match part || assert_never(part)"
from dataclasses import dataclass
from typing import assert_never


@dataclass(frozen=True)
class Heading:
    words: str


@dataclass(frozen=True)
class Text:
    words: str


@dataclass(frozen=True)
class Group:
    parts: tuple["Part", ...]


type Part = Heading | Text | Group


def plain(part: Part) -> str:
    match part:
        case Heading(words):
            return words.upper()
        case Text(words):
            return words
        case Group(parts):
            return "\n".join(plain(p) for p in parts)
        case _:
            assert_never(part)


print(plain(Group((Heading("On Friday"), Text("Aamras for all.")))))
```

The classes hold only data. A question is one function. The last case is not decoration: `assert_never` tells the type checker that nothing can arrive here. If somebody adds `Video` to the type `Part` and forgets this function, the checker reports the line **before** the program runs. The cases are *exhaustive*, and a tool proves it. That was the best property of the classic visitor (a missing method is an error), and you keep it.

::: bhola A video in the letter
"This Sunday, a video of me with a mango!" Now it is a new **kind**. How many places do you open with methods in classes, with visitors, and with `match`, if there are four questions? And what does a program do that forgot one?
---
With methods: one new class with four methods, and nothing old is opened. With visitors: the new class, the interface `Visitor` and all four visitors. With `match`: the type and all four functions. Forgotten and not checked, the last case fires:

```py error="AssertionError" after=match hl="class Video"
@dataclass(frozen=True)
class Video:
    link: str


print(plain(Group((Text("Look!"), Video("mango.mp4")))))
```
This is the bill for turning the table. Before you choose, ask Bhola what he will want in the next year: more kinds of parts, or more things to do with them?
:::

## Types that are not yours | singledispatch | one function, new kinds registered from anywhere

`match` needs all kinds in one list. If the kinds come from other people's libraries, Python has a third way: a function that looks up the code by the type of its **first argument**, and to which anybody can add a case.

```py run hl="@singledispatch || @spoken.register"
from datetime import date, timedelta
from functools import singledispatch


@singledispatch
def spoken(thing: object) -> str:
    return str(thing)


@spoken.register
def _(thing: date) -> str:
    return f"{thing:%A, %d %B}"


@spoken.register
def _(thing: timedelta) -> str:
    return f"{thing.seconds // 60} minutes"


@spoken.register
def _(thing: list) -> str:
    return " and ".join(spoken(t) for t in thing)


print(spoken([date(2027, 1, 1), timedelta(minutes=20), 7]))
```

Nobody could add a method to `date`, and nobody had to. Here both sides are open: new kinds *and* new questions, without touching old code. What is given up is the proof. A kind that nobody registered lands in the first function, silently. So for your own fixed kinds take `match`, for an open world `singledispatch`.

## In the wild | in the wild | everything that reads programs

The classic home of visitors are programs that read programs: compilers, formatters, checkers. The kinds of syntax change every few years, but each month somebody has a new idea what to check. Python's `ast.NodeVisitor` builds the name of the method from the name of the class, so no `accept` is needed:

::: predict How many functions?
The visitor counts functions. The program has two, one inside the other. What does it print?
```py run hl="def visit_FunctionDef"
import ast

CODE = """
def cook(dish):
    def stir():
        return dish
    return stir
"""


class Count(ast.NodeVisitor):
    def __init__(self) -> None:
        self.names: list[str] = []

    def visit_FunctionDef(self, node: ast.FunctionDef) -> None:
        self.names.append(node.name)


count = Count()
count.visit(ast.parse(CODE))
print(count.names)
```
---
Only `cook`. If a visitor has its own method for a kind, **it** is responsible for going on to the children. The manual warns of it: they are not visited unless you call `self.generic_visit(node)`. With that line you get both. It is the most frequent mistake with visitors, and the design question behind it is: who does the walking, the structure or the visitor? The answer must be written down somewhere.
:::

Java's own library shows the price. Its `ElementVisitor`, for tools that read Java programs, carries a warning in its description: methods may be added when the language gets new structures, and this has already happened. Therefore one should not implement the interface directly but extend a prepared class, which has an answer for the unknown.

::: trade Where do the answers live?
- Methods in the classes | a new kind is one class, data stay hidden | a new question opens all of them | kinds grow, questions are few
- Classic visitor | a question is one class and can collect results on the way | `accept` everywhere, hard to read at first, a new kind opens all visitors | languages without `match`, structures that others visit
- `match` with a closed type | short, complete, checked | a new kind opens all functions, the data must be readable | your own fixed kinds
- `singledispatch` | open on both sides | a forgotten kind is found late or never | foreign types, plug-ins
:::

::: trap Visitors for a thing that still grows
A visitor over classes that change every month is a machine for work: each new kind breaks each visitor. Another warning sign is an empty method. If most of your visitors have `def picture(self, p): pass`, the kinds have too little in common, or the question belongs to one of them only.
:::

::: draw The bill for each kind of kitchen
Dabba has three kinds of kitchens, laid down in law: *home*, *shop*, *factory*. Each month an office wants something new about them: the tax, the fire check, the inspection fee. Draw the table and the direction in which it grows. Which form do you choose, and what do you draw for the fire check?
---
```cells alt="Three rows, home, shop and factory. Columns tax, fire check, fee and a growing dotted column. The fire check column is marked green as one function."
 | tax | fire check | fee | next month
home | . | 2 years {g} | . | +
shop | . | 1 year {g} | . | +
factory | . | 6 months {g} | . | +
> it grows to the right, so keep the columns together
```
The kinds are fixed by law, the questions are not. So one function for each question with `match` over the three kinds. And notice the cells: if each one is a single value, as here, even that is too much. Then a dictionary `{Kind.HOME: 24, Kind.SHOP: 12, Kind.FACTORY: 6}`, months between two checks, is the whole program.
:::

::: quiz You add a new question to a structure with visitors. What do you have to change?
- [ ] Each class of the structure gets a new method
- [ ] The interface `Visitor` gets a new method
- [x] Nothing old: you write one new visitor
---
That is what the pattern is for. The interface `Visitor` changes only when there is a new **kind** of part, and then all visitors change with it.
:::
