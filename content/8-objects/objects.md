---
title: "Objects: things that know and do"
key: Objects
lead: "An object puts some data and the functions that work on it into one thing with a name. Then you can ask the thing, and need not know how it keeps its answers."
hook: "One plan on the wall, three lunch boxes on the table. The plan says that every box has a code and a place. Each box has its own code and is in its own place."
links: "encapsulation: how the object keeps its data to itself; value-objects: when two equal things may count as the same; class-diagrams: the full set of marks for these drawings; aggregates: which objects belong together when you save them"
terms: "object = data and the functions that work on it, in one thing; class = the plan from which objects are made; state = what an object knows at this moment; method = a function that belongs to an object; identity = being this one thing, whatever its data say; responsibility = something an object must know or do for others; CRC card = a paper card with a class, its responsibilities and its collaborators"
docs: "Data model: objects, values and types, Python documentation | https://docs.python.org/3/reference/datamodel.html; A Laboratory For Teaching Object-Oriented Thinking, Beck and Cunningham, OOPSLA 1989 | https://c2.com/doc/oopsla89/paper.html"
---
```scene alt="On the wall hangs a drawing of a lunch box with the words code and holder. On the table below stand three real lunch boxes with the codes B7, B8 and C1. Juhi points from the plan to the boxes."
const g=room({lamp:200}); paper(140,48,132,66,'class Dabba\n  code = ?\n  holder = ?',{size:13.5,mono:1}); const t=table(100,g,230,{h:34}); dabba(145,t,{code:'B7',k:.95}); dabba(215,t,{code:'B8',k:.95,c:'g'}); dabba(285,t,{code:'C1',k:.95,c:'v'}); juhi(405,g,{look:'l',pose:'point',mood:'happy',say:'One plan,\nmany boxes'});
```

::: why
Data alone cannot defend itself. A list of numbers does not know that it is a bill, so **every** function that touches it must know, and they must all agree. In the last lesson two of them did not. If the data and the functions that understand it live in one place, there is one owner to ask and one owner to correct. People do it the same way: you do not open the cook's fridge to count tomatoes, you ask the cook.
:::

::: talk
bhola: Where is box B7?
juhi: Which list would you like to read? The kitchen's, the rider's or the gate's?
bhola angry: I do not want a list. I want to ask the box!
juhi happy: That is the best definition I have heard today.
:::

## Data that comes with its functions | state + behaviour | an object is what it knows plus what it can do

Here is a lunch box that can be asked.

```py run type as=dabba hl="class Dabba: || def __init__ || self.path = || def hand_to || def holder"
class Dabba:
    def __init__(self, code: str, kitchen: str) -> None:
        self.code = code
        self.path = [kitchen]

    def hand_to(self, who: str) -> None:
        self.path.append(who)

    def holder(self) -> str:
        return self.path[-1]


b7 = Dabba("B7", "Bhola")
b8 = Dabba("B8", "Bhola")
b7.hand_to("Ravi")
b7.hand_to("gate 4")
print(b7.code, "is with", b7.holder())
print(b8.code, "is with", b8.holder())
```

Read it word by word, because the rest of the book is made of these words.

- `class Dabba:` is the **class**, the plan. It makes no box yet.
- `Dabba("B7", "Bhola")` makes an **object**, one real box. Python creates it and calls `__init__` to fill it.
- `self` is "this box here". `self.code` is the code of this box and of no other.
- `code` and `path` are its **attributes**. Together they are its **state**: what it knows at this moment.
- `hand_to` and `holder` are its **methods**: its **behaviour**. One changes the state, the other one only answers.

There is less magic in it than it seems. A method is a function that lives in the class, and the dot passes the object as the first argument:

```py run after=dabba
Dabba.hand_to(b8, "Meena")
print(b8.holder())
```

`b8.hand_to("Meena")` means the same, and it says who acts.

## One plan, many things | class and object | the class exists once, each object has its own state

```class alt="The class Dabba with its attributes and methods on top. Below it three objects with underlined names, each with its own code and path."
class Dabba @1,0
+ code: str
+ path: list
+ hand_to(who)
+ holder() -> str
object b7 "b7 : Dabba" @0,1
code = "B7"
path = Bhola, Ravi, gate 4
object b8 "b8 : Dabba" @1,1
code = "B8"
path = Bhola, Meena
object c1 "c1 : Dabba" @2,1
code = "C1"
path = Asha
b7 ..> Dabba "made from"
b8 ..> Dabba
c1 ..> Dabba
```

In drawings a class shows **types**, an object shows **values**, and the name of an object is underlined. The methods are written once, in the class: ten thousand boxes do not carry ten thousand copies of `hand_to`.

::: trap A list in the wrong place
Write an attribute into the class and not into `__init__`, and it belongs to the plan. All objects share it.

```py run wrong
class Dabba:
    path: list[str] = []

    def hand_to(self, who: str) -> None:
        self.path.append(who)


b7, b8 = Dabba(), Dabba()
b7.hand_to("Ravi")
print("b8 has been with", b8.path)
```
B8 never left the kitchen. Whatever each object needs for itself is created in `__init__`.
:::

## This one, not one like it | identity | equal data does not make it the same thing

Every object has an **identity** besides its data. It gets it at birth and keeps it for life. Two boxes with the same code painted on them are two boxes.

A variable in Python is not a drawer that holds an object. It is a name tag that hangs on one. So two names can hang on the same object.

::: predict Three names, how many boxes?
```py plain
first = Dabba("B7", "Bhola")
also = first
twin = Dabba("B7", "Bhola")
also.hand_to("Ravi")
```
Who holds `first` now, and who holds `twin`? Is `first == twin`?
---
```py run after=dabba
first = Dabba("B7", "Bhola")
also = first
twin = Dabba("B7", "Bhola")
also.hand_to("Ravi")
print(first.holder(), "|", twin.holder())
print("first is also:", first is also)
print("first is twin:", first is twin)
print("first == twin:", first == twin)
```
```arch alt="The names first and also both point to one object that is with Ravi. The name twin points to another object that is with Bhola."
f: note "first" @0,0
a: note "also" @0,1
t: note "twin" @0,2
object one "a Dabba" @1,0.5
code = "B7"
path = Bhola, Ravi
object two "a Dabba" @1,2
code = "B7"
path = Bhola
f -> one
a -> one
t -> two
```
Two boxes, three names. `also = first` copied the name tag and not the box. This is called **aliasing**, and it is behind many bugs of the kind "who changed my list?".
:::

`is` asks for identity: the same object? `==` asks whether they count as equal. For a class of your own Python has no idea what "equal" should mean, so until you teach it, `==` gives the same answer as `is`. [Two lessons from here](@value-objects) you will teach it.

## Who should do this? | responsibility | the job goes to the one who has the knowledge

Making classes is quick. The hard question is which of them gets which job. A **responsibility** is something an object must do for others, and there are three kinds:

- **knowing**: the menu knows its prices
- **doing**: the printer prints
- **deciding**: the order decides whether it may still be changed

The first rule for sharing them out: **give the job to the object that already has the knowledge it needs**. If a function asks an object for four things, calculates with them and puts the result back, it is doing that object's job.

::: trade Who works out what an order costs?
- The order | it has the lines, so nobody has to pass them around | the order must be able to ask the menu for prices | your first choice
- The menu | the prices stay at home | the menu must learn what an order is, and discounts will follow | hardly ever
- A function next to both | both stay small | the order has to open its lines to everybody | the rule needs many objects, and belongs to none of them
:::

## Cards on the table | CRC cards | class, responsibilities, collaborators

How do you find out whether the jobs are shared out well, before you have code? In 1989 Kent Beck and Ward Cunningham described a method that needs only index cards, four by six inches. They are called **CRC cards**: **c**lass, **r**esponsibilities, **c**ollaborators.

```scene w=640 h=200 alt="Three paper cards. Checkout: takes an order, tells the kitchen; collaborators Order and Kitchen. Order: knows its lines, says what it costs, decides if it may change; collaborator Menu. Menu: knows dishes and prices; no collaborators."
[[12,'Checkout',['take an order','tell the kitchen'],['Order','Kitchen'],'b'],[222,'Order',['know its lines','say what it costs','decide: still open?'],['Menu'],'y'],[432,'Menu',['know dishes','know prices'],[],'g']].forEach(([x,n,r,c,f])=>{ box(x,14,196,170,'',{fill:'paper',r:4}); box(x,14,196,32,n,{fill:f,r:4,size:16}); line(x+122,46,x+122,184,{c:'dark',w:1.6}); r.forEach((t,i)=>text(x+8,72+i*34,t,{anchor:'start',size:12.8,c:'dark',quiet:1})); c.forEach((t,i)=>text(x+129,72+i*34,t,{anchor:'start',size:13.5,c:'dark',quiet:1})); });
```

Then you **play**. Everybody holds a card and is that object. Somebody reads a scene, "a customer orders two thalis", and the one who has a job lifts the card and speaks. You learn quickly:

- Nobody can answer. A responsibility is missing.
- One card speaks all the time. It has too many jobs. (The paper's advice: say it in fewer words, and if that fails, make a new object that takes some of the jobs.)
- A card never speaks. You do not need it.

```strip alt="Three pictures. The person with the card Checkout asks the one with the card Order what it costs. Order asks Menu what one thali costs, and Menu says 120. Order answers Checkout: 240."
cap: Checkout has a customer waiting.
const g=room({y:200,lamp:0}); person(60,g,{i:0,look:'r',hold:'Checkout',pose:'give',say:'What does\nit cost?'}); person(242,g,{i:1,look:'l',hold:'Order',pose:'give'});
---
cap: Order has the lines, but not the prices. It asks its collaborator.
const g=room({y:200,lamp:0}); person(60,g,{i:1,look:'r',hold:'Order',pose:'give',say:'One thali\ncosts?'}); person(242,g,{i:2,look:'l',hold:'Menu',pose:'give',say:'120'});
---
cap: Checkout gets one number. It never learns that a menu exists.
const g=room({y:200,lamp:0}); person(60,g,{i:0,look:'r',hold:'Checkout',pose:'give',mood:'happy'}); person(242,g,{i:1,look:'l',hold:'Order',pose:'give',mood:'happy',say:'240'});
```

::: bhola Change it until I cook
"Customers may add things to an order as long as I have not started cooking. After that, no." Which card gets this job, and what does the code look like?
---
The order. It is a question about *this* order, and it needs one more thing to know: has cooking begun?

```py run hl="self.cooking || if self.cooking || def start_cooking"
class Order:
    def __init__(self) -> None:
        self.lines: list[str] = []
        self.cooking = False

    def add(self, dish: str) -> None:
        if self.cooking:
            raise ValueError("too late, it is on the fire")
        self.lines.append(dish)

    def start_cooking(self) -> None:
        self.cooking = True


order = Order()
order.add("thali")
order.start_cooking()
try:
    order.add("lassi")
except ValueError as problem:
    print("No:", problem)
print(order.lines)
```
If the checkout page checked it instead, the phone line and the app would each need the same check, and one of them would forget.
:::

::: draw Cards for a library
A library lends books. A member may have five books at a time, and a book can be out. Write three CRC cards: `Member`, `Book`, `Loan`. Then play the scene "Asha wants to borrow a sixth book". Who says no?
---
```class alt="Member knows its loans and decides whether it may borrow. Book knows whether it is out. Loan knows which book, who and until when."
class Member @0,0 "Member"
- loans
+ may_borrow() -> bool
+ borrow(book) -> Loan
class Loan @1,0 "Loan"
- due: date
+ is_late(today) -> bool
class Book @2,0 "Book"
- title
+ is_out() -> bool
Member --> Loan "has up to 5"
Loan --> Book "is for"
```
The member says no: it knows its own loans, so it can count to five. If you gave the job to `Book`, ask yourself how a book could know what else Asha has at home.
:::

::: quiz You see this line in the checkout: `if len(order.lines) > 9 and order.city == "Mumbai": order.discount = 10`. What does it tell you?
- [ ] The checkout is well informed
- [x] The checkout is doing a job of the order
- [ ] The order needs more attributes
---
It asks for two facts, decides, and writes a third one back, all in the same object. Move the decision there: `order.apply_group_discount()`. The next place that needs the discount will then ask, and not copy the line.
:::
