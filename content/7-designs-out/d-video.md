---
title: "Design a video service"
key: Video
lead: "One film goes in, a hundred thousand different phones, televisions and bad connections come out. Cut the film into pieces of a few seconds, make each piece in several sizes, and let the player choose for each piece anew."
hook: "The film lies ready in small and large tiers. When the road gets narrow, the phone takes the small ones, piece by piece, and the picture never stands still."
links: "blob-storage: where the pieces lie and how a large upload gets in; cdn: copies near the viewers, without which this is impossible; queues: the work of making all sizes; batch: many small independent jobs, repeated when they fail; queueing: a buffer is a waiting line that you like; d-drive: large files again, but they change"
terms: "transcoding = decode a video and encode it again in another size or format; bitrate = how many bits one second of video takes; ladder = the list of qualities in which each video is prepared; segment = a piece of some seconds that can be played alone; keyframe = a complete picture, from which decoding can begin; manifest = a small text file that lists the qualities and the segments, also called playlist; adaptive bitrate = the player chooses the quality for each segment, by its buffer or its measured speed; rebuffering = the picture stops because the buffer is empty"
docs: "SVE: Distributed Video Processing at Facebook Scale, SOSP 2017 | https://www.cs.princeton.edu/~wlloyd/papers/sve-sosp17.pdf; A Buffer-Based Approach to Rate Adaptation, SIGCOMM 2014 | https://web.stanford.edu/class/cs244/papers/sigcomm2014-video.pdf; HTTP Live Streaming, RFC 8216 | https://www.rfc-editor.org/rfc/rfc8216.html; Open Connect overview, Netflix | https://openconnect.netflix.com/Open-Connect-Overview.pdf"
---
```scene alt="Three stacks of film pieces, tall, middle and flat. A road narrows towards a phone on the right. On the road travel a large piece, then two small ones. Juhi stands beside the phone and smiles."
const g=night({moon:0,k:.5}); [['1080','b',92],['480','g',56],['240','y',30]].forEach(([t,c,h],i)=>{ box(16+i*64,g-20-h,54,h,'',{fill:c}); for(let k=1;k<4;k++) line(18+i*64,g-20-h+k*h/4,68+i*64,g-20-h+k*h/4,{c:'soft'}); text(43+i*64,g-30-h,t,{size:15,b:1,c}); }); path('M214 70 L352 124 M214 '+(g-8)+' L352 158',{c:'soft'}); box(222,92,34,88,'1',{fill:'b',size:17}); box(272,118,28,46,'2',{fill:'g',size:16}); box(314,128,22,26,'3',{fill:'y',size:14}); phone(380,182,'plays',{w:52,h:84,size:14}); juhi(446,g,{look:'l',mood:'happy',k:.78});
```

::: why
A raw film is absurdly large: one second in full HD is about 750 megabits. Encoding makes it some hundred times smaller by storing one full picture and then only what *changes*. That costs much computing, once, and saves transport, each time somebody watches. As a video is watched more often than it is uploaded, nearly any effort at the beginning pays.

And the road to the viewer has no fixed width. It changes when a train enters a tunnel, or when the neighbours come home. A file that fits now does not fit in ten seconds. So the decision about the size must be taken **again and again, on the viewer's side**, because only there one sees how wide the road is now.
:::

::: talk
bhola: I filmed my kitchen. Put it on the page. It is one file!
juhi: How large?
bhola proud: Two gigabytes. Beautiful!
gadbad laugh: On my phone, in the lift, that takes four hours.
:::

## Ask before you draw | ask | how many watch, how soon ready, live or not

The product is **Parda** (*curtain*, and in Hindi also the cinema screen).

| Question | Answer | What follows |
| --- | --- | --- |
| How many watch? | 50 million a day, an hour each | transport is the largest thing here |
| How many upload? | 500,000 videos a day, 5 minutes each | computing is the second largest |
| When must an upload be ready? | playable within a minute or two, best quality later | begin work before the upload has ended |
| How soon does playing start? | within one second | small first pieces, close by |
| What hurts more: a poor picture or a stop? | a stop | go down in quality early |
| Live as well? | later | keep the door open |

## Do the sums | count | 19 terabits a second out, 218 TB a day in

```py run
DAY = 86_400
at_once = 50_000_000 * 3600 / DAY * 3  # an evening peak, factor 3
print(f"watching     {at_once / 1e6:8.1f} million at the peak")
print(f"going out    {at_once * 3e6 / 1e12:8.1f} Tbit/s, 3 Mbit/s each")
ladder = [0.3, 0.8, 1.5, 3.0, 6.0]  # Mbit/s, 240p to 1080p
minutes = 500_000 * 5
bits = minutes * 60 * sum(ladder) * 1e6
print(f"new files    {bits / 8 / 1e12:8.0f} TB a day, five qualities")
cores = minutes * 10 / (24 * 60)  # 10 core minutes a minute (assumed)
print(f"transcoding  {cores:8,.0f} processor cores, day and night")
print(f"machines     {at_once * 3e6 / 40e9:8,.0f} at 40 Gbit/s, to send")
```

The second line decides the architecture. Nobody sends 19 terabits a second out of one building. The pieces must lie **near the viewers**. And the transcoding line shows why the largest go further: YouTube [reported in 2021](https://blog.youtube/inside-youtube/new-era-video-infrastructure/) more than 500 hours of new video in every *minute*, and special chips of its own for this one job.

## The contract | manifest | a text file, and thousands of small files

What the player gets first is only text. This is HLS, the format from RFC 8216:

```text
#EXTM3U
#EXT-X-STREAM-INF:BANDWIDTH=400000,RESOLUTION=426x240
240p/list.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=1900000,RESOLUTION=854x480
480p/list.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=7000000,RESOLUTION=1920x1080
1080p/list.m3u8
```

Each `list.m3u8` names the segments of one quality with their lengths. Then everything is ordinary `GET`, so every [CDN](@cdn) in the world can help, and no server has to remember who watches what. For switching to work, segment 7 must show **the same seconds** in all qualities, and begin with a keyframe.

```cells alt="A grid of three qualities and eight segments. The player begins with 240p, goes up to 480p and 1080p, falls to 240p at segment six, and rises again." cw=62
1080p | 1 | 2 | 3 | 4 {b} | 5 {b} | 6 | 7 | 8
480p | 1 | 2 {g} | 3 {g} | 4 | 5 | 6 | 7 {g} | 8 {g}
240p | 1 {y} | 2 | 3 | 4 | 5 | 6 {y} | 7 | 8
> one viewer's way: start small, go up, a tunnel at 6, up again.   All 24 files lie ready
```

The database holds little: a row for each video (owner, title, state, length) and one for each quality that is ready. The state matters, because a video is useful before it is finished:

```state alt="A video goes from uploading to processing. When the first small quality is ready it is watchable. When all are ready it is complete. From processing it can go to broken, if the file cannot be read."
[*] @0,0
u: state "Uploading" @1,0
p: state "Processing" @2,0
w: ok "Watchable" "small sizes" @3,0
c: ok "Complete" "all sizes" @4,0
b: bad "Broken" "tell the owner" @2,1.4
[*] -> u
u -> p "enough parts"
p -> w "first size"
w -> c "all sizes"
p -> b "unreadable"
```

## Let it grow | boxes | upload past us, cut, encode side by side, copy outwards

```arch gx=66 gy=50 alt="The design grows in five steps: one server, then upload straight to a blob store, then a queue with transcoding workers, then a planner that cuts into segments, then CDN and play service."
step "One server takes the file and hands it out. Bhola's kitchen film works, on Bhola's connection."
o: client "Uploader" @0,0
v: client "Viewer" @0,2
s: app "Server" @2,1 {till=1}
o -> s {till=1}
s -> v {till=1}
step "The upload goes in parts straight into the blob store. A lost part is sent again, not the whole film."
a: app "Video service" "rows, tickets" @1,1
r: blob "Originals" @1,0
o -> r "parts"
o -> a "ticket" {from=b to=l}
step "Workers make the smaller sizes. It takes minutes, so a queue stands in front."
q: queue "Jobs" @2,0
w*3: worker "Encoders" @3,0
k: blob "Segments" "all sizes" @3,2
r ~> q "ready"
q -> w
w -> k
step "One film on one machine is slow. A planner cuts it into pieces, and hundreds of machines work on one film at the same time."
p: app "Planner" "who waits\nfor whom" @2,1
p -> q
w ~> p "done" {from=b to=r}
p ~> a "watchable"
step "Viewers ask the play service once: may I, and where from? Then they fetch pieces from the nearest copy."
c: cdn "CDN" "near you" @1,2
v -> c "pieces"
c -> k "only if missing"
v -> a "play" {from=t to=l}
```

## Cut it and work side by side | segments | a film of an hour in the time of its slowest piece

Encoding one minute in five qualities takes ten core minutes in our sum. A film of an hour on one core: ten hours. But a segment that begins with a keyframe needs nothing from its neighbours. So cut first, then encode all pieces at the same time.

```time unit=min max=16 alt="Above, one after the other: upload 5 minutes, then check, then encoding for more than ten minutes. Below, overlapping: encoding begins with the first uploaded pieces, small sizes are ready shortly after the upload ends at minute 5." 
"Before: upload" 0..5 "" b
"encode it all" 5..15 "one machine, five sizes" r
"After: upload" 0..5 "in pieces" b
"small sizes" 0.5..5.5 "piece by piece" g
"large sizes" 1..8 "piece by piece" y
at 5.6 "watchable"
```

Facebook moved from the upper picture to the lower one and described it in 2017. The phone itself cuts the video if it can, workers begin while the upload is still running, and pieces of about 10 seconds are used where speed matters. The time from the end of the upload until the video could be shared became 2.3 to 9.3 times shorter. The larger the video, the more it helped.

There is more to do than sizes: sound, preview pictures, subtitles, a check for forbidden content. Some tasks wait for others. So the plan for one video is a small graph:

```flow gx=56 alt="Check the file, then cut it. From the cut, three groups go side by side: encode the pieces, encode the sound, make preview pictures. All three lead to the manifest, which is written last. Then the video is published."
a: start "Original" @0,1
b: step "Check, repair" @1,1
c: step "Cut" "at keyframes" @2,1
d: step "Encode pieces" "pieces × sizes" @3,0
e: step "Encode sound" @3,1
f: step "Preview pictures" @3,2
g: step "Write manifest" "last of all" @4,1
h: ok "Publish" @4,2
a -> b
b -> c
c -> d
c -> e
c -> f
d -> g
e -> g
f -> h
g -> h
```

The **manifest is written last**. Before that, no player knows of the pieces, so nobody can meet a half-finished video. It is the same trick as "bytes first, then the row says ready" in the [blob store](@blob-storage).

::: gadbad The film that kills
One uploaded file has a strange header. Every encoder that opens it crashes. The queue is faithful: no answer, so it gives the job to the next worker. In ten minutes, all 500 machines have died of the same film. What do you change?
---
- **Count the tries.** After three, the job goes into a [dead letter queue](@queues), and the video becomes "Broken". A worker that crashes cannot count, so the *queue* counts how often it has handed a job out.
- **Put each job into a cage**: its own process, limited memory and time, no network. Files from strangers are also the classic way to attack a decoder, so the cage is security and not only comfort.
- **Check and repair first**, in one place. In Facebook's system about 3% of the uploads needed a repair.
- **Small pieces** make the harm small: one bad segment costs seconds of work, not an hour.
:::

## The player decides | buffer | full buffer: go up; nearly empty: go down

The player has downloaded some seconds that are not yet shown: the **buffer**. If the network stops for less than that, nobody notices. The question for each segment is: which quality next? Try three answers on the same road: 8 Mbit/s for a minute, then a minute in a tunnel with 0.7, then 5.

```py run hl="def by_buffer"
LADDER, CHUNK, CAP = [0.3, 0.8, 1.5, 3.0, 6.0], 4.0, 60.0


def road(t: float) -> float:  # Mbit/s at second t
    return 8.0 if t < 60 else 0.7 if t < 120 else 5.0


def best_below(limit: float) -> float:
    return max((r for r in LADDER if r <= limit), default=0.3)


def always_best(buffer: float, speed: float) -> float:
    return 6.0


def by_speed(buffer: float, speed: float) -> float:
    return best_below(speed * 0.8)


def by_buffer(buffer: float, speed: float) -> float:
    part = min(1, max(0, (buffer - 10) / 35))  # 10 s: low, 45 s: top
    return best_below(0.3 + part * 5.7)


for choose in (always_best, by_speed, by_buffer):
    t = buffer = stopped = 0.0
    speed, got = 1.0, list[float]()
    for _ in range(75):  # five minutes of film
        rate = choose(buffer, speed)
        left, began = rate * CHUNK, t
        while left > 0:
            left -= road(t) * 0.05
            t += 0.05
        took = t - began
        if got:  # the first wait is the start, not a stop
            stopped += max(0, took - buffer)
        buffer = max(0, buffer - took) + CHUNK
        speed = rate * CHUNK / took
        got.append(rate)
        if buffer > CAP:  # full: let some of it play first
            t += buffer - CAP
            buffer = CAP
    jumps = sum(a != b for a, b in zip(got, got[1:], strict=False))
    print(
        f"{choose.__name__:12} {sum(got) / 75:4.1f} Mbit/s"
        f"  stopped {stopped:4.0f} s  {jumps:2} changes"
    )
```

One invented road proves nothing for all roads, but it shows the characters. Always the best picture means standing still for more than a minute. Measuring the speed is good until the speed changes faster than you measure: the last fast piece promised a wide road, and the tunnel began. Looking at the **buffer** needs no prophecy. It falls when the choice was too high, whatever the reason. Its price stands in the last column: the picture changes often, so real players add some patience before they go up.

```chart x="seconds in the buffer" y="chosen quality, Mbit/s" xmax=60 max=7 h=240 alt="A curve: up to 10 seconds of buffer the lowest quality, then rising in a straight line until 45 seconds, then the highest."
line g: 0,0.3 10,0.3 45,6 60,6 "the rule"
at x 10 "reserve"
at x 45 "comfortable" g
```

Researchers from Stanford and Netflix tested such a rule in 2014 with more than half a million viewers. Pictures stopped 10 to 20% less often than with Netflix's own rule of that time. At the very start the buffer is empty and says nothing, so there they, too, used the measured speed.

::: predict Why segments of about 4 to 10 seconds? What gets worse with one second, and what with a minute?
---
**One second**: a keyframe each second, and a full picture is much larger than a change, so the same quality needs more bits. Also many more requests. **One minute**: the player can change its mind only once a minute, one wrong choice empties the buffer, and starting takes long. In the middle lie a few seconds: 4 in Netflix's player of that paper, about 10 at Facebook where speed mattered. For live video they go to the short end, as you will see now.
:::

## Copies near the viewer | CDN | the popular ones are brought before anyone asks

People do not watch evenly. A small share of the videos makes most of the traffic, and for films one knows in advance which. So Netflix puts its own machines into the networks of internet providers and fills them **at night**, when the lines are empty. In the evening the pieces travel only the last kilometres. When somebody presses play, a service in the cloud chooses the best machines and gives the addresses to the player. After that the cloud has nothing to do with the bytes.

::: trade How do pieces get to the edge?
- Bring them before | the evening is quiet, the first viewer waits for nobody | you must guess well, and fill disks with it | a catalogue of some ten thousand films
- Fetch on the first request | nothing to guess, only what is watched | the first viewer in each city waits, and new hits hit the origin | millions of videos from users
- Rare ones only from the origin | edge disks stay free | slower start for rare videos | the long tail, watched once a month
:::

::: bhola The cricket final, live
"On Sunday we show the final, live. Ten million at the same moment! It is the same thing, no?" Which three parts of the design change?
---
- **Nothing can be prepared.** Encoding must keep up with the game, all sizes side by side, on two sets of machines in case one fails.
- **The delay.** A segment of 6 seconds exists only when 6 seconds have been played. The player keeps about three. So the viewer is 18 seconds behind, and hears the neighbours shout first. Segments of 2 seconds bring it to about 6, for more requests and less calm.
- **All at once.** Every two seconds, ten million players ask for a new list and a new piece: 10 million requests a second, all for the *same* few files. The edge must send only **one** of them on to the origin and let the others wait for that answer. Without this, each new piece is a [stampede](@cache-trouble).
:::

## What they may ask next | defend | storage, thieves, counting

::: ask Five sizes for every video, although most are watched ten times. Is that wise?
No. Make two sizes for everybody. Make the others when a video begins to be watched, and throw them away again when it is forgotten: the original is still there. For the few that everybody watches, spend *more*: a newer format needs fewer bits for the same picture. YouTube said that VP9 takes about five times the computing of H.264. For a hit, the saved transport pays it back many times.
:::

::: ask How do you keep private videos private?
The play service checks the rights once and gives an address with a [signature](@cdn) that is valid for this path and some hours. The edge checks the signature without asking you. This stops shared links, not a person who records the screen. Films under contract are also encrypted, and the key comes from a separate service.
:::

::: ask How do you count views?
Not at the edge, which also sees robots and people who leave after one second. The player reports every few seconds what it plays, into a [log](@event-logs). A [stream job](@streams) decides what counts as a view. The same reports tell you the start time, the stops and the quality for each city. They are the most important measurement that a video service has.
:::

::: draw Somebody presses play
Take paper. Draw every message from the tap to the second segment. Mark what comes from your servers and what from the edge. Which three things could you do to show the first picture earlier?
---
```seq alt="The player asks the play service, which checks rights and answers with a signed address. The player gets the manifest from the edge, then segment 1 in 240p, starts to play, then segment 2 in 480p. The edge has one of the pieces not and fetches it from the store."
actors: p "Player" client, a "Play service" app, e "Edge" cdn, k "Segments" blob
p -> a: play video 88
a --> p: signed address, nearest edge
p -> e: manifest, list of 240p
e --> p: text
p -> e: segment 1, 240p
e --> p: 150 kB
note p: first picture
p -> e: segment 2, 480p
opt only if missing
e -> k: segment 2, 480p
k --> e: 750 kB
end
e --> p: 750 kB
```
Only the first question comes to your servers. To be earlier: put the first lines of the manifest into the answer of the play service, open the connection to the edge while the person is still looking at the preview, and start with a small quality. (The sizes: 4 seconds × 0.3 and 1.5 Mbit/s, divided by 8.)
:::

::: quiz Who decides in which quality the next segment is sent?
- [ ] The edge, since it knows how busy it is
- [ ] The play service, once at the start
- [x] The player, before each segment
---
Only the player knows its buffer, its screen and its road. For the servers, every segment is an ordinary file. That is why ordinary web machines can carry it all.
:::
