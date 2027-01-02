> **Not in use.** VAPOR and 101 Attack Patterns no longer have a login, and nothing loads the files in this folder. `account.js` was in `js/`. Once the `student-accounts` Worker is deleted from Cloudflare, this folder can be deleted too.

# Student accounts

The login for [VAPOR](https://dereklloydhansen.github.io/VAPOR/) and [101 Attack Patterns](https://dereklloydhansen.github.io/attack-patterns/). Students sign in with Google. It runs on Cloudflare's free plan, as a Worker (`worker.js`) with a D1 database. `../js/account.js` is the browser side, and both sites load it.

Signing in is optional. Without it, both sites save in the browser as before, and the Sign in button stays hidden until the two values below are filled in.

## Setting it up

Push this folder to GitHub first. Then do A and B, in either order.

**A. Google client ID**

1. Open <https://console.cloud.google.com/auth/clients> and make a project if it asks for one. If a school account is not allowed to, use a personal Google account.
2. If it says the Google Auth Platform is not configured, choose **Get started**. Use the name "VAPOR and 101 Attack Patterns" and your email address, and choose **External** as the audience.
3. Under **Clients**, choose **Create client**, then **Web application**. Under **Authorized JavaScript origins**, add `https://dereklloydhansen.github.io`. Leave the redirect URIs empty.
4. Copy the client ID, which ends in `.apps.googleusercontent.com`. It is not a secret. The client secret is not needed.
5. Under **Audience**, choose **Publish app**, so that any Google account can sign in.

**B. Cloudflare Worker**

1. Sign up at <https://dash.cloudflare.com/sign-up>. The free plan is enough.
2. Open **Workers & Pages**, then **Create application**, then **GitHub**, and choose the `VAPOR` repository.
3. Name it `student-accounts`, which has to match `wrangler.jsonc`. Set the root directory to `server`. Leave the build command empty and the deploy command as `npx wrangler deploy`.
4. Choose **Save and Deploy**. This also makes the database. Copy the address, which ends in `.workers.dev`.

**C. Fill them in**

- Put the client ID in `GOOGLE_CLIENT_ID` in `wrangler.jsonc`, and in `GOOGLE` in `../js/account.js`.
- Put the Worker's address in `SERVER` in `../js/account.js`.
- Change the `v=` number in VAPOR's four `.html` files, and push. Cloudflare updates the Worker by itself after each push.

To check it, open the Worker's address. It should show `"googleClientId":true`.

## What is stored

| Table | What it holds |
| --- | --- |
| `users` | Google's ID for the person, name, email address, first and last login |
| `logins` | A digest of each login key. A login lasts 180 days |
| `diagrams` | Each VAPOR diagram as JSON, usually about 5 KB. Deleting a diagram empties its row |
| `progress` | One row for each student: the demos, diagrams and pass-offs they finished, and pass-offs they are in the middle of |

One diagram can be up to 1 million characters and one student's diagrams up to 20 million in total, so nobody can fill the 5 GB of the free plan by accident.

To look at the data, open **Storage & databases**, then **D1** in the Cloudflare dashboard, and choose `student-accounts`. To delete one student's account, run this there with their email address:

```sql
DELETE FROM diagrams WHERE user IN (SELECT id FROM users WHERE email = 'name@example.com');
DELETE FROM progress WHERE user IN (SELECT id FROM users WHERE email = 'name@example.com');
DELETE FROM logins WHERE user IN (SELECT id FROM users WHERE email = 'name@example.com');
DELETE FROM users WHERE email = 'name@example.com';
```

## How saving works

Every change is saved in the browser first and sent to the account a few seconds later, so the sites also work offline. If the same diagram is changed on two computers, both versions are kept. Progress from several computers is added together. Signing out removes the student's work from that browser, so that the next person on a shared computer does not see it.
