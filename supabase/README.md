# wlns — Supabase setup

## ⚠️ Do not run `reset-all.sql` on production

`reset-all.sql` is **destructive legacy SQL**. It drops the entire `public`
schema and deletes every auth user, and it can't be undone. Nothing in the
wlns setup needs it. `seed.sql`, `seed_demo.sql` and migrations `0001`–`0028`
also belong to an older, archived app; wlns doesn't use them.

## Apply the schema

Everything wlns uses is prefixed `wl_`. Run these **in order** in the Supabase
SQL editor (or with `psql`). Each one is safe to re-run.

| Migration | What it does |
|---|---|
| `0029_wellness.sql` | Programs, members and check-ins; RLS and helper functions; public `wellness` storage bucket |
| `0030_reactions.sql` | Emoji reactions on check-ins |
| `0031_program_by_code_rules.sql` | Invite lookup also returns the program's rules |
| `0032_checkin_photos.sql` | Multiple photos per check-in (`photo_urls`) |
| `0033_security_hardening.sql` | Locks down membership, check-in and storage writes; adds the create/join RPCs |

Deploy `0033` **together with** the matching app version. The app's setup and
join screens need its RPCs, and older app versions can't create or join groups
once it is applied.

If `0033` warns about check-ins with a duration outside 1–1440 minutes, fix
those rows and re-run it to finish validating the constraint.

## Security model

- Members are only created by `wl_create_program_and_admin` (caller becomes
  admin) and `wl_join_program_by_code` (needs a valid invite code, never admin).
  Direct inserts into `wl_members` are denied.
- Members can edit their own row, but not `is_admin` or `program_id`.
- Members only see data from their own program, and only edit their own check-ins.
- Files in the `wellness` bucket are publicly readable. Users can only write
  under `<their user id>/`, e.g. `<uid>/avatars/…` and `<uid>/checkins/…`.

## Auth settings

In **Authentication → URL Configuration**, set the Site URL and add
`https://<your-domain>/auth/callback**` to the redirect allow list (plus
`http://localhost:3000/auth/callback**` for development). Password reset emails
need this to reach `/reset-password`.

The app requires passwords of at least 8 characters; set the same minimum in
the Supabase email provider settings so it is enforced on the server too.

## Environment variables

```
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
```

Set them in `.env.local` for development and in the Vercel project settings for
deploys. Never commit real keys.
