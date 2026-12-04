# MyFinance Native

This standalone React Native / Expo Android client uses native screens, not Capacitor, WebView, or an embedded site. It lives in `mobile/` beside the unmodified Next.js app. It uses the site's existing Better Auth session endpoints, signup OTP endpoints, and account-scoped finance APIs. It does not connect directly to Neon, alter the database schema, or migrate financial records.

## Scope

- Sign in with existing credentials, OTP signup, reset email request, display name, email verification, password changes, sign out.
- Balance, six-month chart, monthly categories and loan totals; transaction CRUD with pagination and text/category/type/date filters.
- Category CRUD, loan CRUD and payment history with payment CRUD.
- Native Android speech recognition on demand in Burmese or English through the existing parser. Review fields before saving; language availability depends on Android's installed recognition service and permitted network access.
- A reset link opens the existing password reset **website** from email. No WebView is embedded. Current app is online-only. It does not cache financial records or store the password/auth token in JavaScript storage.

## Build and run

From `mobile/` (Node 22 or later; npm with the included lockfile):

```sh
npm ci
npm run typecheck
npm test
npx expo prebuild --no-install --platform android
cd android
./gradlew :app:assembleRelease
```

Expo SDK 54/RN 0.81.5; JDK 17; Android compile API 36, Android NDK 27.1.12297006, Gradle 8.14.3. Connect a device and use `npx expo run:android` for a development build. Expo Go is not supported because the speech module requires native code. The generated local release build uses Expo's development signing unless you configure your own secure release key. Never use the original repo's checked-in debug key for production.

The test application ID is `com.kaung.myfinance.nativepreview`, deliberately different from the Capacitor package `com.kaung.myfinance` so you can install both side by side and test without replacing the old app. Sign in again; app cookies remain isolated by Android application ID. Server-side records are retrieved by existing account after sign-in. Data stored only in the old wrapper on the device is not migrated. Do not uninstall the existing wrapper to install this preview.

Default API origin: `https://expense.kaunghtetzanthar.com`. For a separate QA deployment supply an HTTPS origin (no trailing route) in `EXPO_PUBLIC_API_URL` **at build time**, and use test credentials only. The JS client relies on the standard Android-native cookie handling for signed, HttpOnly Better Auth session cookies. No bearer plugin or auth bypass is needed. Test sign-in, force-close/reopen, sign-out/relaunch, and a single controlled transaction round-trip against QA before distributing. On web the site's CSP and cookies still apply as before; this client does not require changes to trusted origins when using the existing canonical origin.

Never place passwords, database URLs, Better Auth secrets, signing keys, or private tokens in public Expo environment variables.
