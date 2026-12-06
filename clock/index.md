---
title: Analog and digital clock for macOS, Linux and Windows - CodeMade Clock
description: >-
  A free, open source analog and digital clock for macOS, Linux, and Windows 10 and 11 that stays on top of your other windows. Includes 10 crisp, scalable skins.
image: images/hero-clocks.png
software:
  name: CodeMade Clock
  description: A beautiful, customizable analog and digital clock for macOS, Linux, and Windows that always stays on top of other windows.
  category: UtilitiesApplication
  os: Windows 10, Windows 11
  download: https://github.com/LBognanni/CodeMadeClockAvalonia/releases/latest
sections:
  - section_id: features
    type: section_content
    background: gray
    image: images/hero-clocks.png
    h1: true
    title: "🕒 CodeMade Clock: never miss a beat"
    content: >-
      Ever been late for a meeting because you were just too focussed on another task?
      Even when you have reminders set, time just slips by and "just five minutes" turns into an hour.
      Sometimes the simplest solution is also the best one!
       
      Clock is a beautiful, customizable analog clock that always stays on top of other windows so you always know what time it is! 


      * **10 different skins:** 8 analog and 2 digital ones

      * **Super-Scalable** None of that grainy and pixelated stuff, enjoy Clock's beautiful skins at any size. Zoom in or out as much as you like!

      * **Enjoy it on any computer** Whether you use Windows, Linux, or macOS, Clock is supported on your platform!
      
      * 🍺 Free and [💝 open source](https://github.com/LBognanni/CodeMadeClock/)

    actions:
      - label: 🔽 Download now
        primary: true
        url: https://github.com/LBognanni/CodeMadeClock/releases/latest
        # Swaps in the file for the visitor's OS (regexes on the release file names)
        os_download:
          repo: LBognanni/CodeMadeClockAvalonia
          windows: '^clock-setup\.exe$'
          macos: '^CodeMade Clock\.dmg$'
          linux: '^CodeMade\.Clock\.AppImage$'
      - label: 🌚 Midnight Express
        url: '#midnight'     
      - label: ☕ Buy me a coffee
        url: https://buymeacoffee.com/codemade

  - section_id: gallery
    type: section_gallery
    background: white
    title: Screenshots
    gallery:
      - image: "/clock/white.png"
        alt: "White analog clock face"
      - image: "/clock/blue.png"
        alt: "Blue clock face"
      - image: "/clock/red.png"
        alt: "Red watch face"
      - image: "/clock/flat.png"
        alt: "Gray clock with minutes and seconds markers"
      - image: "/clock/digital.png"
        alt: "Digital clock face"


  - section_id: midnight
    type: section_content
    background: white
    title: New! Get Midnight Express
    image: clock/midnight_express.png
    content: >-
      Introducing **Midnight Express**, a set of beautifully dark clock faces.
       
      Perfect for your late nights, and the ideal complement for your dark-mode desktop.
       
      A must for true fans!

    actions:
      - label: 🌚 Get Midnight Express
        url: https://buymeacoffee.com/codemade/e/194709


  - section_id: faq
    type: section_faq
    background: gray
    title: Frequently Asked Questions
    subtitle: ''
    faq_items:
      - question: Can I create my own Clock skin?
        answer: >-
          Absolutely! Clock uses a simple `json` structure to define how a clock face should look like.
          You don't even need Photoshop or any graphic editor to start!
          You can find more resources in the [official docs](https://github.com/LBognanni/CodeMadeClock/tree/master/docs#-authoring-new-skins)
      - question: I found a bug, or want to discuss a new feature
        answer: >-
          Head over [the issue page on github](https://github.com/LBognanni/CodeMadeClock/issues) and create a new bug or feature request, contributions are always welcome! If you like coding, you can also fork the repo and submit a pull request 😉
      - question: I LOVE this, how can I contribute?
        answer: >-
          Thanks! You can can donate any amound via the button below. If you have not already done so, you can also buy [Midnight Express](#midnight)
           
          <a class="button primary" href="https://buymeacoffee.com/codemade">☕ Buy me a coffee</a>

layout: landing
---
