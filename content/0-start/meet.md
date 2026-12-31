---
title: Meet everyone
key: The cast
lead: A small company, two people, one troublemaker and six boxes. You will know them for the whole course, because each of them behaves like a real part of a real system.
---
```scene alt="Bhola and Juhi stand in front of the kitchen at night. Between them is a tall lunch box. Bhola says: one more thing. Gadbad looks out from behind."
const g=night({moon:240}); gadbad(300,g,{look:'l',k:.8,mood:'grin'}); bhola(110,g,{look:'r',mood:'happy',pose:'hips',say:'One more thing...'}); dabba(215,g,{k:1.7,code:'1'}); juhi(390,g,{look:'l',pose:'think',mood:'happy'});
```

## Dabba

A *dabba* is a lunch box: round steel tiers, stacked and held together by a clasp. It is also the name of an invented company in Mumbai that carries lunch from kitchens to offices. It started with one kitchen and 40 orders a day. In this course it grows to ten cities and four million orders a day, and everything that can go wrong on the way does.

There is a second reason for the name. *Dabba* means box, and designing systems is **thinking in boxes**: what goes into one, what stays outside, and what the arrow between two of them has to carry.

## The people

::: talk
juhi happy: I am Juhi. I draw before I build. On most days I am you, one lesson ahead.
bhola laugh: Bhola! I cook, I pay, and I have one more wish.
juhi: He always has one more wish. That is how we find out whether a design is good.
bhola proud: You are welcome.
gadbad grin: And I am Gadbad. It means mess. I pull cables, lose letters and stop clocks.
juhi doubt: We do not hate Gadbad. A system that has never met it is not finished.
:::

## The boxes

```scene alt="Six box-shaped characters in a row: Gate with a white cap, Hands with a headband, Sticky as a yellow note, Ledger as a round database with glasses, Patience as a long tube with numbered places, and Maybe with a question mark on an antenna." w=900 h=250
const g=night({y:206,moon:0}); gate(80,g,{pose:'up',label:'Gate'}); hands(205,g,{mood:'happy',n:1,label:'Hands'}); sticky(330,g,{mood:'happy',pose:'wave',label:'Sticky'}); ledger(465,g,{mood:'proud',label:'Ledger'}); patience(635,g,{items:[1,2,3,''],label:'Patience'}); maybe(810,g,{pose:'shrug',label:'Maybe'});
```

| Name | Stands for | Good at | Beware |
| --- | --- | --- | --- |
| **Gate** | load balancer, gateway | sends each guest to somebody who is free | everybody has to pass it |
| **Hands** | servers | work; there are many, all the same | forget everything after each guest |
| **Sticky** | cache | very fast answers | they may be old |
| **Ledger** | database | never forgets, very exact | slow to walk, hard to double |
| **Patience** | queue | keeps things in order until somebody has time | the line can get long, and silently so |
| **Maybe** | AI model | words, pictures, guesses about tomorrow | can be wrong, and sounds just as sure |

Their colours are the colours of the diagrams. Blue is the way in, green is work, yellow is memory, orange is storage, violet is waiting, mint is a guess, and red means that something is broken. So you can read a drawing before you read its words.

```arch alt="The six characters as boxes of a system: the customer app reaches Gate, then Hands. Hands use Sticky, Ledger and Patience, and ask Maybe."
u: client "Customer" @0,1
g: gate "Gate" @1,1
h*3: app "Hands" @2,1
s: cache "Sticky" @3,0
d: db "Ledger" @3,1
q: queue "Patience" @3,2
m: model "Maybe" @2,2
u -> g
g -> h
h -> s "seen it?"
h -> d "keep it"
h ~> q "later"
h -> m "guess"
```
