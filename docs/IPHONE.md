# Sandook on an iPhone

The iPhone app is the same code as the Android app in `mobile`. Apple's tools run only on a Mac, so from Windows it is
built on Expo's computers. That sends this project's code to Expo. Your records and `android/key` are not in it.

You need:

- a free Expo account
- an Apple Developer Program membership, paid by the year, to install on a real iPhone this way. A build for the
  iPhone simulator on a Mac does not need it.

## Build it

Commit your changes first, then run these in the `mobile` folder.

1. `npx eas-cli@latest login`
2. `npx eas-cli@latest init`. It shows a project ID. Put it between the quotes of `const project = ''` in
   `mobile/app.config.js`, and commit that.
3. `npx eas-cli@latest device:create`, and open its link on the iPhone to register it.
4. `npx eas-cli@latest build --platform ios --profile iphone`. It asks for your Apple sign-in and makes the
   certificates. At the end it shows a link to open on the iPhone.

Use `--profile simulator` for the simulator, and `--profile store` for the App Store or TestFlight.

With a Mac and Xcode, `npm install` and then `npx expo run:ios --device` in `mobile` builds it there, without Expo's
computers.

## Moving records between phones

An Android phone and an iPhone each keep their own records. Use Share with family, or make a backup on one and restore
it on the other.
