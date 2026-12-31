---
title: "Threats: think like a thief, on paper"
key: Threats
lead: "Gadbad breaks things by accident. A thief chooses the worst place on purpose. You find these places the same way: draw what flows where, mark each border, and ask six questions at every one."
hook: "Three locks on the front door, and Bhola is proud of each. Nobody has walked round the house. A good list of threats is nothing but this walk."
links: "auth: who are you, and may you do that; gateway: one door that is easier to guard than fifty; rate-limiting: the small brother of protection against floods; recovery: the copy that a thief cannot reach; guardrails: the same thinking for a model that can be talked into things; error-design: what an error message tells a stranger"
terms: "threat model = a drawing of the system with a list of what could go wrong on purpose, and what you do about it; trust boundary = a line in the drawing where data comes from somebody you trust less; data flow diagram = processes, stores, outsiders and the arrows between them; STRIDE = spoofing, tampering, repudiation, information disclosure, denial of service, elevation of privilege; least privilege = everybody gets only the rights that their work needs; secret = a password, key or token that a program uses; envelope encryption = data is locked with a data key, and the data key with a master key; injection = input that is read as a command; SSRF = server-side request forgery, making your server fetch an address for the attacker; XSS = cross-site scripting, foreign script running in your page; CSRF = cross-site request forgery, a foreign page that sends a request with your cookie; DDoS = a flood of requests from very many machines; audit log = a record of who did what, which the doer cannot change"
docs: "Threat Modeling Cheat Sheet, OWASP | https://cheatsheetseries.owasp.org/cheatsheets/Threat_Modeling_Cheat_Sheet.html; OWASP Top 10, 2025 | https://top10.owasp.org/2025/0x00_2025-Introduction/; What we can learn from the Capital One hack, Krebs, 2019 | https://krebsonsecurity.com/2019/08/what-we-can-learn-from-the-capital-one-hack/; DDoS threat report, first half of 2026, Cloudflare | https://blog.cloudflare.com/ddos-threat-report-2026-h1/"
---
```scene alt="A house at night with a front door that has three locks. Bhola stands proudly beside it. At the other end of the house a window is wide open with a ladder below it, and Gadbad points at it."
const g=night({moon:40,k:.4}); house(120,g,250,150,{lit:0}); door(318,g,{label:''}); lock(318,g-20,.7); lock(318,g-42,.7); lock(318,g-64,.7); bhola(420,g,{look:'l',mood:'proud',pose:'hips',say:'Three locks!'}); box(146,g-128,56,46,'',{fill:'y',r:2}); line(174,g-128,174,g-82,{c:'soft'}); line(158,g,164,g-82,{c:'o'}); line(184,g,188,g-82,{c:'o'}); for(let i=0;i<5;i++) line(159+i*1.2,g-14-i*15,185+i*.8,g-14-i*15,{c:'o'}); gadbad(76,g,{look:'r',mood:'grin',pose:'point',say:'And this?'});
```

::: why
A defender must close **every** way in. An attacker needs **one**. With this unfairness, "being careful" is not a method: people are careful about what they think of, and forget the rest.

But an attack has to travel. It comes in somewhere, through some arrow in your drawing, and it wants to reach something. So the drawing that you have anyway can be read a second time, with other eyes. And since some wall will fall one day, the design question is not only *how do we keep them out*. It is also: *when somebody is in this box, how far do they get?*
:::

::: talk
bhola proud: We have a firewall. We are safe.
gadbad: The accountant's laptop is inside the firewall. I like laptops.
juhi: Then "inside" is not a reason to trust anybody.
bhola worried: Not even you?
juhi: Not even me. Only what I need, and only today.
:::

## Draw what flows | trust boundary | mark each line where data comes from less trusted hands

For this, engineers use a plain kind of drawing, the **data flow diagram**: outsiders, processes, stores, arrows. The important part is the dashed frames. Where an arrow crosses a frame, somebody less trusted is speaking to somebody more trusted. That is a **trust boundary**, and there you stop and look.

```arch alt="A data flow diagram. Outside: customer and bank. In the first frame the gateway and the order service. In the inner frame the orders store and the payment keys. An admin comes in from the office. Four arrows that cross a frame are numbered." gx=80 gy=46
group "Our servers" : g o w {c=b}
group "Only for few" : d k {c=o}
c: ext "Customer" @0,0
b: ext "Bank" @0,1.6
g: proc "Gateway" @1,0
o: proc "Orders" @2,0
w: proc "Webhook" @1.5,1.6
d: keep "Orders store" @3.2,0
k: keep "Payment keys" @3.2,1.6
a: ext "Staff laptop" @4.6,0.8
c -> g "1" {hot}
g -> o
o -> d "2" {hot}
b -> w "3: paid!" {hot}
w -> o
o -> k {hot from=r to=l}
a -> d "4" {hot from=b to=r}
```

Look how much stands there already. Who says that message 3 really comes from the bank, and not from somebody who found the address? Why does arrow 4 exist at all? You ask these questions *before* anything is built, when an answer costs an eraser.

## Six questions at each line | STRIDE | six ways to do harm, each breaks one promise

Microsoft's engineers put the questions into one word, **STRIDE**. Take each arrow and each box, and go through the letters.

| | Somebody ... | For example, at Dabba | What helps |
| --- | --- | --- | --- |
| **S**poofing | pretends to be another | "I am the bank, order B7 is paid" | a signature on the message, [login with two factors](@auth) |
| **T**ampering | changes data | sends the price along: ₹1 for a thali | take the price from your own store, never from the phone |
| **R**epudiation | denies it afterwards | "I never cancelled that order" | an audit log that the doer cannot change |
| **I**nformation disclosure | reads what is not theirs | other people's addresses, by counting up the number | check the right *at the thing*, encrypt, say little in errors |
| **D**enial of service | makes it unusable | ten thousand carts a second | limits, cheap refusals, a shield in front |
| **E**levation of privilege | gets more rights than given | a customer reaches the staff page | rights checked on the server, small roles |

Then decide for each entry, as [OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Threat_Modeling_Cheat_Sheet.html) puts it: make it unlikely, remove the feature, give the risk to somebody else, or accept it *in writing*. A list with two hundred entries helps nobody. The three where harm and chance are both high are worth more than the rest.

::: predict Bhola's bank sends a message to `/webhooks/paid` when a payment has arrived. The address is secret, only the bank knows it. What are your three questions?
---
**Spoofing**: an address is not a secret. It stands in logs and settings. So the bank signs each message with a shared key, and you check the signature before anything else. **Tampering**: does the signature cover the amount, too? **Replay**, a kind of spoofing: somebody sends an old, truly signed message again. So the signed part holds a time, you refuse what is older than some minutes, and you [remember the message number](@idempotency). Better still, take the message only as a *hint*, and ask the bank yourself: "is B7 paid?"
:::

## As little as possible | least privilege | when a box falls, how far does it reach?

**Least privilege** says: each person and each program gets the rights that its work needs, and no more. It does not keep anybody out. It decides how far they get.

::: gadbad The helpful doorman
In 2019, somebody took more than 100 million credit card applications from the bank Capital One. The first mistake was small: a protective server at the front could be talked into fetching web addresses for a stranger. Now, inside a cloud, there is a special address at which each machine finds its own temporary keys. What happened next, and which of the walls would have stopped it?
---
```seq still alt="The stranger asks the front server to fetch the internal address for keys, receives the temporary keys, lists all storage buckets with them and downloads the files."
actors: x "Stranger" person, f "Front server" shield, m "Address for keys" store, b "All buckets" blob
x -> f: please fetch http://169.254.169.254/...
f -> m: my keys?
m --> f: temporary keys
f --> x: here you are
x -> b: list everything, with these keys
b --> x: more than 100 million applications
```
The trick is **SSRF**: *your* server makes the call, from *inside*. But look at the last two lines. Why could a server that filters web traffic read **all files in all buckets**? Nobody needed that. With a role for one bucket, or none, the same mistake would have been a bad afternoon and not a headline.

Three walls: let servers fetch only from a list of allowed names. Ask for a special header at the key address (AWS added a second version that does this). And small roles. Each of the three would have been enough. That is why you build more than one: **defence in depth**.
:::

**Secrets** are the rights of programs. Four habits:

1. Never in the code. A repository is copied to every laptop, and its history forgets nothing. Keep them in a **secret store**, and give each service only its own.
2. Short lives. A key that is valid for an hour is worth little when it is found next year. Best are keys that nobody ever sees, given to the machine by the platform.
3. Changing them must be boring. If it needs a meeting, it will not happen on the day you need it. Accept old *and* new for a short time, as with every [migration](@migrations).
4. When one has leaked: change it first, search afterwards.

## Locked twice | encryption | on the way, in the store, and the keys somewhere else

**On the way**: TLS everywhere, inside the house too. **In the store**: whoever steals a disk or a backup gets noise. But a service that may read gets readable data, and so does a thief who has become this service. So for the few very precious fields, encrypt them *in the application*, with a key that the database never sees.

And where is the key? If it lies beside the data, you have locked the door and left the key in it. The usual answer has two floors, **envelope encryption**:

```arch alt="Each row's data is locked with a data key. The data key itself is locked with a master key that never leaves the key service. The service asks the key service to unlock the small key, then unlocks the data itself." gx=90 gy=44
s: app "Order service" "unlocks the data" @0,0.5
k: shield "Key service" "master key never leaves,\nwrites down each use" @1.6,0
d: db "Ledger" "data, locked with a small key\n+ the small key, locked" @1.6,1.1
s <-> d "1: locked data + locked key" {ly=12}
s <-> k "2: please unlock this small key"
```

The master key never leaves its service, and each use is written down. To change it, you lock the small keys anew and not four billion rows. To make one customer's data unreadable everywhere, backups included, you throw away one small key. You have met that trick in [event sourcing](@event-sourcing).

## Mistakes that everybody makes | the usual ones | input is data, never a command; check at the thing

The OWASP list of 2025 has **broken access control** at the top: the program knows who you are, and forgets to ask whether this order is *yours*. Second is wrong configuration (the bucket that is open to the world), third is what you bring in with other people's packages. **Injection** has fallen to place five, because the cure is known. It is worth seeing once:

```py run hl="WHERE name = '{name}' || WHERE name = ?"
import sqlite3

db = sqlite3.connect(":memory:")
db.executescript("""
    CREATE TABLE orders (name text, address text);
    INSERT INTO orders VALUES ('Asha', '12 Hill Road'), ('Ravi', '7 Sea View');
""")


def careless(name: str) -> list[tuple[str, str]]:
    text = f"SELECT * FROM orders WHERE name = '{name}'"
    return db.execute(text).fetchall()


def careful(name: str) -> list[tuple[str, str]]:
    text = "SELECT * FROM orders WHERE name = ?"
    return db.execute(text, (name,)).fetchall()


typed = "x' OR '1'='1"
print("careless:", careless(typed))
print("careful: ", careful(typed))
```

In the first version the input becomes part of the *command*. In the second it stays a *value*, whatever it says. The same disease has other names elsewhere:

- **XSS**: a kitchen calls its dish `<script>...`, and every customer's browser runs it. Write out all foreign text as text (today's frameworks do that, until somebody switches it off), and send a content security policy as a second wall.
- **CSRF**: another website lets your browser send `POST /orders/cancel`, and your cookie goes along. `SameSite` cookies, and a token in each form.
- **A model that reads mails** and finds an order in one of them. The newest member of the family, and [so far without a full cure](@guardrails).

## The flood | DDoS | stop it far outside, and keep every no cheap

A **DDoS** does not break in. It fills the street. There are two kinds. The first is sheer *mass*: more bits than your line can carry. The second is *work*: requests that look honest and each cost you a search over everything.

Against mass you can do nothing at home, since your line is full before you see the first packet. It must be caught where the lines are thicker. Cloudflare reports 23.2 million attacks on networks for the first half of 2026. 935 of them were above one terabit a second, and nine out of ten were over within ten minutes: too short for a person to react.

```layers shape=pyramid alt="Four layers of defence from outside to inside: the network of a large provider takes the mass, the edge refuses robots and too many requests, the gateway checks who is asking, and the service sheds the dear work first."
"Your service" "the dear work is shed first" g
"Your gateway" "limits for each customer" b
"The edge, in many cities" "cache, robots, limits for each address" y
"The provider's network" "takes the mass, far away from you" n
```

Against work, you have what you need already: [caches](@cdn), [limits](@rate-limiting), [shedding](@backpressure), and an order of checks in which the cheapest comes first. And hide the address of your origin. A shield in front helps nobody if the back door has a public address.

::: bhola Who has been reading?
"A customer says that somebody here told her ex-husband where she lives now. Forty people can open an order. *Who* was it?" What must you have built, a year ago?
---
An **audit log**: who, when, which record, from where, and why (a ticket number). For *reading* also, not only for changes. It must lie where those forty cannot change it: written by the system, sent at once to another account, readable by few, never editable. And fewer than forty should be able to see an address at all. Show "Dadar, 400 0xx" to everybody, and the full address only after a click with a reason, which is logged. People who know that it is written down stop looking.
:::

::: exercise A record that shows its scars
Write an audit log in which each line carries a hash over itself **and the line before**. If somebody changes or removes an old line, a check must find it.
---
```py run
from hashlib import sha256


def seal(before: str, text: str) -> str:
    return sha256(f"{before}|{text}".encode()).hexdigest()[:12]


class Audit:
    def __init__(self) -> None:
        self.lines: list[tuple[str, str]] = []

    def write(self, text: str) -> None:
        before = self.lines[-1][1] if self.lines else ""
        self.lines.append((text, seal(before, text)))

    def first_scar(self) -> int | None:
        before = ""
        for number, (text, mark) in enumerate(self.lines):
            if mark != seal(before, text):
                return number
            before = mark
        return None


log = Audit()
for text in ("ravi opened B7", "ravi changed B7", "asha opened B9"):
    log.write(text)
print("untouched:", log.first_scar())
log.lines[1] = ("asha changed B7", log.lines[1][1])
print("forged:   ", log.first_scar())
```
Whoever can write everything could also calculate all later hashes again. So send the newest hash somewhere else from time to time, to a place that this person cannot reach. Then the chain is nailed down.
:::

::: draw Walk round your house
Draw the data flow of "a customer changes their address": phone, gateway, service, store, a mail that confirms it. Mark the trust boundaries. Then find one threat for each letter of STRIDE, and mark the two that worry you most.
---
```arch alt="Data flow of an address change: customer to gateway to profile service to store, and a mail to the old address. The arrows at the borders carry the threats." gx=132 gy=54
group "Our servers" : g p m {c=b}
c: ext "Customer" @0,0
g: proc "Gateway" @1,0
p: proc "Profile" @2,0
d: keep "Profiles" @3,0
m: proc "Mailer" @2,1.2
x: ext "Mailbox" @3,1.2
c -> g "S: stolen session" {hot}
g -> p "E: another's id?" {hot}
p -> d "R: who did it?"
p ~> m
m -> x "I: address in the mail"
```
The worst two: somebody with a *stolen session* changes the address and has food, and later a new bank card, sent to it (S). And `PUT /customers/43/address` with a 43 that is not mine (E). So ask for the password again before the change, check the owner at the row, and send the notice to the *old* contact, without the new address in it. T: the number of the house changed on the way, solved by TLS. D: ten thousand changes, each with a mail that costs money, solved by a limit.
:::

::: quiz A thief has taken over the server that resizes photos. What decides how bad this is?
- [ ] How strong the password of the administrator was
- [x] What this server's role may read and write
- [ ] Whether the photos were encrypted on the way
---
The way in is history. From here on, only the rights count. If the role may read one bucket of photos, the thief has photos. If it may read everything, the thief has everything.
:::
