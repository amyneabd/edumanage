# Languages, optional parent accounts, two-way communication hub

Approved in chat on 2026-12-22.

## 1. Languages replace class types

- `ClassType` becomes `ITALIEN | ALLEMAND | ANGLAIS` in the database, server and client.
- The migration converts every existing class and pupil request to `ANGLAIS`.
- A teacher can change a class's language from the class page (`PATCH /teacher/classes/:id/type`).

## 2. Parent accounts are optional per teacher

- `TeacherProfile.parentAccountsEnabled`, default `true`, so existing teachers are unaffected.
- Set at teacher sign-up and changeable in Settings (`PATCH /teacher/settings`).
- When off:
  - pupils of that teacher get no parent code from `/auth/me`;
  - link requests with one of their codes are refused;
  - the teacher's parent-request lists are empty and hidden;
  - linked parents lose access and receive no new notifications or emails.
- Links are never deleted. Turning the option back on restores them.

## 3. Communication hub

The class feed stays. Exams, files and grading are unchanged.

| Feature | Rules |
|---|---|
| Private messages | One conversation per pupil with their teacher. Text and/or one attachment. Unread counts, "Vu" on the last message read. |
| Voice messages | Recorded in the browser, 2 minutes maximum, in private messages and comments. |
| Comments | Teacher and pupils of the class. Pupils delete their own; teachers delete any and can close comments on a post. |
| Pin | Pinned posts come first. |
| Multi-class posts | One independent post per selected class, so comments and submissions stay per class. |
| Read receipts | Recorded when a pupil opens the class feed. The teacher sees "Vu par x/y" and who has not read. |
| Pupil notifications | Bell and push: new post, new message, teacher reply under a post they commented on, exam graded. |

Messages and comments collapse into one notification per conversation or post, so an active exchange doesn't flood the bell.

Open conversations poll every 5 seconds, matching the app's existing polling approach.

### Privacy

- Parents see posts, but never comments, read receipts or private messages.
- Pupils never see each other's e-mail addresses, read receipts or private messages.
- The admin dossier doesn't show private messages.

### Out of scope

Group chat, pupil-to-pupil messages, polls, live sockets, message editing.
