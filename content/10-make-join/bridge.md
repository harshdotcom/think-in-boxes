---
title: "Bridge: two things vary, so cut twice"
key: Bridge
lead: "When a class grows in two directions at once, what it says and where it says it, every pair needs a class of its own. Split it into two small families and let one hold the other: then the pairs make themselves."
hook: "Three labels on the left, three printers on the right. Nine ropes would do it. One bridge does it too, and it still does when a fourth printer comes."
links: "composition: the same arithmetic, parts add up where trees multiply; strategy: one socket too, but for one step and not for a second family; adapter: joins two sides afterwards, a bridge is planned; dip: the upper side writes the interface; testable: a fake paper that only remembers its lines makes every label testable"
terms: "bridge = two families of classes that vary on their own, where an object of the first holds one of the second; abstraction = the side the client uses, with the bigger operations; implementor = the side with the small basic operations on which the bigger ones are built; primitive = a basic operation from which larger ones are put together"
docs: "HMAC, Keyed-Hashing for Message Authentication, RFC 2104 | https://www.rfc-editor.org/rfc/rfc2104; Logging HOWTO, Python documentation | https://docs.python.org/3/howto/logging.html"
---
```scene alt="On the left bank three labels: box, route, allergy. On the right bank three printers: roll, web, sheet. One wooden bridge joins the two banks, and Juhi stands on it with a paper in her hand."
const g=room({lamp:240}); box(0,g-8,150,60,'',{fill:'wood',r:4}); box(330,g-8,150,60,'',{fill:'wood',r:4}); path(`M150 ${g+2} Q240 ${g-34} 330 ${g+2}`,{c:'wood'}); path(`M150 ${g+9} Q240 ${g-27} 330 ${g+9}`,{c:'wood'}); [['box','y'],['route','y'],['allergy','y']].forEach(([w,c],i)=>box(28,g-128+i*38,86,30,w,{fill:c,size:16})); [['roll','steel'],['web','steel'],['sheet','steel']].forEach(([w,c],i)=>box(366,g-128+i*38,86,30,w,{fill:c,size:16})); text(71,g-142,'what it says',{size:15,c:'y'}); text(409,g-142,'where it goes',{size:15,c:'b'}); juhi(240,g-15,{look:'r',mood:'happy',hold:'box'});
```

::: why
A class is a line: it can grow in one direction. New kinds are added below it, one next to the other. But some things vary in **two** directions that have nothing to do with each other. Which text stands on a label is decided by the kitchen. How a line gets onto paper is decided by a machine. If both live in one family of classes, each new kind of the first has to be written once for every kind of the second. The number of pairs is a **product**, and products grow faster than teams. Cut between the two directions, and the product becomes a sum.
:::

::: talk
bhola: Three labels. Box, route, allergies. On the roll printer.
juhi: Done.
bhola: And on the web page. And on big sheets for the wall.
juhi: That is nine.
bhola doubt: Why nine? Three and two more!
:::

## The class for each pair | the pain | labels times printers, each written by hand

```py run wrong as=pairs hl="class BoxLabelOnRoll || class BoxLabelOnWeb"
from dataclasses import dataclass


@dataclass(frozen=True)
class Order:
    code: str
    name: str
    dish: str
    allergens: tuple[str, ...] = ()


class BoxLabelOnRoll:
    def show(self, order: Order) -> None:
        print(f"*{order.code}*")
        print(f"{order.name}, {order.dish}"[:24])
        print("-" * 24)


class BoxLabelOnWeb:
    def show(self, order: Order) -> None:
        print(f"<h1>{order.code}</h1>")
        print(f"<p>{order.name}, {order.dish}</p>")
        print("<hr>")


asha = Order("B7", "Asha", "thali", ("peanut", "milk"))
BoxLabelOnRoll().show(asha)
BoxLabelOnWeb().show(asha)
```

Look at what repeats. That a box label has the code on top and then the name is written **twice**. That the roll has 24 letters in a line will be written in every label for the roll.

```cells alt="A table with three labels as rows and three printers as columns. Each of the nine cells is a class. A fourth printer adds a whole column of three cells in red."
 | roll | web | sheet | screen
box label | 1 {y} | 2 {y} | 3 {y} | + {r}
route list | 4 {y} | 5 {y} | 6 {y} | + {r}
allergy card | 7 {y} | 8 {y} | 9 {y} | + {r}
> each cell is a class to write, test and keep alive: a new printer is a whole column
```

::: predict When is it worth it?
With one class for each pair you write *labels × printers* classes. With two families you write *labels + printers*, and one general class or interface on top of each: 2 more. For 2 labels on 2 printers, for 3 on 3, and for 4 on 5: which way needs fewer classes?
---
2 on 2: 4 against 6, the pairs win. 3 on 3: 9 against 8, about the same. 4 on 5: **20 against 11**. So a bridge for two and two is a loss, if nothing more will come. What decides is not the size today but whether *both* sides keep growing.
:::

## Two families, one line between them | the pattern | big operations here, small ones there

Ask what a label needs from a printer, whichever it is. Not "print a box label": then the printer would know labels. It needs a few **primitives**: a line, a big line, an end. Everything else a label can build from these.

```class gy=64 alt="Label, the abstraction, holds a Paper, the implementor. BoxLabel and AllergyCard refine Label. Roll and Web implement Paper. The only line between the two families is the one between Label and Paper."
abstract Label @0.5,0 "Label (abstraction)"
# paper: Paper
+ show(order: Order)
interface Paper @2.5,0 "Paper (implementor)"
+ width: int
+ line(text: str)
+ big(text: str)
+ end()
class BoxLabel @0,1 "BoxLabel"
+ show(order)
class AllergyCard @1,1 "AllergyCard"
+ show(order)
class Roll @2,1 "Roll"
+ line, big, end
class Web @3,1 "Web"
+ line, big, end
Label o-- Paper "the bridge"
BoxLabel --|> Label
AllergyCard --|> Label
Roll ..|> Paper
Web ..|> Paper
```

The left family is called the **abstraction**, its children the *refined* abstractions. The right one is the **implementor**, its children the *concrete* implementors. (The words are old. `Paper` is an interface, and *implementor* only means: here is where the work gets done.) The one line in the middle gave the pattern its name.

```py run after=pairs as=bridge type hl="self.paper = paper || self.paper.big || self.paper.line"
from abc import ABC, abstractmethod
from textwrap import wrap
from typing import Protocol


class Paper(Protocol):
    @property
    def width(self) -> int: ...
    def line(self, text: str) -> None: ...
    def big(self, text: str) -> None: ...
    def end(self) -> None: ...


class Label(ABC):
    def __init__(self, paper: Paper) -> None:
        self.paper = paper

    @abstractmethod
    def show(self, order: Order) -> None: ...

    def text(self, words: str) -> None:
        for line in wrap(words, self.paper.width):
            self.paper.line(line)


class BoxLabel(Label):
    def show(self, order: Order) -> None:
        self.paper.big(order.code)
        self.text(f"{order.name}, {order.dish}")
        self.paper.end()


class AllergyCard(Label):
    def show(self, order: Order) -> None:
        self.paper.big("CONTAINS")
        for item in order.allergens or ("nothing known",):
            self.text(f"- {item}")
        self.paper.end()
```

```py run after=bridge as=papers hl="for kind in || for paper in"
class Roll:
    width = 24

    def line(self, text: str) -> None:
        print(text)

    def big(self, text: str) -> None:
        print(f"*{text}*".center(self.width).rstrip())

    def end(self) -> None:
        print("-" * self.width)


class Web:
    width = 80

    def line(self, text: str) -> None:
        print(f"<p>{text}</p>")

    def big(self, text: str) -> None:
        print(f"<h1>{text}</h1>")

    def end(self) -> None:
        print("<hr>")


for kind in (BoxLabel, AllergyCard):
    for paper in (Roll(), Web()):
        kind(paper).show(asha)
```

Two loops, four pairs, and no class knows a pair. Notice `text`: breaking long words into lines is written once, in the abstraction, and uses the `width` that the paper reports. This is the sign of a real bridge. The upper side does not only *pass on* calls. It makes bigger operations out of smaller ones.

```seq alt="The client calls show on an AllergyCard. The card calls big, line, line and end on whatever paper it holds."
actors: c "Kitchen" client, l "AllergyCard" app, p "Paper (any)" ext
c -> l: show(order B7)
l -> p: big("CONTAINS")
l -> p: line("- peanut")
l -> p: line("- milk")
l -> p: end()
note p: roll, web or sheet,\nthe card cannot tell
l --> c: done
```

## Where to cut | the border | no label word below, no machine word above

The hard part of a bridge is not the drawing. It is to find the primitives. Two tests:

- Read the names in `Paper`. If one of them talks about labels (`print_box_label`), the cut is too high. Each new label then needs a new method in every printer, and you have built the table of pairs again, with the cells hidden in methods.
- Read the code of the labels. If a machine appears in it (`if isinstance(self.paper, Roll)`), the cut has a hole.

::: gadbad The roll can cut, the web cannot
The new roll printer has a knife and can print square codes for the rider's phone. The web page can show a square code but has no knife. The old sheet printer has neither. Gadbad adds `if isinstance(self.paper, NewRoll): self.paper.cut()` to the box label. What breaks, and what would you do for the knife, and what for the square code?
---
All other labels forget to cut, and with the next printer that has a knife somebody must find that line. For the **knife**: labels do not want to cut, they want to be *finished*. That is `end()`, and the new roll cuts inside it. The name says the purpose and not the mechanism. For the **square code**: add a primitive `code(text)`. A machine that cannot draw one prints the text in letters. The reader gets less, but the same information. When even that makes no sense, let the paper say what it can do, `can_code: bool`, so that a label may decide. What you should avoid is an interface with only the things that **all** machines can do. It gets poorer with each old printer.
:::

## In the wild | in the wild | a signature over any hash, a handler with any format

**HMAC** is a way to sign a message with a secret key. Its description of 1997, RFC 2104, puts it on top of *any* hash function of the usual kind, and names it as a goal that the hash can be replaced later. That was wise: the hashes of that time, MD5 and SHA-1, have aged, and HMAC lives on with new ones. In Python:

```py run hl="hashlib.sha256, hashlib.sha3_256 || hmac.new"
import hashlib
import hmac

for hash_kind in (hashlib.md5, hashlib.sha256, hashlib.sha3_256):
    signed = hmac.new(b"secret", b"order B7", hash_kind)
    print(f"{signed.name:14} {signed.hexdigest()[:16]}...")
```

`hmac` is the abstraction. It needs from a hash only a few primitives (`update`, `digest`, the size of a block), and calls them in a fixed way: twice, with the key mixed in. Neither side knows the names of the other. (The left family has only one member here. The right one has been growing for thirty years.)

**Python's logging** has two such sides as well. A *handler* decides where a message goes: screen, file, mail, socket. A *formatter* decides how it looks. Any handler takes any formatter with `setFormatter`, so nobody had to write `JsonToFileHandler`. Strict readers will call the formatter a strategy, because the handler asks it for one step only. The sum instead of the product is the same.

::: bhola Two wishes on one morning
"One. A label for birthdays, with a line of stars. Two. Mrs Rao cannot see. Can the phone **read** the label to her?" The first is a new kind of label, the second a new kind of paper. How many classes, and how many new pairs?
---
```py run after=papers hl="class Birthday || class Spoken"
class Birthday(Label):
    def show(self, order: Order) -> None:
        self.paper.big(f"HAPPY BIRTHDAY {order.name}")
        self.text("The kitchen has put a sweet in.")
        self.paper.end()


class Spoken:
    width = 200

    def line(self, text: str) -> None:
        print(f"say: {text.removeprefix('- ')}")

    def big(self, text: str) -> None:
        print(f"say slowly: {text.lower()}")

    def end(self) -> None:
        print("pause")


for label in (BoxLabel, AllergyCard, Birthday):
    label(Spoken()).show(asha)
```
Two classes. They give four new pairs with what was there: the birthday on roll, web and voice, and the voice for the two old labels. No old line was touched. And a surprise shows where our primitives were not perfect: "- " is a sign for the eye, so the voice has to take it off again. A primitive `item(text)` would say what is meant.
:::

## Its neighbours | the difference | the same picture as Strategy, a larger promise

::: trade Two sides that vary
- A class for each pair | each can be tuned to the last dot | the product of both sides | two by two, or pairs that really differ in everything
- Bridge | both sides grow alone, any pair works | you must find primitives that fit all | both sides grow, for a long time
- [Strategy](@strategy), or a function handed in | one small socket | carries one step only | one side is a single decision
- Turn it into data first | the label becomes a list of lines, a machine prints lists | no talk between the sides: the label cannot ask for the width | the first side only *describes*
:::

The last row is the lighter form, and often the best. If `box_label(order)` returns `[Big("B7"), Line("Asha, thali")]`, then labels are functions, printers are functions, and nobody holds anybody. You need the bridge when the upper side has to **ask** the lower one something on the way.

::: trap Is it a Strategy, a Bridge or an Adapter?
On paper, all three are "an object holds an interface". Ask **why** and **when**. *Strategy*: one step can be done in several ways, and the client picks. *Bridge*: two families, cut on purpose before both grow. *Adapter*: two things exist already and do not fit. A typical program has a bridge in the middle and an adapter at its far end: `Roll` will probably wrap the driver of a printer company.
:::

::: draw Messages that go out
Dabba writes to people: *your box is late*, *your box is here*, *an offer for you*. It goes out by SMS (160 letters), by the app (with a picture) or as a voice call. Next month e-mail. Draw the two families and the line between them. Which primitives and which facts must the channel offer?
---
```class gy=64 alt="Notice holds a Channel. Late and Arrived refine Notice. Sms and App implement Channel, which has a limit and the methods say and picture."
abstract Notice @0.5,0 "Notice (abstraction)"
# channel: Channel
+ send(to: Customer)
interface Channel @2.5,0 "Channel (implementor)"
+ limit: int
+ say(to, words)
+ picture(to, link)
class Late @0,1
class Arrived @1,1
class Sms @2,1
class App @3,1
Notice o-- Channel "the bridge"
Late --|> Notice
Arrived --|> Notice
Sms ..|> Channel
App ..|> Channel
```
`limit` lets a notice choose a short text. `picture` on an SMS becomes a link. If you wrote `send_late_notice` into the channel, look again at the two tests above. And be sceptical: if all notices are only a text with gaps, then three templates and a dictionary of channels are enough, and there is no left family at all.
:::

::: quiz Which sign tells you that a bridge is worth it?
- [ ] An interface has more than one implementation
- [x] Class names are made of two parts, and both parts keep getting new values
- [ ] You must use a class whose interface does not fit yours
---
`BoxLabelOnWeb`, `RouteListOnRoll`: two words that vary on their own are two directions in one name. One interface with several implementations is ordinary polymorphism, and the third answer describes an adapter.
:::
