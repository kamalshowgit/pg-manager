# Supabase setup

## 1. Create local configuration

Copy `.env.example` to `.env` and fill in the values from **Supabase Dashboard > Project Settings > API**:

- `EXPO_PUBLIC_SUPABASE_URL`: project URL
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`: anon/public key

Never put the `service_role` key in this app or in `.env` files used by Expo.

## 2. Create the database

Open **Supabase Dashboard > SQL Editor**, paste `supabase/schema.sql`, and run it.
Run the complete file in one go, including the final `notify pgrst, 'reload schema'` statement. If you previously ran an older version, run this updated file again so the RPC is registered and PostgREST refreshes its schema cache.

The final query in the file should return one row whose arguments are:

```text
property_name text, property_address text, property_city text
```

If the app still reports `Could not find the function public.create_property(...)`, wait a few seconds after the SQL succeeds, reload the Expo app, and confirm that the final verification query returned the function.

The schema currently provides the live foundation for:

- user profiles
- properties and staff memberships
- role values for owner, staff, and tenant accounts
- rooms and beds
- tenants
- row-level isolation by property
- atomic first-property onboarding through `create_property`

## 3. Run the app

```bash
npm install --cache .npm-cache
npx expo start
```

Use Expo Go to scan the QR code, or press `a` for Android and `i` for the iOS simulator.

## Current rollout boundary

The Expo app now opens with live Supabase authentication. Owners can create their first property, add rooms, view bed occupancy, add tenants, refresh data, reset a password, and sign out. The original HTML screen set remains in `android-build/app/assets/index.html` as a design/reference artifact and is not the production entry screen.

Before using real operational data, run the schema in Supabase SQL Editor and verify email confirmation settings. The next release slices should add role-aware staff invitations, room-bed management, tenant editing and archiving, audit logs, payments, and bookings with server-side validation and payment webhooks.
