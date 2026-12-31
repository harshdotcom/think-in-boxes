---
title: "Prototype: copy the good one"
key: Prototype
lead: "Do not build it again from the beginning. Take one that is already right, copy it, and change what differs. The idea takes one line. The work is to decide what a copy shares with the original."
hook: "The first poster took a whole evening. The next three take a minute: copy it and change the date."
links: "value-objects: what never changes can be shared without fear; objects: two boxes with the same content are still two boxes; factory-method: the class decides, here an example decides; flyweight: the opposite plan, share instead of copy; memento: a copy kept in order to go back; composite: copying a whole tree"
terms: "prototype = an object that is there to be copied; clone = make a copy of an object by asking the object itself; shallow copy = a new object whose fields still point to the same things; deep copy = a new object with copies of everything inside, all the way down; template = a prototype that a user has made"
docs: "copy, shallow and deep copy operations, Python documentation | https://docs.python.org/3/library/copy.html; sklearn.base.clone, scikit-learn documentation | https://scikit-learn.org/stable/modules/generated/sklearn.base.clone.html; Inheritance and the prototype chain, MDN | https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Inheritance_and_the_prototype_chain"
---
```scene alt="A big festival poster hangs on the wall, with a lunch box, the word Diwali and a date. An arrow leads to three smaller posters that look the same but carry other words and dates. Bhola is proud, Juhi writes on the last one."
const g=room({lamp:0}); const poster=(x,y,k,a,b,f)=>{box(x,y,84*k,112*k,'',{fill:'paper',r:3}); box(x+6*k,y+6*k,72*k,56*k,'',{fill:f,r:2}); dabba(x+42*k,y+58*k,{k:.62*k,code:''}); text(x+42*k,y+82*k,a,{size:Math.max(13,17*k),b:1,c:'dark'}); text(x+42*k,y+101*k,b,{size:Math.max(13,14*k),c:'dark'});}; poster(26,44,1.2,'Diwali','29 Oct','y'); bhola(168,g,{look:'l',mood:'proud',pose:'hips'}); arrow([200,70],[226,70],{c:'soft'}); poster(232,24,.72,'Holi','22 Mar','y'); poster(302,24,.72,'Eid','10 Mar','y'); poster(372,24,.72,'Onam','12 Sep','y'); juhi(440,g,{look:'l',mood:'happy',pose:'up'});
```

::: why
A constructor needs to be told everything: which class, which size, which colour, which twelve settings. But often the knowledge is already there, and not in the code. It is in an **object** that somebody has set up with care. This object knows its own class and all of its settings. So the cheapest complete description of *one more like this* is the thing itself. Ask it to make a copy, and you need to know nothing about it at all.
:::

::: talk
bhola proud: This poster is perfect. Now one for Holi, one for Eid, one for each kitchen.
juhi: Copy it and change the words.
gadbad grin: I'll change the colour of only one. Watch the others!
:::

## Duplicate this, whatever it is | the pain | to copy from outside, you must know every class

Dabba has a small poster editor for its kitchens. A poster holds texts, pictures and groups. Somebody selects a thing and presses *Duplicate*. The button has no idea what is selected.

```py plain
def duplicate(thing):
    if isinstance(thing, Text):
        return Text(thing.words, thing.x, Style(thing.style.colour))
    if isinstance(thing, Picture):
        return Picture(thing.photo, thing.x)
    if isinstance(thing, Group):
        return Group([duplicate(child) for child in thing.children])
    raise TypeError(thing)
```

Each new class opens this function. It must know every field, also private ones. And when `Text` gets a field `bold`, nobody will remember this place: the copy is quietly not bold.

## Ask the thing itself | the pattern | each class knows how to copy itself

```class alt="Editor points to the class Element, which has clone. Text, Picture and Group extend it. Group has a list of children. Picture points to a shared Photo." gy=70
class Editor @0,0
- shelf: dict[str, Element]
+ duplicate(thing)
class Element @1,0
+ id: int
+ x: int
+ clone() -> Element
class Text @0,1
- style: Style
class Group @1,1
- children: list
class Picture @2,1
class Photo @3,1 {c=y}
- pixels: bytes
Editor --> Element "copies"
Text --|> Element
Group --|> Element
Picture --|> Element
Picture --> Photo "shares"
```

```py run type as=draw hl="def clone || new.style = || new.children = [child.clone()"
import copy
from dataclasses import dataclass, field
from itertools import count
from typing import Self

ids = count(1)


@dataclass
class Element:
    x: int
    id: int = field(default_factory=lambda: next(ids), kw_only=True)

    def clone(self) -> Self:
        new = copy.copy(self)
        new.id = next(ids)
        return new


@dataclass
class Style:
    colour: str


@dataclass
class Text(Element):
    words: str
    style: Style

    def clone(self) -> Self:
        new = super().clone()
        new.style = copy.copy(self.style)
        return new


@dataclass
class Group(Element):
    children: list[Element]

    def clone(self) -> Self:
        new = super().clone()
        new.children = [child.clone() for child in self.children]
        return new
```

```py run as=use after=draw hl="picked.clone()"
@dataclass(frozen=True)
class Photo:
    name: str
    pixels: bytes = field(repr=False)


@dataclass
class Picture(Element):
    photo: Photo


def duplicate(picked: Element) -> Element:
    new = picked.clone()
    new.x += 10
    return new


thali = Photo("thali.jpg", b"..." * 100_000)
card = Group(0, [Text(5, "Diwali", Style("gold")), Picture(5, thali)])
second = duplicate(card)
print(second)
assert isinstance(second, Group)
print("own id:", second.id != card.id)
```

`duplicate` need not be opened for a class written next year. That class only has to get its own `clone` right. `Picture` did not even need a method: the one from `Element` is right for it.

## What does a copy share? | copy or share | new, copied or shared: decide for every field

`copy.copy` makes a **shallow copy**: a new object, whose fields point to the same things as before. `copy.deepcopy` makes a **deep copy**: everything inside is copied too, all the way down. Neither knows what your fields *mean*. For each field there are three answers:

```cells alt="Three rows. New: the id. Copied: style, children, position. Shared: the photo."
new | id {g} | created at {g} | _
copied | x {b} | style {b} | children {b}
shared | photo {y} | font {y} | _
> what says who it is: new. What may change: copied. What never changes: shared.
```

- **New**: whatever says *who* it is. An order that was copied with its number exists twice, and the second payment lands on the first order.
- **Copied**: everything that may be changed later on one of the two.
- **Shared**: what can never change. 300 KB of pixels need to be there only once. The Python manual says it as a warning: a deep copy *may copy too much*, for example data that was meant to be shared.

::: predict Gadbad paints
Suppose `Text` had no `clone` of its own and used the one of `Element`. The posters for Diwali and Holi are copies of each other. Now the colour of one is changed.
```py run after=use wrong hl="holi.style.colour = "
@dataclass
class LazyText(Element):
    words: str
    style: Style


diwali = LazyText(0, "Diwali", Style("gold"))
holi = diwali.clone()
holi.words = "Holi"
holi.style.colour = "pink"
print(diwali.words, diwali.style.colour, "|", holi.words, holi.style.colour)
```
---
Both are pink. `words` was **replaced** in the copy, so nothing happened to the original. `style` was **changed inside**, and there is only one `Style` object. This is the most common mistake with copies: the test with the text is green, and the colour goes wrong a month later.
:::

```strip alt="Three panels. First: a poster is copied, both have a pot of gold paint behind them, joined to one pot. Second: Gadbad pours pink into the pot. Third: both posters are pink and Bhola is shocked."
cap: The copy got its own paper, but both are painted from one pot.
const g=room({y:200,lamp:0}); const p=(x,w,f)=>{box(x,52,76,72,'',{fill:f,r:3}); text(x+38,94,w,{size:16,b:1,c:'dark'});}; p(40,'Diwali','y'); p(184,'Holi','y'); box(126,152,48,40,'pot',{fill:'y',size:14}); line(80,124,140,152,{c:'soft'}); line(220,124,160,152,{c:'soft'});
---
cap: Somebody changes the paint for one of them.
const g=room({y:200,lamp:0}); box(150,150,48,42,'pot',{fill:'r',size:14}); gadbad(80,g,{look:'r',mood:'laugh',k:1.2,hr:[144,120]}); path('M150 112 L176 126 L170 150 L160 150 Z',{fill:'r'}); 
---
cap: And both have changed.
const g=room({y:200,lamp:0}); const p=(x,w)=>{box(x,40,70,66,'',{fill:'r',r:3}); text(x+35,79,w,{size:15,b:1,c:'dark'});}; p(16,'Diwali'); p(100,'Holi'); bhola(232,g,{look:'l',mood:'shock',pose:'face'});
```

## Bhola makes his own kinds | templates | a user can create a kind while the program runs

Here is what a [factory](@factory-method) cannot do. With a factory, every kind is a class or a line in a table, written by a programmer. With prototypes, a kind is an **object**, and objects can be made at lunch time.

::: bhola Save this as a template
"This card with the gold text and the thali: I want it on the shelf on the left. And everybody drags it from there!" What do you store on the shelf, and at which two moments do you have to copy?
---
```py run after=use hl="shelf[name] = picked.clone() || return shelf[name].clone()"
shelf: dict[str, Element] = {}


def save_template(name: str, picked: Element) -> None:
    shelf[name] = picked.clone()


def drag_from_shelf(name: str) -> Element:
    return shelf[name].clone()


title = Text(0, "Diwali", Style("gold"))
save_template("festival title", title)
title.style.colour = "grey"

first, other = (drag_from_shelf("festival title") for _ in range(2))
print(first, first.id != other.id)
```
Twice: when it goes **onto** the shelf, or the template would change together with Bhola's poster, and when it comes **off**, or everybody would edit the template. The shelf is called a *prototype registry*. No class was written for "festival title".
:::

## Let the library copy | lighter | copy.replace for frozen things, deepcopy with a rule

If the object is frozen, the whole question of sharing disappears. You make a new one with a few differences:

```py run hl="copy.replace(diwali || __deepcopy__"
import copy
from dataclasses import dataclass


@dataclass(frozen=True)
class Poster:
    title: str
    day: str
    colour: str = "gold"
    kitchens: tuple[int, ...] = ()


diwali = Poster("Diwali", "29 Oct", kitchens=(7, 9))
holi = copy.replace(diwali, title="Holi", day="22 Mar")
print(holi)


class Photo:
    def __init__(self, pixels: bytes) -> None:
        self.pixels = pixels

    def __deepcopy__(self, memo: dict[int, object]) -> "Photo":
        return self


page = {"left": Photo(b"..."), "words": ["Diwali"]}
other = copy.deepcopy(page)
print(other["left"] is page["left"], other["words"] is page["words"])
```

`copy.replace` exists since Python 3.13 (before that: `dataclasses.replace`). And with `__deepcopy__` a class can tell the library its own rule. Here a photo says: *share me*.

scikit-learn does something similar for a purpose of its own. Its `clone(estimator)` copies all **settings** of a model but none of what it has **learned**, so that each training run starts fresh from the same recipe.

::: deep What deepcopy does about circles
A group knows its children, and each child knows its group. A naive copy would run in a circle for ever. `deepcopy` keeps a notebook, called `memo`: *this original already has that copy*. When it meets an object for the second time, it uses the copy from the notebook. That solves the circle. It also keeps the shape: two texts that shared one style before share one new style afterwards.
:::

Some things cannot be copied, because they are a connection to something outside the program:

```py error="TypeError" hl="copy.deepcopy(kitchen)"
import copy
import threading


class Kitchen:
    def __init__(self) -> None:
        self.lock = threading.Lock()
        self.orders: list[str] = []


kitchen = Kitchen()
copy.deepcopy(kitchen)
```

The same goes for open files and network connections. If your object holds one, it needs its own `clone`, which decides what the copy gets.

::: trap JavaScript's prototypes are another thing
In JavaScript every object has a *prototype*, but nothing is copied. The object keeps a **link** to it, and when a property is missing, the search goes on there. If you change the prototype later, all objects that are linked to it notice. In the pattern a clone is on its own from the first second.
:::

::: trade Where does a new object come from?
- Constructor | clear, complete, nothing is inherited by accident | you must know the class and all settings | the normal case
- [Factory](@factory-method) | the class stays hidden | kinds are fixed when the program is written | kinds come from programmers
- Clone of a prototype | no class needed, settings come along, users can make kinds | for each field you must decide: new, copied, shared | duplicate buttons, templates, objects that take long to set up
- `replace` on a frozen value | one line, no sharing problem | works for values only, not for things with an identity | settings, addresses, plans
:::

::: draw Copy last week's order
"Order the same as last Tuesday" is a button in the app. An `Order` has: a number, the customer, the lines (dish, count, price), the delivery address, a coupon that was used, a status, a payment. Make the table with three rows: new, copied, shared. Which fields fit into none of the three?
---
```cells alt="New: number, status, payment empty. Copied: lines. Shared: customer, address. Not taken over: coupon and old prices."
new | number {g} | status: open {g} | payment: none {g}
copied | lines {b} | _ | _
shared | customer {y} | address (frozen) {y} | _
ask again | price {r} | coupon {r} | sold out? {r}
> the last row has nothing to do with copying: yesterday's facts may be wrong today
```
The fourth row is the important one. A clone copies the **past**. The price of Tuesday, the coupon that was valid once, the dish that is no longer on the menu: these have to be asked again. So the better method is perhaps not `clone()` but `order_again(menu)`.
:::

::: quiz A copied poster shares its `Photo` object with the original. When is that a mistake?
- [ ] Always: a real copy shares nothing
- [ ] When the photo is large
- [x] When the photo can be changed after it was made
---
Sharing something that never changes cannot be noticed by anyone, and it saves memory. The moment somebody can write to the shared object, a change to one poster appears on the other.
:::
