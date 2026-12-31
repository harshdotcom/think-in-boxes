---
title: "Queues: work that stands in line"
key: Queue
lead: "Not all work has to be done while the customer is looking. Put it into a queue, answer at once, and let workers take it at their own pace. The rush becomes a line, and a dead worker becomes a delay."
hook: "The customer has a ticket and goes home happy. The orders stand in line with Patience, and Hands takes one after the other. Nobody shouts, and nothing is forgotten."
links: "queueing: how long a line gets, and why; outbox: how a message gets into the queue without being lost; idempotency: a queue may give out the same message twice; event-logs: the other kind of waiting, where reading does not remove; backpressure: when the line grows faster than it shrinks; producer-consumer: the same shape inside one program"
terms: "message queue = a store that keeps messages until a worker has finished them; producer = who puts messages in; consumer = who takes them out and does the work, also called a worker; acknowledgement = the message from the worker that says done, you may forget it; visibility timeout = how long a message stays hidden after a worker has taken it; competing consumers = several workers on one queue, each message goes to one of them; poison message = a message that fails every time; dead-letter queue = where messages go after too many failures; message group = messages that must be handled in order, one after the other"
docs: "Visibility timeout, Amazon SQS developer guide | https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html; Dead-letter queues, Amazon SQS developer guide | https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html; FIFO delivery logic, Amazon SQS developer guide | https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/FIFO-queues-understanding-logic.html; Priority support in queues, RabbitMQ | https://www.rabbitmq.com/docs/priority"
---
```scene alt="At night a happy customer walks away with a ticket. In the middle Patience, a long violet box with places, holds the orders B5, B6 and B7. On the right the server Hands works on order B4."
const g=night({moon:240}); person(62,g,{i:0,look:'l',mood:'happy',pose:'wave',hold:'B7',say:'Got my ticket.\nBye!'}); patience(228,g,{items:['B5','B6','B7'],slots:4,mood:'calm',look:'r'}); hands(398,g,{n:1,look:'l',mood:'calm',say:'One at\na time.'}); dabba(446,g,{code:'B4',n:2,k:.85}); arrow([302,g-34],[352,g-34],{c:'v'});
```

::: why
The customer needs an answer **now**. The invoice, the message to the kitchen and the loyalty points are needed **soon**. If you do all of it before you answer, the customer waits for the slowest part, and one broken part breaks the order. The second reason is the crowd. People arrive in bunches, and a machine that is large enough for the biggest bunch is idle for the rest of the day. Work that can wait can be moved from the bunch into the quiet hour behind it. For that you need a place that keeps the work safe while it waits, and that is all a queue is.
:::

::: talk
bhola angry: The invoice printer broke, and nobody could order lunch!
juhi: Because every order waited for its invoice.
patience calm: Give them to me. I can wait.
bhola doubt: And if you lose one?
patience: I forget nothing until somebody tells me: done.
:::

## Take it out of the way | off the path | the customer waits for what matters, the rest stands in line

Ask of every step: **would the answer be a lie without it?** "Your order is placed" is a lie if the order was not saved. It is still true if the invoice comes two minutes later.

| Step | Time | Would the answer be a lie without it? | So |
| --- | --- | --- | --- |
| Save the order | 10 ms | yes | now |
| Reserve the money | 300 ms | yes | now |
| Make the invoice as a PDF | 500 ms | no | queue |
| Send the SMS | 400 ms | no | queue |
| Add loyalty points | 20 ms | no | queue |

(Assumed times.) The customer waited 1,230 ms and now waits 310 ms. More important: if the SMS company is down, orders go on. The **producer** and the **consumer** do not have to be alive at the same moment.

The second gift is a flat load. In one city, 10 orders a second arrive in the half hour of the peak, and 1 a second after it. One worker makes 2 invoices a second. Five workers would be needed to keep up, and six to be safe. Bhola buys three.

```py run
line, longest, when = 0, 0, 0
workers, each = 3, 2
second = 0
while second < 1_800 or line:
    arriving = 10 if second < 1_800 else 1
    line = max(0, line + arriving - workers * each)
    if line > longest:
        longest, when = line, second
    second += 1
wait = longest / (workers * each) / 60
print(f"longest line: {longest:,}, at minute {when // 60 + 1}")
print(f"the last one waits {wait:.0f} minutes")
print(f"the line is empty again after {second / 60:.0f} minutes")
```

```chart x="minute" y="invoices waiting" alt="The line grows in a straight line for thirty minutes to 7,200 invoices, then shrinks to zero at minute 54." h=250 max=8000
line v: 0,0 30,7200 54,0 60,0 "length of the line"
at x 30 "the rush ends"
```

Twenty minutes for an invoice: nobody minds. Twenty minutes for the message to the kitchen: a disaster. The same queue, the same three workers. **A queue is only right if you can say how long its line may be**, and Bhola is the one who must say it.

## Lent, not given | visibility timeout | hidden while a worker has it, back if no "done" comes

What if the queue handed over a message and deleted it? A worker that dies in the middle would take it to the grave. So the queue only **lends** it. The message stays in the store, but hidden, for a fixed time: the **visibility timeout**. If the worker says "done" (the **acknowledgement**), the message is deleted. If the time runs out first, the message appears again and another worker gets it.

```seq alt="The order service puts invoice B7 into the queue. Worker 1 takes it, the queue hides it for 30 seconds, worker 1 crashes. After 30 seconds the queue gives it to worker 2, who finishes and acknowledges. The queue deletes it."
actors: o "Order service" app, q "Patience" queue, a "Worker 1" worker, b "Worker 2" worker
o -> q: invoice B7
q --> o: kept
a -> q: something for me?
q --> a: invoice B7, yours for 30 s
note a: Gadbad pulls the plug
b -> q: something for me?
q --> b: nothing
... 30 seconds
b -> q: something for me?
q --> b: invoice B7, yours for 30 s
b -> b: makes the PDF
b -> q: done with B7
q -> q: deletes B7
```

In Amazon SQS the time is 30 seconds unless you change it, and at most 12 hours. RabbitMQ does it in another way: it has a connection to each worker, and gives the message to somebody else when that connection breaks. The idea is the same. You will also recognise it as a [lease](@locks).

The whole mechanism fits on a page:

```py run as=queue hl="message.visible_at > now || message.tries += 1 || message.visible_at = now + self.lease"
from dataclasses import dataclass


@dataclass(eq=False)
class Message:
    body: str
    visible_at: float = 0
    tries: int = 0


class Queue:
    def __init__(self, lease: float, max_tries: int) -> None:
        self.lease, self.max_tries = lease, max_tries
        self.line: list[Message] = []
        self.dead: list[Message] = []

    def send(self, body: str) -> None:
        self.line.append(Message(body))

    def receive(self, now: float) -> Message | None:
        for message in list(self.line):
            if message.visible_at > now:
                continue  # somebody has it
            if message.tries == self.max_tries:
                self.line.remove(message)
                self.dead.append(message)
                continue
            message.tries += 1
            message.visible_at = now + self.lease
            return message
        return None

    def done(self, message: Message) -> None:
        self.line.remove(message)


q = Queue(lease=30, max_tries=3)
q.send("invoice B7")
q.send("invoice ???")  # nobody can make this one
broken = {"invoice ???"}
crashed = False
for now in range(0, 121, 10):
    if not (message := q.receive(now)):
        continue
    if message.body == "invoice B7" and not crashed:
        crashed = True
        print(f"{now:3} s  {message.body}: worker dies")
    elif message.body in broken:
        print(f"{now:3} s  {message.body}: try {message.tries} fails")
    else:
        q.done(message)
        print(f"{now:3} s  {message.body}: try {message.tries} done")
print("dead letters:", [m.body for m in q.dead])
```

::: gadbad The worker that was only slow
The lease is 30 seconds. I give worker 1 a huge invoice that takes 45 seconds. It is alive and working hard. What happens at second 30, and what at second 45?
---
```time unit=s max=80 alt="Worker 1 works from 0 to 45. The lease ends at 30. Worker 2 gets the same message and works from 32 to 77. Both make the same invoice." 
"Worker 1" 0..45 "makes the invoice" g
"Lease" 0..30 "hidden" v
"Worker 2" 32..77 "makes it again" r
at 30 "visible again"
```
At second 30 the queue thinks worker 1 is dead, and worker 2 begins the same work. At 45 worker 1 is finished, and its "done" comes too late to prevent anything. The queue cannot know better: [slow and dead look the same](@partial-failure). Three cures, and you need more than one. Choose a lease clearly longer than your slowest normal job. Let the worker ask for more time while it is alive (a **heartbeat**). And make the work [safe to do twice](@idempotency), because the first two only make it rare.
:::

## More hands on one line | competing consumers | each message goes to one worker

If the line is too long, start more workers on the same queue. They are called **competing consumers**. Each message goes to only one of them (unless a lease runs out), and nobody has to divide the work. A quick worker takes more, a slow one less, and a new one can begin in the middle of the rush.

It works until something behind the workers is full. Fifty invoice workers that all write to one Ledger only move the line from Patience, who is built for waiting, to the [connection pool](@queueing), who is not.

::: predict Three workers are 95% busy, and the line is long at lunch. You start three more. Which two things can you expect, and which one may surprise you?
---
The waiting time falls sharply, and each worker is only half busy. The surprise: the **order** changes. With one worker, messages are finished in the order in which they came. With six, B8 may be finished before B7, because B7 landed with a slow worker. For invoices that is fine. For "B7 is packed" and "B7 is cancelled" it is not.
:::

## In order, where order matters | message groups | one line for each order, not one for the world

A queue may hand out messages first in, first out (**FIFO**), and the *work* can still finish in another order. A strict order for everything allows only one worker at a time. But who needs the order between a lunch in Bandra and a lunch in Dadar? Only messages about the **same thing** need it. So each message gets a group, for example the order number. Inside a group: one after the other. Between groups: side by side.

```cells alt="Three groups of messages. In each group only the first message is being worked on, the others wait for it. The three groups move at the same time."
order B7 | placed {g} | packed | cancelled | _
order B8 | placed {g} | packed | _ | _
order B9 | packed {g} | on the way | delivered | _
> green: being worked on now. "B7 packed" is not given out before "B7 placed" is done.
```

SQS works this way in its FIFO queues: while a message of a group is in somebody's hands, no other message of that group is given out. The price is plain. If "B7 placed" fails, everything about B7 waits. All other orders move on.

## The one that always fails | dead letters | after some tries, put it aside and call a person

Most failures pass: the bank was slow, the network hiccuped. Some never pass: a field is missing, the kitchen no longer exists. Such a **poison message** comes back after every lease, for ever, and takes a worker each time. So the queue counts. After, say, five tries the message goes to a **dead-letter queue**, a side table for things that need a person.

```state gx=120 gy=76 alt="The life of a message. Waiting, then taken by a worker, then deleted when done. If the lease ends it waits again. After too many tries it goes to the dead letters, from where a person can send it back."
[*] @0,0
w: state "Waiting" @1,0
t: state "Lent out" "hidden" @2,0
d: final "Deleted" @3,0
x: bad "Dead letter" @2,1
[*] -> w "sent"
w -> t "a worker asks"
t -> d "done"
t -> w "lease ends" {from=t to=t}
t -> x "one try too many"
x -> w "repaired, send again" {from=l to=b}
```

::: trap The dead-letter queue that nobody reads
A dead letter is a customer without an invoice. An alarm must ring when the count is above **zero**, not above a thousand. Look also at the clock: in SQS standard queues a dead letter keeps its first date, so it can be deleted soon after it arrives. Give the dead-letter queue a longer life than the main one. And if order matters, think twice. Putting "B7 placed" aside and going on with "B7 packed" breaks the very order you paid for.
:::

**Priority** is the last wish. RabbitMQ can keep several priorities in one queue, and warns in its manual: in its newer (quorum) queues, a steady stream of urgent messages holds the others back without limit. That is called **starvation**. Often it is clearer to have **one queue for each promise**: "within 5 seconds" for the kitchen, "within an hour" for invoices, each with its own workers. Then a flood of invoices cannot touch the kitchen at all.

::: trade Where does the line live?
- In the memory of the server | no new part, very quick | the line is gone with the server, also at each release | you can afford to lose it, like a counter for statistics
- In a table, with `for update skip locked` | one transaction with your data, nothing new to run | workers must ask again and again, and it loads your most precious machine | up to some hundreds of messages a second
- In a queue service (SQS, RabbitMQ) | made for it: leases, dead letters, many workers | one more system, and you need an [outbox](@outbox) to fill it safely | the usual choice when load or teams grow
- In a [log](@event-logs) | many readers, and yesterday can be read again | no "done" for a single message in the classic design | the same news interests several services
:::

::: bhola Cancelled while waiting
"A customer cancels B7. The message *cook B7* still stands in line, ten minutes long. Take it out!" Most queues cannot take a message out of the middle. What do you do?
---
Let the worker **look before it cooks**. The message says only "cook B7". When its turn comes, the worker reads the order from Ledger, sees "cancelled", and acknowledges without cooking. So put the *name* of the thing into the message, and fetch its state fresh when the work begins. A message that carries a full copy of the order carries the state of ten minutes ago. The price is one read for each message.
:::

::: draw The order button, again
Draw the order service, the bank, Ledger, a queue for the kitchen, a queue for invoices, their workers, and the place for dead letters. Write "now" on every arrow for which the customer waits.
---
```arch gx=74 alt="The app calls the order service, which asks the bank and writes to Ledger while the customer waits. Two queues follow: an urgent one to the kitchen workers and a slow one to the invoice workers, which has a dead-letter queue."
c: client "Customer app" @0,1
o: app "Order service" @1,1
b: ext "Bank" @1,0
d: db "Ledger" "order + outbox" @2,1
k: queue "Kitchen" "within 5 s" @3,0.4
i: queue "Invoices" "within 1 hour" @3,1.6
kw*2: worker "Kitchen workers" @4,0.4
iw*2: worker "Invoice workers" @4,1.6
x: queue "Dead letters" "alarm above 0" @4,2.7 {hot}
c -> o "now"
o -> b "now"
o -> d "now"
d ~> k
d ~> i
k ~> kw
i ~> iw
i ~> x "5 tries" {vh}
```
Three arrows say "now", and all others are dashed. The queues are filled through the outbox in Ledger, so an order that was saved cannot be forgotten on the way.
:::

::: quiz A worker has finished an invoice and crashes before it can say "done". What does the queue do?
- [ ] It deletes the message, because the work is finished
- [ ] It moves the message to the dead letters
- [x] It gives the message to another worker when the lease ends
---
The queue knows only what it was told. Without "done" it must assume that the work was lost. So the invoice is made twice, and the worker has to be built so that this does no harm.
:::
