// Sandook was called Gharbook before version 2. The hidden names (app ID, address, key) stay, so it updates that app and keeps its records.
// GHARBOOK_TEST=1 makes a second app that sits beside the real one and never touches its records.
const test = process.env.GHARBOOK_TEST === '1', id = test ? 'app.gharbook.test' : 'app.gharbook', name = test ? 'Sandook test' : 'Sandook'
const camera = 'Sandook uses the camera to photograph bills and papers. Photos stay on this phone.', photos = 'Sandook saves the photos of bills and papers that you choose.'
// The project ID that "eas init" shows. Needed only to build on Expo's computers. See docs/IPHONE.md.
const project = ''
// Numbers on the app icon. A library asks for them for every maker's home screen, and Sandook shows none.
const badges = ['android.permission.READ_APP_BADGE', 'com.sec.android.provider.badge.permission.READ', 'com.sec.android.provider.badge.permission.WRITE', 'com.htc.launcher.permission.READ_SETTINGS', 'com.htc.launcher.permission.UPDATE_SHORTCUT', 'com.sonyericsson.home.permission.BROADCAST_BADGE', 'com.sonymobile.home.permission.PROVIDER_INSERT_BADGE', 'com.anddoes.launcher.permission.UPDATE_COUNT', 'com.majeur.launcher.permission.UPDATE_BADGE', 'com.huawei.android.launcher.permission.CHANGE_BADGE', 'com.huawei.android.launcher.permission.READ_SETTINGS', 'com.huawei.android.launcher.permission.WRITE_SETTINGS', 'com.oppo.launcher.permission.READ_SETTINGS', 'com.oppo.launcher.permission.WRITE_SETTINGS', 'me.everything.badger.permission.BADGE_COUNT_READ', 'me.everything.badger.permission.BADGE_COUNT_WRITE']
const widget = (key, displayName, description, supportedFamilies, android) => ({ name: 'Gharbook' + key, displayName, description, ios: { initialLayout: './src/layouts.ios.tsx', supportedFamilies }, android: { initialLayout: './src/layouts.android.tsx', resizeMode: 'both', ...android } })
module.exports = {
  name, slug: 'sandook', version: '2.0.0', scheme: 'gharbook', orientation: 'default', userInterfaceStyle: 'automatic', icon: './assets/icon.png', platforms: ['ios', 'android', 'web'],
  ios: { bundleIdentifier: id, supportsTablet: true, buildNumber: String(Math.floor(Date.now() / 60000)), infoPlist: { UIViewControllerBasedStatusBarAppearance: true } },
  android: {
    // Minutes since 1970, the same count as the Android app before this one, so it can update it.
    package: id, versionCode: Math.floor(Date.now() / 60000), allowBackup: false, adaptiveIcon: { foregroundImage: './assets/front.png', monochromeImage: './assets/front.png', backgroundColor: '#0b6f5b' },
    // Records never leave the phone by themselves: without INTERNET, Android itself makes sure of it.
    blockedPermissions: ['INTERNET', 'ACCESS_NETWORK_STATE', 'ACCESS_WIFI_STATE', 'RECORD_AUDIO', 'READ_EXTERNAL_STORAGE', 'WRITE_EXTERNAL_STORAGE', 'READ_MEDIA_IMAGES', 'READ_MEDIA_VIDEO', 'READ_MEDIA_AUDIO', 'SYSTEM_ALERT_WINDOW', 'DETECT_SCREEN_CAPTURE'].map(p => 'android.permission.' + p).concat('com.google.android.c2dm.permission.RECEIVE', 'com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE', ...badges),
  },
  ...(project ? { extra: { eas: { projectId: project } } } : {}),
  plugins: [
    './plugins/signing.js', './plugins/shortpaths.js', './plugins/shared.js',
    ['expo-splash-screen', { image: './assets/splash.png', imageWidth: 120, backgroundColor: '#f3f6f4', dark: { image: './assets/splash.png', backgroundColor: '#0d1412' } }],
    ['expo-image-picker', { cameraPermission: camera, photosPermission: photos, microphonePermission: false }], ['expo-local-authentication', { faceIDPermission: 'Sandook asks for Face ID when its lock is on.' }],
    ['expo-notifications', { icon: './assets/mark.png', color: '#0b6f5b', defaultChannel: 'due' }], 'expo-sqlite', 'expo-sharing', 'expo-font', 'react-native-quick-crypto',
    './plugins/widgets.js',
    // The layouts are also built into the app, so a widget added before the app is first opened is not empty.
    ['expo-widgets', { enableAndroid: true, bundleIdentifier: id + '.widgets', groupIdentifier: 'group.' + id, widgets: [
      widget('Due', 'What is due', 'Dates and amounts coming up, with a tick for paid', ['systemSmall', 'systemMedium', 'systemLarge'], { targetCellWidth: 4, targetCellHeight: 3, minWidth: 250, minHeight: 110 }),
      widget('Next', 'Next up', 'Days left until the next thing that is due', ['systemSmall'], { targetCellWidth: 2, targetCellHeight: 2, minWidth: 110, minHeight: 110 }),
      widget('Money', 'Money', 'What there is to pay, and what was spent this month', ['systemSmall'], { targetCellWidth: 2, targetCellHeight: 2, minWidth: 110, minHeight: 110 }),
      widget('Call', 'Call', '112 and the people you saved, one tap away', ['systemMedium', 'systemLarge'], { targetCellWidth: 4, targetCellHeight: 2, minWidth: 250, minHeight: 110 }),
      widget('Add', 'Quick add', 'Photo of a bill, paid a bill, repair, and more', ['systemMedium'], { targetCellWidth: 4, targetCellHeight: 1, minWidth: 250, minHeight: 60, resizeMode: 'horizontal' }),
    ] }],
    ['expo-build-properties', { android: { minSdkVersion: 26, enableMinifyInReleaseBuilds: true, enableShrinkResourcesInReleaseBuilds: true, buildArchs: ['arm64-v8a'] } }],
  ],
}
