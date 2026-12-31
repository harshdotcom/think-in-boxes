---
title: "Every diagram, on one small system"
key: Every diagram
lead: "Twenty-one kinds of drawing, and all of them show the same thing: somebody orders lunch at Dabba. Compare what each one shows and what it hides, and you will always know which one to reach for."
wide: 1
docs: "The C4 model, notation | https://c4model.com/diagrams/notation; UML class and object diagrams, notation | https://www.uml-diagrams.org/class-reference.html; UML state machine diagrams | https://www.uml-diagrams.org/state-machine-diagrams.html"
---
**The small system.** A customer opens the app, looks at a menu, orders two dosas and a chai, and pays by card. The *order service* saves the order in a database and puts a note for the kitchen into a queue. A *worker* takes the note and shows it on the kitchen's tablet. Copies of the menus lie in a cache, because everybody reads them all day. That is all, and it stays all, from the first drawing to the last.

A drawing is a question with an answer. So begin with the sentence, not with the boxes.

| I want to show ... | so I draw ... | More in |
| --- | --- | --- |
| who uses the system, and what lies outside it | a [C4 context](#c4-context) | [what design is](@what-design) |
| which programs and stores run, and how they talk | a [C4 container](#c4-container) drawing | [the method](@hld-method) |
| which parts one program is made of | a [C4 component](#c4-component) drawing | [layers and ports](@layers) |
| on which machines it runs, and what dies together | a [deployment with zones](#deployment-with-zones) | [availability](@availability) |
| who says what to whom, and in which order | a [sequence](#sequence) | [behaviour](@behaviour-diagrams) |
| the steps of a job and its decisions | a [flow chart or activity](#flow-chart-or-activity) | [behaviour](@behaviour-diagrams) |
| what can happen to one thing during its life | a [state](#state) drawing | [state](@state) |
| which classes there are and who knows whom | a [class](#class) diagram | [class diagrams](@class-diagrams) |
| which objects exist at this moment | an [object](#object) diagram | [objects](@objects) |
| which tables there are and how rows belong together | an [entity-relationship](#tables-er) drawing | [the data model](@data-model) |
| who wants what from the system | a [use case](#use-case) drawing | [requirements](@requirements) |
| where data come from, change and rest | a [data flow](#data-flow) | [threats](@threats) |
| where the time of one request goes | a [timeline](#timeline) | [latency](@latency) |
| how it behaves when the load grows | a [latency chart](#latency-chart) | [queueing](@queueing) |
| which machine keeps which key | a [hash ring](#hash-ring) | [consistent hashing](@consistent-hashing) |
| how something is found among millions | a [tree](#tree) | [indexes](@indexes) |
| what lies where, piece by piece | [memory and log cells](#memory-and-log-cells) | [event logs](@event-logs) |
| who may call whom | [layers](#layers) | [layers and ports](@layers) |
| how much of each kind there should be | a [pyramid](#pyramid) | [testable code](@testable) |
| where the choices lie between two wishes | a [trade-off map](#trade-off-map) | [trade-offs](@tradeoffs) |
| a story with a surprise in it | a [comic strip](#comic-strip) | [partial failure](@partial-failure) |

Colour means the same in every drawing of the course: cream for people and devices, blue for the way in, green for work, yellow for memory, orange for storage, violet for waiting, mint for a model that guesses, red for broken. Grey and dashed is not ours.

## C4 context

**It answers:** who uses this system, and which foreign systems does it need?

```arch alt="In the middle one box, Dabba. A customer orders lunch from it, kitchen staff read the orders. To the right two foreign systems: the bank takes the payment, the text message company tells the customer." gx=130
c: person "Customer" "wants lunch" @0,0
k: person "Kitchen staff" "cook" @0,1
d: app "Dabba" "takes lunch orders" @1,0.5 {icon=box}
b: ext "Bank" "charges cards" @2,0
s: ext "SMS company" "sends messages" @2,1
c -> d "orders lunch"
d -> k "shows orders" {from=l to=r}
d -> b "payment" {lx=-42 ly=-34}
d -> s "news" {lx=-10 ly=36}
```

- **Read it** from the middle: one box is ours, everything around it is not. Each arrow is a sentence: *Dabba asks the bank for the payment.*
- **Draw it:** one box for the whole system, then ask "who would notice if it were gone?" and "whom do we phone when it breaks?" Those are its neighbours.
- **The common mistake:** a database in this drawing. If you can see inside the box, you are one level too deep.

## C4 container

**It answers:** which programs and data stores run, and how do they talk? This is the drawing that people mean when they say "draw me the system". A **container** here is anything that must run for the system to work. It has nothing to do with Docker.

```arch alt="Inside the border of Dabba: the customer app calls the order service. The service reads menus from Sticky, writes orders to Ledger and puts a note into Patience. A worker takes the note and shows it on the kitchen tablet. The bank stands outside."
group "Dabba" : a o st db q w t
a: client "Customer app" "phone" @0,1
o*2: app "Order service" "Python" @1,1
st: cache "Sticky" "menus, Redis" @2,0
db: db "Ledger" "PostgreSQL" @2,1
q: queue "Patience" "notes for kitchens" @2,2
w: worker "Kitchen worker" @1,2
t: client "Kitchen tablet" @0,2
b: ext "Bank" @1,-1
a -> o "HTTPS, JSON"
o -> st "read menu" {vh fo=26}
o -> db "save, SQL"
o ~> q "later" {from=b to=t}
q -> w "take a note"
w -> t "show"
o -> b "charge" {fo=-26 to2=-26}
```

- **Read it** along one request. Put your finger on the app and follow the arrows until somebody has an answer. A dashed arrow means: nobody waits for this.
- **Draw it:** write the kind and the technology into each box, and on each arrow *what* travels and *how*. If you cannot name what travels, you have not decided it.
- **The common mistake:** arrows without words. A bare line says "these two have something to do with each other", and everybody at the table reads something else into it.

## C4 component

**It answers:** what are the main parts inside *one* of these programs? Here we open the order service.

```arch alt="Inside the order service: the web part calls Checkout and Menus. Checkout asks Payments and Orders. Outside stand Ledger, Sticky and the bank, each touched by one component."
group "Order service" : web co me pay ord
web: comp "Web API" "JSON in and out" @0,1
co: comp "Checkout" "the rules" @1,0.5
me: comp "Menus" @1,2
pay: comp "Payments" "port to the bank" @2,0
ord: comp "Orders" "port to the store" @2,1
b: ext "Bank" @3,0
db: db "Ledger" @3,1
st: cache "Sticky" @3,2
web -> co "place order"
web -> me "read menu"
co -> pay "charge"
co -> ord "save" {ly=46}
pay -> b "HTTPS"
ord -> db "SQL"
me -> st "get"
```

- **Read it** as a list of jobs: each part has one, and each foreign thing is touched by exactly one part.
- **Draw it** only for a program that is hard to understand. Leave out helpers, configuration and logging.
- **The common mistake:** one box for each class. A component is a group of code with one job and a small door. If yours has 40 boxes, you have drawn the folder and not the idea.

## Deployment with zones

**It answers:** on which machines does it run, and what goes dark together?

```arch alt="A gate leads to two zones. In each zone runs one order service. Zone A holds the main database and zone B its copy, which follows the main one." gx=104
group "Zone A" : a1 d1
group "Zone B" : a2 d2
group "Region Mumbai" : a1 d1 a2 d2 g
g: gate "Gate" "load balancer" @0,0.5
a1: app "Order service" "4 processes" @1,0
d1: db "Ledger" "main copy" @2,0
a2: app "Order service" "4 processes" @1,1
d2: db "Ledger" "standby copy" @2,1
g -> a1 "HTTPS"
g -> a2 "HTTPS"
a1 -> d1 "write"
a2 -> d1 "write" {lx=-6 ly=8}
d1 ~> d2 "copies\nevery change"
```

- **Read it** with an eraser: cover zone A with your hand. What still works? Who becomes the main copy, and who decides that?
- **Draw it** from the outside in: region, zone, machine, program. Write *how many* of each.
- **The common mistake:** two copies in one zone. The drawing shows two boxes, so it looks safe, but one power failure can take both.

## Sequence

**It answers:** who says what to whom, and in which order? One story, told exactly. Press the button and go through it message by message.

```seq alt="The app sends the order to the order service. The service saves it as new, asks the bank to charge 180 rupees, gets yes, marks it as paid, puts a note into the queue and answers. Later the worker takes the note."
actors: a "App" client, o "Order service" app, d "Ledger" db, b "Bank" ext, q "Patience" queue, w "Worker" worker
a -> o: POST /orders
busy o
o -> d: save order 7 as "new"
o -> b: charge ₹180, key order-7
b --> o: yes
o -> d: mark 7 as "paid"
o ->> q: "cook order 7"
o --> a: 201, order 7
free o
... a moment later
q ->> w: "cook order 7"
```

- **Read it** from top to bottom: down is later. A solid arrow asks, a dashed one answers, an open head does not wait.
- **Draw it** with the one who starts on the left. Then point at **every** arrow and ask: what if this message never arrives?
- **The common mistake:** only the good story. The interesting line in this one is `charge`: if the answer is lost, has the customer paid? A sequence without an `alt` or a crossed-out arrow has not been thought to the end.

## Flow chart or activity

**It answers:** what are the steps, and where does somebody decide? An **activity diagram** is the same drawing with two more tools: lanes for who does it, and bars for things done at the same time.

```flow alt="Start. Is the kitchen open? If no, say so and end. If yes, charge the card. Did the bank say yes? If no, ask for another card and try again. If yes, save, tell the kitchen, done." gx=60
s: start "order pressed" @0,0
q1: ask "kitchen\nopen?" @1,0
c: step "charge the card" @2,0
q2: ask "bank says\nyes?" @3,0
no: err "say when it opens" @1,1
again: io "ask for\nanother card" @2,1
ok: ok "save, and\ntell the kitchen" @3,1
s -> q1
q1 -> c "yes"
q1 -> no "no"
c -> q2
q2 -> again "no" {from=l to=r mid=20}
again -> c "try again"
q2 -> ok "yes"
```

- **Read it** like a board game. A diamond is a question, and each way out carries its answer.
- **Draw it** when a rule has more than two "if"s in one sentence. Every diamond needs *all* its answers, every way must end somewhere.
- **The common mistake:** using it for conversations between machines. It shows steps, not who takes them, so "charge the card" hides that a foreign company is asked. Take a sequence for that.

## State

**It answers:** in which situations can *one* order be, and what moves it on? All stories of one thing, instead of one story of many. Press *Drive this machine* and send it events.

```state alt="An order starts as new. A yes from the bank moves it to paid, a no to cancelled. Start moves it to cooking, pick up to on the way, hand over to delivered. Cancel is possible from new and paid."
[*] @0,0
new: state "New" @1,0
paid: state "Paid" @2,0
cook: state "Cooking" @3,0
way: state "On the way" @4,0
done: final "Delivered" @4,1
no: bad "Cancelled" @1,1
[*] -> new
new -> paid "bank says yes"
new -> no "cancel,\nor bank says no"
paid -> cook "start"
paid -> no "cancel" {vh}
cook -> way "pick up"
way -> done "hand over"
```

- **Read it** by the arrows that are **missing**. No `cancel` leaves "Cooking". So the button must be gone by then.
- **Draw it** for everything with a status column. Write situations into the boxes (*is paid*) and events on the arrows (*bank says yes*).
- **The common mistake:** verbs in the boxes. "Send to kitchen" is not a state, it is a step. If a box takes no time, it belongs on an arrow.

## Class

**It answers:** which kinds of things are in the code, what does each know, and who knows whom?

```class alt="An Order owns one or more Lines. Checkout uses the interface PayMethod, which Card and Upi implement. Checkout uses Order." gx=100
class Checkout @0,0
- method: PayMethod
+ place(order: Order) -> bool
class Order @1,0
- id: int
- status: Status
+ total() -> int
class Line @2,0
+ dish: str
+ count: int
+ price: int
interface PayMethod @0,1
+ pay(amount: int) -> bool
class Card @1,1
class Upi @1,2
Checkout ..> Order "places"
Order *-- Line {a=1 b=1..*}
Checkout --> PayMethod "asks"
Card ..|> PayMethod
Upi ..|> PayMethod {hv from=l to=b}
```

- **Read it** at the arrow heads. The head points at the one who is known. That one need not know who points at it. The filled diamond stands at the owner. [All the marks](@class-diagrams) are on one page.
- **Draw it** for the five to ten classes that matter for your question, not for the program.
- **The common mistake:** getters and setters in every box. They fill the page and say nothing. Write down the methods that *do* something.

## Object

**It answers:** what does it look like in memory *now*, with real values? The class diagram is the form, the object diagram is one filled-in form.

```class alt="The object order7 with status paid holds two line objects: 2 dosas at 80 rupees and 1 chai at 20 rupees. The object till points to the object card." gx=80
object order7 @1,0.5 "order7: Order"
id = 7
status = PAID
object l1 @2,0 "dosas: Line"
dish = "dosa"
count = 2
price = 80
object l2 @2,1 "tea: Line"
dish = "chai"
count = 1
price = 20
object ck @0,0 "till: Checkout"
object card @0,1 "asha: Card"
order7 *-- l1
order7 *-- l2
ck --> card
```

- **Read it** as a photograph. Names are underlined and look like `name: Class`. Check the sum: 2 × 80 + 20 = ₹180, the same amount as in the sequence.
- **Draw it** when a class diagram is too abstract, for example a tree of things inside things, or when you hunt for a bug: "which object points where?"
- **The common mistake:** mixing both in one picture. A box says either `Order` or `order7: Order`, never something in between.

## Tables (ER)

**It answers:** what is kept for years, in which tables, and how do rows find each other?

```er alt="Customers place zero or more orders. A kitchen gets zero or more orders. An order has one or more lines. Foreign keys sit in orders and lines." gx=90
table customers @0,0
id bigint PK
name text
phone text UK
table orders @1,0
id bigint PK
customer_id bigint FK
kitchen_id bigint FK
status text
table lines @2,0
order_id bigint PK FK
dish text PK
count int
price int
table kitchens @1,1
id bigint PK
name text
customers 1--0..* orders "places"
orders 1--1..* lines "has"
kitchens 1--0..* orders "cooks"
```

- **Read it** at the ends of the lines: a bar is *one*, a ring is *perhaps none*, the crow's foot is *many*. "One customer places none or many orders."
- **Draw it** with keys first. The foreign key sits on the side of the *many*: an order knows its customer.
- **The common mistake:** a copy of the class diagram. Tables have no methods, and a line between two of them can be followed both ways. Objects hold each other, and seldom need a foreign key.

## Use case

**It answers:** who wants what from the system, and where does our job end?

```usecase alt="Inside the border: look at a menu, order lunch, pay, see open orders. The customer looks and orders, the cook sees open orders, the bank takes part in paying. Order lunch includes pay."
c: actor "Customer" @0,0.5
m: case "Look at a menu" @1,0
o: case "Order lunch" @1,1
p: case "Pay" @2,1
s: case "See open orders" @2,0
k: actor "Cook" @3,0
b: actor "Bank" @3,1
group "Dabba" : m o p s
c -- m
c -- o
k -- s
b -- p
o ..> p "«include»"
```

- **Read it** at the frame. Inside is what we promise, outside are the roles that want it.
- **Draw it** in the first five minutes, with people who do not program. Each oval must be worth something by itself.
- **The common mistake:** drawing the buttons. "Press OK" is nobody's wish. If your ovals follow each other like steps, you wanted a flow chart.

## Data flow

**It answers:** where do data come from, who changes them, where do they rest, and which **borders** do they cross? That is why it is the favourite drawing for security.

```flow alt="The customer sends dishes and card token to the process take order. It sends amount and token to the bank, stores the order, and puts a note without card data into the queue. The process show note passes it to the kitchen." gx=50
c: ext "Customer" @0,0
p1: proc "1 take the order" @1,0
b: ext "Bank" @2,0
k1: keep "orders" @1,1
k2: keep "kitchen notes" @2,1
p2: proc "2 show the note" @3,1
t: ext "Kitchen" @3,0
c -> p1 "dishes,\ncard token"
p1 -> b "amount, token"
p1 -> k1 "order"
p1 -> k2 "order id, dishes" {from=b to=t}
k2 -> p2 "note"
p2 -> t "dishes"
```

- **Read it** by following one piece of data. Follow the card token: it goes to the bank, and it is *not* in the note for the kitchen. Good.
- **Draw it** with three shapes only: ovals change data, open boxes keep them, dashed boxes are outside. Every arrow carries a **noun**.
- **The common mistake:** verbs on the arrows, and then time creeps in. This drawing knows no first and no last.

## Timeline

**It answers:** where does the time of one request go, and what could happen at the same time?

```time unit=ms max=500 alt="Sending takes 60 milliseconds, saving 10, the bank 300, saving again 10, the way back 60. The answer is there at 440. The kitchen sees the note at about 480." cap="The numbers are assumptions for one order on a phone in the same city."
"Phone to Dabba" 0..60 "60" b
"Save as new" 60..70 "" o
"Bank" 70..370 "300" n
"Mark as paid" 370..380 "" o
"Way back" 380..440 "60" b
"Note to the kitchen" 380..480 "nobody waits" v
at 440 "customer sees it"
```

- **Read it** from the longest bar. The bank takes 300 of 440 ms, so a faster database wins nothing worth having.
- **Draw it** to scale, one row for each step. A bar that begins where another ends had to wait for it. Bars that share a stretch of time run together.
- **The common mistake:** adding everything up. What overlaps counts once, and only the longest of the group.

## Latency chart

**It answers:** how does it behave when more people come? One line, and the place where it bends.

```chart x="orders a second" y="average time in the system, ms" xmax=22 max=600 h=290 alt="The time grows slowly from 50 to 100 milliseconds up to 10 orders a second, and shoots up near 20, which is the limit of the machine."
fn g 0..18.6: 50/(1-x/20) "one server"
at x 10 "today's peak"
at x 19.9 "limit" r
at y 300 "promise" y
```

The line is a formula, not a measurement: one server, 50 ms of work for an order, orders arriving at random. [Queueing](@queueing) shows where it comes from. At 10 orders a second it says 50 / (1 − 0.5) = 100 ms.

- **Read it** at the bend, not at the start. Find where the line crosses your promise: here at 16.7 orders a second, although the machine could "do 20".
- **Draw it** with units on both axes, today's load as a mark, and the limit as a mark.
- **The common mistake:** one line called "latency" without saying *which*. The average, or the slowest in a hundred? See [percentiles](@latency).

## Hash ring

**It answers:** which machine keeps which key, and what moves when a machine joins or leaves?

```ring alt="Three cache machines on a ring at 70, 190 and 310 degrees. Each owns the arc before it. The menu of kitchen 12 belongs to B, kitchen 5 to C, kitchen 31 to A."
arc 310 430 b "A keeps these"
arc 70 190 g "B keeps these"
arc 190 310 o "C keeps these"
node "A" 70 b "Sticky A"
node "B" 190 g "Sticky B"
node "C" 310 o "Sticky C"
key "kitchen 31" 20
key "kitchen 12" 130
key "kitchen 5" 250
```

- **Read it** clockwise: from the key go on to the next machine. That one keeps it.
- **Draw it** with three machines and three keys, not more. Then add a fourth machine and shade only the arc that changes hands.
- **The common mistake:** believing that the ring exists somewhere as a circle of cables. It is a rule for counting, and every client can compute it alone.

## Tree

**It answers:** how do I get from the top to one thing in few steps? Indexes, folders, menus inside menus and the dependencies of a build are trees.

```tree alt="A tree of three levels for finding order 57. The root holds 40 and 80, the middle page 50 and 60, the leaf 50, 53 and 57." cap="Finding order 57 in the index of the table orders: three pages, whatever the other orders are."
40 | 80 {hot}
  20
    12 | 17
    20 | 26
  50 | 60 {hot}
    40 | 44
    50 | 53 | 57 {hot}
    60 | 66
  90
    80 | 84
    90 | 95
```

- **Read it** by the height. Each level costs one step, and a level multiplies what can be found.
- **Draw it** with the way of *one* search in colour. The rest only shows what is skipped.
- **The common mistake:** two parents. If a thing hangs on two branches, it is not a tree but a graph, and the short algorithms no longer fit.

## Memory and log cells

**It answers:** what lies where, in which order, byte for byte or entry for entry?

```cells alt="A log of kitchen notes at positions 40 to 45. The worker has finished up to 42, is busy with 43, and 44 and 45 are waiting. The last cell is empty." cw=92
position | 40 | 41 | 42 | 43 | 44 | 45 | 46
note | order 4 {g} | order 5 {g} | order 6 {g} | order 7 {y} | order 8 {v} | order 9 {v} | _
> green: cooked.   yellow: the worker has it now.   violet: waiting.   new notes are written at the right end
```

- **Read it** from left to right as addresses. The number above a cell matters as much as what is in it.
- **Draw it** when somebody says "then it moves the pointer" and you are lost. Draw the cells before the step, and again after it.
- **The common mistake:** only one picture. Cells show a *moment*. The interesting thing is the difference between two of them.

## Layers

**It answers:** who may call whom, in one program or in one stack of programs?

```layers alt="Four layers of the order service from top to bottom: web, use cases, rules, storage and bank."
"Web" "JSON in and out, status codes" b
"Use cases" "place an order: check, charge, save, tell" v
"Rules" "what an order costs, when it can be cancelled" y
"Storage and bank" "SQL, the bank's interface" o
```

- **Read it** downwards: each layer may call the ones below it and knows nothing of those above.
- **Draw it** in five minutes at most, and then use it as a law: "may this file import that one?"
- **The common mistake:** taking it for a map of the machines. All four layers run in *one* process here. And one arrow that jumps upwards makes the whole drawing untrue, which is why some teams [turn the last arrow round](@layers).

## Pyramid

**It answers:** how much of each kind should there be, or how much of each kind *is* there? Wide means many.

```layers shape=pyramid alt="A pyramid of tests for the order service. At the bottom many tests of the rules, in the middle fewer with a real database, on top a few that press the button and look at the tablet." cap="How many tests of each kind the order service should have."
"The whole way" "3 tests, minutes" r
"With a real database" "40 tests, seconds" o
"Rules alone" "prices, cancelling: 400 tests, one second" g
```

- **Read it** from the bottom. The wide end is cheap and fast, the top is dear, slow and close to life. (The counts are an example.)
- **Draw it** when two things run against each other all the way up: number against price, speed against size. Memory, SSD and disk make one too.
- **The common mistake:** a pyramid for things that are only a list. If "wide" does not mean "more", take layers.

## Trade-off map

**It answers:** where do the possible answers lie between two wishes? For example: where should the menu be read from?

```quad x="hours old|always true" y="slow|fast" alt="Four places for the menu. The phone's own copy is fastest and oldest. A CDN is fast and a little old. The cache is fast and nearly true. The database is true and slowest of the four."
"copy in the phone" .1 .92 n
"CDN" .34 .76 b
"Sticky, 60 s" .7 .62 y
"ask Ledger" .93 .2 o
```

- **Read it** at the corners. The outermost one at the top right is what everybody wants, and it is empty. That is the message.
- **Draw it** with two wishes that *fight*, words at both ends of each axis, and few points. The place of a point is a judgement, so say who judged.
- **The common mistake:** choosing the axes so that the favourite sits in the good corner. Ask which third wish is missing. Here it is money.

## Comic strip

**It answers:** what went wrong, in which order, and how did it feel? People forget a paragraph and remember a face.

```strip alt="Three panels. The order service asks the bank for 180 rupees. Gadbad cuts the cable as the yes comes back. The order service stands with a question mark: has the customer paid or not?"
cap: The order service asks for ₹180.
const g=night({y:200,moon:0}); hands(70,g,{look:'r',mood:'happy',say:'₹180, please'}); sign(235,g,'BANK',{h:92,fill:'steel',size:17});
---
cap: The bank says yes. The word gets lost.
const g=night({y:200,moon:0}); cable([20,120],[120,120],{cut:1}); gadbad(150,g,{look:'r',cut:1,mood:'grin',k:.9}); sign(252,g,'BANK',{h:92,fill:'steel',size:17}); text(196,96,'"yes"',{size:17,b:1,c:'g'});
---
cap: Paid or not? Both look the same from here.
const g=night({y:200,moon:0}); hands(100,g,{look:'r',mood:'worried',think:'Paid?\nOr not?'}); person(230,g,{i:0,look:'l',mood:'doubt',pose:'shrug',k:.9});
```

- **Read it** like any comic: one moment for each panel, and the surprise in the last but one.
- **Draw it** with stick figures. Three panels: before, the accident, after. It is a very good first page for a report about an incident.
- **The common mistake:** decorating. If you can take a panel away and the story stays the same, take it away.

## Five rules for all of them

The C4 model asks for the first three in *every* drawing of software, also in one in UML.

1. **A title that says what it is**: "Containers of Dabba", not "Architecture v3 final".
2. **A key** for colours, shapes and dashes, unless everyone at the table wrote it with you.
3. **Words on every arrow**, one direction for each, and something better than "uses".
4. **One question for each drawing.** If a second one creeps in, take a second sheet. Never two levels of zoom in one picture.
5. **About as many boxes as you can say in one breath.** Seven is comfortable, fifteen is a poster.

::: exercise Which drawing for which question?
All about the lunch order. Say the drawing before you open the answer. (1) "If the bank is slow, how long does the customer wait?" (2) "Can a delivered order be cancelled?" (3) "May the web part ask the database directly?" (4) "Does the phone number of the customer ever leave our system?" (5) "If the building in Navi Mumbai loses power, do we still sell lunch?" (6) "How does a line know its order?" (Careful: two answers.)
---
(1) A timeline. (2) A state drawing: look whether an arrow leaves "Delivered". (3) Layers, or a component drawing. (4) A data flow: follow the number across the border. (5) A deployment with zones. (6) In the **tables**, by a foreign key `order_id`. In the **classes** it does not know it at all: the order holds the line. If you saw that difference, you have understood why there are two drawings.
:::

::: draw Three drawings for a cancellation
"A customer cancels a paid order before the cooking has started, and gets the money back." Draw it three times on one sheet: the state, the sequence, and the change in the tables. Ten minutes.
---
```state alt="Paid goes to refunding on cancel, and refunding goes to cancelled when the bank says done."
paid: state "Paid" @0,0
ref: state "Refunding" @1,0 {c=y}
no: bad "Cancelled" @2,0
paid -> ref "cancel"
ref -> no "bank says: done"
```
```seq alt="The app asks to cancel. The service marks the order as refunding and answers at once. Then it asks the bank for the refund and marks the order as cancelled."
actors: a "App" client, o "Order service" app, d "Ledger" db, b "Bank" ext
a -> o: cancel order 7
o -> d: "refunding", only if still "paid"
o --> a: money is on its way
o -> b: refund ₹180, key refund-7
b --> o: done
o -> d: "cancelled"
```
```er alt="Table orders gets a new possible status. A new table refunds holds order_id, amount, bank key and time." gx=80
table orders @0,0
id bigint PK
status text
table refunds @1,0
order_id bigint PK FK
amount int
bank_key text UK
done_at timestamptz
orders 1--0..1 refunds "may have"
```
Each one found something. The state drawing found **Refunding**: between "cancel" and "done" there is time, and the customer will look. The sequence found the condition *only if still paid*, for the cook who starts in the same second. The tables found the `bank_key`, without which nobody can prove the refund later.
:::
