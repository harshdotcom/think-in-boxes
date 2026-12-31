---
title: "Design an assistant that takes orders by phone"
key: Voice orders
lead: "\"Hello, two dosas, and... no wait, three.\" A machine that takes orders by phone must hear, think and speak in about a second. It must know when the other one has finished, and fall silent at once when it is interrupted."
hook: "Asha has made a pause to think. Maybe has the answer ready and must not say it yet. The hardest part of a phone call is the silence."
links: "latency: a budget in milliseconds, now with ears; realtime: a line that stays open in both directions; stateless: a call is the opposite, so deploys need patience; a-support: money and handover are solved there; state: listen, think, speak is a small machine"
terms: "speech to text (STT) = a model that writes down what it hears; text to speech (TTS) = a model that reads a text aloud; endpointing = deciding that a speaker has finished; voice activity detection (VAD) = noticing whether somebody speaks at all; barge-in = the caller speaks while the machine is speaking; turn gap = the silence between the last sound of one and the first sound of the other; read-back = saying the order once more before it counts"
docs: "Turn-taking in ten languages, Stivers and others, PNAS 2009 | https://pmc.ncbi.nlm.nih.gov/articles/PMC2705608; Core latency in voice agents, Twilio, November 2025 | https://www.twilio.com/en-us/blog/developers/best-practices/guide-core-latency-ai-voice-agents; Voice activity detection, OpenAI documentation | https://developers.openai.com/api/docs/guides/realtime-vad.md"
---
```scene alt="Asha holds a phone and says: two dosas and, followed by dots. Maybe on the other side has a hand up and waits, with a ready answer card behind its back. A clock hangs between them."
const g=fog(); person(82,g,{i:3,look:'r',mood:'calm',pose:'think',say:'Two dosas and...'}); box(104,g-94,13,24,'',{fill:'dark',r:3}); clock(238,g-128,25); path('M130 '+(g-62)+'q12 -18 24 0t24 0t14 0',{c:'b',w:4}); line(204,g-62,280,g-62,{c:'soft',w:4,dash:1}); text(238,g-34,'silence',{size:15,c:'soft'}); maybe(345,g,{look:'l',mood:'doubt',k:1.15,think:'done?'}); box(404,g-62,62,38,'Sure!',{fill:'m',size:16});
```

::: why
A chat may take three seconds, because the eye can wait. The **ear** cannot. People have answered each other for as long as there has been language, and they do it with almost no gap: a study of ten languages in 2009 found 208 milliseconds on average between question and answer, often less. That is shorter than anybody needs to plan a sentence, so people begin to plan *before* the other one has finished. A machine that starts to work only when it is quiet is always late. The whole design is a fight for these milliseconds, and against the temptation to win them by interrupting.
:::

## Ask before you draw | ask | who calls, what is an order, what if it fails

| Question | Bhola's answer | What follows |
| --- | --- | --- |
| Who calls, and from where? | mostly older customers, streets, buses | noise, accents, long pauses |
| Which languages? | Hindi, Marathi, English, mixed | choose the ears by test, not by price |
| How fast? | not more than about a second of silence | everything streams, nothing waits for a whole |
| When does an order count? | after a "yes" to the read-back | two steps, and a [key](@idempotency) |
| How do they pay? | link by message, or cash | no card number is ever spoken |
| What if it does not work? | a person, at the latest after two failed tries | handover as in [the support design](@a-support) |

## Do the sums | count | calls at once, each one held for minutes

```py run
orders_day = 4_000_000
by_phone = orders_day * 0.05
peak_hour = by_phone * 0.35
minutes = 2.5
at_once = peak_hour * minutes / 60
print(f"{by_phone:,.0f} calls a day, {at_once:,.0f} at once at lunch")
print(f"{at_once / 40:.0f} machines, if one holds 40 calls")

turns = 8
print(f"{at_once * turns / (minutes * 60):.0f} model calls a second")
print(f"one second less for each turn: {turns} s a call,")
print(f"  {peak_hour * turns / 3600:.0f} calls fewer at the same time")
```

(5% by phone, 35% of them in the busiest hour, 2.5 minutes, 40 calls for each machine: assumptions.) A call is not a [request](@stateless), it is a **stay**. A machine that dies takes forty conversations with it, and a deploy at noon would cut off thousands. So a machine that is to be replaced takes no new calls and waits until its last one has ended.

## A second for everything | the budget | each box starts before the one in front is finished

Take the straight way first: ears, then the model, then the mouth. Twilio, whose lines carry many such calls, published targets in November 2025.

| Part | Target | Upper limit |
| --- | --- | --- |
| Ears: speech becomes text | 350 ms | 500 ms |
| Maybe: until the first token | 375 ms | 750 ms |
| Mouth: until the first sound | 100 ms | 250 ms |
| Whole gap, from mouth to ear | 1,115 ms | 1,400 ms |

```chart y="silence between two speakers, ms" alt="Bars: people 208 milliseconds, target for a machine 1,115, upper limit 1,400." h=200
bar "People, average of ten languages" 208 g
bar "Machine, target" 1115 y
bar "Machine, upper limit" 1400 r
```

Five times slower than a person, and that is the *good* value. It works only if everything flows: the ears write while the caller is still speaking. The mouth begins with the first finished **sentence**, while the model writes the second. So let the first sentence be short ("Three masala dosas."), and only then the long one.

```time unit=ms max=1700 alt="The caller speaks until 400. The ears write along and are finished at 750. The model gets the text at 750 and brings its first sentence at 1,250, going on until 1,600. The mouth begins at 1,250 and is heard from 1,400." cap="One turn, with our own budget. The model still writes when the caller already hears it."
"Caller" 0..400 "speaks" n
"Ears" 0..400 "write along" b
400..750 "sure it is over?" v
"Maybe" 750..1250 "first sentence" m
1250..1600 "second" m
"Mouth" 1250..1400 "first" g
1400..1700 "is heard" g
at 400 "silence begins"
at 1400 "gap: 1 s"
```

::: trade One box or three?
- **Three boxes**: ears, language model, mouth | each can be tested and swapped, and there is a text to log and to check | every seam costs time, and the tone of voice is lost at the first one | orders, money, anything somebody may ask about later
- **One box** that hears and speaks (speech to speech) | faster, hears doubt and anger, sounds more alive | dearer, harder to check what it will say, fewer to choose from | talk, practice, comfort
- One box for the talk, and text beside it for the record | alive and still with a protocol | the text can differ from what was said | large teams with time to test
:::

We take three boxes. An order is a contract, and a contract needs words that one can read again.

## Has she finished? | endpointing | pause and words together, never the pause alone

In the drawing the violet bar is pure waiting: is it over, or is she thinking? A fixed pause is a bad judge. OpenAI's documentation shows 500 ms in its example for the simple method, and describes a second one that looks at the **words**: "I would like a..." is not finished, however quiet it is. Let us try both on eight pauses that we have made up.

```py run hl="OPEN || else quick"
OPEN = ("and", "a", "the", "with", "um", "to", "two", "is")

# what was said, how long the pause was, did she go on speaking?
# (she stops at the end of a turn, so those pauses have no end)
END = 9_999
pauses = [
    ("two masala dosas and", 900, True),
    ("two masala dosas and one lassi", END, False),
    ("my address is", 1_100, True),
    ("um", 700, True),
    ("no onions", 400, True),
    ("no onions please", END, False),
    ("yes", END, False),
    ("B wing flat twelve", END, False),
]


def patience(text: str, quick: int, slow: int) -> int:
    return slow if text.split()[-1] in OPEN else quick


def judge(name: str, quick: int, slow: int) -> None:
    cut_off = waited = turns = 0
    for text, pause, goes_on in pauses:
        limit = patience(text, quick, slow)
        cut_off += goes_on and pause > limit
        if not goes_on:
            waited, turns = waited + limit, turns + 1
    print(f"{name:15} cut off {cut_off} of 4, waits {waited / turns:.0f} ms")


judge("always 300 ms", 300, 300)
judge("always 700 ms", 700, 700)
judge("always 1200 ms", 1_200, 1_200)
judge("words + pause", 450, 1_500)
```

The fixed pause only lets you choose between rude and slow. The words give you both. In real systems a small model does this instead of a list. LiveKit, which builds such tools, reported in December 2025 that a better one made 39% fewer wrong interruptions at the same speed. And it learns from the question before: after "your phone number, please?" it waits for ten digits.

## Be quiet! | barge-in | stop the sound, stop the work, and correct the memory

```state gx=150 alt="The call is a machine with three states. Listening goes to thinking when the caller has finished. Thinking goes to speaking with the first sentence. If the caller speaks during thinking or speaking, it goes back to listening. After speaking it listens again."
hear: state "Listening" "ears on" @0,0 {c=b}
think: state "Thinking" "model, tools" @1,0 {c=m}
talk: state "Speaking" "ears still on" @2,0
[*] @0,-0.9
[*] -> hear
hear -> think "finished"
think -> talk "first\nsentence"
talk -> hear "end of the text" {from=b to=b mid=22}
talk -> hear "caller speaks" {from=t to=t mid=22}
think -> hear "goes on" {from=b to=b}
```

When Asha says "no, three!" in the middle of the assistant's sentence, four things happen within a few hundred milliseconds: the sound stops, the text in the pipe is thrown away, the model's call is cancelled, and a tool that has not started yet is not started. A fifth one is often forgotten. The history says what the model *wrote*. But Asha has heard only half of it.

```py run type
def heard(words: list[tuple[str, int]], played_ms: int) -> str:
    """words: each one with the moment at which it ends."""
    return " ".join(word for word, end in words if end <= played_ms)


answer = [
    ("Two", 300),
    ("dosas,", 750),
    ("that", 900),
    ("is", 1_000),
    ("₹180,", 1_900),
    ("arriving", 2_300),
    ("at", 2_400),
    ("one.", 2_800),
]
print("written:", " ".join(word for word, _ in answer))
print("heard:  ", heard(answer, played_ms=820))
```

Only the second line belongs into the history. Otherwise the assistant believes that Asha knows the price, and an agreement about money rests on a word that was never spoken.

## Let it grow | boxes | one call, one worker, and an order outside of it

```arch alt="The design grows in five steps: a call reaches a gateway and a worker with ears, model and mouth; a turn detector; tools for menu and order draft; a person and a keypad as the way out; recordings and test calls." gy=62
step "One call, held by one worker from beginning to end. Sound flows in and out in small pieces of 20 ms."
u: client "Caller" @0,1
g: gate "Phone gateway" "number to stream" @1,1
w*3: worker "Call worker" "one call = one task,\n40 on a machine" @2,1
e: model "Ears" "sound to text" @1,0
m: model "Maybe" "next words, tools" @2,0
s: model "Mouth" "text to sound" @3,0
u <-> g
g <-> w
w <-> e {from=t to=b}
w <-> m {from=t to=b}
w <-> s {from=t to=b}
step "A small judge beside the ears: has she finished? It runs in the worker itself, since each trip over the network would cost what it saves."
t: model "Finished?" "words + pause" @3,1 {c=y}
w <-> t
step "The order lives outside the call. A draft under the phone number, changed by tools. If the line breaks, she calls again and finds it."
d: cache "Draft" "by phone number,\n10 minutes" @1,2.1
o: app "Order service" "real menu, stock,\nkey = call" @2,2.1
w -> d {from=b to=t}
w -> o "after the yes" {from=b to=t}
step "The way out. Two failed tries, a wish, or a silent vendor: a person takes over and sees the draft. Even with every model gone the keypad works: press 1 for your usual order."
p: person "Kitchen phone" "sees the draft" @0,2.1
g -> p "or press 0" {from=b to=t}
step "And practice. Artificial callers with street noise and accents ring every night, and code compares the order in the table with the one they wanted."
c: cron "Test callers" "200 every night" @3,2.1
c -> o "right?"
```

The tools are `find_dish(words)`, `set_draft(items)` and `confirm(draft)`. Ears make errors with *names* most of all: "medu vada" becomes "made you water". So the ears get today's menu as a list of likely words, and `find_dish` returns the three nearest dishes and not an error. Everything that is often misheard is **said again**: numbers, address, total. Only then does a "yes" turn the draft into an order.

::: gadbad It interrupts itself
A caller puts the phone on the loudspeaker. The assistant says "Two dosas, that is..." and stops. "Sorry?" it says, stops again, and so on, until she hangs up. The ears work, the model works, the mouth works. What happened?
---
The microphone heard the loudspeaker. For the detector that was a voice, so: *caller speaks*, be quiet, listen. The assistant fell into its own words.

Phones have echo cancellation, and often it is not enough. Add what only you can know: you know **what you are saying at this moment**. If the ears deliver the same words, it is an echo. Ask for a little more than a click before you stop, for instance three words or 400 ms of voice. And count: three interruptions within ten seconds, then no more barge-in for this call, and shorter sentences. Every loop between two machines needs somebody who counts.
:::

::: bhola It should sound like a person
"Can't it say *um*, and breathe, and be called Priya? People need not know." The voice can do all of that. What do you say?
---
A friendly voice: yes. The deception: no. The first sentence is "Hello, this is Dabba's automatic order line". In the European Union people must be told, since 2 August 2026, that they are dealing with an AI system, unless it is obvious ([a summary by the law firm Morgan Lewis](https://www.morganlewis.com/blogs/sourcingatmorganlewis/2026/08/eu-ai-acts-transparency-rules-what-went-into-effect-on-2-august)). Other places have rules of their own, also for recording calls, so ask a lawyer before the launch.

It also helps the design. Whoever knows that a machine is listening speaks more clearly, repeats without anger, and says "a person, please" when needed. And an honest "one moment, I am looking" while a tool runs is better than an artificial *um*.
:::

## What they may ask next | defend | the price of each choice

::: ask How do you know that it works well?
Four numbers. **Right orders**: the row in the table against what the caller wanted, from test calls and a sample that people listen to. **The gap**: 95 of 100 turns under 1.4 seconds, measured from sound to sound and not only inside the model. **Cut off**: how often the caller goes on speaking within a second after the machine began. **Corrections**: how often "no, I said..." comes. An average gap says nothing: one silence of four seconds is what people remember.
:::

::: ask May the model begin before you are sure that she has finished?
Yes, that is the usual trick. After 200 ms of silence start the call, and keep the result back until the judge says "finished". If she goes on, throw it away. You pay for some answers nobody hears and gain 200 to 300 ms. But only the *words* may be started early, never a tool that changes something.
:::

::: ask Somebody wants to say a card number. What do you do?
Interrupt kindly, and send a payment link by message. A spoken number would be in the recording, in the text, in the prompt and in the logs, and each of these places would have to be protected like a bank. The safest secret is the one you never hear.
:::

::: draw No, three!
The assistant is saying "Two dosas, that is ₹180". After "dosas" Asha calls out "No, three!" Draw the messages between Asha, the worker, ears, model and mouth, until she hears the right sentence. Mark what is thrown away.
---
```seq alt="The mouth is speaking to Asha. She says no, three. The ears report a voice. The worker stops the sound, cancels the model call and cuts the history after dosas. When the ears are finished the worker asks the model, which changes the draft and gives a new sentence to the mouth."
actors: a "Asha" client, w "Call worker" worker, e "Ears" model, m "Maybe" model, s "Mouth" model
s ->> a: "Two dosas, that is..."
a ->> e: "No, three!"
e ->> w: a voice, more than a click
w -> s: stop, throw away the rest
w -> m: cancel the running call
w -> w: history ends after "dosas"
e --> w: "no three", finished
w -> m: history + her words
m --> w: set_draft(3 dosas)
w -> w: draft changed, ₹270
m ->> s: "Three dosas."
s ->> a: "Three dosas. ₹270."
```
Thrown away are the sound that was not yet played and the rest of the model's text. **Kept** is the draft: it has not been confirmed, so nothing has to be taken back. That is the reason for the two steps.
:::

::: quiz A caller says "My number is nine eight two..." and pauses for a second. What should decide whether it is the machine's turn?
- [ ] The length of the pause alone
- [ ] How loud the background is
- [x] The pause together with what was said and what was asked
---
She was asked for a phone number, and three digits are not one. The pause is long, and still she is not finished. A fixed limit would cut her off here, or make every other turn slow.
:::
