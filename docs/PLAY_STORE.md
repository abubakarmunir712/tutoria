# Google Play: building and submitting

## Building

Run from `app/`. Store builds talk to `https://api.trytutoria.com` (the default in `lib/core/api_config.dart`) and refuse plain HTTP.

| What | Command | Output |
|---|---|---|
| Play Store upload | `flutter build appbundle --release` | `build/app/outputs/bundle/release/app-release.aab` |
| Release APK (install on a phone to test) | `flutter build apk --release` | `build/app/outputs/flutter-apk/app-release.apk` |
| Debug APK | `flutter build apk --debug` | `build/app/outputs/flutter-apk/app-debug.apk` |

- **Version:** edit `version: 1.0.0+1` in `pubspec.yaml`. The number after `+` must go up on every upload to Play.
- **Signing:** release builds are signed with the upload key in `android/upload-keystore.jks`, read through `android/key.properties`. Both are git-ignored. **Back both up somewhere safe (password manager).** If they are lost, Google can reset the upload key through support, but it takes days.
- **App id:** `com.trytutoria.app` (`android/app/build.gradle.kts`). It can never change after the first upload. Confirm it before then.
- **Against a laptop server:** `scripts/dev apk` builds a release APK for the dev server (plain HTTP on for that build only).

## Before you can publish

Done:
- **Account deletion.** In the app: Profile → Delete my account (asks for the password). On the web: `https://trytutoria.com/delete-account/`, which is the link to give Google. Deletion removes the account, its learners, chats, progress, credits and profile pictures straight away. Payment records stay, unlinked from anyone.
- **Families policy groundwork.** No ads and no analytics or ad SDKs in the app. Signing up needs a tick on "I agree to the Privacy Policy and Terms" (a parent or guardian accepts for a child; a learner on their own confirms a parent knows if they are under 18), and the time and version are saved with the account. Learners are hidden from the class leaderboard until they or a parent choose to appear.

Still to do:
1. **Selling credits.** See "Payments on Google Play" below. Decide this before submitting.
2. **Fill in the blanks on the public pages.** The privacy page (and the new delete page) still show `[Insert privacy email]`, the registered entity name, address and phone as yellow placeholders. Google checks the privacy policy link, so these must be real. The privacy policy should also say deletion happens immediately on request and which records are kept (payments).
3. **Target audience in the Play Console.** Choose the age groups honestly (including under 13). Google then applies its Families policy and may ask for more.
4. **Store listing:** short description (80 characters), full description, 512×512 icon, 1024×500 feature graphic, at least 2 phone screenshots.
5. **Test login for Google's reviewers**, because the app needs an account.
6. A real **support email** on the listing.

## Payments on Google Play

Credits are a digital good used inside the app, so Google's payments policy requires Google Play Billing for buying them, even though they are consumable. Selling them through theTeller from inside a Play build is not allowed unless Google has enrolled you in an alternative billing program for your country (which has to be checked in the Play Console).

Google Play does accept **MTN Mobile Money and Vodafone Cash (Telecel)** as payment methods in Ghana, as well as cards. So Play Billing would still let people pay with the wallet they already use. AirtelTigo Money is not on the lists I found. Check the current list in Google Play Help ("Accepted payment methods on Google Play: Ghana"). Google keeps a service fee (15% on the first US$1M a year for most developers, otherwise 30%).

Options:
- **A. Play Billing for the Play build** (recommended): add Google's billing library, create consumable products (one per credit pack) in the Play Console, and have our server verify each purchase with Google before adding credits. theTeller stays for any build that isn't on Google Play. It can only be tested end to end once the app exists in the Play Console.
- **B. Keep theTeller only**, and check eligibility for Google's alternative billing program. Risk: the app can be rejected or removed.
- **C. Free app, credits only by redeem code.** The app only redeems codes; codes are sold outside the app. Google's rules on steering people to outside purchases still apply, so this carries a risk too.

## Steps

1. Create a Google Play developer account at play.google.com/console (one-time fee of US$25, ID check). A personal account made recently has to run a **closed test with at least 12 testers for 14 days** before it can go to production; an organization account does not. Check the current rule in the Console.
2. **Create app**: name Tutoria, default language, App (not game), Free.
3. **App content** (Policy section): privacy policy URL `https://trytutoria.com/privacy/`, ads (none), app access (give the test login), content rating questionnaire, target audience, data safety form (email, name, phone, voice recordings, photos, learning activity, payment info handled by theTeller), account deletion link (`https://trytutoria.com/delete-account/`), news/government/health declarations (all no).
4. **Store listing**: fill in the text and upload the graphics from item 4 above.
5. **Release**: Testing → Internal testing → Create release → turn on Play App Signing → upload `app-release.aab` → add release notes → add yourself as a tester and install from the Play link to check it.
6. When items 1 to 6 above are done: Testing → Closed testing (if required) → Production → Create release → upload the same AAB (or a new one with a higher version code) → Send for review. First reviews usually take a few days.
7. Later updates: raise the version code, build the AAB, upload it to a new release.
