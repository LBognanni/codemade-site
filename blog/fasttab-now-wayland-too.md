---
  title: "FastTab, now on Wayland"
  author: _data/authors/loris-bognanni.yaml
  excerpt: >-
    My Plasma upgrade moved me to Wayland, so I brought FastTab along.
  date: '2026-12-18'
  thumb_image: /images/fasttab-hero.jpg
  image: /images/fasttab-hero.jpg
  layout: post
  tags:
    - fasttab
    - linux
    - product updates
---

FastTab, the super-fast task switcher for X11, now runs on Wayland in KDE Plasma.

You can read more about the technical aspects of the migration [in the plan on GitHub](https://github.com/LBognanni/fasttab/blob/main/WAYLAND.md), or go [straight to its homepage](https://github.com/LBognanni/fasttab/tree/main) to see what it can do and download it.


## A bit of history

[Earlier this year, I wrote about how I was unhappy with the performance of the built-in task switcher in KDE on X11](/blog/building-for-one). So I built my own task switcher in Zig, tailored it to my preferences, and called it `fasttab`.

On X11, FastTab was way, way quicker to respond than the default Plasma `TabBox`. It looked nicer too, with subtle transparencies, rounded corners, and prettier preview thumbnails. 

I especially like how I designed keyboard navigation: instead of just pressing `Tab` to move forward and `Shift`+`Tab` to move backwards, you can use also your arrow keys, and simply tap the `Shift` key to go back one window. 

Mouse and keyboard selection are separate too, so you won't mistakenly end up on a different window than you thought just because you happened to move your mouse over the switcher window.

FastTab scratched an itch, and it scratched it so well that I almost forgot it existed! I read somewhere that [great software is software that fades in the background](https://www.gingerbill.org/article/2026/07/10/good-tools-are-invisible/), gets out of your way and lets you Get Shit Done. And my task switcher was just that for me.


## Time to upgrade?

At some point this week, I wanted to install the latest version of [Flameshot](https://flameshot.org/), my pick for open source screenshotting tool.

So I downloaded the `.deb` and installed it. I immediately noticed that the icons in the screenshotting UI were missing. After a bit of searching, I discovered [this issue](https://github.com/flameshot-org/flameshot/issues/535) that described my problem perfectly. A helpful commenter noted that most likely this could be fixed by installing `libqt6svg6`, a library used to wrangle SVG files in the Qt framework.

So I ran `sudo apt install libqt6svg6`, which fixed my issue, and went on with my day.

Until I locked my screen and got a nice message instead of my lockscreen:

![The screen locker is broken](/images/no-lockscreen-for-you.webp "oh no")

In other words, I had installed a Qt 6 package on a system running Qt 5 based Plasma and broke it in the process.

I did what I usually do when confronted with this kind of Linux problem: I started a new Claude Code session, and asked the robot to help. Claude suggested upgrading my system, noting that I was quite behind. So I thought "fair enough" and started the upgrade process.

Then a doubt crept in.

> "Claude, am I going to lose X11 by upgrading?"
>
> "uhhh yea"
>
> "oh ffs"

Anyway, what's done is done, and I'm now begrudgingly a Wayland user.

## Except, I don't like the task switcher

FastTab has been _the way_ I use my computer for so long now that using the default task switcher (which, props to the KDE team, is actually really responsive on Wayland 👏) just felt like wearing shoes a size too big.

So I did what any lunatic with an AI subscription would do when confronted with a minor annoyance: I asked the top model of the day (GPT Astra 6.3) to plan a migration to Wayland.

Now, you have to understand that FastTab was very much an X11 only app, heavily relying on various X11 features to do its job. I'd wanted to port FastTab for a long time, but every other time I asked an LLM to plan this, I didn't like the proposed architecture.

This time, thankfully, it was different, and we settled on an approach I actually thought was okay.

### A plan becomes an app 🎉

![FastTab architecture: X11 daemon, shared Zig code, KWin effect](/images/fasttab-architecture.webp)


After about a day of churning, FastTab `0.0.14` is ready to use. It now works on X11 as a background daemon, and on Wayland as a KWin plugin. 

It's still **super-fast**, it **looks much better** than the stock task switcher, and it keeps all the nice **quality of life** features I rely on.

It also has a handy install script that you can `curl` to your shell so it should be really easy to get started:

```sh
curl -fsSL https://raw.githubusercontent.com/LBognanni/fasttab/main/install.sh | sh
```


### The ugly compromise 

But it's not all rainbows and unicorns. Because Wayland style FastTab is a KWin plugin, it needs to be compiled against the specific KWin version that runs on my machine. I currently build it for `6.8.4` and `6.8.3`, which is what my desktop and laptop run.

This means that as soon as KDE releases KWin version `6.8.5` or `6.9` and I upgrade my machine, I'll have to tinker a bit to rebuild against that version. And should version `7` have breaking changes to the APIs I use, more work will be needed.

It's a compromise, but for now I'm just really happy to have my task switcher back :)
