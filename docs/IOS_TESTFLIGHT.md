# iPhone build and TestFlight (no Mac needed)

The iPhone app is built on Codemagic's Macs from `codemagic.yaml` and sent to TestFlight.

## One-time setup
1. App Store Connect: the app exists with bundle ID `com.trytutoria.app`. Copy its numeric **Apple ID** (the app > App Information) into `APP_STORE_APPLE_ID` in `codemagic.yaml`.
2. codemagic.io: sign in with GitHub, add the `tutoria` repository, choose "codemagic.yaml" as the configuration.
3. Codemagic > Teams > Personal account > Integrations > App Store Connect > Connect: name it `Tutoria`, paste the Issuer ID, Key ID and upload the `.p8` file.
4. Codemagic > the app > Environment: nothing else is needed. Signing is automatic through the API key.

## Each build
Start build > branch `main` > workflow "Tutoria iOS (TestFlight)". About 15 to 25 minutes. The build number goes up by itself.

## Test on the iPhone
1. App Store Connect > the app > TestFlight. Wait until the build says Ready to Test.
2. Internal Testing > + > create a group > add yourself (your Apple ID must be a user on the team) > add the build.
3. On the iPhone, install **TestFlight** from the App Store, sign in with the same Apple ID, open the invite and tap Install.

Keep the `.p8` key private. Apple lets it be downloaded once.
