# Supabase setup

## 1. Configure email and phone password sign-in

Users create accounts and sign in with an email address or phone number plus password. Supabase Auth stores password hashes and manages sessions; the app must never store raw passwords in application tables. Sessions persist securely on device until sign-out.

In **Supabase Dashboard > Authentication > Sign In / Providers**:

- Enable Email and disable **Confirm email** if new email accounts should sign in immediately. If confirmation is left enabled, users must confirm before first password sign-in.
- Enable Phone and configure an SMS provider. Phone signup/verification cannot work while the provider is disabled; keeping phone confirmation enabled verifies ownership before first sign-in.
- A ten-digit Indian number is normalized to `+91`; users elsewhere should enter their full international number.
- Configure custom SMTP for reliable production email and password-reset delivery; Supabase's default email service is rate-limited.
- Add `pgmanager://auth/reset` to **Authentication > URL Configuration > Redirect URLs**. The app uses this verified recovery link to let a signed-in user set a new password.
- Existing accounts created earlier through one-time-code sign-in may not yet have a password. Use **Forgot password?** once to set one.

Invitation codes remain one-time and should be shared securely.

## 2. Configure the app

Create a local `.env` file in the project root with values from **Supabase Dashboard > Project Settings > API**:

```dotenv
EXPO_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-public-key
```

Never put the `service_role` key in this app or in an Expo environment file. Restart Expo after changing `.env`.

## 3. Create the database

In **Supabase Dashboard > SQL Editor**, run these files in order:

1. `supabase/schema.sql`
2. `supabase/migrations/20261220170000_live_property_features.sql`

Run each file once in full. The migration expects the base schema and its `owner`, `manager`, and `tenant` role values. It adds role-aware policies and database operations for invitations, rooms and beds, bookings and move-ins, rent charges and payment review, expenses, maintenance, meals, visitors, inventory, tasks, and notices.

The migration ends by asking PostgREST to reload its schema cache. If an RPC is still reported as missing, wait briefly, reload the app, and verify that both SQL scripts completed without errors.

The current connected project has no public application tables. Apply both scripts before testing property workflows.

## 4. Start with Expo Go

```bash
npm install
npx expo install --check
npx expo start --lan
```

Scan the QR code with the current Expo Go app while the phone and development computer are on the same network. Do not start with `--offline`: Expo Go may need the normal online manifest-signing flow. The project targets Expo SDK 58, matching the SDK 58 Expo Go version.

If Expo Go times out connecting over Wi-Fi, stop the server and run `npm run start:tunnel`, then scan the new QR code. This uses the ngrok tunnel instead of Expo's account-based signed tunnel. To test in a desktop browser, run `npm run web`.

## 5. Build and publish with EAS

Sign in to the Expo account that owns the project before running EAS commands:

```bash
npx eas-cli login
```

In **Expo Dashboard > Project > Environment variables**, add `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` to both the `preview` and `production` environments. The local `.env` file is not uploaded to EAS builds. These are client-side values; never add a Supabase `service_role` key.

Create a new installable Android build after changing the app scheme, since URL schemes are native configuration and cannot be added by an OTA update:

```bash
npx eas-cli build --profile preview --platform android
```

Create a production Android app bundle for Google Play:

```bash
npx eas-cli build --profile production --platform android
```

After an EAS build with updates enabled has been installed, publish JavaScript changes to the production channel with:

```bash
npx eas-cli update --channel production --environment production --message "App update"
```

Store release and submission still require the appropriate Google Play account and credentials. Expo Go is for development; it does not install a standalone production app.

## App scope

The Expo entry point is a native React Native app; `PG-Connect-App.html` is retained only as a feature reference and is not rendered or bundled by the app. Owners and managers can manage property operations; tenants get their own rent, maintenance, meals, visitor, and notice views. Supabase must be configured and both SQL files applied before those live workflows can be tested.

Payment collection, automatic WhatsApp/SMS/email, AI, private document uploads, and legal e-signatures are not configured. Payment entries are manual records or tenant-submitted notices for staff review; the app does not transfer money or claim external actions succeeded.
