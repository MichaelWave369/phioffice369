# FileNameClinic — PhiVault dry-run companion

Original local typed-name plan checker for invented same-directory basename pairs, not a file manager or rename tool. No actual filename acquisition, file picker, directory scanning, filesystem/API access, host paths, rename execution, automatic script generation or private files. PhiVault's existing artifact title rename remains independent.

Type source => target, one per line (exact separator); optional additional occupied names one per line. 1–64 pairs, up to 64 additional occupied names, ASCII portable toy subset: letters/digits first, spaces/dots/hyphens/underscores allowed thereafter, max80, no trailing dot/space, path separators, traversal, Windows reserved device basenames (checked before first dot). Non-ASCII refused, not a Unicode or any real filesystem normalization implementation. Collision model uses ASCII lowercase equality (including case-only variants), rejects duplicate normalized sources and additional occupancy records, reports shared target rows, entered occupied targets, entered dependencies and directed cycle membership. Exact unchanged rows and case-only changes remain visible. Unentered occupancy is unknown: no warning does not establish filesystem readiness, ordering, protection, permissions or safety. No operational rename instructions.

Manual CSV observation export and canonical exact typed-plan JSON SHA-256 consistency only. Restore by pasting text, not selecting files. Dirty drafts or asynchronous stale text/revision refuse; prepared backup invalidated on mutation. No account/network/storage. Use synthetic inputs only. Original MIT.

Node 22+: node --test test.cjs.
