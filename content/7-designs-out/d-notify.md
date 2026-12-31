---
title: "Design a notification service"
key: Notifications
lead: "Forty teams want to tell people something, by push, mail and SMS. One service decides whether, when and how, and hands the message to companies that it does not control. Its most important skill is not to send."
hook: "It is night. The offer waits outside until morning. Only the login code may ring the bell, because it is worthless in five minutes."
links: "queues: the lanes in which messages wait; delivery: why nobody can promise exactly once here; circuit-breakers: what to do when a provider is ill; fan-out: one event, many listeners; d-chat: the user that wakes phones most often; o-scheduler: how to run something at eight in the morning"
terms: "provider = the company that really delivers, such as Apple and Google for push, or a phone company for SMS; device token = the address of one app on one phone, given by Apple or Google; quiet hours = the time in which only urgent things may ring; frequency cap = the most that one person gets in a day; collapse = a newer notification takes the place of an older one; digest = many small pieces of news in one message"
docs: "Sending notification requests to APNs, Apple | https://developer.apple.com/documentation/usernotifications/sending-notification-requests-to-apns; Sending FCM messages at scale, Firebase | https://firebase.google.com/docs/cloud-messaging/scale-fcm; Air Traffic Controller, LinkedIn 2018 | https://engineering.linkedin.com/blog/2018/03/air-traffic-controller--member-first-notifications-at-linkedin; Managing registration tokens, Firebase | https://firebase.google.com/docs/cloud-messaging/manage-tokens"
---
```scene alt="Night. Bhola sleeps in his house. Before the door Patience holds a queue of paper offers and waits. A small red envelope marked code passes them and goes to the door."
const g=night({moon:250}); box(322,70,146,g-70,'',{fill:'dark'}); path('M312 72 L395 30 L478 72 Z',{fill:'r'}); bhola(408,g,{look:'l',mood:'sleep',pose:'stand',k:.88}); patience(120,g,{items:['%','%','%'],slots:4,look:'r',mood:'calm',label:0}); box(44,g-98,152,28,'offers wait until 8',{fill:'v',size:15}); box(222,g-98,62,34,'code',{fill:'y',size:16}); arrow([288,g-82],[318,g-82],{c:'y'}); text(254,g-110,'urgent',{size:15,c:'y',b:1});
```

::: why
A notification takes something that the sender does not pay for: attention. For each team its own message is important. The person gets the sum of all teams, at two in the morning, three times. Then they switch everything off, also the message that they needed. So somebody must stand between the forty teams and the one person, and count for the person.

The second fact: the last metre is not ours. Apple, Google and the phone companies deliver, late, sometimes twice, sometimes not at all, and seldom tell us which. We build something dependable out of parts that are not.
:::

::: talk
bhola: Tonight at seven: "Biryani, half price!" To everybody!
juhi: That is twenty million people.
gadbad grin: And one who waits for a login code.
juhi worried: *Behind* twenty million others.
:::

## Ask before you draw | ask | which kinds, which channels, what may be late

The product: one service, **Ghanti** (*bell*), for all teams of a shop with 50 million customers.

| Kind | Example | Must arrive within | May it ring at night? | Channel |
| --- | --- | --- | --- | --- |
| Code | "Your login code is 4711" | 10 seconds | yes | SMS, or push |
| Event | "Your parcel is at the door" | 1 minute | yes | push, else SMS |
| News | "Meera answered your question" | some minutes | no | push, or a digest by mail |
| Offer | "Biryani, half price" | this evening | never | push or mail |

The answers show that "notification" is not one thing. A code is worth nothing after five minutes. An offer that comes twice makes people leave. Every message needs a **kind**, and the kind decides everything else.

## Do the sums | count | one evening offer blocks the lane for half an hour

```py run
DAY = 86_400
total = 300_000_000  # a day, all kinds, assumed
print(f"average      {total / DAY:8,.0f} a second")
blast, limit = 20_000_000, 10_000
print(f"one offer    {blast / limit / 60:8.0f} minutes at {limit:,}/s")
opened = blast * 0.05
print(f"visitors     {opened / 120:8,.0f} a second, 5% in 2 minutes")
for name, rupees in (("push", 0), ("mail", 0.01), ("SMS", 0.15)):  # assumed
    print(f"all by {name:5} {total * rupees:12,.0f} rupees a day")
```

Three results that shape the design. The limit is not ours: Google, for instance, gives a project by default 600,000 messages a minute. The offer brings a **wave of visitors** to our own shop, which must be ready for it. And the channel decides the bill, so SMS is for what is worth money.

```quad x="can wait|cannot wait" y="cheap|dear" alt="A map: offers can wait and go by mail or push, cheap. News can wait a little and goes by push. Parcel events cannot wait and go by push, with SMS as a second try. Codes cannot wait and go by SMS, dear."
"Offer: mail, push" .12 .15 v
"News: push, digest" .36 .3 g
"Parcel: push, then SMS" .62 .55 b
"Code: SMS" .88 .85 r
```

## The contract and the data | contract | say what happened, not how to send it

```http
POST /notify HTTP/1.1
Content-Type: application/json

{"key": "parcel-771-at-door", "to": "user-7", "kind": "event",
 "template": "parcel_at_door", "data": {"box": "12"},
 "expires": "2027-01-03T13:10:00Z"}

HTTP/1.1 202 Accepted
```

The team says *who*, *what* and *until when it is of use*. It does not name a channel and brings no finished text. 202 means "I have it", not "it has arrived". The `key` makes the call [safe to repeat](@idempotency).

```er alt="A user has many devices, each with a token, and many preferences by kind and channel. A user gets many notifications, each with a unique key, a state and an expiry. Each notification has several tries."
table users @0,0.5
id bigint PK
zone text
language text
table devices @1,0
token text PK
user_id bigint FK
platform text
seen_at timestamptz
table preferences @1,1
user_id bigint PK FK
kind text PK
channel text PK
allowed boolean
table notifications @2,0.5
key text PK
user_id bigint FK
kind text
state text
send_after timestamptz
expires_at timestamptz
users 1--0..* devices "has"
users 1--0..* preferences "wishes"
users 1--0..* notifications
```

## Let it grow | boxes | one door in, a judge, two lanes, one worker per channel

```arch gx=72 alt="The design grows in five steps: a service calling a provider, then a queue with workers, then separate lanes, then a judge with preferences before the lanes, then answers from the providers coming back."
step "The shop calls the push company itself. When that company is slow, the shop is slow. When it is down, the message is gone."
t: app "Teams" "forty of them" @0,1
x: ext "Push" "Apple, Google" @4,0
y: ext "SMS company" @4,1
z: ext "Mail company" @4,2
t -> x {till=1 from=t to=l}
step "One door. It writes the wish down, says 202, and workers for each channel speak with the outside world."
n: app "Ghanti" "writes it down" @1,1
q: queue "Wishes" @2,1 {till=2}
w1: worker "Push worker" @3,0
w2: worker "SMS worker" @3,1
w3: worker "Mail worker" @3,2
t -> n
n -> q {till=2}
q -> w1 {till=2}
q -> w2 {till=2}
q -> w3 {till=2}
w1 -> x
w2 -> y
w3 -> z
step "Two lanes, and each has its own workers and its own share of the provider's limit. Now a code never stands behind an offer."
u: queue "Urgent" @2,0.4
b: queue "Bulk" @2,1.6
n -> u {till=3}
n -> b {till=3}
u -> w1
u -> w2
b -> w1
b -> w3
step "Before the lanes sits the judge: allowed? night? too many today? which channel? It knows the person, not the team."
j: app "Judge" "one person,\none place" @1,2.4
pr: db "Wishes and\nhistory" @0,2.4
n -> j
j <-> pr
j -> u {from=r to=l}
j -> b {from=r to=l}
step "The companies report back: this token is dead, this number does not exist. Whoever does not listen sends into the void for ever."
r: worker "Answers" @3,3.2
x ~> r {from=r to=r mid=30}
z ~> r {from=b to=r}
r ~> pr "remove, mark" {from=l to=b}
```

LinkedIn built such a judge and described it in 2018. All that concerns one member goes to the same worker, by the member's number, and the worker keeps settings and history on its own disk. So two decisions about the same person are never made at the same time, and no "today's third message" slips through because two machines both counted two.

## Whether, when, how | the judge | send, wait, merge or drop

```flow gx=52 gy=40 alt="The judge asks in order: seen this key before, then drop. Does the person allow this kind, if not drop. Is it urgent, then send now. Is it night, then wait until morning. Three today already, then put it into the digest. Otherwise send."
a: start "Wish" @0,0
b: ask "Key seen\nbefore?" @1,0
c: ask "Kind\nallowed?" @2,0
d: ask "Urgent?" @3,0
s: ok "Send now" @4,0
x: end "Drop" @1,1.2
x2: end "Drop" @2,1.2
e: ask "Night\nthere?" @3,1.3
m: step "Wait" "until morning" @4,1.3
f: ask "Three\ntoday?" @3,2.8
g: step "Digest" "one mail" @4,2.8
h: ok "Send" @2,2.8
a -> b
b -> c "no"
b -> x "yes"
c -> x2 "no"
c -> d "yes"
d -> s "yes"
d -> e "no"
e -> m "yes"
e -> f "no"
f -> g "yes"
f -> h "no"
```

The order is not a matter of taste. Dropping comes first, since it is cheapest. "Urgent" stands before "night" and after "allowed". The night is the night of the **person**, so we need their time zone. In code, from "urgent" on:

```py run type hl="local.hour >= start or local.hour < end"
from datetime import UTC, datetime, timedelta, timezone

IST = timezone(timedelta(hours=5, minutes=30))
NEW_YORK = timezone(timedelta(hours=-5))
URGENT = {"code", "event"}


def judge(
    kind: str, now: datetime, zone: timezone, today: int
) -> str:
    if kind in URGENT:
        return "send"
    local, start, end = now.astimezone(zone), 22, 8
    if local.hour >= start or local.hour < end:
        day = local + timedelta(days=local.hour >= start)
        return f"wait until {day:%d %b} 08:00 there"
    return "send" if today < 3 else "digest"


now = datetime(2027, 1, 3, 17, 0, tzinfo=UTC)
print("offer, Mumbai  ", judge("offer", now, IST, 0))
print("offer, New York", judge("offer", now, NEW_YORK, 0))
print("code, Mumbai   ", judge("code", now, IST, 9))
print("news, New York ", judge("news", now, NEW_YORK, 3))
```

::: predict All offers of the night wait until 08:00. What happens at 08:00:00, and what do you do about it?
---
You have built a clock that fires millions of messages in one second. The queue holds that, the provider refuses it, and at 08:01 the visitors hit the shop. So spread them: `08:00 + a random part of the next 40 minutes`. Google's advice goes the same way: raise the rate over at least a minute, and stay two minutes away from :00, :15, :30 and :45, because the whole world sends then.
:::

## When the provider is ill | failure | no answer is not a no

```seq alt="The worker sends a code to SMS company A and gets no answer for 5 seconds. It does not know whether A sent it. It tries company B, which answers accepted. The person may get the code twice."
actors: w "SMS worker" worker, a "Company A" ext, b "Company B" ext, p "Phone" client
w -> a: code 4711 to +91...
a ->> p: perhaps
note w: 5 seconds, no answer
w -> b: code 4711 to +91...
b --> w: accepted
b ->> p: code 4711
note p: one or two messages, the same code
```

No answer means "I do not know". As in every [delivery](@delivery), two honest choices are left, and the kind decides:

::: trade Silence. Send again?
- Yes: perhaps twice | the message arrives if anything can arrive | some people get it twice, and you pay twice | codes (the **same** code again), a parcel at the door
- No: perhaps never | nobody is disturbed twice | some never get it, and you do not know who | offers, news that is in the app anyway
:::

The other answers of a provider are clearer:

- **A clear no** ("too many", 429, 500): try again, with growing pauses and some chance in them. Firebase wants at least ten seconds, and a full minute after a 429 without a date.
- **A final no** (token dead): never again. Apple answers [410](https://developer.apple.com/forums/thread/806522), Google 404. Delete the token. Apps get new tokens now and then, so save each one with the date when the app last reported it. Google calls a device stale after a month of silence.
- **Too late**: before each try look at `expires`. A code after ten minutes is not late, it is wrong: the person has already asked for a new one.
- **All is failing**: a [breaker](@circuit-breakers) for each provider, and a second company for what is urgent.

And push is best effort by its own description. Apple keeps only **one** waiting notification for each app while a phone is off. So whoever sends "message 1", "message 2", "message 3" may see only the last arrive. The push is a knock at the door. The truth lies in the app, behind the door.

::: gadbad The friendly liar
SMS company A answers "accepted" to everything, within 40 ms. Since 14:00 it has delivered nothing. Your graphs are all green. Who notices, and after how long?
---
Your customers notice, and then your support, after an hour. "Accepted" measures the other side's front door. You must measure the **effect**: what share of codes is typed in within two minutes? Normally perhaps 85%. If it falls to 10% for one company and one country, switch to the other company automatically. For push and mail, look at "opened" and at the app's own "received". A second trick: own phones in several networks, to which you send a code every minute.
:::

::: bhola Everybody, at seven, now!
"Twenty million people, seven o'clock sharp, biryani at half price!" It is 18:50. What do you do, and what do you switch on?
---
It goes into the bulk lane, and there at most 8,000 a second, since 2,000 are kept for the urgent lane: about 42 minutes. First to 1%, then a short look: do links work, do people complain? Then on. There is a **stop button** that empties this campaign's messages from the lane, because sooner or later the price in the text is wrong. The kitchen and the shop get told, for the wave arrives there too. And the judge still applies: whoever has switched off offers gets none, seven o'clock or not.
:::

## What they may ask next | defend | read elsewhere, many into one, one event for all

::: ask Meera reads the message on her laptop. Must her phone ring too?
Not if you wait a little. For chat-like news hold the push for some seconds, and drop it if one of her devices has shown the message. If the push is already on the phone, send a silent one that tells the app to remove it. That is a courtesy, not a promise: silent pushes may be delayed or dropped.
:::

::: ask Ninety people like the same photo within an hour. Ninety messages?
One. Give all of them the same collapse key, for example `likes-photo-12`. The first goes out at once. The following ones are gathered for some minutes, then "Asha and 89 others" replaces the first. Apple has a header for such a key and Android a tag, so the newer one takes the place of the older one on the screen.
:::

::: ask Who writes the texts, and in which language?
Templates, kept in this service with a version, filled with `data` at the last moment and in the person's language. Then a wrong word is corrected once, not in forty teams. And the text can leave out what must not stand on a locked screen: "You have a new message from your bank" is enough.
:::

::: draw The parcel is at the door
Take paper. Draw the life of one notification of the kind "event" as states: from the wish to the end. It goes by push first. If the app has not reported "received" after one minute, an SMS follows. Where can it end, and which endings are fine?
---
```state alt="From accepted to judged. From there to dropped, or to pushed. From pushed to received when the app reports, or after a minute to SMS sent. SMS sent leads to accepted by the phone company, or to expired."
[*] @0,0
w: state "Kept" "202" @1,0
j: state "Judged" @2,0
p: state "Pushed" @3,0
r: ok "Received" "the app says so" @4,0
d: final "Dropped" "switched off" @2,1.4
s: state "SMS" "second way" @3,1.4
e: bad "Expired" "too late to help" @4,1.4
[*] -> w
w -> j "judge"
j -> d "not allowed"
j -> p "send"
p -> r "app reports"
p -> s "1 minute"
s -> e "expires"
```
"Dropped" is a good ending: the person wanted it so. "Expired" is honest: better silence than old news. After an SMS we often never learn whether it was read, so for many messages the last thing that we know is "handed over". Write exactly that in the history, not "delivered".
:::

::: quiz The provider does not answer within 5 seconds. The message is an offer. What do you do?
- [ ] Send it again at once, to be sure
- [ ] Send it through the second company
- [x] Leave it, and note that the result is unknown
---
Perhaps it has arrived. Sending again risks the same offer twice, and that costs more trust than one missing offer costs money. For a login code the answer would be the opposite.
:::
