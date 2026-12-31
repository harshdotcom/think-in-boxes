---
title: "Mediator: everybody talks to one"
key: Mediator
lead: "When many objects must react to each other, every pair of them becomes a connection. Let each one know only a person in the middle, and put the rules about working together there."
hook: "Without her, every station shouts at every other. With her, each station hears one voice, and says one thing: ready."
links: "observer: many listeners, but nobody in the middle who decides; facade: also one front for many, but the many do not know it; coupling: why the number of lines matters; dip: how the parts can know the middle without knowing its class; services: the same question between whole programs"
terms: "mediator = an object that holds the rules about how others work together, so that they need not know each other; colleague = one of the objects that report to the mediator; hub and spoke = all lines go through one middle point; god object = a class that knows and does too much; derived state = values that are calculated from others and never stored"
docs: "Communication between nodes and the control plane, Kubernetes | https://kubernetes.io/docs/concepts/architecture/control-plane-node-communication/; Sharing state between components, React | https://react.dev/learn/sharing-state-between-components; Command handlers and MediatR, .NET microservices guide | https://learn.microsoft.com/en-us/dotnet/architecture/microservices/microservice-ddd-cqrs-patterns/microservice-application-layer-implementation-web-api"
---
```scene alt="Juhi stands in the middle of the kitchen with a list. Four stations around her, rice, curry, packing and rider, are each connected by one line to her and not to each other."
const g=room({lamp:0}); const S=[[18,40,'rice','o'],[18,140,'curry','r'],[366,40,'packing','g'],[366,140,'rider','b']]; S.forEach(([x,y,t,c],i)=>{ line(i<2?x+96:x,y+22,i<2?214:266,i%2?142:104,{c:'steel',w:4}); }); S.forEach(([x,y,t,c])=>box(x,y,96,44,t,{fill:c,size:17})); juhi(240,g,{look:'r',mood:'happy',pose:'hold',hold:'list',say:'Now pack!',sx:-14});
```

::: why
Two people who work together need one line between them. Three need three, ten need forty-five: for *n* people it is n(n − 1) / 2. The number of lines grows with the **square** of the number of parts. Each line is knowledge that one part has about another, and each must be understood before you change anything. There is one way to make it grow slowly again: nobody talks to anybody except to the one in the middle. Then ten parts need ten lines.
:::

::: talk
bhola: When they choose pick-up, hide the address.
bhola: And no cash. And the button, when it is all filled in.
juhi think: So the switch knows the address, the payment and the button.
gadbad laugh: And the button knows them all!
:::

## Everybody knows everybody | the pain | n parts, n(n-1)/2 possible lines

The order form in the app has four parts. Each choice in one of them has consequences in the others. Written directly, it looks like this:

```py run wrong notype hl="self.address || self.payment || self.button || self.way"
class Way:
    def pick(self, value):
        self.value = value
        self.address.enabled = value == "home"
        if value == "pick up" and self.payment.value == "cash":
            self.payment.value = "card"
        self.button.enabled = value == "pick up" or bool(self.address.text)


class Address:
    text, enabled = "", True

    def type(self, text):
        self.text = text
        self.button.enabled = self.way.value == "pick up" or bool(text)


print("the rule for the button stands in two places")
```

The rule *when may you order?* is in `Way` **and** in `Address`, and it will soon be in `Payment`. None of these classes can be used in another form, because each expects its three neighbours. And you cannot read anywhere how the form as a whole behaves.

```arch alt="Left, four parts of a form with lines between every pair, six in all. Right, the same four parts, each with one line to the order form in the middle."
a1: app "way" @0,0
a2: app "address" @1,0
a3: app "payment" @0,2
a4: app "button" @1,2
a1 -- a2 {c=r}
a1 -- a3 {c=r}
a2 -- a4 {c=r}
a3 -- a4 {c=r}
a1 -- a4 {c=r straight}
a2 -- a3 {c=r straight}
b1: app "way" @2.3,0
b2: app "address" @4.3,0
b3: app "payment" @2.3,2
b4: app "button" @4.3,2
m: gate "order form" @3.3,1 {c=y icon=box}
b1 -- m {straight}
b2 -- m {straight}
b3 -- m {straight}
b4 -- m {straight}
```

## One in the middle | the pattern | parts report a change, the middle decides what follows

```class alt="Mediator is an interface with changed. OrderForm implements it and owns the four widgets. Every widget knows only the Mediator."
interface Mediator @0,0
+ changed(who: Widget)
class OrderForm @0,1 "OrderForm (concrete mediator)"
- way, payment: Choice
- address: Text
- button: Widget
+ changed(who: Widget)
abstract Widget @1.5,0 "Widget (colleague)"
- form: Mediator
class Choice @1,1
+ value: str
+ pick(value)
class Text @2,1
+ text: str
+ type(text)
OrderForm ..|> Mediator
Widget --> Mediator "I changed"
Choice --|> Widget
Text --|> Widget
```

```py run as=form type hl="self._form.changed(self)"
from typing import Protocol


class Mediator(Protocol):
    def changed(self, who: "Widget") -> None: ...


class Widget:
    def __init__(self, form: Mediator) -> None:
        self._form = form
        self.enabled = True


class Choice(Widget):
    value = ""

    def pick(self, value: str) -> None:
        self.value = value
        self._form.changed(self)


class Text(Widget):
    text = ""

    def type(self, text: str) -> None:
        self.text = text
        self._form.changed(self)
```

These classes know nothing about lunches. You can put them into any form. All that is special about *this* form stands in one place:

```py run after=form as=order hl="def changed || self.address.enabled = || self.button.enabled ="
class OrderForm:
    def __init__(self) -> None:
        self.way, self.payment = Choice(self), Choice(self)
        self.address, self.button = Text(self), Widget(self)
        self.way.value, self.payment.value = "home", "card"
        self.changed(self.way)

    def changed(self, who: Widget) -> None:
        home = self.way.value == "home"
        self.address.enabled = home
        if not home and self.payment.value == "cash":
            self.payment.value = "card"
        self.button.enabled = not home or bool(self.address.text)

    def show(self) -> str:
        may = "may order" if self.button.enabled else "not yet"
        return f"{self.way.value}, {self.payment.value}, {may}"


form = OrderForm()
form.payment.pick("cash")
print(form.show())
form.address.type("Hill Road 4")
print(form.show())
form.way.pick("pick up")
print(form.show())
```

```seq alt="The customer picks pick up. The way widget tells the form that it changed. The form reads the values, switches the address off, sets the payment to card and enables the button."
actors: c "Customer" client, w "way" app, f "OrderForm" gate, a "address" app, p "payment" app, b "button" app
c -> w: pick up
w -> f: changed(self)
busy f
f -> a: enabled = False
f -> p: value = card
f -> b: enabled = True
free f
```

The classic names: `OrderForm` is the **concrete mediator**, and the widgets are its **colleagues**. Look at the word `changed`. The switch does not say *hide the address*. It says only what happened **to itself**, and that is what makes it free. If a part tells the middle what others should do, the old line is still there, with a detour.

::: gadbad Round and round
In `changed`, somebody writes `self.payment.pick("card")` instead of `self.payment.value = "card"`. It looks tidier. When does it go wrong?
---
`pick` reports to the form, the form calls `changed` again, inside the first call. Here the second round finds *card* and stops. If two rules push each other, *A on means B off* and *B off means A on*, it never stops, and Python ends it with a `RecursionError`. So the mediator should **set** values quietly and not play the user. Another guard is a flag "I am busy", which makes the mediator ignore reports that it caused itself.
:::

## Do not grow a king | the limit | one mediator for one conversation

The rules had to go somewhere, and now they are all in one class. With forty widgets that class has 900 lines, and you have built a **god object**: one that knows everything and that everybody must edit. Three things keep it healthy.

- **Only rules about working together.** Whether a phone number is valid is the business of the phone field. The mediator only asks `is_valid`.
- **One conversation, one mediator.** Address and city form one group, payment and voucher another. Each group gets its own, and a small one connects the two.
- **No work.** It decides who does something next. It does not cook.

::: bhola A gift
"If it is a gift, the bill must not be in the box, and cash is forbidden: the poor person at the door should not pay for their own present!" One new switch. What do you touch?
---
`Choice` and `Text` stay closed. The new switch is another `Choice`. The bill in the box is a matter for the packing list and not for this form. The form gets one line where it is created and one condition where cash is decided:

```py run after=order
class GiftForm(OrderForm):
    def __init__(self) -> None:
        self.gift = Choice(self)
        super().__init__()

    def changed(self, who: Widget) -> None:
        if self.gift.value == "yes" and self.payment.value == "cash":
            self.payment.value = "card"
        super().changed(who)


form = GiftForm()
form.address.type("Hill Road 4")
form.payment.pick("cash")
form.gift.pick("yes")
print(form.show())
form.payment.pick("cash")
print(form.show())
```
(In real code you edit `OrderForm`. The subclass is here so that you see only what is new.) The second line shows why the rule sits in the middle: it holds from **both** sides, whichever switch is moved last.
:::

## Or calculate it | lighter | keep few facts, derive everything else

Half of the work above was to keep values in step: enabled, disabled, back to card. You can avoid this work. Store only what the customer **decided**, and calculate all the rest from it, each time anew.

```py run hl="def view || paid_by = || ready ="
from dataclasses import dataclass, replace


@dataclass(frozen=True)
class Wishes:
    way: str = "home"
    payment: str = "card"
    address: str = ""


def view(w: Wishes) -> dict[str, object]:
    home = w.way == "home"
    paid_by = w.payment if home else "card"
    ready = not home or bool(w.address)
    return {"address": home, "payment": paid_by, "may order": ready}


wishes = Wishes(payment="cash", address="Hill Road 4")
print(view(wishes))
print(view(replace(wishes, way="pick up")))
```

There is no message any more, so there is no order of messages and no circle. The rules are one pure function, and a test is one line. Even better: whoever switches to *pick up* and back again still has *cash*, because the wish was never overwritten. This is how forms are built with React and its relatives. React's manual calls the first step *lifting state up*: if two parts must always change together, take the state out of both and give it to their common parent. The parent is the mediator, and it has almost nothing left to do.

## Where you meet it | in the wild | control planes, chat rooms, message dispatchers

**Kubernetes** has, in the words of its manual, a *hub and spoke* pattern: everything the nodes ask for ends at the API server, and none of the other parts of the control plane is made to be called from outside. A new kind of part needs to understand one interface and not ten.

**A chat room.** People do not send to people. They send to the room, and the room knows who is in it, who is muted, and what is stored.

**MediatR**, a well-known .NET library, carries the name. An action is packed into a [command](@command), and the library finds the one handler for it. That is a small part of the pattern: it separates sender and receiver, but it holds no rules about how several objects work together.

::: trade Several objects must react to each other
- They call each other | the code says directly what happens | up to n(n − 1) / 2 connections | two or three parts that always live together
- [Observer](@observer) | no middle, new listeners are free | nobody sees the whole, and rules hide in listeners | reactions that do not depend on each other
- Mediator | all rules of the conversation on one page, parts can be used elsewhere | the middle tends to grow, and nothing works without it | the reaction depends on several parts at once
- Derived state | no messages at all, simple tests | everything is calculated again each time | screens, forms, prices
:::

And [Facade](@facade)? It also stands before many objects. But the traffic goes one way: outsiders call the facade, and the parts behind it do not know that it exists. A mediator is known to its parts, and they talk to it all day.

::: draw The clever house
A window sensor, a heating, a rain sensor, a lamp and a button *I am leaving*. Rules: window open means heating off. Rain means close the window. Leaving means everything off, unless somebody else is at home. First draw it without a middle, then with one. Which rule cannot be written with observers alone without somebody knowing too much?
---
```arch alt="Home, in the middle, has one line to each of the window, the heating, the rain sensor, the lamp, the leaving button and a sensor that knows who is at home. The rules stand in the middle."
w: app "Window" @0,0
r: monitor "Rain sensor" @1.5,0
b: person "I am leaving" @3,0
h: gate "Home" "all three rules" @1.5,1.2 {c=y icon=box}
o: app "Heating" @0,2.4
p: monitor "Who is here?" @1.5,2.4
l: app "Lamp" @3,2.4
w <-> h
r -> h
b -> h
h -> o
p -> h
h -> l
```
The third one: *leaving* depends on the button **and** on who else is at home, and it acts on all devices. As a listener, the lamp would have to know about people, and so would the heating. The first rule alone would be fine as an observer: one cause, one effect.
:::

::: quiz In a design with a mediator, which message shows that the pattern has been misunderstood?
- [ ] The switch tells the form: "I was changed"
- [ ] The form tells the address field: "be disabled"
- [x] The switch tells the form: "disable the address field"
---
Then the switch knows that there is an address field and what should happen to it. The line between the two still exists, it only runs through the middle. A colleague reports what happened to itself, and the mediator draws the conclusion.
:::
