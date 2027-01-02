# Changelog

## [3.0.0](https://github.com/remoodle/heresy/compare/remoodle-v2.0.4...remoodle-v3.0.0) (2027-01-01)


### ⚠ BREAKING CHANGES

* **server:** clients call /api/rpc instead of the REST routes. The worker service, SERVICE_NAME and the HATCHET_* variables are removed; the server needs TELEGRAM_BOT_URL, and the bot listens on BOT_PORT.

### Code Refactoring

* **server:** rebuild the backend on Effect v4 and Effect RPC ([#595](https://github.com/remoodle/heresy/issues/595)) ([b45141c](https://github.com/remoodle/heresy/commit/b45141c9d517778ad7cedc29b662d582a1c3c7ef))

## [2.0.4](https://github.com/remoodle/heresy/compare/remoodle-v2.0.3...remoodle-v2.0.4) (2026-12-20)


### Bug Fixes

* **server:** import the Hatchet logger by file path so Node ESM resolves it ([71b790e](https://github.com/remoodle/heresy/commit/71b790e4cd99a983a94aac06115a20473447c64d))


### Miscellaneous Chores

* replace vendored anti-slop with @cloudflare/oxlint-config ([#593](https://github.com/remoodle/heresy/issues/593)) ([cb17f35](https://github.com/remoodle/heresy/commit/cb17f350ada14a8482c1afc3c5d8432d7160cda2))

## [2.0.3](https://github.com/remoodle/heresy/compare/remoodle-v2.0.2...remoodle-v2.0.3) (2026-12-07)


### Bug Fixes

* **server:** treat unpublished My DU schedule weeks as empty ([65f9083](https://github.com/remoodle/heresy/commit/65f9083f59b66106f2f97fb07ee1e6808703b8d0))

## [2.0.2](https://github.com/remoodle/heresy/compare/remoodle-v2.0.1...remoodle-v2.0.2) (2026-10-25)


### Bug Fixes

* **calendar,docs:** add wrangler previews block for preview deploys ([edfe960](https://github.com/remoodle/heresy/commit/edfe9604fcef80a38c8ba126459fa0e28aa35daa))


### Code Refactoring

* **server:** keep the Hatchet logger in the worker and trigger telegram-notify via a stub ([35ba39e](https://github.com/remoodle/heresy/commit/35ba39eba8aac5814f47e20b8dbd1f582b277546))

## [2.0.1](https://github.com/remoodle/heresy/compare/remoodle-v2.0.0...remoodle-v2.0.1) (2026-10-25)


### Code Refactoring

* **telegram-bot:** own every user-facing text, including notifications ([#589](https://github.com/remoodle/heresy/issues/589)) ([3678f00](https://github.com/remoodle/heresy/commit/3678f00c9c50df544265943df67d89b448b44deb))

## [2.0.0](https://github.com/remoodle/heresy/compare/remoodle-v1.0.0...remoodle-v2.0.0) (2026-10-25)


### ⚠ BREAKING CHANGES

* the remoodle/remoodle image is replaced by remoodle/server (SERVICE_NAME api|worker, entry dist/bin.mjs) and remoodle/telegram-bot. Both need BOT_API_SECRET; the bot also needs API_URL and CALENDAR_URL.

### Code Refactoring

* **remoodle:** bind repositories to an injected connection behind one database object ([#586](https://github.com/remoodle/heresy/issues/586)) ([38ec268](https://github.com/remoodle/heresy/commit/38ec2681082badb423e6f20ae8e7d9c9fb86b12a))
* **remoodle:** fold shared/ into library/ and split schedule by concern ([#584](https://github.com/remoodle/heresy/issues/584)) ([b14dcf3](https://github.com/remoodle/heresy/commit/b14dcf32d54d9e77a28267be0205428ce5c87e8a))
* split remoodle into server, telegram-bot, and shared ([#587](https://github.com/remoodle/heresy/issues/587)) ([c3385b5](https://github.com/remoodle/heresy/commit/c3385b53845d838fd7817e670e2fbcafd0fbee02))
