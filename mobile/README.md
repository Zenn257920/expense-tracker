# MyFinance Native Android preview · 1.1.0

A separate React Native / Expo app with the original MyFinance mobile web app's charcoal-and-blue design: wallet identity, bottom navigation with quick add, Loans in the menu, and the bilingual sign-in card. It contains no embedded WebView. The existing web project and database are unchanged.

## What this preview includes

- Existing-account sign-in, OTP signup and resend countdown, password visibility, email verification, display name, password changes, and sign-out. Reset links still finish on the website opened from email.
- Balance and monthly Income/Expenses/Net, spending/income category bars, and interactive daily/last-six-months cash flow charts.
- Transaction search, category/type/date filters, editable detail sheets, native calendar inputs, and CSV share from the filtered results.
- Categories, loan balances and payment history, transaction CRUD, and optional native speech input. Review the parsed text, date, amount, and category before saving. Burmese/English recognition depends on your device's provider.
- Native launcher icon, focus states, accessible labeled controls, empty/loading/error states, and side-by-side installation with the old Capacitor wrapper.

## Build and run

From `mobile/` (Node 22.18+ and npm with the lockfile):

```sh
npm ci
npm run typecheck
npm test
npx expo prebuild --no-install --platform android
cd android
./gradlew --max-workers=2 -PreactNativeArchitectures=arm64-v8a :app:assembleRelease
```

Expo SDK 54 / React Native 0.81.5; JDK 17, Android API 36, Build Tools 35.0.0 and 36.0.0, CMake 3.22.1, NDK 27.1.12297006, Gradle 8.14.3. The manual workflow builds a standalone ARM64 APK. For development with a device, use `npx expo run:android`. Expo Go cannot load the custom native speech module.

Preview package: `com.kaung.myfinance.nativepreview`, versionCode 2. The APK updates the previous React Native preview if signed with the same preview certificate. It does not replace the original Capacitor app (`com.kaung.myfinance`). Use secure release signing before any public production release; do not use the repository's old checked-in key. Android backup is disabled; overlay and broad storage permissions are blocked.

## Backend and privacy

The native client uses the existing Better Auth account and finance API at `https://expense.kaunghtetzanthar.com`. Use the same account to see server-backed records. It does not migrate data stored only on the old wrapper, connect directly to Neon, or store passwords or auth tokens in JavaScript. Keep the preview online to use it.

For an independent QA deployment, supply an HTTPS origin (no path) in `EXPO_PUBLIC_API_URL` at build time. Confirm native sign-in, force-close/reopen, sign-out, controlled transaction round-trip, and device speech availability before relying on the app. No production credentials are required to compile the app.

Transaction CSV data stays in the app cache until the user chooses where to share it. Older exports are cleaned up on a later export. Narrow filters before exporting more than 10,000 transactions. Keep private exports out of public storage.
