---
title: "Property portals don't have an API, so I used their emails instead"
author: _data/authors/loris-bognanni.yaml
excerpt: >-
  My house-hunting app needed to hear about new listings, but the property portals don't offer an API. They do send email alerts, though, and with email-webhook an email is just an HTTP request away.
date: 2026-12-07
thumb_image: /images/email-webhook-hero.jpg
image: /images/email-webhook-hero.jpg
layout: post
tags:
  - email-webhook
  - automation
  - personal software
---

In [my post about self-hosting](/blog/is-2027-the-year-of-self-hosting/) I introduced **House Tracker**, the app I vibe coded to keep my house hunt under control. Paste a listing link and it saves the photos, floorplans and listing text, fills in the gaps, and puts the house on a Kanban board.

That works great for the houses I find myself. But most new listings are found *for* me: I have saved searches on the property portals, and they tell me when something new comes up. Copying links from those notifications into the app by hand got old fast. House Tracker needed to hear about new listings directly.

There was just one problem.

## There is no API

The big UK property portals don't offer a public API to home buyers. There's no "give me the new listings for my search" endpoint and no feed to subscribe to. As far as the portals are concerned, you're supposed to open the website or the app and scroll.

![no api! only subscribe! meme](/images/only-email.webp)


The usual workaround is scraping the search results on a schedule. That means fighting bot protection and breaking every time the page layout changes, and hammering someone else's website every few minutes isn't very polite either.

But every portal *does* have one way to tell the outside world that something new is available, and they're very keen for you to use it: **email alerts**. Set up a search, choose "instant", and a message lands in your inbox minutes after a new house is listed.

That's a push notification, with structured content and links to every listing in it. It's an API in everything but name. It just happens to be delivered over SMTP.

> When a service has no API, look at what it sends you. Alerts, receipts, notifications and reports are often the only "integration" on offer, and they arrive on time without you having to ask.

## Turning emails into requests

Reading emails from code usually means logging into a mailbox and polling it: storing mailbox credentials somewhere, fiddling with IMAP folders, and living with the delay between an email arriving and anything happening.

I happen to run [a service that turns emails into webhooks](https://email-webhook.com), so the choice was easy 😄. Dogfooding is the best kind of testing.

The setup is short:

1. A mail filter forwards the portal's alert emails to my email-webhook address.
2. email-webhook sends each email to a small service I call the **relay** as soon as it arrives, as a JSON request that I can check against [an HMAC signature](/blog/email-webhook-now-more-secure/).
3. The relay keeps the email and pulls out the listing links.
4. House Tracker collects the new links from the relay, and each one becomes a card in the "to review" column, already read and analysed.

<pre class="mermaid">
flowchart LR
portal(Property portal) -- alert email --> inbox[My inbox]
inbox -- forwarded --> ew[email-webhook]
ew --> relay

subgraph VPS
  relay[Relay] <-.-> db[(sqlite database)]
end
subgraph **Home**
  ht[House Tracker]
end
ht -- collects new links<br>over Tailscale --> relay
</pre>

The relay is there because House Tracker lives on a home computer that isn't always switched on, and I'd rather not expose it to the internet anyway. So the relay, a tiny always-on service, holds the links, and House Tracker collects them whenever it's awake. If the PC is off for a weekend, it catches up on Monday morning.

The relay is also the only part of the setup that's on the public internet, and even there it exposes just one thing: the endpoint that receives emails from email-webhook. Everything else (fetching new links, marking them as done, reading the emails on the Alerts page) only listens on my private [Tailscale](https://tailscale.com) network. House Tracker never accepts a connection from the internet: it only makes outgoing requests, to an address only my devices can reach.

> If your app can't always be reachable, put a small relay between email-webhook and your app. It takes the webhook, stores what matters, and lets your app pull at its own pace.

A nice side effect: since the relay only cares about the links inside an email, I can forward an alert by hand, or even a listing a friend sent me, and it lands on the board just the same.

## Email is a quirky API

An alert email was designed for a human to read, not for code to parse, and it shows. A few things I learned along the way:

- **Read the HTML, not the text.** Emails usually come with a plain-text version too, and you'd think that would be the easy one to parse. In my case it was a half-empty template with links to the portal's home page. All the useful links were in the HTML.
- **The same link shows up many times.** A listing is linked from its photo, its price and its title, each with different tracking parameters. Turn every link into one canonical form before doing anything else, and you'll catch the same house turning up again in next week's summary too.
- **Emails don't always show everything.** A digest might say "19 new homes" and only include ten of them. Instant alerts keep each email small enough to contain everything.
- **Templates change without warning.** An email where my code finds no listings isn't thrown away. It's kept on an "Alerts" page in House Tracker for me to look at, and email-webhook's [opt-in logs](/blog/email-webhook-may-2026-updates/) show what came in. A format change gets noticed instead of failing silently.
- **Not every email is an alert.** Before Gmail forwards anything to a new address, it sends that address a confirmation email with a link you have to click. That email went straight through email-webhook into my code, which found no listings in it, so it showed up on the Alerts page, where I could open the link and approve the forwarding. If I had thrown away every email that didn't look like an alert, the setup would have been stuck at step one.

None of this is hard, but it's worth planning for. Treat the email like any other external API response: validate it, normalise it, and have a plan for when it doesn't look the way you expect.

## Was it worth it?

Absolutely. Popular houses don't stay on the market for long, and now by the time I sit down in the evening a new listing is already on the board with its photos, floorplan and a first assessment. All I have to do is decide whether it deserves a viewing.

There's also very little to maintain. There's no scraper to babysit and no IMAP library or polling schedule, and nothing breaks when a mail provider changes how logins work. The app gets an HTTP request with the email in it, which is something every web developer already knows how to handle.

## Your turn

The portals are far from the only services that will email you but never give you an API. Shipping notifications, bank alerts, booking confirmations, invoices, monitoring reports, and that one internal system at work that can only "send an email when the job finishes"... all of them are integrations waiting to happen.

With [email-webhook](https://email-webhook.com), each of those emails becomes an HTTP request to your code a moment after it arrives. Give it an address, point it at your endpoint, and start building. And if you build something fun with it, I'd love to hear about it!

As for the house: no news yet, but the board is very well organised. 🤞
