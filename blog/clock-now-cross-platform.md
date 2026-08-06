---
title: "Clock, now on Mac and Linux: a 20-year journey"
author: _data/authors/loris-bognanni.yaml
excerpt: >-
  Clock, the always-on-top customizable clock for Windows, is now available for Linux and MacOS. And Windows.
date: '2026-04-16'
thumb_image: /images/clock-evolution-sm.jpg
image: /images/clock-evolution.jpg
layout: post
---

## A bit of history

It was the early 2000s, and I had just started working as a junior developer at a small software company. I _loved_ to code. I would spend hours glued to my CRT monitor, trying to wrangle Visual Basic for Applications into doing what I wanted. 

But I had a problem: I was always losing track of time. I would get so absorbed in my work that I would forget to eat, or would end up working overtime without realizing it. I figured that if I had a clock always visible on my screen, I would be able to keep better track of time.

And so, the very first version of Clock was born: a simple analog clock, built in VB6, sporting a fixed background image for the clock face, and using the `Line` primitives to draw the clock hands. 

<img src="/images/old_timey_clock.jpg" alt="Clock 1.0 was a very basic analog clock for Windows 98" style="margin-inline: auto; border-radius: 0" />

I didn't think much of it, but at some point I decided to share it with my coworkers, and then with the world. I uploaded it to a small website I had, and shared the link on some forums. To my surprise, people loved it!

Bolstered by the positive feedback, I planned for version 2, which now featured _individually coloured_ clock hands, which was a big deal at the time.

<img src="/images/old_timey_clock_v2.2.jpg" alt="A screenshot of Clock 2 and its choice of designs" style="margin-inline: auto; border-radius: 0" />

Version 2.3 was the last one built in VB6, and it featured a somewhat hacky implementation of antialiased clock hands, which made it look much nicer, especially at larger sizes.

<img src="/images/old_timey_clock_v2.3.png" alt="A screenshot of Clock 2.3 in the new default skin" style="margin-inline: auto; border-radius: 0" />

At this point I was pretty much happy with how it looked and worked. But it had a single problem: because it was using a static image for the clock face, it didn't scale well, and it looked pretty bad at larger sizes. I wanted to be able to zoom in and out as much as I wanted, without losing quality.

I shelved this in a "sometimes, maybe" folder in my brain, and moved on to other projects.

## Rebuilding it from scratch

Fast forward a few years. Clock had served me well, but it was still a VB6 app with a static bitmap for the clock face — it looked terrible at larger sizes, and the code was a tangled mess of drawing logic and UI concerns.

During lockdown, I decided to rebuild it properly. The new version, now named CodeMade Clock, was a leap in quality: I moved to .NET and GDI+, separated the graphics engine from the UI, and designed a vector-based JSON skin format that meant clock faces looked sharp at any size. It went from a hobby hack to something I was genuinely proud of.

But there was a catch. As an entrenched Windows user, I'd built the whole thing on WinForms and GDI+, two technologies I knew very well, but that were tightly coupled to Windows. I had no plans to make it cross-platform, and I didn't even want to think about it.

I even added this to the FAQ:

> **Will you make a version for Mac or Linux?**
>
> Unfortunately, I have no plan to do this at the moment. Clock is tightly tied to various Windows-only technologies such as GDIPlus and Windows Forms  and it would look more like a rewrite than a simple change.

## Rebuilding it from scratch... again

And then it happened. I was unhappy about the direction Windows was taking, so I installed a Linux distro in a dual boot configuration, thinking I might want to switch back to Windows at some point. I never switched back. 

I started thinking that maybe rebuilding a multi-platform Clock wasn't going to be such a pain after all.

It was now 2025, and perhaps the perfect combination of technologies had finally become really compelling:
- .net 8 was the latest stable version of .net, and with [Native AOT](https://devblogs.microsoft.com/dotnet/announcing-dotnet-native-aot/), [Self contained apps](https://docs.microsoft.com/en-us/dotnet/core/deploying/single-file/overview), and [Trimming](https://docs.microsoft.com/en-us/dotnet/core/deploying/trim-self-contained),  I could build Clock for each OS without having to worry about dependencies or runtimes.
- [Avalonia UI](https://avaloniaui.net/), a fantastic cross-platform UI framework that was now mature and stable
- [SkiaSharp](https://github.com/mono/SkiaSharp), the .net version of Skia, the same graphics engine used by Chrome, was the obvious replacement for GDI+
- and finally, and perhaps most importantly, AI assisted coding had finally become good enough that I could offload the boring parts to a helpful assistant.

An AI assistant was indeed what made this possible.

My first attempt was to get Claude Sonnet 3.5 (_so 2025, I know..._) try to port the existing codebase, but this got nowhere fast: in an effort to try to keep to the same architecture and design, it kept trying to fit a Skia shaped peg into a GDI+ hole.

My second attempt was much more successful: I started building the graphics library from scratch, basing the design on the documentation I had already written for the skin format, plus of course some good guidelines and design principles. 

When that was done, building the actual app was pretty straightforward. In an effort to make my UI as testable as possible, I adopted the reactive MVVM pattern, meaning that the viewmodels are where as much of the logic as possible lives.

_I tried and failed to like ReactiveUI for this, but they felt way too complex and "magic". I ended up writing [my own custom implementation](https://github.com/LBognanni/CodeMadeClockAvalonia/tree/main/src/CodeMade.ClockLib/Reactive) of the MVVM patterns I actually use, which was a bit more work, but meant I now understand exactly how everything is tied together._

## The result

It took almost a full year on and off, but it's finally done! The initial feeling of seeing my old Clock running on Linux was incredible, and doubly so when I got it running on MacOS as well.

![The latest version of Clock running on Linux](/images/new_clock_on_linux.png)

The result is a new version of Clock that is now available for Windows, Linux, and MacOS. It looks just as good as the old version, which was my #1 priority, and I'm especially happy with the new skin selection UI, which is now a lot more user friendjly and visually appealing.

It's also backwards compatible with the skins built for the old version, so all the existing skins still work or will need very minor tweaking, and you can also create new skins using the same format as before.

The new version is available for download on the [Clock page](/clock), and as always, it's free and open source. If you like it, consider buying me a coffee or sharing it with your friends!

