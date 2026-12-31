---
title: How to use this course
key: How to use it
lead: Reading about design feels like learning, and drawing is what teaches it. Keep paper beside you.
---
```scene alt="Juhi sits at a table under a lamp and draws boxes on a large sheet of paper. A cup and a lunch box stand beside her."
const g=room({lamp:250}); juhi(120,g,{look:'r',mood:'happy',pose:'give'}); const t=table(170,g,270); paper(200,64,170,72,0); box(212,82,40,26,'A',{fill:'g',size:13}); box(312,82,46,26,'B',{fill:'o',size:13}); arrow([254,95],[309,95],{c:'dark'}); dabba(405,t,{code:'B7'});
```

## Three ways through

| You want | Go |
| --- | --- |
| **All of it, from the ground up** | Follow the order. One lesson is 20 to 40 minutes with paper and code. Two a day is a good pace. |
| **An interview in a few weeks** | [The method for HLD](@hld-method) and [the method for LLD](@lld-method) first. Then a whole design from part 7, 13 or 16 each day, and the building blocks that you missed in it. End with [the practice interviews](@interview-hld). |
| **An answer for work today** | Search, the [trade-off sheet](@trade-sheet) and the `What each choice costs` tables. |

## What the blocks ask of you

- **Predict**: decide first, then open. A wrong guess teaches more than a right reading.
- **Draw it first**: really on paper. The drawing in the answer is one good one, not the only one.
- **Gadbad's turn**: something breaks. Say what the customer sees before you look.
- **Bhola wants one more thing**: a new wish. A good design changes in one place.
- **Play with it**: small machines with sliders. Each one says what it assumes.
- **Close the box**: at the end of a lesson, say what belongs to each word. What you knew comes back later in the review, what you missed comes back today.

Many drawings move. Sequence diagrams can be played one message at a time, state machines can be driven, and whole designs grow step by step.

## What is true here

The code examples were run, {{examples}} of them, and the output on the page is what they printed. When a lesson says how a real company does something, it links the paper or post in which that company says so. Such a post was true when it was written.

Dabba and its numbers are invented. Where a number is an assumption, the lesson says so. In a real design **you** have to go and get it.

Your progress stays in this browser. There is no account, and nothing is sent anywhere.

::: note A design is an answer to a question
There is no best architecture. There is only the one that fits these people, this load, this money and this year. So this course does not collect recipes. It asks each time: what do you get, what do you pay, and when is it worth it?
:::
