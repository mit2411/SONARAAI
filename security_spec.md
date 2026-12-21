# SONARA AI — Security Rules Invariants

1. **Identity & Privilege Isolation**: No user may set or elevate their own `role`, `tier`, or `aiCredits` on `/users/{userId}`. Admin privileges require verified email matching `mitpatel24112007@gmail.com` (`email_verified == true`) or membership in `/admins/{uid}`.
2. **PII Separation**: Email and private account fields in `/users/{userId}` are readable strictly by the owning user or an admin. Public display fields live in `/user_profiles/{userId}`.
3. **Catalog Integrity**: Newly submitted tracks in `/tracks/{trackId}` default to `approvalStatus == 'pending'`; only admins may approve or reject tracks.
4. **Playlist Access Control**: Private playlists are readable only by their owner or admin; public playlists are readable by signed-in or public viewers as governed by `visibility == 'public'`.
5. **Financial Integrity**: `/payments`, `/subscriptions`, `/creator_earnings`, and `/ai_credits` cannot be arbitrarily forged or mutated by listeners.
6. **Moderation & Reports**: Users may create reports with `status == 'open'` linked to their own `reporterId`; only admins may review or resolve reports.
7. **ID & Size Boundaries**: Every document ID path variable is guarded by `isValidId()`, and every string/list enforces strict `.size()` bounds.
8. **Secure List Queries**: Every `allow list` rule enforces ownership or public visibility directly on `resource.data`.
