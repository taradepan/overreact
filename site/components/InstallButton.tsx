"use client";

import { useState, useSyncExternalStore } from "react";
import { install } from "@/content/copy";
import { siteConfig } from "@/site.config";
import { installState } from "@/lib/install";
import styles from "./InstallButton.module.css";

type Env = { mobile: boolean; chromium: boolean };

// The server and the first client render both use this, so hydration always matches.
const SERVER_ENV: Env = { mobile: false, chromium: true };

// useSyncExternalStore needs a stable snapshot, so the environment is a string key.
const key = (env: Env) => `${env.mobile ? "m" : "d"}${env.chromium ? "c" : "x"}`;
const SERVER_KEY = key(SERVER_ENV);

type UAData = { mobile?: boolean; brands?: { brand: string }[] };

function detectKey(): string {
  const nav = navigator as Navigator & { userAgentData?: UAData };
  const ua = nav.userAgent;
  const data = nav.userAgentData;
  // iPadOS reports itself as a Mac with a touch screen.
  // Android tablets report mobile: false, so the address-bar text is checked as well.
  const mobile =
    data?.mobile || /Android|iPhone|iPad|iPod/.test(ua) || (nav.maxTouchPoints > 1 && /Macintosh/.test(ua));
  const chromium = data?.brands
    ? data.brands.some((b) => b.brand === "Google Chrome" || b.brand === "Chromium")
    : /Chrome\//.test(ua) && !/Edg\//.test(ua);
  return key({ mobile, chromium });
}

const subscribe = () => () => {};

export function InstallButton({ size }: { size: "large" | "small" }) {
  const k = useSyncExternalStore(subscribe, detectKey, () => SERVER_KEY);
  const state = installState(siteConfig, { mobile: k[0] === "m", chromium: k[1] === "c" });
  const { primary } = state;
  // After "Send to my computer" where there is no share sheet: was the link copied or not?
  const [sent, setSent] = useState<"copied" | "failed" | null>(null);
  const large = size === "large";
  const sizeClass = large ? styles.button : "button-small";
  const buttonClass = `button button-primary ${sizeClass}`;

  const mailto = `mailto:?subject=${encodeURIComponent(install.emailSubject)}&body=${encodeURIComponent(
    `${install.emailBody} ${siteConfig.siteUrl}`,
  )}`;

  async function send() {
    if (navigator.share) {
      try {
        await navigator.share({ title: install.shareText, url: siteConfig.siteUrl });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        // The share sheet failed for another reason: copy the link instead.
      }
    }
    try {
      await navigator.clipboard.writeText(siteConfig.siteUrl);
      setSent("copied");
    } catch {
      // No clipboard access: offer the email link without claiming a copy. The small button
      // has no room for that link, so it opens the email itself.
      if (large) setSent("failed");
      else window.location.assign(mailto);
    }
  }

  const none = primary.kind === "none";
  const { repoUrl } = siteConfig;

  let button;
  if (none) {
    button = (
      <span className="button button-small" data-inactive="">
        {install.noneShort}
      </span>
    );
  } else if (primary.kind === "send") {
    button = (
      <button type="button" className={buttonClass} onClick={send}>
        {large ? primary.label : sent === "copied" ? install.copied : install.sendShort}
      </button>
    );
  } else {
    button = (
      <a className={buttonClass} href={primary.href ?? undefined} rel="noopener">
        {primary.label}
      </a>
    );
  }

  if (!large) return button;

  const extra = state.secondary && (
    <a className={styles.link} href={state.secondary.href} rel="noopener">
      <span className={styles.label}>{state.secondary.label}</span>
      {none && (
        <span className={styles.arrow} aria-hidden="true">
          →
        </span>
      )}
    </a>
  );

  return (
    <div>
      {/* Not in the store yet: that is a status, not a button. The repository is the one thing
          to press, and the steps for loading a release by hand sit beside it. */}
      {none && (
        <p className={styles.status}>
          <span className={styles.pending} aria-hidden="true" />
          {primary.label}
        </p>
      )}
      <div className={styles.row}>
        {!none && button}
        {repoUrl && (
          <a className={`button ${none ? `button-primary ${styles.button}` : "button-secondary"}`} href={repoUrl} rel="noopener">
            {none ? install.github : install.source}
          </a>
        )}
        {none && extra}
      </div>
      {/* Before the store listing exists nothing changes after load, so no line is kept free for a note. */}
      <p className={styles.note} hidden={sent !== null || none}>
        {state.note}
      </p>
      {/* Always in the page, so a screen reader announces the message when it arrives. */}
      <div role="status">
        {sent && (
          <p className={styles.note}>
            {sent === "copied" ? `${install.copied} ` : null}
            <a className={styles.link} href={mailto}>
              <span className={styles.label}>{install.email}</span>
            </a>
          </p>
        )}
      </div>
      {!none && extra}
    </div>
  );
}
