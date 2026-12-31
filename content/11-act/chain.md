---
title: "Chain of responsibility: not mine, ask the next"
key: Chain
lead: "A request walks along a row of handlers. Each one either deals with it or passes it on. The sender knows only the first one, and the row can be made longer, shorter or reordered without anybody noticing."
hook: "Somebody wants ₹300 back. The rider may give 50, the office 500, Bhola anything. The slip of paper walks until somebody may say yes."
links: "decorator: also one inside the other, but nobody there may stop the call; command: the request itself as an object; template-method: the step \"decide or pass on\" is one; gateway: a chain of checks at the door of a whole system; observer: tells everyone, a chain looks for one"
terms: "chain of responsibility = a row of handlers through which a request walks until one of them deals with it; handler = one link of the chain; middleware = a layer around the real work that sees each request on its way in and each answer on its way out; short circuit = a layer answers by itself, and nothing behind it runs"
docs: "Middleware, Django documentation, version 6.1 | https://docs.djangoproject.com/en/6.1/topics/http/middleware/; DOM Standard, events and listeners | https://dom.spec.whatwg.org/#events; Logger.propagate, Python documentation | https://docs.python.org/3/library/logging.html#logging.Logger.propagate"
---
```scene alt="Three figures stand in a row under signs: a rider, up to 50 rupees, Juhi at the office, up to 500, and Bhola, any amount. A slip for 300 rupees has passed the rider and reaches Juhi."
const g=room({lamp:0}); [[80,'up to ₹50'],[240,'up to ₹500'],[405,'any amount']].forEach(([x,t],i)=>box(x-54,24,108,30,t,{fill:['b','g','o'][i],size:15})); person(80,g,{i:0,look:'r',pose:'give',mood:'calm'}); juhi(240,g,{look:'l',mood:'happy',pose:'give'}); paper(140,g-88,42,30,'',{fill:'y'}); text(161,g-68,'₹300',{size:14,b:1,c:'dark'}); bhola(405,g,{look:'l',pose:'cross',mood:'calm'}); arrow([286,g-60],[368,g-60],{dash:1,c:'soft'}); text(327,g-74,'if not',{size:14,c:'soft'});
```

::: why
Many questions have the form *who can deal with this?*, and the one who asks does not know the answer. A customer with a cold lunch should not have to study who at Dabba may give back how much money. If the sender must know it, then every change of the rules reaches every sender. But each **receiver** knows one thing for certain: whether it is a case for *them*. That is enough. Put the receivers in a row, give each of them one honest question, and let the request find its own way.
:::

::: talk
juhi: Who decides about refunds?
bhola: Up to fifty, the rider. Up to five hundred, the office. Then me.
bhola: Unless it is a festival. Then my cousin, before me.
gadbad grin: And if nobody feels responsible?
:::

## One function that knows everybody's limits | the pain | one place holds the rules of three people

```py run wrong
def refund(amount: int, photo: bool, on_the_road: bool) -> str:
    if amount <= 50 and on_the_road:
        return "rider gives it back"
    elif amount <= 500 and photo:
        return "office sends it"
    return "Bhola calls the customer"


print(refund(300, photo=True, on_the_road=False))
```

The rules of the rider, the office and Bhola sit in one function. Their **order** is hidden in the order of the `elif` lines. Bhola's cousin for the festival week would be a new branch in the middle of it, with one more argument, and it would have to go away again after a week.

## Each one asks itself | the pattern | decide it, or hand it to the next

```class alt="Desk is an abstract handler that holds the next Desk. Rider, Office and Owner inherit from it. The customer app knows only Desk."
class App @0,0 "App (client)"
abstract Desk @1,0 "Desk (handler)"
- after: Desk | None
+ ask(claim) -> str
# decide(claim) -> str | None
class Rider @0,1
# decide(claim)
class Office @1,1
# decide(claim)
class Owner @2,1
# decide(claim)
App --> Desk "asks the first"
Desk --> Desk "after"
Rider --|> Desk
Office --|> Desk
Owner --|> Desk
```

```py run as=desks type hl="answer = self.decide(claim) || self.after.ask(claim) || raise LookupError"
from abc import ABC, abstractmethod
from dataclasses import dataclass


@dataclass(frozen=True)
class Claim:
    amount: int
    photo: bool = False
    on_the_road: bool = False


class Desk(ABC):
    def __init__(self, after: "Desk | None" = None) -> None:
        self.after = after

    def ask(self, claim: Claim) -> str:
        answer = self.decide(claim)
        if answer is not None:
            return answer
        if self.after is None:
            raise LookupError(f"nobody took {claim}")
        return self.after.ask(claim)

    @abstractmethod
    def decide(self, claim: Claim) -> str | None: ...
```

```py run after=desks as=people
class Rider(Desk):
    def decide(self, claim: Claim) -> str | None:
        if claim.on_the_road and claim.amount <= 50:
            return "rider gives it back"
        return None


class Office(Desk):
    def decide(self, claim: Claim) -> str | None:
        proven = claim.photo and claim.amount <= 500
        return "office sends it" if proven else None


class Owner(Desk):
    def decide(self, claim: Claim) -> str | None:
        return "Bhola calls the customer"


first = Rider(Office(Owner()))
print(first.ask(Claim(40, on_the_road=True)))
print(first.ask(Claim(300, photo=True)))
print(first.ask(Claim(300)))
```

The classic names: `Desk` is the **handler**, `after` is its **successor**, and the three children are **concrete handlers**. `Office` does not know that a rider asked before it, nor who comes after. The order now stands in one readable line: `Rider(Office(Owner()))`.

```flow alt="A claim enters. The rider asks may I. If yes, done. If no, the office asks the same. If no, Bhola. After the last one there is a red box, nobody took it."
c: start "claim" @0,0
r: ask "rider:\nmay I?" @1,0
o: ask "office:\nmay I?" @2,0
b: ask "Bhola:\nmay I?" @3,0
e: err "end of the row" "raise an error" @4,0
d: ok "answered" @2,1.1
c -> r
r -> o "no"
o -> b "no"
b -> e "no"
r -> d "yes" {vh}
o -> d "yes"
b -> d "yes" {vh}
```

::: gadbad The claim that nobody took
Bhola is on holiday, so somebody removes `Owner` from the end of the row. A claim for ₹900 comes in. What does the customer see, if the last handler returns nothing instead of raising an error?
---
Nothing at all. No refund, no refusal, no error in the log. It is the typical fault of this pattern: a chain **does not promise that anybody answers**. So decide what happens at the end, and make it loud. Here `ask` raises `LookupError`. The other good way is a last handler that takes everything, like `Owner`, and a test that checks that the row ends with it.
:::

## A row is a list | lighter | functions in a list, take the first answer

If the links have no data of their own, you need neither the classes nor the pointers from one to the next. A chain is a list of functions and a loop:

```py run after=desks as=list hl="for step in steps"
from collections.abc import Callable

Step = Callable[[Claim], str | None]


def rider(claim: Claim) -> str | None:
    small = claim.on_the_road and claim.amount <= 50
    return "rider gives it back" if small else None


def office(claim: Claim) -> str | None:
    proven = claim.photo and claim.amount <= 500
    return "office sends it" if proven else None


def owner(claim: Claim) -> str | None:
    return "Bhola calls the customer"


def ask(steps: list[Step], claim: Claim) -> str:
    for step in steps:
        if (answer := step(claim)) is not None:
            return answer
    raise LookupError(f"nobody took {claim}")


print(ask([rider, office, owner], Claim(300, photo=True)))
```

You can print the list, count it, and build it from the settings. The linked objects are worth it only when a handler must do something **after** the next one has answered. That case is so common that it has its own name.

## Layers around the work | middleware | in through all layers, out in reverse order

In a web server, many things happen to every request: log it, check who it is, count it, catch errors. None of them *is* the work. Each one is a function that receives the next function and returns a new one around it.

```py run as=onion hl="response = inner(request) || return Response(401 || reversed(layers)"
from collections.abc import Callable
from dataclasses import dataclass


@dataclass(frozen=True)
class Request:
    path: str
    user: str | None = None


@dataclass(frozen=True)
class Response:
    status: int
    body: str = ""


Handler = Callable[[Request], Response]
Layer = Callable[[Handler], Handler]


def log(inner: Handler) -> Handler:
    def handle(request: Request) -> Response:
        print("in ", request.path)
        response = inner(request)
        print("out", response.status)
        return response

    return handle


def login(inner: Handler) -> Handler:
    def handle(request: Request) -> Response:
        if request.user is None:
            return Response(401, "who are you?")
        return inner(request)

    return handle


def menu(request: Request) -> Response:
    print("    cooking the page for", request.user)
    return Response(200, "thali")


def wrap(core: Handler, layers: list[Layer]) -> Handler:
    for layer in reversed(layers):
        core = layer(core)
    return core


app = wrap(menu, [log, login])
app(Request("/menu", user="Asha"))
app(Request("/menu"))
```

```seq alt="The browser's request goes through log and login to menu, and the answer comes back through login and log. In a second story there is no user: login answers 401 by itself and menu is never called."
actors: b "Browser" client, l "log" shield, a "login" auth, m "menu" app
b -> l: /menu, Asha
l -> a: request
a -> m: request
m --> a: 200
a --> l: 200
l --> b: 200
... a stranger comes
b -> l: /menu
l -> a: request
a --> l: 401
l --> b: 401
```

This is called **middleware**. Django's manual compares it to an onion: a request goes through all layers to the middle, and the answer comes out through the same layers in reverse. A layer that answers without calling `inner` makes a **short circuit**, and nothing inside it ever sees the request. That is the chain again: *deal with it, or pass it on*. The new part is that a layer also sees the answer.

::: predict Swap two words
Somebody writes `wrap(menu, [login, log])` instead of `[log, login]`. The same requests come in. What is missing from the log?
```py run after=onion
app = wrap(menu, [login, log])
print(app(Request("/menu")).status)
```
---
The refused request. `login` is now outside and turns the stranger away before `log` ever hears of them. The people you would most like to see in the log, those who try without a login, are the ones that disappear. **The order of the layers is part of the behaviour.** Write a test for it, and a comment why.
:::

## Where you meet it | in the wild | web frameworks, browser events, log messages

**Django** applies its `MIDDLEWARE` list from top to bottom, and the manual explains the order with an example: the layer that knows the user must come after the one that opens the session, because it reads from it.

**Browsers.** A click on a button is first a click on the button, then on the box around it, and so on up to the whole page. This is called **bubbling**. Any listener on the way may call `stopPropagation()`, and then nobody further up hears of it.

**Python's logging** hands each message up from `dabba.kitchen` to `dabba` to the root, and this explains a small mystery that every Python programmer meets once:

```py run hl="propagate"
import logging
import sys

show = logging.StreamHandler(sys.stdout)
logging.getLogger().addHandler(show)
kitchen = logging.getLogger("dabba.kitchen")
kitchen.addHandler(show)

kitchen.warning("oven is cold")
kitchen.propagate = False
kitchen.warning("oven is hot")
```

The first message appears twice, because two links of the chain had a handler for it, and here nobody stops at the first one. The usual cure is one handler, at the root.

::: trade One request, many who might care
- if / elif in one function | all rules on one page | the rules of several people in one place | few rules, one owner
- A chain that stops at the first answer | links come and go, each can be tested alone | nobody promises an answer, and you must search for who gave it | approvals, looking something up in several places
- Middleware | sees the way in and the way out | the order matters and is not visible in the layers | logging, login, limits, errors
- [Observer](@observer) | everybody hears it | no answer comes back | reactions, not decisions
:::

And the neighbour in the family, [Decorator](@decorator)? The drawing is the same: one object holds the next. A decorator adds something and **always** passes the call on, so whoever calls it gets what the inner one promised. A link in a chain may **stop** the call. Middleware does a bit of both, which is why people use both names for it.

::: bhola My cousin, for one week
"During the festival my cousin decides everything up to ₹2,000, also without a photo. And claims from the office next door go straight to me, nobody else must see them." Build both rows, and count which old lines you touch.
---
```py run after=list
def cousin(claim: Claim) -> str | None:
    return "cousin pays at the stall" if claim.amount <= 2000 else None


usual: list[Step] = [rider, office, owner]
festival: list[Step] = [rider, office, cousin, owner]
neighbours: list[Step] = [owner]

print(ask(festival, Claim(900)))
print(ask(neighbours, Claim(40, on_the_road=True)))
```
One new function, and two new lists. No old line was touched. After the festival you delete the list, and the cousin is gone.
:::

::: draw An upload of a photo
Every photo of a cold lunch must pass these checks: not larger than 5 MB, really a picture, no virus, not sent before. Each check may refuse. Then it is stored. Draw it as a chain, and decide on the order. What is your reason for the order?
---
```arch alt="A photo passes size, type, sent before and virus scan, then storage. The first three are marked quick, the scan slow." gx=50
p: person "Photo" @0,0
a: shield "Size" "looks at a number" @1,0
b: shield "Type" "reads some bytes" @2,0
c: shield "Seen before?" "one question to a store" @3,0
d: shield "Virus scan" "seconds" @3,1 {c=r}
e: blob "Stored" @2,1
p -> a
a -> b
b -> c
c -> d
d -> e
```
**Cheap checks first.** Whatever the size check refuses costs nothing further on. The scan is the slowest, so it should see as few photos as possible. There is one exception to this rule: if a check protects the next one, it must stand before it, also when it is slow. Opening a picture *before* checking that it is small could already be the attack.
:::

::: quiz You add a layer that turns errors into a friendly page. Where in the list `[log, login, limit]` does it belong, if errors in **any** of these layers should be caught?
- [x] At the very beginning, outside all others
- [ ] At the very end, next to the real work
- [ ] It makes no difference, because every request passes all layers
---
A layer can only catch what happens inside it. At the end of the list it would stand around the work alone, and an error in `login` would fly past it. The price of the first place: `log` then sees an error go through and not the friendly page, so it must be written to cope with that.
:::
