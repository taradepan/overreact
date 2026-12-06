# Security Policy

Overreact runs inside Google Meet and handles your camera picture, so security reports are taken
seriously.

## Supported versions

Only the newest release gets fixes: the version on the Chrome Web Store, and the `main` branch.

## Reporting a vulnerability

Use [Report a vulnerability](https://github.com/taradepan/overreact/security/advisories/new) on GitHub, or
email **hi@taradepan.dev**. Please do not open a public issue for a security problem.

Say what you found, how to reproduce it, and which versions of Chrome and Overreact you used.
Overreact is maintained in spare time: you will get an answer as soon as possible, and credit in the
release notes if you want it.

## What matters most

- Any way to make the extension store or send a camera picture or the points tracked on it.
- Any way for a page other than Google Meet to reach the extension's engine frame.
- Any way for text or data from a web page to run as code in the extension's own pages.
- Anything that keeps the camera in use after Meet has turned it off.

Faults in Google Meet or in MediaPipe itself belong with their own projects, unless Overreact makes
them reachable.

## How the extension limits damage

It asks for one permission (`storage`) and runs on one site (`meet.google.com`). All code ships in
the package; nothing is downloaded at run time. The frame that examines the camera picture refuses
every request that is not for the extension's own files, and the extension's content security policy
blocks the same. See "Privacy" in the [README](README.md).
