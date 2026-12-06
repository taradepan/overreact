// Every sentence on the page, in one place, so it can be read and checked as a whole.
//
// Rules for editing (the page is about an extension that touches the camera, so wording matters):
// - Say "nothing is stored or sent", never "handles no data".
// - Never say the extension has "no network access" or "cannot connect to anything".
// - Do not name other apps, other browsers, phones, voice, user counts, ratings or speed numbers.
// - The two claims behind `realCallVerified` (see site.config.ts) appear only when it is true.
// Numbers that come from the extension (how many gestures, version, Chrome version) are passed in,
// not typed here.

import { siteConfig } from "../site.config.ts";

const verified = siteConfig.realCallVerified;

export type Counts = { total: number; on: number; off: number; experimental: number };

export const header = {
  nav: [
    { label: "Gestures", href: "/#gestures" },
    { label: "Privacy", href: "/#privacy" },
    { label: "FAQ", href: "/#faq" },
  ],
  source: "Source",
};

export const hero = {
  eyebrow: "Chrome extension for Google\u00a0Meet™",
  // Two sentences. The layout breaks the line after the first full stop.
  title: ["Hold a thumbs up.", "It gets out of hand."],
  lead: [
    "Overreact is a free, open-source Chrome extension for Google\u00a0Meet™.",
    "Hold a thumbs up, a peace sign or a dab for about a second, and a meme effect plays on your video.",
    verified ? "Everyone in the call sees it. Nobody else installs anything." : "Nobody else installs anything.",
  ].join(" "),
  trust: "Runs on your device. No account, no server, no analytics.",
  ask: "One site, meet.google.com, so it can draw on the camera video you send. One permission, storage, to remember your settings. Nothing else.",
};

// Plain names for a dozen of the gestures, in the band under the hero. Only gestures that are
// switched on after install.
export const ticker = {
  label: "Some of the gestures",
  items: [
    { label: "Thumbs up", id: "stonks" },
    { label: "Peace sign", id: "say-cheese" },
    { label: "Dab", id: "dab" },
    { label: "Heart hands", id: "heart-hands" },
    { label: "Salute", id: "salute" },
    { label: "Finger gun", id: "deal-with-it" },
    { label: "Thumbs down", id: "emotional-damage" },
    { label: "OK sign", id: "fairs" },
    { label: "Finger snap", id: "the-snap" },
    { label: "Flex", id: "flex" },
    { label: "Temple tap", id: "roll-safe" },
    { label: "Crossed fingers", id: "infinite-void" },
  ],
};

export const tryIt = {
  eyebrow: "First run",
  title: "Try it alone in a minute",
  intro: "You do not need anyone else in the call.",
  steps: [
    {
      title: "Add it to Chrome",
      body: "Free. One permission, one site. The download is 22.5\u00a0MB, almost all of it the tracking models that run on your device.",
    },
    {
      title: "Open a Meet call by yourself",
      body: "Start a new call with nobody in it. If a Meet tab was already open, reload it once.",
      link: { label: "meet.google.com/new", href: "https://meet.google.com/new" },
    },
    {
      title: "Turn your camera on",
      body: "Overreact draws on your own camera video, so the camera has to be on.",
    },
    {
      title: "Hold a thumbs up for about a second",
      body: "The effect plays for a few seconds, then stops. To stop it sooner, press Alt+Shift+X.",
    },
  ],
  after: "Not in the mood to pose? Open the popup and press Play on any effect to preview it without the gesture.",
};

// The page shows a few gestures, not the whole list: the list grows with every release, and the
// popup always has all of it. `featured` holds pack ids; names and how-to text come from the packs.
// `what` says what is drawn while the effect plays. It is written from the effect's code, so
// check it again when an effect changes. No captions that quote a film.
export const gestures = {
  eyebrow: "The gestures",
  title: (c: Counts) => `${c.total} ways to overreact`,
  intro: (c: Counts) =>
    `Hand gestures, body poses and facial expressions. Hold one for about a second; either hand works. ${c.on} are on from the start; the rest are one switch away in the popup.`,
  featured: [
    { id: "stonks", what: "A blue ticker board appears, an orange arrow climbs, STONKS lands." },
    { id: "emotional-damage", what: "The screen flashes red and cracks; EMOTIONAL DAMAGE slams in." },
    { id: "say-cheese", what: "A white flash, then a photo print drops in, captioned by hand." },
    { id: "deal-with-it", what: "Pixel sunglasses drop onto your eyes, then DEAL WITH IT pops in." },
    { id: "absolute-cinema", what: "The picture turns black and white; ABSOLUTE CINEMA rises on a band." },
    { id: "dab", what: "Rainbow DAB lettering, hit markers and a DAB COMBO counter appear." },
    { id: "rock-on", what: "The room darkens, spotlights sweep, ROCK ON slams in, flames rise." },
    { id: "the-snap", what: "You crumble into ash that streams away, then fade back in." },
  ],
  listLabel: "A few of them",
  more: (rest: number) => `And ${rest} more in the popup, each with its own switch. New ones arrive with updates.`,
  rules: "One effect plays at a time, for 4 to 7 seconds.",
};

export const privacy = {
  eyebrow: "Privacy",
  title: "Nothing is stored or sent.",
  intro: "An extension that touches your camera should be easy to check. This one is.",
  facts: [
    {
      label: "Permission",
      value: "storage",
      body: "One permission, to remember which effects you switched on.",
    },
    {
      label: "Site",
      value: "meet.google.com",
      body: "One site. It runs nowhere else.",
    },
    {
      label: "Camera frames",
      value: "On your device",
      body: "Camera frames are examined in memory on your device. Nothing is stored or sent except your settings, which stay in local extension storage.",
    },
  ],
  none: "No account. No server. No analytics.",
  policyLink: "Read the privacy policy",
  sourceLink: "Read the source",
};

export type FaqItem = { id: string; question: string; answer: string };

export const faq = {
  eyebrow: "Questions",
  title: "Before you add it",
  items: (p: { minChrome: string; counts: Counts }): FaqItem[] => [
    {
      id: "others",
      question: "Do other people in the call need to install anything?",
      answer: verified
        ? "No. The effect is drawn into the camera video you send, so it arrives like any other video."
        : "No. The effect is drawn into the camera video you send.",
    },
    {
      id: "record",
      question: "Does Overreact record or upload my camera?",
      answer:
        "No. Camera frames are examined in memory on your device and are never stored or sent. The only thing saved is your settings, in local extension storage.",
    },
    {
      id: "safe",
      question: "Is Overreact safe to install?",
      answer:
        "It asks for one permission (storage) and runs on one site (meet.google.com). It has no account, no server and no analytics. The code is open source under the MIT licence, so you can read it or build it yourself.",
    },
    {
      id: "which",
      question: "Which gestures does it recognise?",
      answer: `${p.counts.total} in all: hand gestures such as a thumbs up or a peace sign, body poses such as a dab, and facial expressions such as a jaw drop. ${p.counts.on} are on from the start; the rest start switched off.`,
    },
    {
      id: "accident",
      question: "What if I make a gesture by accident?",
      answer:
        "Press Alt+Shift+X to stop the effect, then switch that effect off in the popup. Each effect has its own switch, and one master switch turns everything off. A gesture has to be held for about a second before anything happens.",
    },
    ...(verified
      ? [
          {
            id: "blur",
            question: "Does it work with Meet’s background blur?",
            answer: "Yes. Effects are drawn after Meet’s own blur and backgrounds, so they are not blurred with the background.",
          },
        ]
      : []),
    {
      id: "reload",
      question: "Why do I need to reload Meet after installing?",
      answer:
        "A Meet tab that was open before you installed Overreact does not have the extension in it yet. Reload it once. The popup tells you when this is needed.",
    },
    {
      id: "stop",
      question: "How do I stop an effect?",
      answer:
        "Press Alt+Shift+X in Meet, or click Stop Effect Now in the popup. An effect also stops by itself after 4 to 7 seconds.",
    },
    {
      id: "browsers",
      question: "Which browsers does it work in?",
      answer: `It is made for Chrome\u00a0${p.minChrome} or newer on a computer. Other browsers are not supported.`,
    },
    {
      id: "phone",
      question: "Does it work on a phone?",
      answer: "No. Overreact is an extension for Chrome on a computer. On a phone, send yourself the link and add it later.",
    },
    {
      id: "cost",
      question: "What does it cost?",
      answer: "Nothing. Overreact is free and open source under the MIT licence. No account, no ads.",
    },
  ],
};

export const close = {
  // Two sentences. The layout puts each on its own line.
  title: ["Go on.", "Overreact."],
  body: "Free and open source. One permission, one site.",
  meta: (p: { version: string; minChrome: string }) => [`Version ${p.version}`, "MIT licence", `Chrome\u00a0${p.minChrome} or newer`],
};

export const footer = {
  maker: `Made for fun by ${siteConfig.maker}`,
  links: { privacy: "Privacy policy", source: "Source", contribute: "Contribute", contact: "Contact" },
  site: "This website counts visits with Cloudflare Web Analytics, without cookies. The extension itself sends nothing.",
  trademark:
    "Google Meet is a trademark of Google LLC. Use of this trademark is subject to Google Permissions. Overreact is not affiliated with or endorsed by Google.",
};

export const install = {
  store: "Add to Chrome",
  // Before the store listing exists this is a status line, and the repository is the one button.
  none: "Coming to the Chrome Web Store",
  github: "View on GitHub",
  // The small link beside that button while a release exists and the store listing does not.
  early: "Can’t wait? Install it by hand",
  // The second button once the store listing exists.
  source: "View source",
  // The header's small button has no room for the long label.
  noneShort: "Coming soon",
  notChrome: "Needs Chrome on a computer.",
  send: "Send to my computer",
  // The header's small button.
  sendShort: "Send link",
  sendNote: "Overreact is for Chrome on a computer.",
  copied: "Link copied.",
  email: "Email it to myself",
  emailSubject: "Overreact for Google Meet",
  emailBody: "Add this in Chrome on a computer:",
  storeLink: "Open the Chrome Web Store page",
  shareText: "Overreact: gesture meme effects for Google Meet",
};

export const notFound = {
  title: "Nothing happened.",
  body: "There is no page at this address.",
  home: "Back to Overreact",
};

export const privacyPage = {
  back: "Back to Overreact",
  source: "This page is built from PRIVACY.md in the source repository.",
};

// /llms.txt: the same facts as the page, as plain text for language models.
export const llms = {
  facts: (p: { version: string; minChrome: string; permissions: string[]; sites: string[] }) => [
    "Free and open source under the MIT licence.",
    `Version ${p.version}. Made for Chrome ${p.minChrome} or newer on a computer.`,
    `Permissions: ${p.permissions.join(", ")}. Sites it runs on: ${p.sites.join(", ")}.`,
  ],
  questions: "Questions",
  pages: "Pages",
  home: "what it does, how to try it, some of the gestures, privacy facts and questions",
  privacy: "Privacy policy",
  privacyNote: "what the extension does with camera frames and settings, and how this website counts visits",
};

export const meta = {
  title: "Overreact for Google Meet: gesture meme effects, a Chrome extension",
  description:
    "Free, open-source Chrome extension for Google Meet. Hold a thumbs up or a peace sign and a meme effect plays on your camera video. Runs on your device.",
  privacyDescription: "What Overreact does with camera frames and settings: nothing is stored or sent except your settings, which stay on your device.",
  shareAlt: "Overreact: hold a thumbs up, it gets out of hand. Gesture meme effects for Google Meet.",
};
