# ICC Summit at Davos

Website for the Indian Chamber of Commerce, Madhya Pradesh, in Davos on 20 and 21 January 2027.

## What is here

- `index.html`, `site.css`, `site.js`: the main website
- `ankitmehta.html` and the other delegate pages, with `card.css` and `card.js`: digital business cards
- `contact/`: the contact file behind each "Save my contact" button
- `api/submit.js`: saves both website forms to the database and emails them to the team
- `admin.html`, `admin.css`, `admin.js`, `api/admin.js`: the private page at `/admin` where the team reviews requests
- `api/_lib.js`: database code shared by both functions
- `404.html`: shown for a mistyped address

## Hosting on Vercel

Import this repository. Choose "Other" as the framework and leave the build settings empty.

The forms and the admin page need these environment variables:

| Name | Value |
|---|---|
| `DATABASE_URL` | The Neon connection string, used to save every entry. The tables are created by themselves |
| `ADMIN_PASSWORD` | Opens `/admin`. 12 characters or more. Changing it signs everyone out |
| `SMTP_USER` | The mailbox that sends the emails |
| `SMTP_PASS` | Its app password |
| `SMTP_HOST` | Optional, default `smtp.gmail.com` |
| `SMTP_PORT` | Optional, default `465` |
| `MAIL_TO` | Optional, default is the two team addresses in `api/submit.js` |

Never put the password or connection string in this repository.
