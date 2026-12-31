---
title: "Abstract factory: things that belong together"
key: Abstract factory
lead: "Sometimes one object is not enough: you need a whole set, and the members must match. Put the making of the set into one object. Whoever holds it cannot mix, and to change the set you change one thing."
hook: "Each plug is good, each socket is good. Put together from two countries they are useless. So Juhi packs whole sets, and Gadbad packs single parts."
links: "factory-method: one hole for one object, here it is a set; bridge: two sides that may be combined freely, the opposite wish; ocp: why a new row is cheap and a new column is not; stateless: another place where one setting must be the same everywhere; dip: the one place at the start where the set is chosen"
terms: "abstract factory = an interface with one making method for each member of a set of matching objects; family = the set of products that belong together, for example everything for one country; concrete factory = the object that makes one family; variant = one of the possible families"
docs: "multiprocessing, contexts and start methods, Python documentation | https://docs.python.org/3/library/multiprocessing.html#contexts-and-start-methods; PEP 544, Protocols, with modules as implementations of protocols | https://peps.python.org/pep-0544/#modules-as-implementations-of-protocols; Design Patterns in Dynamic Languages, Peter Norvig, 1998 | https://norvig.com/design-patterns/design-patterns.pdf"
---
```scene alt="On a table two open boxes, one labelled India, one Japan. In each lie a plug and a socket of the same colour. Juhi stands behind. On the right Gadbad laughs and pushes a green plug towards a violet socket, with a red cross above."
const g=room({lamp:0}); const t=table(20,g,232,{h:46}); const plug=(x,y,f,n)=>{box(x,y,26,20,'',{fill:f,r:5}); for(let i=0;i<n;i++) line(x+26,y+(n>2?4:6)+i*(n>2?6:8),x+35,y+(n>2?4:6)+i*(n>2?6:8),{c:'steel',w:3});}; const sock=(x,y,f,n)=>{box(x,y,30,30,'',{fill:f,r:5}); for(let i=0;i<n;i++) circle(x+15,y+(n>2?8:10)+i*(n>2?7:10),2.6,{fill:'dark'});}; [['India','g',30,3],['Japan','v',142,2]].forEach(([w,f,x,n])=>{box(x,t-64,98,64,'',{fill:'wood',r:4}); plug(x+9,t-46,f,n); sock(x+58,t-51,f,n); text(x+49,t-6,w,{size:14,b:1,c:'dark'});}); juhi(296,g,{look:'l',mood:'happy',pose:'point'}); plug(352,112,'g',3); sock(406,107,'v',2); cross(396,84,12); gadbad(404,g,{look:'l',mood:'laugh',k:1.1,pose:'shrug'});
```

::: why
Some facts are facts about **pairs**. A plug is not right or wrong, it is right *for a socket*. When two objects have to match, the match itself is a rule, and a rule needs an owner. If each object is chosen where it is needed, nobody owns the rule. It holds only as long as everybody makes the same choice, in every place, for ever. So choose **once**, and let everything else follow from that one choice.
:::

::: talk
bhola proud: We open in Osaka! Prices in yen, please.
juhi: And the addresses? The tax?
bhola: Prices first. The rest will come.
gadbad grin: I like "the rest will come".
:::

## Three choices that should be one | the pain | the same question in many places, answered differently

```py run wrong as=before hl="if country == || if country =="
def price_text(country: str, minor: int) -> str:
    if country == "JP":
        return f"¥{minor:,}"
    return f"₹{minor / 100:,.2f}"


def label(country: str, name: str, street: str, city: str) -> str:
    return f"{name}\n{street}\n{city}"


def receipt(country: str, minor: int) -> str:
    tax = minor * 5 // 100
    return f"includes tax {price_text('IN', tax)}"


print(price_text("JP", 900))
print(label("JP", "Sato Yui", "Umeda 3-1-3, Kita-ku", "530-0001 Osaka"))
print(receipt("JP", 900))
```

The price is right. The label is printed the Indian way, although an address written in Japanese goes from the large to the small: postcode and city first, the person last. And the receipt shows rupees, because somebody wrote `'IN'` there a year ago. Each function was right as long as there was only India. What is broken is the **set**.

## One object makes the whole set | the pattern | one making method for each member of the family

Draw it as a grid first. Each column is a **kind** of thing that a page needs. Each row is a **family** that fits together.

```cells alt="A grid. Rows are India and Japan. Columns are price tag, address label and tax. In one row everything has the same colour."
 | price tag | address | tax
India kit | Rupees {g} | small to large {g} | 5% {g}
Japan kit | Yen {v} | large to small {v} | 8% {v}
> take one whole row, never two cells from different rows
```

The object that stands for one row is the **factory**. It is called *abstract*, because the page knows only its interface and not which row it got.

```class alt="OrderPage points to the interface CountryKit with the methods price_tag and address_label. IndiaKit and JapanKit implement it. JapanKit makes Yen and JapanLabel, which implement the interfaces PriceTag and Label." gx=44 gy=74
class OrderPage @0,0
- kit: CountryKit
+ show(order)
interface CountryKit @1,0
+ price_tag() -> PriceTag
+ label() -> Label
+ tax_percent() -> int
interface PriceTag @2,0
+ show(minor) -> str
interface Label @3,0
+ lines(person) -> list
class IndiaKit @0,1 {c=g}
class JapanKit @1,1 {c=v}
class Yen @2,1 {c=v}
class JapanLabel @3,1 {c=v}
OrderPage --> CountryKit "asks"
IndiaKit ..|> CountryKit
JapanKit ..|> CountryKit
Yen ..|> PriceTag
JapanLabel ..|> Label
JapanKit ..> Yen "makes" {from=r to=l}
JapanKit ..> JapanLabel "makes" {from=b to=b}
```

(`Rupees` and `IndiaLabel` stand in the same way behind `IndiaKit`.) In the book the roles are called **abstract factory** (`CountryKit`), **concrete factory** (`JapanKit`), **abstract product** (`Label`), **concrete product** (`JapanLabel`) and **client** (`OrderPage`).

```py run type as=kit hl="class CountryKit || def price_tag || def label || def tax_percent"
from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True)
class Person:
    name: str
    street: str
    city: str


class PriceTag(Protocol):
    def show(self, minor: int) -> str: ...


class Label(Protocol):
    def lines(self, person: Person) -> list[str]: ...


class CountryKit(Protocol):
    def price_tag(self) -> PriceTag: ...
    def label(self) -> Label: ...
    def tax_percent(self) -> int: ...
```

```py run as=both after=kit hl="def __init__(self, kit: CountryKit)"
class Rupees:
    def show(self, minor: int) -> str:
        return f"₹{minor / 100:,.2f}"


class Yen:
    def show(self, minor: int) -> str:
        return f"¥{minor:,}"


class SmallToLarge:
    def lines(self, person: Person) -> list[str]:
        return [person.name, person.street, person.city]


class LargeToSmall:
    def lines(self, person: Person) -> list[str]:
        return [person.city, person.street, person.name]


class IndiaKit:
    def price_tag(self) -> PriceTag:
        return Rupees()

    def label(self) -> Label:
        return SmallToLarge()

    def tax_percent(self) -> int:
        return 5


class JapanKit:
    def price_tag(self) -> PriceTag:
        return Yen()

    def label(self) -> Label:
        return LargeToSmall()

    def tax_percent(self) -> int:
        return 8


class OrderPage:
    def __init__(self, kit: CountryKit) -> None:
        self.tag, self.label = kit.price_tag(), kit.label()
        self.percent = kit.tax_percent()

    def show(self, minor: int, person: Person) -> None:
        tax = minor * self.percent // (100 + self.percent)
        total = self.tag.show(minor)
        print(f"{total} (with {self.tag.show(tax)} tax)")
        print("  " + " / ".join(self.label.lines(person)))


asha = Person("Asha Rao", "12 Hill Road, Bandra", "Mumbai 400050")
sato = Person("Sato Yui", "Umeda 3-1-3, Kita-ku", "530-0001 Osaka")
OrderPage(IndiaKit()).show(18_000, asha)
OrderPage(JapanKit()).show(900, sato)
```

`OrderPage` has no `if`, and it has no way to mix. The country is chosen once, at the edge of the program, when the request comes in: `KITS[order.country]`. (The tax rates are examples. Real rates depend on what you sell and change over time.)

## A set that really must match | in the wild | locks and processes of one kind only

In Python there are several ways to start a second process, for example `fork` and `spawn`. Locks, queues and pools exist for each of them, and those of one way may not fit those of another. `multiprocessing.get_context()` hands you an object that makes **all** of them for one way: `context.Lock()`, `context.Queue()`, `context.Process()`. That is an abstract factory. The manual warns about mixing, so let us mix:

```py error="RuntimeError" hl="fork.Lock() || spawn.Process"
import multiprocessing

fork = multiprocessing.get_context("fork")
spawn = multiprocessing.get_context("spawn")

lock = fork.Lock()
spawn.Process(target=print, args=(lock,)).start()
```

Here the library noticed. In your own code, nobody checks unless you do. That is why the row should be **one** thing in the program.

::: bhola Dubai next month, and holidays for everybody
"First: we open in Dubai. Second: each country has its own holidays, and on those we don't deliver." Two wishes. In the grid, where does each of them go, and how many old classes do you open?
---
Dubai is a new **row**: one new class `DubaiKit`, some new products, and no old line is touched.

```py run after=both
class Dirhams:
    def show(self, minor: int) -> str:
        return f"AED {minor / 100:,.2f}"


class DubaiKit(IndiaKit):
    def price_tag(self) -> PriceTag:
        return Dirhams()


page = OrderPage(DubaiKit())
page.show(2_500, Person("Omar Ali", "Al Rigga Street 4", "Dubai"))
```

Holidays are a new **column**: `CountryKit` gets a method, and every kit has to be opened. The type checker lists them for you, but there is no way round it. This is the price of the pattern, and it is the same trade as in [Open and closed](@ocp): cheap rows, dear columns.

One more look. `DubaiKit(IndiaKit)` saves a few lines and says that Dubai *is a kind of* India. When the Indian tax changes, Dubai changes too, silently. Write the other two methods out.
:::

## A module can be the factory | lighter | a kit is a bundle of functions: a record or a module does it

The classes `IndiaKit` and `JapanKit` have no data and no secrets. Each is a bundle of three answers. In a language where functions are values, a frozen record with functions says the same:

```py run after=both hl="class Kit: || JAPAN = Kit("
from collections.abc import Callable


@dataclass(frozen=True)
class Kit:
    price: Callable[[int], str]
    label: Callable[[Person], list[str]]
    tax_percent: int


INDIA = Kit(Rupees().show, SmallToLarge().lines, 5)
JAPAN = Kit(Yen().show, LargeToSmall().lines, 8)
KITS = {"IN": INDIA, "JP": JAPAN}

kit = KITS["JP"]
print(kit.price(900), "/", kit.label(sato)[0])
```

If a field is missing, the row cannot even be written down. One step further: two files `india.py` and `japan.py` with the same three functions are two factories as well, and a **module** can be passed as an argument. Python's typing rules allow a module where a `Protocol` is asked for, if it has the right functions.

::: predict Which row is this?
A test for the order page should run without a real calendar, a real clock and a real payment company. The program uses an abstract factory `Services` with `calendar()`, `clock()` and `payments()`. What do you write for the test?
---
A third row: `PretendServices`, which makes three stand-ins that fit each other, for example a clock that stands still on 1 March and a calendar that knows about 1 March. This is a very common use. "The set for tests" is a family too, and mixing one real member into it costs real money.
:::

## Not the same as its neighbours | the difference | one hole, one row, or two free sides

| | [Factory method](@factory-method) | Abstract factory | [Builder](@builder) |
| --- | --- | --- | --- |
| Makes | one object | a set of different objects that match | one object from many parts |
| Is | a method inside the class that has the job | an object of its own that is passed around | an object that collects, then delivers |
| You change it by | writing a subclass | handing in another factory | giving other parts |
| It protects | the job from the name of the class | the match between the products | the object from being half finished |

They like to meet: the methods of an abstract factory are often factory methods, overridden in each concrete factory.

And look at the wish behind it. If every price tag could go with every address label, you would not want rows at all. You would want to combine freely, with two separate parameters. An abstract factory **forbids** combinations. Use it only if they are wrong.

::: trade How do you keep a set together?
- An `if` in each place | nothing to build | one forgotten place mixes the set | one place, or one kind of thing
- One parameter for each member | free combinations | nothing stops a wrong one | members are independent
- A record of functions, or a module | short, and a missing member is found | all members share one flat list | the members are small: the usual choice in Python
- An abstract factory with classes | members can have state, and kits can make many objects each | many small classes, and a new column opens every kit | three or more kinds, several families, both sides large
:::

::: trap The kit that travels everywhere
Soon every class takes the whole `CountryKit`, although it needs only the price tag. Then every class depends on addresses and taxes too. Give the kit to the one place that puts the page together, and hand on only the member that is needed. It is the rule of [small interfaces](@isp) again.
:::

::: draw Dark, light and high contrast
An app draws buttons, text fields and menus. There are three looks: light, dark, high contrast. A dark menu with a light button cannot be read. Draw the grid first, then the class diagram with the class `Window` as client. Which arrow must not exist?
---
```class alt="Window points to the interface Look with button, field and menu. LightLook, DarkLook and ContrastLook implement it. DarkLook makes a DarkButton that implements Button." gx=44
class Window @0,0
+ draw()
interface Look @1,0
+ button(text) -> Button
+ field() -> Field
+ menu(items) -> Menu
interface Button @3,0
+ paint()
class LightLook @0,1
class DarkLook @1,1 {c=v}
class ContrastLook @2,1
class DarkButton @3,1 {c=v}
Window --> Look
Window ..> Button "paints" {from=t to=t}
LightLook ..|> Look
DarkLook ..|> Look
ContrastLook ..|> Look
DarkButton ..|> Button
DarkLook ..> DarkButton "makes" {from=b to=b}
```
The grid has three rows (looks) and three columns (button, field, menu), so nine small products. The arrow that must not exist goes from `Window` to `DarkButton`. And be honest: if the looks differ only in **colours**, no factory is needed. One `Colours` record with ten values does it.
:::

::: quiz Dabba uses an abstract factory for four countries. Which wish is the expensive one?
- [ ] A fifth country
- [x] Each country also gets its own rules for food labels
- [ ] Japan changes its price tag
---
A country is a row: one new factory. Food labels are a new column: the interface grows, and all four factories must be opened. The third wish changes one product class and nothing else.
:::
