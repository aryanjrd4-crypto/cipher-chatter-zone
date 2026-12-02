# Roadmap

- [x] Replace shared-password admin access with a restricted, verified admin account.
- [x] Record pseudonymous site visits and each post view; show protected reports and allow secure admin post deletion.
- [ ] Complete signed-in admin dashboard and existing room moderation verification after the admin sets a password from the emailed setup link.
- [ ] Fix all current preview build/typecheck errors reported in observability logs, including pre-existing errors; blocked because the empty Cloud database needs schema bootstrapping and credits ran out.
- [x] Apply the requested 24-hour relative/absolute timestamp display across all existing and future chat messages, with automatic rollover.
- [x] Add authenticated admin backup download and a non-destructive merge upload/restore flow.
- [ ] Restore prior data from a current-project Cloud snapshot if one exists; the previous database cannot be reattached. If no snapshot exists, resolve the empty-database migration chain before importing the uploaded chats.