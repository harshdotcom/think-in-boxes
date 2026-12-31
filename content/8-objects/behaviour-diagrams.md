---
title: "Drawings of behaviour: which one answers what"
key: Behaviour
lead: "A class diagram shows who is there. It says nothing about what happens. Four other drawings do, and each one answers a different question. Pick the question first, then the drawing."
hook: "Four pairs of glasses for one kitchen. Each shows something that the other three hide."
links: "class-diagrams: the still picture that goes with these films; state: the state drawing turned into classes; realtime: sequence drawings between machines; sagas: activities that must be undone; lld-method: when to draw which one"
terms: "sequence diagram = who sends which message to whom, in the order of time; state diagram = the situations one thing can be in and the events that move it on; activity diagram = the steps of a job, with choices and things done at the same time; use case diagram = who wants what from the system; guard = a condition in square brackets that must hold for a step to happen; lifeline = the vertical line of one participant in a sequence diagram"
docs: "UML sequence diagrams, notation reference | https://www.uml-diagrams.org/sequence-diagrams-reference.html; UML state machine diagrams | https://www.uml-diagrams.org/state-machine-diagrams.html; UML activity diagram controls | https://www.uml-diagrams.org/activity-diagrams-controls.html; UML use case diagrams | https://www.uml-diagrams.org/use-case-diagrams.html"
---
```scene alt="Juhi stands before a table with four pairs of glasses labelled who, order, life and steps. She holds one pair up and looks at Bhola's steaming pot through it."
const g=room({lamp:250}); const t=table(110,g,250,{h:46}); [['who','paper'],['order','b'],['life','g'],['steps','v']].forEach(([w,c],i)=>{ const x=146+i*60; circle(x-11,t-16,11,{fill:c}); circle(x+11,t-16,11,{fill:c}); line(x-2,t-16,x+2,t-16,{c:'dark',w:3}); text(x,t-38,w,{size:14.5,b:1}); }); juhi(52,g,{look:'r',mood:'happy',pose:'point',say:'Which\nquestion?'}); bhola(420,g,{look:'l',mood:'doubt',pose:'think'});
```

::: why
Paper stands still, and a program moves. To put movement on paper, you must **throw something away**. You can keep the order of the messages and lose the inner life of each object. You can keep the life of one object and lose everybody around it. No drawing keeps everything, so none is "the right one". The question decides which loss you can afford.
:::

::: talk
bhola: Show me how an order works.
juhi: Who may order? In which order do we talk? What can happen to it? Or who does what?
bhola: Yes!
juhi laugh: That is four drawings.
:::

## Four questions | choose | wants, talks, lives, works: one drawing for each

```flow alt="A flow of questions. Is it about what people want from the system? Use case. About who calls whom, in time? Sequence. About the life of one thing? State. Otherwise, about steps and who does them: Activity."
q0: start "What do you want to know?" @0,0
q1: ask "What do people\nwant from it?" @0,1
q2: ask "Who calls whom,\nand when?" @0,2
q3: ask "What may happen\nto one thing?" @0,3
a4: ok "Activity diagram" "steps of a job, by whom" @0,4
a1: ok "Use case diagram" "the border of the system" @1,1
a2: ok "Sequence diagram" "one story, in time" @1,2
a3: ok "State diagram" "one object, all stories" @1,3
q0 -> q1
q1 -> a1 "yes"
q1 -> q2 "no"
q2 -> a2 "yes"
q2 -> q3 "no"
q3 -> a3 "yes"
q3 -> a4 "no"
```

Remember the pair in the middle, because the two are mixed up most often. A **sequence** shows many objects and **one** story. A **state** drawing shows one object and **all** its stories.

## Who wants what | use case | actors outside, wishes inside, the border between

```usecase alt="Inside the border of Dabba are the use cases order lunch, pay, use a voucher and see today's sales. The customer orders lunch, Bhola sees the sales, the bank takes part in pay. Order lunch includes pay. Use a voucher extends order lunch."
c: actor "Customer" @0,0
b: actor "Bhola" @3,1
o: case "Order lunch" @1,0
p: case "Pay" @2,0
v: case "Use a voucher" @1,1
s: case "See today's sales" @2,1
k: actor "Bank" @3,0
group "Dabba" : o p v s
c -- o
b -- s
k -- p
o ..> p "«include»"
v ..> o "«extend»"
```

A stick figure is an **actor**: a role outside the system, a person or another system. An oval is a **use case**: something that is worth doing for its own sake. "Order lunch" is one, "press the green button" is not. The frame is the border, and it is the best thing about this drawing: it forces you to say what is **not** yours. The bank stands outside.

Two dashed arrows appear in it. `«include»` goes to a part that **always** belongs to it: no order without paying. `«extend»` comes from an extra that happens **sometimes**, and it points to the thing it extends.

Draw it in the first five minutes of a project, or of an interview, to agree on the size of the task. Then put it away.

## Who calls whom | sequence | time runs down, each arrow is a call

Here is a class that you have not seen before, and one call to it.

```py run as=place type hl="order.total() || wallet.pay( || kitchen.cook("
class Order:
    def __init__(self, dishes: dict[str, int]) -> None:
        self.dishes = dishes

    def total(self) -> int:
        return sum(self.dishes.values())


class Wallet:
    def __init__(self, rupees: int) -> None:
        self.rupees = rupees

    def pay(self, amount: int) -> bool:
        if amount > self.rupees:
            return False
        self.rupees -= amount
        return True


class Kitchen:
    def cook(self, order: Order) -> str:
        return f"cooking {', '.join(order.dishes)}"


class Checkout:
    def __init__(self, kitchen: Kitchen) -> None:
        self.kitchen = kitchen

    def place(self, order: Order, wallet: Wallet) -> str:
        amount = order.total()
        if not wallet.pay(amount):
            return f"₹{amount} is too much for this wallet"
        return self.kitchen.cook(order)


checkout = Checkout(Kitchen())
print(checkout.place(Order({"thali": 120, "lassi": 45}), Wallet(500)))
print(checkout.place(Order({"thali": 120, "lassi": 45}), Wallet(100)))
```

::: draw Draw the call `place`
Four objects take part, and somebody who calls the checkout. Put them side by side, let time run downwards, and draw an arrow for every call and a dashed one for every answer. How do you show that there are two endings?
---
```seq alt="Checkout asks Order for the total and gets 165. It tells Wallet to pay. If there is enough, it tells the Kitchen to cook. Otherwise it returns a refusal."
actors: a "App" client, c "Checkout" app, o "Order" app, w "Wallet" app, k "Kitchen" app
a -> c: place(order, wallet)
busy c
c -> o: total()
o --> c: 165
c -> w: pay(165)
alt enough money
w --> c: True
c -> k: cook(order)
k --> c: "cooking ..."
c --> a: "cooking ..."
else not enough
w --> c: False
c --> a: "too much"
end
free c
```
The frame `alt` holds the two endings. There are also `opt` (happens or not), `loop` (again and again) and `par` (at the same time). A filled arrow head means "I call and wait", an open one on a solid line "I send and go on".
:::

This drawing is a **lie detector for responsibilities**. If all arrows start at one object, that one is doing everybody's work. If an object only answers questions with its own data, somebody else is thinking for it. And if two objects talk back and forth ten times, perhaps they are one.

## The life of one thing | state | situations, events, and what must never happen

```state alt="An order starts as open. Pay moves it to paid, cook to cooking, pick up to on the way, hand over to delivered. Cancel moves it from open or paid to cancelled."
[*] @0,0
open: state "Open" @1,0
paid: state "Paid" @2,0
cook: state "Cooking" @3,0
way: state "On the way" @4,0
done: final "Delivered" @4,1
no: bad "Cancelled" @1,1
[*] -> open
open -> paid "pay"
paid -> cook "start"
cook -> way "pick up"
way -> done "hand over"
open -> no "cancel"
paid -> no "cancel" {vh}
```

A rounded box is a **state**, a situation that lasts for a while. An arrow is a **transition**: the **event** written on it moves the thing on. In full UML an arrow may say three things: `event [guard] / effect`, for example `cancel [before 11:00] / refund`. Play with it: press the events and watch where the order goes.

The strength of this drawing is what is **not** there. No arrow for `cancel` leaves "Cooking". Is that a decision, or did somebody forget it? A table asks this question for every pair:

```py run hl="NEXT.get((state, event))"
NEXT = {
    ("open", "pay"): "paid",
    ("open", "cancel"): "cancelled",
    ("paid", "start"): "cooking",
    ("paid", "cancel"): "cancelled",
    ("cooking", "pick up"): "on the way",
    ("on the way", "hand over"): "delivered",
}
states = ["open", "paid", "cooking", "on the way"]
events = ["pay", "cancel", "start", "pick up", "hand over"]

print(" " * 11 + "".join(f"{event:>11}" for event in events))
for state in states:
    row = [NEXT.get((state, event)) or "-" for event in events]
    print(f"{state:11}" + "".join(f"{cell:>11}" for cell in row))
```

Fourteen of the twenty fields are empty. Every one of them is a question for Bhola, and a bug if nobody asks it.

::: gadbad A slow "cancel"
The customer pressed *cancel* while the order was only paid. The message needed four seconds. In the meantime the cook has started. What does your program do with the event `cancel` in the state "cooking"?
---
There are three honest answers, and one bad one.

- **Refuse it**: the app says "too late, it is on the fire".
- **Ignore it**, and write it down. Right for events that may come twice, such as a second `pay`.
- **Allow it with a price**: a new arrow `cancel / refund half`.

The bad one is code that sets `order.status = "cancelled"` without looking at the state it is in. Then a cooked meal has no owner. Outside, between machines, late and doubled messages are normal ([idempotency](@idempotency)), and the state drawing is the place where you decide about them.
:::

## The steps of a job | activity | choices, lanes, and work side by side

When a job goes through several hands, draw the steps and put each into the lane of the one who does it.

```flow alt="Three lanes. The app takes the order and splits the work. The kitchen cooks while the office finds a rider. Both must be finished before the box leaves." gx=60
s: start "order paid" @1,0
f: end "fork" "both at once" @1,1
k: step "cook the dishes" @0,2
b: step "close the box" @0,3
r: step "look for a rider" @2,2
q: ask "found?" @2,3
j: end "join" "wait for both" @1,4
d: ok "box leaves" @1,5
s -> f
f -> k {hv}
f -> r {hv}
k -> b
r -> q
q -> r "no" {from=r to=r}
b -> j {vh}
q -> j "yes" {vh}
j -> d
group "kitchen" {c=o} : k b
group "office" {c=b} : r q
```

The **fork** and the **join** are what a plain flow chart lacks. A fork splits the work into branches that run at the same time, and a join waits until all have arrived. In UML both are thick bars. Do not confuse the join with a **merge**, a diamond where only one of several ways comes in, and nobody waits.

::: trade Which drawing is worth its time?
- Use case | agrees on the border in five minutes | says nothing about how | the start, with people who do not program
- Sequence | shows wrong responsibilities at once | one story only, large ones get unreadable | the main flow, and every flow between machines
- State | finds the forgotten cases | only for things that have a life | orders, payments, connections, machines
- Activity | shows waiting and work side by side | hides which object does it | a job with several hands or parallel steps
:::

::: bhola Cancel until the pick-up
"Customers may cancel as long as the rider has not picked it up. But if I am cooking, they pay half." Which of the four drawings has to change, and how much of it?
---
Only the state drawing gets a new line, and one line in the table:

```state alt="Cooking gets a new arrow, cancel with the effect refund half, to Cancelled. The old arrow from Paid says refund all."
paid: state "Paid" @0,0
cook: state "Cooking" @1,0
way: state "On the way" @2,0
no: bad "Cancelled" @1,1
paid -> cook "start"
cook -> way "pick up"
paid -> no "cancel / refund all" {vh}
cook -> no "cancel / refund half" {c=r}
```
The use case "cancel an order" existed already, and the classes stay the same. If you had drawn only a sequence of the happy path, you would not even have seen where the new wish belongs.
:::

::: exercise Four sentences, four drawings
Which drawing for which question? (1) "Can a blocked bank card be used again?" (2) "While the oven heats up, what can the cook do already?" (3) "Which class asks the bank, and before or after the kitchen is told?" (4) "Can a guest without an account order?"
---
(1) State: the life of one card. (2) Activity: work side by side. (3) Sequence: who, and when. (4) Use case: who may want what.
:::

::: quiz You want to be sure that an order which was delivered can never be cancelled. Which drawing shows it?
- [ ] A sequence diagram of a cancellation
- [x] The state diagram of the order
- [ ] The class diagram with `Order` and `Rider`
---
A sequence shows one story that happens. It cannot show that another story is impossible. In the state drawing you look at "Delivered" and see that no arrow leaves it.
:::
