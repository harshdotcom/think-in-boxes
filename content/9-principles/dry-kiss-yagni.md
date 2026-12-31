---
title: "DRY, KISS, YAGNI: what to repeat and what to leave out"
key: "DRY, KISS, YAGNI"
lead: "Three short rules about having less: every fact in one place, no clever part that nobody needs, and nothing built for a day that may not come. Each of them does harm when it is followed blindly."
hook: "One recipe, written down three times. Somebody changed one of them. Now nobody knows how much salt belongs in the dal, and all three look right."
links: "srp: equal code for two different people is not the same knowledge; ocp: a socket built too early is speculation; data-model: the same rule for tables, where it is called normal form; caching: copies on purpose, with a plan for when they get old; smells: duplicated code and speculative generality"
terms: "DRY (do not repeat yourself) = every piece of knowledge has one authoritative place in the system; KISS (keep it simple) = the solution with the fewest things to hold in the head wins; YAGNI (you aren't gonna need it) = do not build a feature before it is needed; wrong abstraction = shared code that joins things which only looked alike; cost of carry = what unused code costs every day, because everybody must read around it"
docs: "The Wrong Abstraction, Sandi Metz, 2016 | https://sandimetz.com/blog/2016/1/20/the-wrong-abstraction; Yagni, Martin Fowler, 2015 | https://martinfowler.com/bliki/Yagni.html; Don't Repeat Yourself, Steve Smith, from 97 Things Every Programmer Should Know | https://www.oreilly.com/library/view/97-things-every/9780596809515/ch30.html; Speculative Generality, from Refactoring, 2nd edition | https://www.informit.com/articles/article.aspx?p=2952392&seqNum=15"
---
```scene alt="Three notes hang on the kitchen wall, each with a recipe for dal. Two say salt 2, the third says salt 5. Bhola shrugs before them, Gadbad holds the pencil."
const g=room({lamp:0}); const n=(x,y,s,c,rot)=>{paper(x,y,84,74,0,{fill:'paper'}); text(x+42,y+27,'DAL',{size:16,b:1,c:'dark'}); text(x+42,y+53,s,{size:16,c,b:1});}; n(118,40,'salt 2','dark'); n(222,52,'salt 5','r'); n(326,40,'salt 2','dark'); bhola(60,g,{look:'r',mood:'worried',pose:'shrug'}); const r=gadbad(300,g,{look:'l',mood:'grin',hl:[262,172]}); line(262,176,254,132,{c:'y',w:5}); line(254,132,253,127,{c:'dark',w:4}); dabba(420,g,{k:1.1,code:'?'});
```

::: why
A program is knowledge written down: what the tax is, how many boxes fit in a bag, when an order is late. Knowledge changes. If a fact is written in five places, then changing it means finding all five, and the program itself cannot tell you that there are five. So each fact wants one home. But the opposite is also true. Two facts that only **look** alike, forced into one home, cannot change separately any more. The skill is to see which of the two you have in front of you.
:::

::: talk
juhi happy: These two functions are nearly the same. I'll merge them!
gadbad love: Nearly! My favourite word.
:::

## One fact, one place | DRY | about knowledge, not about lines that look alike

The rule comes from *The Pragmatic Programmer*: every piece of knowledge has a single, unambiguous, authoritative place in the system. It says **knowledge**. The most dangerous repetition does not look like repetition at all:

```py run as=tax wrong
def bill(food: int) -> int:
    return round(food * 1.05)


def receipt(food: int) -> str:
    return f"food {food}, with 5% tax {bill(food)}"


def tax_in(paid: int) -> int:
    return round(paid - paid / 1.05)


print(receipt(1000))
print("tax for the office:", tax_in(bill(1000)))
```

No two lines are equal, and a tool that searches for copied code finds nothing. Yet the tax rate stands here three times, as `1.05`, as `"5%"` and as `/ 1.05`.

::: predict The tax goes up to 12%
Somebody searches for the bill and changes `1.05` to `1.12` there. The bill is right. What does the customer read, and what does Dabba pay to the tax office?
```py run notype wrong after=tax
def bill(food: int) -> int:
    return round(food * 1.12)


print(receipt(1000))
print("tax for the office:", tax_in(bill(1000)))
```
---
The receipt says 5% and adds 12%. And of ₹120 that the customer paid as tax, only ₹53 are reported. With one `TAX = Fraction(12, 100)`, from which all three are calculated, this could not happen. That is DRY: not fewer lines, but one place to change.
:::

## Alike by accident | coincidence | equal today, but changed by different people

```py run as=ten
MAX_BOXES = 10


def rider_can_take(boxes: int) -> bool:
    return boxes <= MAX_BOXES


def customer_may_order(boxes: int) -> bool:
    return boxes <= MAX_BOXES


print(rider_can_take(12), customer_may_order(12))
```

Two equal functions and one shared number. Very dry. Is it one fact?

::: bhola Bigger bags
"The riders have new bags. Sixteen boxes!" You change `MAX_BOXES` to 16. What else did you decide?
---
That one customer may now order sixteen boxes at once, and at half past twelve a small kitchen cannot cook that. The two tens were never one fact. One is about bags, the other about kitchens. They need two names: `BAG_SIZE` and `ORDER_LIMIT`, both 10 for a while. The test is one question: **if this one changes, must the other change too?** Here the answer was no.
:::

```flow alt="A decision for two equal pieces of code. If one changes, must the other? Yes leads to one place. No leads to keep both. Not sure leads to wait for the third."
s: start "Two pieces look alike" @1,0
q: ask "if one changes,\nmust the other?" @1,1.1
y: ok "same knowledge:\none place" @0,2.3
w: step "not sure:\nwait and watch" @1,2.5
n: ok "coincidence:\nkeep both" @2,2.3
s -> q
q -> y "always" {from=l to=t}
q -> w
q -> n "no" {from=r to=t}
```

## The function with three flags | wrong abstraction | cure: put the code back, then look again

What if you merged two things that were not one? It seldom hurts on the first day. Sandi Metz described the road in 2016. Two copies become one function. A new wish fits *almost*, so somebody adds a flag. Then another one. At the end there is code that nobody wants to touch, and everybody respects it, because so much work went into it.

```state gx=130 gy=64 alt="A circle of states. Two copies become one function, then a function with flags, then code nobody dares to touch. Putting it back leads to two copies again."
[*] @0.1,0
two: state "two copies" @1,0
one: state "one function" @2,0
flag: state "one function\nwith flags" @2,1.2
fear: bad "nobody dares\nto touch it" @1,1.2
[*] -> two
two -> one "extract"
one -> flag "an almost equal wish"
flag -> fear "more flags"
fear -> two "put it back"
flag -> two "put it back" {straight}
```

```py run wrong as=flags hl="short: bool || to_rider: bool || with_total: bool"
def message(
    name: str,
    total: int,
    short: bool = False,
    to_rider: bool = False,
    with_total: bool = True,
) -> str:
    text = f"Order for {name}"
    if to_rider and not short:
        text += ", please ring twice"
    if with_total and not to_rider:
        text += f", ₹{total}"
    return text if not short else text[:20]


print(message("Asha", 240))
print(message("Asha", 240, to_rider=True))
```

Three flags make eight combinations. How many are really used? Look at the callers: two. The cure is to go **back**: copy the body into each caller, strike out what this caller never uses, and delete the shared function. What is left is astonishingly small:

```py run
def to_customer(name: str, total: int) -> str:
    return f"Order for {name}, ₹{total}"


def to_rider(name: str) -> str:
    return f"Order for {name}, please ring twice"


print(to_customer("Asha", 240))
print(to_rider("Asha"))
```

They share the words *Order for*. Leave it at that. A little repetition is cheap and visible. A wrong abstraction is expensive, and it hides.

::: trap A boolean parameter
`render(True, False)` is often two functions living in one body. If the first line of a function is `if flag:`, ask whether the callers would be happier with two names.
:::

## The fewest things in the head | KISS | simple = few parts to know before you can change it

*Keep it simple* sounds like advice that nobody can disagree with, so it needs a measure. Here is one: **how many things must a reader know before they can change this line safely?** Each layer, each setting, each piece of hidden state counts one. Short code is not always simple, and a longer version with plain names often is.

Simple does not mean *with the first tool I know*. A dictionary of dictionaries that everybody has to understand is harder than one small class. The test is made by others: give it to a colleague and watch where the finger stops.

## Not yet | YAGNI | pay for it when you need it, not before

"Let us make it work for other currencies, while we are here." Martin Fowler lists what such a present to the future costs, even when the guess was good: the work itself, the delay of what was needed now, and the **cost of carry**, because all other changes must go round it. If the guess was wrong, there is also the repair. He cites a study of features at Microsoft that were planned with care: about **one third** improved what they were built to improve.

You can calculate with this. Assume that building now costs 5 days, and carrying it until it is needed 3 more. Building later is dearer, 12 days, because there is more code around it.

```chart x="how sure are you that it will be needed, %" y="expected days" h=260 alt="Building now costs 8 days whatever happens. Waiting costs 12 days times the chance. The lines cross at 67 percent."
fn r 0..100: 8 "build now"
fn g 0..100: 12*x/100 "wait"
at x 67 "67%"
```

Even with later work more than twice as dear, waiting wins until you are two thirds sure. With your own numbers the point moves, and the question stays the same: how sure am I, and how much dearer is later **really**?

::: trade Build it now or later?
- Now | done once, with all the context in your head | you pay even if it never comes, and everybody reads around it | it is certain, or later is nearly impossible
- Later | you know what is really wanted | a second visit to the same code | most features and most settings
- Prepare nothing, but keep the code clean | every later change is cheaper | discipline: tests, small functions, good names | always
:::

YAGNI is about **features**, not about quality: tests and clean code are what makes "later" cheap. And there are things you cannot add later. The time of an order that you never saved is gone. An API that others use cannot be renamed at will. [Such one-way doors](@tradeoffs) deserve thought today.

::: draw Where does the price live?
The price of a thali appears in the kitchen's screen, in the customer's app, on the printed menu, in the search page and on last week's receipts. Draw one box for each, and an arrow from a box to everything that is made from it. Which box is the source? And which one is **not** a copy, although it shows the same number?
---
```arch alt="The menu table is the source. App, search page and printed menu are made from it. The order table keeps its own price, copied at the moment of the order."
k: web "Kitchen screen" "changes it" @0,0
m: db "Menu table" "the source" @1,0
a: client "App" @2,-0.9
s: search "Search page" @2,0
p: store "Printed menu" "from a PDF job" @2,0.9
o: db "Orders" "price paid" @1,1.3 {c=y}
r: store "Receipts" @0,1.3
k -> m
m -> a
m -> s
m -> p
m ~> o "copied once" {lx=-4}
o -> r
```
The menu table is the one place for *what a thali costs*. The price on the receipt is a **different fact**: *what this customer paid on that day*. It must not change when the menu does. So storing it again is no repetition. Equal numbers, two facts, once more.
:::

::: quiz The same check, "a phone number has ten digits", stands in the app and on the server, in two languages. Is that a violation of DRY?
- [ ] No, because the code is different
- [x] Yes, it is one fact in two places, and sometimes you accept that and watch it
- [ ] No, because DRY is only about one program
---
It is one piece of knowledge: if the rule changes, both must change. The app checks it for comfort, the server for safety, so you may want both. Then do it knowingly: generate one from the other, or keep one shared list of examples that both are tested against.
:::
