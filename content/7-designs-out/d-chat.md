---
title: "Design a chat"
key: Chat
lead: "A message must arrive once, in order, on all devices of all people in the chat, also on the phone that is in a tunnel now. And the company in the middle should not be able to read it."
hook: "Every chat is a notebook with numbered lines. A phone that comes out of the tunnel says one number, the last line it has, and gets the rest."
links: "realtime: how the lines to the phones are kept open; idempotency: why a message carries a number from the phone; event-logs: a chat is a small log with a bookmark for each reader; d-notify: waking a phone that sleeps; o-pubsub: the same idea inside one program"
terms: "sequence number = the place of a message in its chat, given by the server, without gaps; sync = a device names the last number it has and gets everything after it; presence = who is online now, or was last seen when; end-to-end encryption = only the devices of the people in the chat can read the text, the server cannot; sender key = one key of a group member with which all others can read this member's messages; prekey = a key that a device leaves on the server so that others can write to it while it sleeps"
docs: "Building mobile-first infrastructure for Messenger, 2014 | https://engineering.fb.com/2014/10/09/production-engineering/building-mobile-first-infrastructure-for-messenger/; Real-time messaging, Slack 2023 | https://slack.engineering/real-time-messaging/; Multi-device WhatsApp, 2021 | https://engineering.fb.com/2021/07/14/security/whatsapp-multi-device/; The Double Ratchet algorithm, Signal | https://signal.org/docs/specifications/doubleratchet/"
---
```scene alt="In the middle a large notebook page with the numbered lines 41, 42 and 43. On the left Asha writes line 43. On the right a phone that comes out of a tunnel says: I have 41."
const g=night({moon:0}); box(158,52,152,146,'',{fill:'paper'}); [['41','Meera?'],['42','Hello?'],['43','Lunch!']].forEach(([n,t],i)=>{ const y=70+i*42; box(168,y,34,28,n,{fill:i===0?'steel':'y',size:15}); box(208,y,94,28,t,{fill:i===0?'steel':'y',size:13}); }); person(78,g,{i:0,look:'r',mood:'happy',pose:'give'}); path('M366 '+g+' V140 A52 52 0 0 1 470 140 V'+g+' Z',{fill:'dark'}); person(418,g,{i:2,look:'l',mood:'doubt',k:.82,say:'I have 41.\nAnd now?',sx:-26}); arrow([364,176],[316,150],{c:'b',bend:.2});
```

::: why
A phone is not a server. It loses its network ten times a day, its system puts it to sleep, its battery dies in the middle of a word. So you can never say "I sent it to the phone" and be done. You can only say "the phone has told me that it has it".

Therefore a chat is not a system that *sends* messages. It is a system that **keeps** them in order, and lets each device fetch what it lacks. The quick sending over an open line is an improvement on top. If it fails, the order in the store still brings everything to the right place.
:::

## Ask before you draw | ask | groups, devices, order, secrecy

The product is **Tota**, a messenger. (*Tota* is a parrot, in Hindi. It repeats what it hears, but only to the right ears.)

| Question | Answer | What follows |
| --- | --- | --- |
| How many people? | 200 million a day, 60 million online at the peak | very many open lines |
| How large are groups? | mostly 2 to 10, at most 1,000 | copying to all members is possible |
| How many devices for each person? | a phone and up to four others | we deliver to *devices*, not to people |
| In what order? | the same for everybody in a chat | one place for each chat gives the numbers |
| May a message be lost, or come twice? | never lost, never shown twice | store first, repeat, and recognise |
| May we read them? | no | the server carries locked boxes |

## Do the sums | count | "who is online" costs more than the messages

```py run
DAY = 86_400
people, sent = 200_000_000, 40
devices = 3  # that must receive a message, on average
msgs = people * sent / DAY
print(f"messages     {msgs:10,.0f} a second, peak {msgs * 3:,.0f}")
print(f"deliveries   {msgs * devices * 3:10,.0f} a second, peak")
print(f"gates        {60_000_000 / 500_000:10,.0f} with 500,000 lines")
print(f"new text     {people * sent * 300 / 1e12:10.1f} TB a day")
changes = people * 20 * 2 / DAY  # app opened 20 times, and closed
print(f"presence     {changes * 100:10,.0f} a second, to 100 friends")
```

The last line surprises nearly everybody. The small green dot, told naively to all contacts, makes about a hundred times more traffic than all messages. We come back to it.

## The contract and the data | numbers | one number per message, one bookmark per device

All this travels over [one open line](@realtime), in both directions:

```text
phone  -> send  {chat: 88, mine: "f3a9", body: "Lunch!"}
server -> sent  {mine: "f3a9", seq: 43}
server -> new   {chat: 88, seq: 43, from: "asha", body: "Lunch!"}
phone  -> got   {chat: 88, upto: 43}
phone  -> sync  {chat: 88, after: 41}
```

`mine` is made by the phone. If the answer is lost, the phone sends the same message with the same `mine`, and the server [recognises it](@idempotency). `seq` is made by the server. It orders the chat.

```cells alt="A chat as a log with the sequence numbers 39 to 43. Below, the bookmarks: Meera's phone has up to 43, her laptop up to 41, and Meera has read up to 40." cw=78
seq | 39 | 40 | 41 | 42 | 43
body | Hi! | Lunch? | Meera? | Hello? | Lunch! {y}
Meera's phone has | x {g} | x {g} | x {g} | x {g} | x {g}
her laptop has | x {g} | x {g} | x {g} | _ | _
Meera has read | x {b} | x {b} | _ | _ | _
> three numbers say it all: 43, 41 and 40.   No row for each message and each reader
```

That is the central saving. In a group of 1,000 people, "who has read what" could be a thousand rows for each message. With numbers in order it is **one number for each member**, because whoever has read 43 has read 42.

Messages are stored by (chat, seq). A chat that lives for years would grow too large for one part of the store, so Discord, for example, cuts each channel into windows of time and [splits by channel and window](https://discord.com/blog/how-discord-stores-trillions-of-messages).

```py run hl="if mine in self.known"
from dataclasses import dataclass, field


@dataclass
class Chat:
    log: list[str] = field(default_factory=list)
    known: dict[str, int] = field(default_factory=dict)

    def send(self, mine: str, body: str) -> int:
        if mine in self.known:  # the same message once more
            return self.known[mine]
        self.log.append(body)
        self.known[mine] = len(self.log)
        return len(self.log)

    def sync(self, after: int) -> list[tuple[int, str]]:
        return list(enumerate(self.log[after:], start=after + 1))


chat = Chat()
chat.send("a1", "Meera?")
print("first try ", chat.send("b7", "Hello?"))
print("again     ", chat.send("b7", "Hello?"))
chat.send("c2", "Lunch!")
print("laptop has 1, asks:", chat.sync(after=1))
```

The numbers have no gaps. So a phone that has 41 and receives 43 *knows* that 42 is missing and asks for it. Times could not tell it that.

## Let it grow | boxes | keep first, then deliver, then wake

```arch gx=70 gy=56 alt="The design grows in five steps: one server, then gates and a chat service with a table of lines, then the message store before delivery, then a log with workers for groups, then push services for sleeping phones."
step "One server holds both lines and passes the message across. It works, until Meera's phone is in a tunnel."
a: client "Asha" @0,0
m: client "Meera" @0,2
s: app "Server" @2,1 {till=1}
a -> s {till=1}
s -> m {till=1}
step "Gates hold the lines. The chat service keeps no lines, it asks a table: at which gate is Meera's phone?"
g1: gate "Gate 1" @1,0
g2: gate "Gate 7" @1,2
c: app "Chat service" "gives numbers" @2,0
t: cache "Lines" "device: gate" @3,1
a <-> g1
m <-> g2
g1 -> c
c -> t "where?" {from=b to=l till=3}
c -> g2 {from=b to=t till=3}
step "Keep it first. Only when the message lies in the store does Asha hear 'sent'. Now the tunnel is harmless: the phone syncs later."
db: store "Messages" "by chat, seq" @3,0
c -> db "1. keep"
step "In a group, one message becomes many. The chat service puts it into a log, and workers find and serve all devices."
l: log "To deliver" @2,1
w*2: worker "Delivery" @2,2
c ~> l "2. later"
l -> w
w -> g2
w -> t "where?" {from=r to=b}
step "No line for this device? Then ask Apple or Google to wake it. The push says 'something is new'. The phone wakes and syncs."
p: ext "Push service" @1,3
w ~> p {from=b to=r}
p ~> m "wake up" {from=l to=b}
```

Who gives the numbers? All messages of one chat go to the same instance of the chat service, by a [hash of the chat](@consistent-hashing), or the store itself counts up under a condition. Two givers for one chat would mean two orders.

::: trade Where do undelivered messages wait?
- One log for each chat, a bookmark for each device | written once, new devices get the history | a device must ask many chats what is new | teams, long history, large channels
- One queue for each device | "what is new?" is one read, and it can be emptied after delivery | one copy for each device | private messengers that keep nothing
- Log for the chat, plus a small queue with "chat 88 has news" | both quick | two things to keep in step | large systems
:::

Facebook described a queue with *two* bookmarks for Messenger in 2014: one for "sent to the phone", one for "written to the disk store". If the disk store was ill, messages still reached the phones, and the other way round. Non-media traffic fell by 40%, when phones received only the changes, in a smaller format, and no longer whole lists.

## The three ticks | marks | each tick is a promise by somebody else

```state alt="A message on Asha's phone goes from waiting to sent when the server has kept it, to delivered when the other device has stored it, to read when the person has seen it. If no answer comes, it stays in waiting and is sent again."
[*] @0,0
w: state "Waiting" "on my phone" @1,0
s: state "Sent" "server keeps it" @2,0
d: state "Delivered" "their device\nkeeps it" @3,0
r: ok "Read" "seen by eyes" @4,0
[*] -> w
w -> s "sent, seq"
s -> d "got"
d -> r "read"
w -> w "no answer: again"
```

::: gadbad The tick that lied
Gate 7 writes a message into Meera's line. The write succeeds, so the gate reports "delivered". One second before, Gadbad has emptied her battery. Asha sees two ticks. What was wrong, and which other place in the chain has the same mistake?
---
"I could write into the line" only means: my own machine took the bytes. They may sit in a buffer, on the way, or nowhere. A promise can only be made by the one who keeps it. So **"delivered" is sent by Meera's phone, after it has saved the message on its own disk**. Without that answer, the message counts as missing, and is sent again when she comes back. The phone recognises repeats by their number.

The same mistake is possible at the other end: telling Asha "sent" before the store has confirmed. Then a crash loses a message that already has its tick.
:::

::: bhola Who has read it?
"In our kitchen group with 1,000 people I want to see, live, who has read my message." What does it cost, and what do you offer him?
---
1,000 people read, and each reading is told to 1,000 members: a **million** small messages for one of Bhola's. So tell it to one person only, the author, and only while he looks at that message. And collect: each member's bookmark is saved at most every few seconds, and the author's phone asks for the list when he taps on "read by". It is counted from the bookmarks: everybody whose number is at least 43. In large groups many products leave it out altogether, and few people miss it.
:::

## The green dot | presence | tell only those who look, and tell them late

Three measures bring the 9 million messages a second down. **Ask, do not shout**: a phone subscribes only to the people whose names are on its screen now. Slack does exactly this, with presence servers that hold it all in memory. **Wait**: only after 30 seconds without a sign of life does somebody count as offline, so a short tunnel makes no change. **Do not store**: after a crash, all phones report again by themselves within a minute.

"Is typing..." is treated in the same way: sent through the gates, never written down, forgotten after a few seconds. Presence is a guess with a time stamp. Build nothing important on it, and let people switch it off, because "last seen 03:12" tells a lot about a life.

## Locked boxes | encryption | keys live on devices, the server carries only boxes

With **end-to-end encryption** the text is locked on Asha's phone and opened on Meera's. The server sees who writes to whom, when and how much, but not what. The outline, as Signal publishes it:

- **To begin**, each device leaves some *prekeys* on the server. Asha takes one, computes a common secret from it, and writes, even while Meera sleeps.
- **For each message** both sides turn the key one step and throw the old one away. Whoever steals today's key cannot open yesterday's messages. With each answer fresh randomness is mixed in, so a thief is locked out again after a while. This is the **Double Ratchet**.
- **To be sure** that the server did not hand over a false key, two people can compare a number on their screens.

What does this do to our design? Asha's phone must lock the message for each *device*. In a group of 200 people with two devices each, that is 399 boxes for one "ok".

```chart alt="Bars: locking for each device separately needs 399 boxes for every message. With a sender key it is one box for every message, plus 399 small ones once." y="boxes for one message to 200 people" h=190
bar "Each device on its own" 399 r "399"
bar "With a sender key" 1 g "1, after 399 at the start"
```

So in groups each device makes its own **sender key**, gives it to all others once (locked one by one), and from then on locks each message once. The server copies the same box to everybody. WhatsApp wrote in 2021 that it locks for each device in private chats, and uses sender keys in groups. The price comes when somebody **leaves**: they know all the keys, so everybody must make a new one and hand it round. With 400 devices that is about 400 × 400 small boxes.

::: trap "We encrypt everything, with TLS"
TLS protects the way from the phone *to your server*. There the message lies open, in memory, in logs, in the backup. Encryption "at rest" protects against somebody who steals the disk. Both are needed, and neither is end-to-end. The test question: could an employee with all passwords of the company read the message?
:::

And everything that wants to read the text must move to the phone: search, link previews, spam checks, the words in the push. A new laptop cannot fetch the history from you in the clear. An old device must send it, locked.

## What they may ask next | defend | photos, two continents, search

::: ask How do photos travel?
The phone makes a random key, locks the photo, and uploads it to the [blob store](@blob-storage). The message carries only the address and the key, inside its own locked box. When somebody forwards the photo, only the small message travels again.
:::

::: ask Asha is in Mumbai, Meera in Toronto. Where is the chat?
Each has a gate nearby, because the line should be short. The chat has **one** home that gives the numbers, for example where it began. Asha's "sent" may then take a trip round the world, about 200 ms, and nobody notices, since her own phone shows the message at once with one grey mark.
:::

::: ask A gate with 500,000 lines dies. What is lost?
No message, since all are in the store and no phone has said "got". The phones notice the silence, wait for a random time of some seconds, call another gate, and send one `sync`. The random wait is important: [all at once](@realtime) they would bring down the next gate.
:::

::: draw Three devices, one tunnel
Take paper. Asha writes from her phone. Her own tablet is online, Meera's laptop is online, Meera's phone is in a tunnel. Draw all messages until both ticks are right. When exactly is it "delivered"?
---
```seq alt="Asha's phone sends to the chat service, which keeps the message as number 43 and answers sent. The delivery sends it to Asha's tablet and Meera's laptop. The laptop answers got 43, and Asha is told delivered. The phone gets a push, comes out of the tunnel, asks for all after 41 and gets 42 and 43."
actors: a "Asha's phone" client, s "Tota" app, t "Asha's tablet" client, l "Meera's laptop" client, p "Meera's phone" client
a -> s: send "Lunch!" (c2)
s -> s: keep as 43
s --> a: sent, 43
s ->> t: new, 43
s ->> l: new, 43
l -> s: got 43
s ->> a: delivered
s -x p: no line, so a push
... the tunnel ends
p -> s: sync after 41
s --> p: 42 and 43
```
"Delivered" is a decision of the product: here it means *at least one* of Meera's devices has it. Do not forget Asha's own tablet. The sender's other devices are receivers too.
:::

::: quiz A phone has the messages up to 41, and 43 arrives over the open line. What should it do?
- [ ] Show 43, since the server knows the order
- [x] Notice the gap and ask for everything after 41
- [ ] Wait until 42 arrives by itself
---
The open line is quick but promises nothing. The numbers show the gap, and `sync` fills it from the store. Waiting could take for ever: perhaps 42 was sent while there was no line.
:::
