# Roadmap

- [x] Replace shared-password admin access with a restricted, verified admin account.
- [x] Record pseudonymous site visits and each post view; show protected reports and allow secure admin post deletion.
- [ ] Complete signed-in admin dashboard and existing room moderation verification after the admin sets a password from the emailed setup link.
- [x] Apply the requested 24-hour relative/absolute timestamp display across all existing and future chat messages, with automatic rollover.
- [x] Add authenticated admin backup download and a non-destructive merge upload/restore flow.
- [x] Confirm the app database should store posts, comments, reactions, chats, and rooms.
- [ ] Restore core app tables and verify storage (blocked: pending admin migrations reference missing tables; safely skipping them is not available).
- [ ] Fix the preview typecheck/build errors reported in the latest diagnostics.