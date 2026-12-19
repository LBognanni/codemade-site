---
title: "CodeMade Clock 2.0, now on Mac and Linux!"
author: _data/authors/loris-bognanni.yaml
excerpt: >-
  Clock, the always-on-top customizable clock for Windows, is now also available for Linux and macOS.
date: '2026-12-06'
thumb_image: /images/clocks-sm.webp
image: /images/clocks.webp
layout: post
tags:
  - linux
  - product updates
---

Following on from [the modernisation of ImageViewer](/blog/imageviewer-2-cross-platform), CodeMade Clock has finally received the same treatment! 

It now supports macOS, Linux, and of course, Windows!

It looks just as good as the old version, which was my #1 priority, and I'm especially happy with the new skin selection UI, which is now a lot more user-friendly and visually appealing.


![A screenshot of the newest CodeMade Clock](/images/clock-2.webp "The new settings window, showing the [Midnight Express theme](buymeacoffee.com/codemade/e/194709) on Linux")


It's also backwards compatible with the skins built for the old version. If you built your own skins, they will either work as they are or will need very minor tweaking.

The new version is available for download on the [Clock page](/clock), and as always, it's free and open source. If you like it, consider [buying me a coffee](https://buymeacoffee.com/codemade), getting the [Midnight Express theme](https://buymeacoffee.com/codemade/e/194709), or sharing it with your friends!

And now, time for some old man talk :)

### A migration 20 years in the making

I built the very first version of my clock app in the early 2000s because I needed a way to quickly check the time while working: I would routinely be late for lunch and meetings because I was so focussed on coding. So I slapped together a quick prototype, and named it "Clock!", with an exclamation mark because hell yeah!

![screenshot of the very first version of Clock](/images/old_timey_clock.jpg "Clock! 1.0, early 2000s")

It was a simple analog clock, built in Visual Basic 6, using a static bitmap as the clock face and a few `Line` primitives for the clock hands. 

I figured I might as well share it with the world and put it up on my website. To my surprise, people actually found it, and loved it!

![Clock! v2.2 introduced new skins and borderless mode](/images/old_timey_clock_v2.2.jpg "Clock! 2.2 introduced new skins and borderless mode. It was a big deal at the time")

I kept improving it for a few years, with version 2 introducing a variety of skins and colours for the clock hands, eventually culminating in the long-lived version 2.3, which added a somewhat hacky form of antialiasing.

![A screenshot of Clock 2.3 in the new default skin](/images/old_timey_clock_v2.3.png "Clock 2.3, the last VB6 version")

### The first rewrite

Years passed. It was now 2019 and high-resolution displays had become commonplace, which meant that old Clock 2.3 looked either tiny or terrible when scaled to a reasonable size.

I decided to rebuild it from scratch, switching from bitmap to vector graphics so that it would look great at any size. [CodeMade Clock](/clock) was born.

But there was a catch. As an entrenched Windows user, I'd built the whole thing on `Windows Forms` and `GDI+`, two technologies I knew very well, but that were tightly coupled to Windows. I had no plans to make it cross-platform, and I said so in the FAQ:

> **Will you make a version for Mac or Linux?**
>
> Unfortunately, I have no plan to do this at the moment. Clock is tightly tied to various Windows-only technologies such as GDIPlus and Windows Forms  and it would look more like a rewrite than a simple change.

### Rewriting it once again

And then it happened. I was unhappy about the direction Windows was taking, so I installed a Linux distro in a dual-boot configuration, thinking I might want to switch back to Windows at some point. 

I never switched back.

But I did miss my clock widget.

I started thinking that maybe rebuilding a multi-platform Clock wasn't going to be such a pain after all. It was now 2025 (yes... it took a long time on and off!) and the rise of AI-assisted coding meant that I could finally offload the boring parts of the conversion to a helpful assistant.

The first task was rebuilding the graphics library. Instead of a direct conversion from the GDI+ codebase, the successful approach was to use the [docs](https://github.com/LBognanni/CodeMadeClock/tree/main/docs) as the contract to build against. This got me an image rendering API backed by [SkiaSharp](https://github.com/mono/SkiaSharp) - leveraging [Skia](https://skia.org/), Google's cross-platform graphics library.

The next step was wiring this all up in an application, using a cross-platform UI framework. The clear choice here was [Avalonia UI](https://avaloniaui.net/).

Then came the work that took up most of the time: fixing small bugs, testing on 3 platforms, writing new docs, creating a new release procedure, updating the Clock page, and writing this blog post!

## The result

It took more than a year on and off, but it's finally done! The initial feeling of seeing my old Clock running on Linux was incredible, and doubly so when I got it running on macOS as well.

[It's now ready for you to try!](/clock)
