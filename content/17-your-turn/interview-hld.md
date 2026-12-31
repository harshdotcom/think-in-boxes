---
title: "Practice interview: the whole city"
key: HLD interview
lead: "Forty-five minutes, a system that this course has not shown you, and a clock. You answer first, on paper. Only then do you open the answer and compare. At the end you give yourself points."
hook: "This time nobody walks ahead of you. Juhi is on the other side of the table, she asks, and you hold the pencil."
links: "hld-method: the seven steps you will walk now; queueing: why a judge that is always busy is always late; d-leaderboard: the table of results, in depth; interview-lld: the same hour, inside one box; threats: how to live with code that you did not write"
terms: "sandbox = a closed place in which foreign code can run and cannot reach anything else; verdict = the answer of a judge, such as accepted, wrong or too slow; rubric = a list of what is looked at and how many points it gives; warm pool = machines started before they are needed"
docs: "Firecracker, Lightweight Virtualization for Serverless Applications, NSDI 2020 | https://www.usenix.org/conference/nsdi20/presentation/agache; Control Group v2, the Linux kernel documentation | https://docs.kernel.org/admin-guide/cgroup-v2.html; What is gVisor | https://gvisor.dev/docs/"
---
```scene alt="At night, outside. Juhi sits on one side of a small table and asks: Ready? On the other side stands an empty chair-high sign that says YOU. A big clock hangs between them and an empty sheet lies on the table. Gadbad looks over the edge."
const g=night({moon:430}); const t=table(170,g,150,{h:48}); paper(210,t-10,70,10,'',{}); clock(245,72,34,-90,0); text(245,26,'45 minutes',{size:15,b:1}); juhi(96,g,{look:'r',mood:'happy',pose:'give',say:'Ready?'}); sign(392,g,'YOU',{fill:'y',size:24,h:64}); gadbad(330,g,{look:'l',mood:'grin',k:.8});
```

::: why
Reading a solution feels like being able to find one, and it is not the same thing. When you read, every next step looks natural, because somebody already took the wrong ones away. The only way to learn whether *you* can take the steps is to take them, with the answer covered and a clock running. An interview is a poor copy of real design work, but it trains one thing that work needs every day: to think aloud, in order, while something is still unclear.
:::

## How to play | the clock | write first, then open, then give points

You need paper, a pencil, a timer. For each part you see how many minutes you have. **Speak aloud**, also when you are alone: a thought that you cannot say is not finished. Write your answer, then open the box. Do not go back and make your answer prettier.

```time alt="The plan for 45 minutes: ask 0 to 6, count 6 to 11, contract and data 11 to 17, boxes 17 to 29, break 29 to 40, defend 40 to 45." unit=min max=45
"Ask" 0..6 "6" y
"Count" 6..11 "5" y
"Contract, data" 11..17 "6" b
"Boxes" 17..29 "12" g
"Break it" 29..40 "11" r
"Defend" 40..45 "5" v
```

Here is the task, as you would hear it:

::: talk
juhi happy: Please design a site for programming contests.
juhi: Many people get the same problems at the same time. They send in code, we run it, and they see whether it is right.
juhi calm: The rest is up to you. Where do you want to begin?
:::

That is all you get. It is little on purpose. Start the clock.

## Minute 0 to 6: ask | ask | what, how many, how fast, and what is worst

::: exercise Six minutes: your questions
Write six to eight questions. Then answer them yourself with numbers that seem sensible, and write one sentence: *what is the hard part of this system?*
---
| A question worth asking | The answer you would get |
| --- | --- |
| How many take part at once? | 50,000 in the biggest contest |
| How long, how many problems? | 2 hours, 4 problems |
| How often does one person send code? | about 12 times in a contest |
| How long does one check take? | about 40 tests, together 10 seconds of one processor |
| How soon must the verdict come? | 10 seconds is good, a minute is bad, except in the last rush |
| May a submission be lost? | never |
| May a wrong verdict happen? | only if it can be repaired by judging again |
| What do people see of others? | a table of results, a few seconds old is fine |
| Left out | payments, forums, finding copied code |

The hard part: **we run code written by strangers, very much of it, and most of it at the same moment.** If your sentence contains *strangers* and *same moment*, you have understood the task.

| It sounds weak | It sounds strong |
| --- | --- |
| "I will use microservices and Kafka." | "Before I draw: how many people, and do they all come at once?" |
| "Is it like the site X?" | "What would be the worst thing that can happen to you in a contest?" |
| thirty questions, no conclusion | six questions, then: "so the hard part is running the code" |
:::

## Minute 6 to 17: count and contract | count | 83 a second on average, 250 at the end

::: exercise Five minutes: your sums
How many submissions in all? On average each second? How many processors are busy then? And what do you assume for the last ten minutes?
---
```py run
people, sends, cpu_seconds, minutes = 50_000, 12, 10, 120

total = people * sends
average = total / (minutes * 60)
print(f"submissions {total:>9,}  average {average:.0f} a second")
print(f"processors busy on average {average * cpu_seconds:>6,.0f}")

rush = 0.25 * total / 600  # assumed: a quarter in the last 10 min
calm = 0.75 * total / (110 * 60)
print(f"calm {calm:.0f} a second, {calm * cpu_seconds:,.0f} processors")
print(f"rush {rush:.0f} a second, {rush * cpu_seconds:,.0f} processors")
print(f"code to store {total * 3 / 1e6:.1f} GB at 3 kB each")
```
What do the numbers say? The web part is small: 250 requests a second are nothing. The code is small too. **The processors are the system.** Everything you draw should serve the question of how to feed thousands of them, and how to survive a rush.

A sentence that gives points: "The quarter in the last ten minutes is an assumption. If it were half, I would need twice as many, or let people wait."
:::

::: exercise Six minutes: contract and tables
Which calls does the browser make? Which three or four tables do you need, and what is the state of a submission?
---
```http
POST /contests/7/problems/B/submissions
Idempotency-Key: 9c1f-22

{"language": "python", "code": "n = int(input()) ..."}

HTTP/1.1 202 Accepted

{"submission": 88120, "status": "waiting"}
```

**202**, not 201 with a verdict: "I have it, I will look at it later." The key saves the nervous person who presses the button twice. The verdict comes through a second call, or is [pushed](@realtime).

```state alt="A submission is waiting, then running, then has a verdict. If the worker disappears it goes back to waiting. If the tests are corrected, it is judged again."
[*] @0,0
w: state "Waiting" @1,0
r: state "Running" @2,0
v: final "Verdict" "accepted, wrong, too slow" @3,0
[*] -> w
w -> r "a worker takes it"
r -> v "all tests done"
r -> w "the worker fell silent" {from=b to=b}
v -> w "the tests were wrong" {from=t to=t}
```

Tables: `submissions` (who, problem, time received, address of the code), `verdicts` (submission, **version of the tests**, result, time used), `problems`. The code and the test files lie in [blob storage](@blob-storage). Few people think of the version of the tests. In real contests tests are sometimes wrong, and then a hundred thousand verdicts must be made again.
:::

## Minute 17 to 29: the boxes | boxes | a line in front, throwaway workers behind it

::: draw Twelve minutes: the drawing
First the path of one submission, from the browser to the verdict. Then add only what a number or a promise asks for. Write on each arrow whether somebody waits for it.
---
```arch alt="The design grows in five steps: a service that runs the code itself, then a queue with workers and storage, then sandboxes, then a cached table of results, then a copy near the people for the problem texts."
step "One server that takes the code and runs it. It works for ten friends. It also gives every stranger the keys to your database."
u: client "Browser" @0,1
a: app "Contest service" @1,1
d: db "Ledger" "submissions, verdicts" @2,1
u -> a "code"
a -> d "first write"
step "Running takes 10 seconds, so it must not hold the request. The submission is safe in Ledger, then its number goes in line."
q: queue "Patience" "numbers only" @1,2
w*4: worker "Judges" "take one at a time" @2,2
f: blob "Files" "code, tests" @3,2
a ~> q "then"
q -> w
w -> d "verdict"
f -> w
step "The strangers' code moves into a sandbox: no network, no secrets, one per run, thrown away afterwards."
s*4: ext "Sandbox" "runs one program" @2,3 {c=r icon=lock}
w <-> s "input, output"
step "50,000 people look at the table of results. It is worked out once every few seconds and handed out from memory."
c: cache "Sticky" "table, 5 s" @2,0
a -> c {from=t to=l}
step "At the start all open the problems in the same second. The texts lie near them already, locked until the bell."
n: cdn "Copies nearby" "problem texts" @0,0
u -> n
```
Compare. Is the submission written down **before** it goes in line? Does the line carry a number and not the code? Do the judges fetch work themselves, so that a slow one takes less? If yes three times, you have the heart of it.

| It sounds weak | It sounds strong |
| --- | --- |
| "Here we put Redis." | "The table may be 5 seconds old, so one computed copy serves all 50,000." |
| a drawing with 14 boxes in minute 20 | one path that works, then: "this breaks first, so I add..." |
| silence while drawing | "I am not sure about the push to the browser. I will poll for now and come back." |
:::

## Minute 29 to 40: break it | break | who writes the code, and who comes last

::: gadbad I am one of your 50,000
Five minutes. Here is my submission. It tries to read the expected answers from the disk, opens a connection to my server, starts a million processes, and fills the memory. What stops each of these?
---
- **Reading the answers.** They are not there. The sandbox gets only the *input*. The judge outside compares the output. The best guard for a secret is distance.
- **The connection.** The sandbox has no network at all.
- **A million processes, all the memory.** Linux can limit each group of processes: `pids.max`, `memory.max` and `cpu.max` in **cgroups**. Add a limit for time and for the size of the output.
- **Breaking out.** Ordinary containers share one kernel with their neighbours, and a hole in it is a door to all of them. gVisor puts a second, small kernel in between. **Firecracker**, made by Amazon for its Lambda service, gives each customer a very small virtual machine. Say what you choose and what it costs: some speed, more moving parts.
- **Leaving something behind for the next one.** Each run gets a fresh sandbox, and it is thrown away.

And if all of that fails? The judges' machines stand in a network of their own, with no way to Ledger except one small call that says "verdict for 88120". Never one wall only.
:::

::: gadbad The last ten minutes
Six minutes. You rented 1,500 processors. In the last ten minutes 250 submissions a second arrive. How long is the line at the end, when is it empty, and what do you change?
---
```py run
judges, seconds_each = 1500, 10
line = 0.0
for minute in range(100, 120):
    arriving = 250 if minute >= 110 else 68
    line = max(0, line + (arriving - judges / seconds_each) * 60)
    if minute in (109, 114, 119):
        print(f"end of minute {minute}: {line:>7,.0f} waiting")
print(f"empty after {line / (judges / seconds_each) / 60:.0f} more minutes")
```

```chart x="minute of the contest" y="submissions waiting" alt="The line of waiting submissions is empty until minute 110, grows straight to 60,000 at minute 120, and is empty again about seven minutes later." h=250
line v: 90,0 110,0 120,60000 126.7,0 130,0 "waiting"
at x 120 "the end" r
```

Nobody loses anything, that is what the line is for. But a person who sends at minute 119 waits almost seven minutes. Four answers, best together:

1. **Know it before.** The time of the rush is in the calendar. Start more machines ten minutes earlier, a **warm pool**. Scaling when the line is already long comes too late.
2. **Two lines.** Run the three small examples first, in a quick line, so that everyone hears of a silly mistake within seconds. The other 37 tests go into the slow one.
3. **Stop at the first wrong test.** A wrong submission often fails at one of the first ones, and then the rest need not run.
4. **Say it.** "Position 4,120, about 40 seconds." An honest number costs nothing.

And in the ranking counts the time when the code was **received**, never the time of the verdict. Otherwise our slowness decides who wins.
:::

::: trap Too slow, or only an unlucky neighbour?
A verdict "too slow" must not depend on who runs beside you. Measure the processor time of the program, not the time on the wall clock. Use machines of one type, and give each run a whole processor. When a result lies close to the limit, run it again. A system that measures people must first prove that it measures the same for all.
:::

## Minute 40 to 45: defend | defend | choice, price, and when you would change it

Answer each of these in less than a minute, aloud, before you open it.

::: ask A judge dies in the middle of a run. What happens to the submission?
It took the number from the line for a limited time only. If it does not report back, the number becomes visible again and another judge takes it. So a submission can be judged twice. That does no harm, since the verdict is stored under *submission and version of the tests*: the second write finds the first. ([Delivery](@delivery), [idempotency](@idempotency).)
:::

::: ask Why not run the code in the visitor's own browser and save all the machines?
Because the visitor owns the browser and can make it say "accepted". It is good for *trying out*, and it would really save machines there. A verdict that counts must come from a place that we control.
:::

::: ask The whole region goes dark in the middle of a contest.
Decide what is precious: the submissions and the time they came in. Copy those to a second region at once. The judges can be started again anywhere, since they keep nothing. Then the contest gets some more minutes, and this is a decision for people. A strong answer says where technology ends.
:::

Now give yourself points. 0 = not there, 1 = there, 2 = there with a reason or a number.

| | Did you... | 0 1 2 |
| --- | --- | --- |
| 1 | ask before drawing, and name the hard part in one sentence? | |
| 2 | say what is left out? | |
| 3 | reach the thousands of processors by a sum? | |
| 4 | answer the sender at once, before judging? | |
| 5 | save the submission before it goes in line? | |
| 6 | draw a path that works before adding boxes? | |
| 7 | give a reason for each box? | |
| 8 | separate the foreign code from your secrets? | |
| 9 | find the last rush yourself? | |
| 10 | name a weakness of your own design? | |

**0 to 8:** you know the parts, not yet the walk. Do [the method](@hld-method) once more and repeat this in a week. **9 to 14:** solid. Look at the zeros: they are usually the same ones each time. **15 to 20:** strong. Do the next one with a friend who may interrupt you. These limits are mine, not a company's. Interviewers differ, but they can only judge what you **said or drew**.

::: bhola One more thing, in minute 43
"Schools want their own contests. Every teacher makes one, with 30 pupils, all on Monday at nine!" What changes in your design, and what does not?
---
The path of a submission stays. New: many small contests instead of one large one, so a line for each contest or a fair turn between them. Otherwise one university with 5,000 people makes thirty pupils wait. New too: teachers write the **tests**, so the tests are now foreign as well, and they need limits of their own. And Monday at nine is in the calendar: the same warm pool. If you said "the architecture stays, the fairness of the line changes", that is a full answer.
:::

::: quiz In minute 12 you notice that a number from minute 8 was wrong by a factor of ten. What do you do?
- [ ] Say nothing and hope that it goes unnoticed
- [x] Say it, correct it, and check which decision hangs on it
- [ ] Start again from the first question
---
Everybody makes slips under a clock. What is looked at is what you do next. "This was 80 a second, not 8, so one machine is not enough, the rest stays" shows that you know which box stands on which number. That is worth more than a sum without a slip.
:::
