---
title: "A language model as a box"
key: The box
lead: "Seen from outside, a large language model is a service with one operation: text in, a likely next piece of text out. Learn what this box promises and what it does not, and you can design around it like around any other box."
hook: "Maybe reads the whole pile, then hands out one word. Then it reads the pile again, with that word on top. That is all it ever does, and it never says which words are true."
links: "stateless: the model keeps nothing between two calls, like a good server; idempotency: a repeated call can bring a different answer, so a retry is not a repeat; ml-or-not: when no model is needed at all; context: what to put on the pile; a-support: the box inside a whole design"
terms: "large language model (LLM) = a model trained to continue text, one token at a time; token = a piece of text, often a word or a part of one, that the model reads and writes as a number; context window = the largest number of tokens one call can hold; temperature = a setting for how freely the model picks among likely tokens; hallucination = a fluent answer that is not true; stop reason = the field that says why the answer ended"
docs: "Defeating Nondeterminism in LLM Inference, Thinking Machines Lab, 2025 | https://thinkingmachines.ai/blog/defeating-nondeterminism-in-llm-inference/; Why Language Models Hallucinate, 2025 | https://arxiv.org/abs/2509.04664; Structured outputs, Claude documentation | https://platform.claude.com/docs/en/build-with-claude/structured-outputs"
---
```scene alt="In the fog, Juhi hands a tall pile of papers to Maybe, a mint-green blob with a question mark. On the other side Maybe holds out a single small card with one word on it: rice."
const g=fog(); juhi(80,g,{look:'r',pose:'give',mood:'calm'}); for(let i=0;i<7;i++) box(134+(i%2)*3,g-22-i*11,66,11,'',{fill:i===6?'y':'paper',r:2}); maybe(275,g,{look:'r',mood:'happy',pose:'give',k:1.15}); box(345,g-78,70,34,'rice',{fill:'m',size:19}); text(380,g-92,'one token',{size:14,c:'soft'}); text(170,g-112,'everything so far',{size:14,c:'soft'});
```

::: why
A program does what it was told. A language model does something else: it was shown a huge amount of text and learned to answer one question, **which piece of text probably comes next?** From this single skill come its talents (it can summarise, translate, write code, choose a tool) and also its habits. It answers with what is *likely*, and likely is not the same as true. It has no notebook, so it knows of your conversation only what you send. And it writes piece by piece, so a long answer takes long.

None of these habits is a bug that the next version removes. They follow from what the box is. So design with them.
:::

::: talk
bhola happy: It wrote a poem about my paneer! Let it answer all the customers.
juhi: Maybe, when does order 4117 arrive?
maybe happy: In about 12 minutes!
ledger doubt: Order 4117 was cancelled an hour ago.
maybe: Nobody told me. It sounded right.
:::

## Tokens in, tokens out | tokens | it writes one token, reads all again, writes the next

The model does not see letters or words. Text is cut into **tokens**, pieces from a fixed list of often a hundred thousand or more entries, and each piece is a number. A common English word is mostly one token, a rare word several, and Hindi or Tamil text usually needs more tokens than English for the same content. Limits, prices and speed are all counted in tokens, so measure with your own texts.

One step of the model gives a number for **every** entry in the list: how likely is it to come next? Somebody has to pick one. That is called **sampling**, and it happens outside the clever part. The chosen token is added to the text, and the next step begins.

```chart y="chance, %" alt="Bars for the next word after: the customer would like some. Rice 46 percent, bread 27, tea 15, more 9, trousers 3." h=230 cap="A made-up distribution for the next word after *the customer would like some*. Every entry has a chance, even the silly one."
bar "rice" 46 m
bar "bread" 27 m
bar "tea" 15 m
bar "more" 9 m
bar "trousers" 3 r
```

The **temperature** bends these bars. Near zero the highest bar always wins. At higher values the small ones get their turn. Here is a toy that has the same shape as the real thing: a table instead of a network, and the same loop around it.

```py run as=toy hl="weights = || text.append"
import random

NEXT = {
    "some": {"rice": 46, "bread": 27, "tea": 15, "more": 9, "trousers": 3},
    "more": {"rice": 60, "tea": 40},
    "rice": {"please.": 70, "today.": 30},
    "bread": {"please.": 80, "today.": 20},
    "tea": {"please.": 50, "today.": 50},
    "trousers": {"please.": 100},
}


def answer(prompt: str, temperature: float, rng: random.Random) -> str:
    text = prompt.split()
    while not text[-1].endswith("."):
        chances = NEXT[text[-1]]
        if temperature == 0:
            word = max(chances, key=lambda w: chances[w])
        else:
            weights = [c ** (1 / temperature) for c in chances.values()]
            word = rng.choices(list(chances), weights)[0]
        text.append(word)
    return " ".join(text)


rng = random.Random(3)
for temperature in (0, 1, 2):
    said = [answer("I would like some", temperature, rng) for _ in range(4)]
    print(temperature, [s.removeprefix("I would like some ") for s in said])
```

Look at the loop, not at the table: **pick, append, repeat**. The answer grows at one end, and nothing that was written is ever taken back.

## It remembers nothing | no memory | every call brings the whole conversation

Between two calls the model keeps nothing. A chat *feels* like a memory because your program sends everything again: the rules, all earlier questions, all earlier answers, and the new question on top.

```seq alt="The customer writes twice. For the second question the chat service first loads the history from the database and sends rules, history and question to the model."
actors: c "Customer" client, s "Chat service" app, h "Ledger" db, m "Maybe" model
c -> s: Do you have dosa?
s -> m: rules + question 1
m --> s: Yes, from 12.
s -> h: keep both
s --> c: Yes, from 12.
... one minute later
c -> s: And without onion?
s -> h: what was said?
h --> s: question 1, answer 1
s -> m: rules + question 1 + answer 1 + question 2
m --> s: Yes, ask for "Jain".
s --> c: Yes, ask for "Jain".
```

For you as a designer this is good news. The box is [stateless](@stateless): any copy of it can answer any call, and the conversation lives where state belongs, in a store of yours. The price is that every turn reads all earlier turns once more.

::: predict A chat has 1,000 tokens of fixed rules. Each question has 50 tokens, each answer 150. After 20 questions about 4,000 tokens have been said. How many tokens has the model *read*?
---
```py run
rules, question, reply = 1_000, 50, 150
read = 0
for turn in range(1, 21):
    history = (turn - 1) * (question + reply)
    read += rules + history + question
    if turn in (1, 10, 20):
        print(f"turn {turn:2}: this call {rules + history + question:5,}"
              f"   so far {read:6,}")
```
Almost fifteen times what was said. The rules are read twenty times, and the history grows with every turn, so the sum grows with the **square** of the number of turns. This is why long chats get slow and dear, and why [context](@context) is a lesson of its own.
:::

## The desk has an edge | context window | input and answer share one fixed space

A model can hold only so many tokens in one call: its **context window**. At the end of 2026 large hosted models offer from about a hundred thousand to a million tokens. The rules, the history, the documents, the descriptions of [tools](@tools) and the answer itself all lie on this one desk.

```cells alt="A context window as a row of places: rules, tools, documents, history, question, and room for the answer." cap="One call. What does not fit is not read, and what is not read does not exist for the model."
the desk | rules {b} | tools {g} | documents {o w=2} | history {y w=2} | question {n} | answer {m}
> input is everything on the left; the answer needs room too
```

Two things surprise people. If the answer reaches the limit you set for it, it **stops in the middle of a sentence**, and no exception is raised: a small field in the reply, the **stop reason**, tells you. And a full desk is not a well-read desk: models find things less reliably as the input grows. A large window is room, not a recommendation.

## Ask twice, get two answers | not repeatable | even temperature 0 is no promise

With a temperature above zero, different answers are the purpose. But even at zero, a hosted model may change its mind. A test published in 2025 by Thinking Machines Lab asked one model the same question 1,000 times at temperature 0 and got **80 different answers**. The reason was not magic. The server works on many requests [in one batch](@llm-serving), the size of the batch depends on who else is asking, and with another batch size the last digits of the sums come out differently. Where two tokens are nearly equal, the last digit decides, and from there the texts part ways. With special arithmetic all 1,000 answers were equal, at the price of speed.

Then there is the vendor, who may change the model behind the same name. So for the rest of your system this means:

- **A retry is not a repeat.** If the first answer was lost on the way and you ask again, you may get another decision. Store the decision before you act on it, with an [idempotency key](@idempotency).
- **A test must not compare text.** Test for what must be true: the order number is in it, no price is invented.
- **Pin the version** of the model where the vendor allows it, and write the version into your logs.

```flow alt="A flow: the model answers. Did it end normally? Does it have the right form? Are the facts true in our store? Only then act. Otherwise ask again once or hand over to a person."
m: step "Maybe answers" @0,0 {c=m}
a: ask "Ended\nnormally?" @1,0
b: ask "Right form?" @2,0
c: ask "Facts true in\nour store?" @3,0
z: ok "Store it,\nthen act" @4,0
r: step "Ask again,\nonce or twice" @1.5,1
p: err "To a person" @3,1
m -> a
a -> b "yes"
b -> c "yes"
c -> z "yes"
a -> r "no" {from=b to=t}
b -> r "no" {from=b to=t}
c -> p "no" {from=b to=t}
r -> p "still wrong"
```

## What it can promise | contract | form can be promised, truth cannot

Before you connect a box, you read its contract. This is the honest contract of a hosted language model:

| You would like | Can you have it? | What you do |
| --- | --- | --- |
| An answer in time | no, it takes seconds and varies | [stream](@realtime) the words, set a deadline |
| The same answer again | no | store the first one |
| Valid JSON with these fields | yes, where the service forces the form while writing, unless the answer is cut off or refused | check the stop reason first |
| Only facts from our data | no | give the facts, ask for sources, check them |
| "I do not know" when it does not know | sometimes | test for it, make it a good answer in your rules |
| A sum that is right | not always | let it call a calculator |
| It never does what a customer talks it into | no | [guardrails](@guardrails), and little power |

A fluent invention is called a **hallucination**. A paper from 2025 gives two reasons for it: where true and false statements cannot be told apart from the training text, some errors are unavoidable, and the usual tests reward a guess more than an honest "I do not know". So the tone of an answer says nothing about its truth. There is no field called `confidence` in the reply that you could trust blindly.

::: trap Asking the box whether it is sure
"Are you sure?" is one more piece of text that gets a likely continuation. The model may defend a wrong answer or drop a right one. Certainty has to come from **outside**: from a lookup in your database, a rule, a second independent check, or a person.
:::

## Where it stands | neighbours | code decides, the box suggests

```arch alt="The model grows into a design in four steps: a call to a model, then our own facts, then checks on the way out, then a person for the rest."
step "The smallest version. The service writes the prompt, the model writes the answer. It sounds right and may be wrong."
u: client "Customer app" @0,1
a: app "Chat service" "writes the prompt" @1,1
m: model "Maybe" "writes text" @2,0
u -> a
a -> m "prompt"
step "Facts come from Ledger, not from the model. The service looks up the order first and puts the row into the prompt."
d: db "Ledger" "orders, history" @2,2
a -> d "look up first"
step "What the model writes is a suggestion. Code checks it before anything happens."
c: shield "Checks" "form, facts, rights" @3,1
m -> c "suggests" {hv}
step "Whatever does not pass, or costs too much if wrong, goes to a person."
p: person "Support" "decides" @4,1
c -> p "unsure"
```

The line that matters is the one between Maybe and the checks. Left of it things are *likely*. Right of it they must be *true*.

::: trade Which box should do this step?
- Plain code | same input, same output, for nothing | you must know the rule | sums, rights, prices, dates
- A small trained model (part 14) | a number you can test, milliseconds | labelled examples, and one task each | the same yes-or-no question a million times
- A language model | no training, reads and writes free text, works on the first day | seconds, money for each call, no guarantee | the input is language and an error can be caught
:::

::: gadbad The lost answer
Maybe decides: "refund ₹120". The reply is lost on the way to the chat service. The service waits 30 seconds, gets a [timeout](@timeouts-retries) and asks again, as it does with every other box. What can happen that could not happen with a normal service?
---
The second answer can be **different**: "refund ₹180", or "no refund". With a normal service, a retry of a read brings the same thing. Here you roll the dice again. If the first answer did arrive somewhere, for example in a worker that already acted on it, you now have two decisions.

So put the decision in a store under the key of the customer's request, and let only the stored one be carried out. Asking twice then costs money, but it cannot refund twice.
:::

::: bhola Let it give the refunds
"It is so friendly. Let it give the money back by itself, and save me two people." What is your answer?
---
Not yes, not no, but **which part**. Maybe reads the complaint and suggests: a category, an amount, a reason. Code decides: is this customer the owner of the order, was it delivered late, has it been refunded before, is the amount below ₹200? Up to that limit code pays. Above it Bhola's people see the suggestion with one button. The clever box shortens the reading, and it never holds the key to the till.
:::

::: draw The review reader
Dabba gets 3,000 reviews a day. Bhola wants to know each morning which kitchens have a hygiene complaint. Draw the boxes. Mark what is *likely* and what is *certain*, and say who waits.
---
```arch alt="Reviews are stored, a nightly job sends each to the model, the answer is checked for its form and stored next to the review, and a report with links to the original reviews goes to Bhola."
r: db "Ledger" "reviews" @0,0
j: cron "Night job" @1,0
m: model "Maybe" "hygiene? quote it" @2,-0.7
k: shield "Check" "is the quote\nin the review?" @2,0.7
o: db "Findings" "review id, quote" @3,0
b: person "Bhola" "reads 10, not 3,000" @4,0
r -> j
j -> m "one review"
m -> k "yes + quote"
k -> o "only if true"
o -> b "report"
```
Nobody waits, so a slow and cheap run at night is fine. The trick is the **quote**: the model must copy the sentence that worries it, and code can check that this sentence is really in the review. That turns a part of the answer from likely into certain. Whether the sentence is a hygiene complaint, Bhola sees with one look.
:::

How the inside works is another story: the course [Around the Model](https://harshdotcom.github.io/around-the-model/) by the same author shows next tokens, sampling and the parts around the model, and [Open the Weights](https://harshdotcom.github.io/open-the-weights/) opens the network itself.

::: quiz You set the temperature to 0. What do you know about two calls with the same text?
- [ ] The answers are equal, letter by letter
- [ ] The answers are true
- [x] They are often the same, but the service does not promise it
---
Temperature 0 picks the most likely token at each step. Which one that is can depend on tiny rounding differences, and on a new model version. And the most likely text is still only likely.
:::
