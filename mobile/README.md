# Vision for Android and iOS

React Native with Expo (SDK 58, TypeScript). One codebase for both platforms. It uses the same API and
Supabase accounts as the web app, so history, credits and saved items are shared.

## Status
The screens were run in a browser with a stand-in for React Native and sample data. TypeScript checks pass
against the Expo packages, but the app has **not** been installed, built, or run on a phone or simulator.
Check keyboard, safe areas, file upload, streaming and email links on a device before release.

## Run it
1. Deploy the backend and apply `../supabase/migrations/0001_schema.sql` through `0004_reports.sql` in order. These migrations use the same `v_` tables as the web app.
2. In Supabase, Authentication, URL configuration, add redirect URLs `vision://verify-email` and `vision://reset-password`.
3. `cp .env.example .env` and fill it in. Use only the Supabase **anon** key, never the service-role key.
4. `sh setup.sh` (installs the package versions matching the SDK, then runs `expo-doctor`).
5. `npx expo start`, then open with Expo Go for SDK 58, or make a development build if Expo Go does not support it yet.
6. `npm run typecheck`.

The `vision://` email links need an installed build; Expo Go uses a different address.

## Build installable apps
```bash
npx eas-cli build --profile preview --platform android   # APK to install directly
npx eas-cli build --profile production --platform all    # store builds
```
Set the `EXPO_PUBLIC_*` values as EAS environment variables. iOS builds need a paid Apple Developer account.

## Before submitting to the stores
- Publish a privacy policy and set `EXPO_PUBLIC_PRIVACY_URL`. The web app has no privacy page yet.
- Set `EXPO_PUBLIC_SUPPORT_EMAIL`.
- Fill in Apple's privacy labels and Google's Data safety form.
- Reports are stored in the shared database; there is not yet an admin screen for reviewing them.
- Review the consent text in `src/components/Consent.tsx` so it names exactly the providers you enable.

## Differences from the web app
- No upgrade or payment buttons: Apple and Google require their own billing for digital plans. Plans bought on the web apply here.
- Admin and pricing screens are web only. There is no Images tab or voice button (use the keyboard's dictation).
- Canvas opens full screen.
