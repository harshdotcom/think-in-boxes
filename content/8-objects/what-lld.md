---
title: "What low-level design is"
key: Inside the box
lead: "High-level design decides which boxes there are. Low-level design decides what is inside one of them: which parts, what each part knows, and which part is allowed to talk to which. It is judged on the day when somebody wants a change."
hook: "From the street, the order service was one green box with a name. Juhi opens it and turns on the lamp. There is a whole team in there."
links: "what-design: the same three questions, one storey higher; services: how a box got its border in the first place; lld-method: the steps you will use at the end of this part; interview-lld: practise it against the clock"
terms: "low-level design = deciding the parts inside one program, their jobs and their connections; class = the plan of one kind of part, with its data and its functions; change amplification = one wish that needs edits in many places"
docs: "What to look for in a code review, Google Engineering Practices | https://google.github.io/eng-practices/review/reviewer/looking-for.html; Design Stamina Hypothesis, Martin Fowler, 2007 | https://martinfowler.com/bliki/DesignStaminaHypothesis.html; On the Criteria to Be Used in Decomposing Systems into Modules, D. L. Parnas, 1971 | https://apps.dtic.mil/sti/tr/pdf/AD0773837.pdf"
---
```scene alt="In a lamp-lit room stands a big green box named Order service with its front taken off. Inside are four small boxes on two shelves: Order, Menu, Bill and Rider slip. Juhi points at them, Bhola looks on in surprise."
const g=room({lamp:240}); box(130,62,220,168,'',{fill:'g'}); text(240,84,'ORDER SERVICE',{size:15,b:1,c:'dark'}); shelf(148,150,[['Order','y'],['Menu','paper']],{w:92,h:46,size:15}); shelf(148,216,[['Bill','paper'],['Slip','paper']],{w:92,h:46,size:15}); juhi(410,g,{look:'l',pose:'point',mood:'happy'}); bhola(66,g,{look:'r',mood:'shock',pose:'shrug'});
```

::: why
A computer does not care how a program is cut into parts. It would run one function of ten thousand lines. The parts are there for **people**. A person can keep only a few things in mind at once, and the wishes of the world never stop coming. So a program that lives has to let somebody change one thing **without understanding everything**. That is only possible if the program was cut in such a way that most changes stay inside one part. Finding those cuts is low-level design.
:::

::: talk
bhola: I saw the drawing on the wall. The order service is one box. Finished!
juhi: From the street, yes. Shall we look inside?
bhola shock: There is an inside?
gadbad grin: Eight hundred lines in one file. I live there. It is lovely.
:::

## The same system, one storey down | zoom in | HLD draws the boxes, LLD opens one

So far you stood outside. An arrow was a request over a network, and it could be slow or get lost. Now you walk through one of the doors. An arrow becomes a function call: it takes well under a microsecond and does not get lost. The danger is a different one. Inside, **everything can touch everything**, and nobody stops you.

```arch alt="In step one the customer app, the gateway, the order service and the database stand in a row. In step two the order service is opened, and three classes appear below it: Checkout, Order and Menu."
step "The view from the street. The order service is one box, and you care about traffic, copies and failures."
u: client "Customer app" @0,0
g: gate "Gate" @1,0
s: app "Order service" @2,0
d: db "Ledger" @3,0
u -> g
g -> s
s -> d
step "You open one box. Now you care about who knows what, and who may ask whom."
class Checkout @1,1.2
+ place(order)
class Order @2,1.2
- lines
+ total()
class Menu @3,1.2
- prices
+ price_of(dish)
group "inside the order service" {c=g} : Checkout Order Menu
Checkout --> Order "asks"
Order --> Menu "asks"
```

| | High-level design | Low-level design |
| --- | --- | --- |
| A box is | a program or a machine | a class or a module |
| An arrow is | a message over the network | a function call |
| The enemy is | load, distance, failure | the next change |
| Good questions | How many? How fast? What if it dies? | Who knows this? Who decides? What if the rule changes? |
| You prove it by | sums and failure drills | running code and tests |

## It works, and it is still bad | the smell | one fact in two places will disagree

You can write Python functions, so here is the order service on its first day. Both functions are correct.

```py run as=day1 hl="total += 40"
MENU = {"thali": 120, "paneer": 90, "roti": 10}
Lines = list[tuple[str, int]]


def print_bill(lines: Lines) -> None:
    total = 0
    for dish, count in lines:
        total += MENU[dish] * count
    if total < 500:
        total += 40
    print(f"Your bill: ₹{total}")


def print_rider_slip(lines: Lines) -> None:
    total = 0
    for dish, count in lines:
        total += MENU[dish] * count
    if total < 500:
        total += 40
    print(f"Rider, collect ₹{total}")


lunch = [("thali", 2), ("roti", 6)]
print_bill(lunch)
print_rider_slip(lunch)
```

Both say ₹340. No test would complain. Now a wish arrives.

::: predict Delivery becomes free from ₹300
Bhola asks for free delivery from ₹300 instead of ₹500. A colleague searches the file for the word "bill", finds `print_bill`, changes 500 to 300 there, tests it, and goes home. What happens at the customer's door?
---
```py run after=day1 wrong notype
def print_bill(lines: Lines) -> None:
    total = 0
    for dish, count in lines:
        total += MENU[dish] * count
    if total < 300:
        total += 40
    print(f"Your bill: ₹{total}")


print_bill(lunch)
print_rider_slip(lunch)
```
The customer holds a bill for ₹300 and the rider asks for ₹340. Nobody made a mistake that a computer could see. The rule "when is delivery free?" lived in two places, and the colleague found one of them.
:::

One wish that needs edits in several places is called **change amplification**. It is the first thing to look for in any code, and most of this book is about removing it.

## One fact, one home | the cure | every rule lives in exactly one part

Which part should know what an order costs? Say the sentence aloud and the answer is in it: the **order** knows what the **order** costs.

```py run as=day2 hl="class Order || self._lines || def total || FREE_FROM = || order.total()"
FREE_FROM = 300
DELIVERY = 40


class Order:
    def __init__(self, menu: dict[str, int]) -> None:
        self._menu = menu
        self._lines: list[tuple[str, int]] = []

    def add(self, dish: str, count: int) -> None:
        self._lines.append((dish, count))

    def total(self) -> int:
        food = sum(self._menu[dish] * n for dish, n in self._lines)
        return food if food >= FREE_FROM else food + DELIVERY


def print_bill(order: Order) -> None:
    print(f"Your bill: ₹{order.total()}")


def print_rider_slip(order: Order) -> None:
    print(f"Rider, collect ₹{order.total()}")


order = Order({"thali": 120, "paneer": 90, "roti": 10})
order.add("thali", 2)
order.add("roti", 6)
print_bill(order)
print_rider_slip(order)
```

Do not worry about the words `class` and `self` yet, they have [the next lesson](@objects) to themselves. Look at what changed in the shape: the bill and the slip no longer *calculate*. They *ask*. So they cannot disagree, whatever Bhola wants next.

The idea is old. In 1971 David Parnas cut the same small program in two ways: once along the steps of its work (read, sort, print), and once so that each part **hides one decision that is likely to change**. Both worked. A change in how the lines are stored went through nearly every part of the first version, and stayed inside one part of the second.

## Four marks of a good inside | the marks | correct, readable, changeable, testable

"Good design" sounds like taste. Ask questions that have an answer, and it is not.

| Mark | The question | A bad sign |
| --- | --- | --- |
| Correct | Can the program get into a state that makes no sense? | an order with no lines is "paid" |
| Readable | Can a newcomer find the rule in a minute? | "the discount is somewhere in utils" |
| Changeable | How many places does the next wish touch? | five files for one new kind of delivery |
| Testable | Can I test this rule alone, without a database and a clock? | the test needs a Friday |

Google's public guide for reviewing code puts the design of a change first. It also warns from the other side: code for problems that nobody has yet is a kind of complexity too. So there is a price on both sides.

::: trade How much design does this code need?
- None: a script | written in ten minutes | the second wish hurts, the tenth is a rewrite | it runs once, or only you use it
- A few classes with clear jobs | rules have one home, tests are short | an hour of thinking, and more names to learn | it will live for months and change
- Layers, interfaces, patterns | parts can be replaced and owned by different teams | many files, and each reader must learn the map | several people, several years, many kinds of the same thing
:::

Martin Fowler calls the pay-back the **design stamina hypothesis**: without design you are faster at first, later you slow down until the others pass you. He is careful to say that it is a guess which nobody can measure. This is how the guess looks, with numbers invented by me:

```chart x="weeks" y="wishes finished (invented)" alt="Two curves. Without design the curve rises fast and flattens. With design it starts slower, rises steadily and crosses the other one between week nine and week ten." h=270
line r: 0,0 2,7 4,12 6,15.500 8,18 10,19.800 12,21 14,22 16,22.700 "no design"
line g: 0,0 2,3.500 4,7.500 6,11.700 8,16 10,20.500 12,25 14,29.500 16,34 "with design"
at x 9.5 "from here it pays"
```

If your program will be thrown away in week four, the red curve is the right one.

## What an interviewer looks for | the interview | thinking aloud, names, one flow, a change

The interview has several names: **low-level design**, **object-oriented design**, or **machine coding** when the code has to run. The task is one paragraph ("design a parking garage"), and you get about 45 minutes. No public standard says how it is marked, and companies differ. But the four marks above can only be seen in a few ways, so prepare to show these:

- **You ask before you draw.** Which vehicles? One floor or many? You write down what you leave out.
- **Your parts have names from the problem.** `Ticket`, `Spot`, `Gate`. Not `Manager`, `Helper`, `Data`.
- **Each part has one job**, and you can say it in a sentence without "and".
- **One main flow works from end to end.** A finished small thing beats a large half.
- **You say the price.** "I use a list here, since a garage has a few hundred spots."
- **A new wish does not break it.** Near the end comes "now add electric cars". That is not an attack. It is the real test.

::: trap Patterns first
Many people learn 23 patterns by heart and look for a place to put them. The interviewer sees a `VehicleFactoryManager` and no rule about when a spot is free. Start with who knows what. If a pattern is needed, the second kind of something will ask for it.
:::

::: bhola The kitchen wants a slip too
"The cook needs a slip as well: only dishes and counts, no prices. And for orders of ten portions or more it should say BIG at the top." Start from the version with `Order`. Where does each of the two new facts live?
---
```py run hl="def lines || def is_big || order.is_big"
class Order:  # the total stays as it was, and is left out here
    def __init__(self) -> None:
        self._lines: list[tuple[str, int]] = []

    def add(self, dish: str, count: int) -> None:
        self._lines.append((dish, count))

    def lines(self) -> list[tuple[str, int]]:
        return list(self._lines)

    def is_big(self) -> bool:
        return sum(count for _, count in self._lines) >= 10


def print_kitchen_slip(order: Order) -> None:
    if order.is_big():
        print("BIG")
    for dish, count in order.lines():
        print(f"{count:3} {dish}")


wedding = Order()
wedding.add("thali", 8)
wedding.add("roti", 24)
print_kitchen_slip(wedding)
```
"When is an order big?" is a rule about orders, so the order answers it. "How does a slip look?" is a matter of paper, so it stays in the print function.
:::

::: draw Open a box you know
Take a music player on your phone. From outside it is one box. Draw what could be inside: three or four parts, one line in each saying what it **knows**, one line saying what it **does**, and arrows for who asks whom.
---
```class alt="A Player asks a PlayQueue for the next Song and tells the Speaker to play it. The PlayQueue keeps many songs in order." gy=54
class Player @0,0
- now: Song
+ play()
+ skip()
class PlayQueue @1,0
- waiting: Song in order
+ next() -> Song
class Speaker @0,1
- volume
+ sound(song)
class Song @1,1
- title
- length
Player --> PlayQueue "asks"
Player --> Speaker "tells"
PlayQueue --> Song "keeps many"
```
Yours will look different, and that is fine. Check it with one wish: "shuffle". If only one of your boxes has to change, the cut is good.
:::

::: quiz The bill and the rider's slip showed different totals after a change. What was the real fault in the design?
- [ ] The colleague did not test enough
- [ ] The functions were too long
- [x] One rule had two homes
---
More tests might have found it this time. With one home the mistake cannot be made at all, by anybody, on any day.
:::
