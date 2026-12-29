// Signs the Android app with the same key as the app before it, so it can update it. The key stays in ../android/key and is never in git.
// Without the key the build stops, because an app signed with another key could not update the one on the phone.
const { withAppBuildGradle } = require('expo/config-plugins')
module.exports = config => withAppBuildGradle(config, c => {
  const add = `
        gharbook {
            def folder = new File(rootDir, '../../android/key')
            storeFile new File(folder, 'gharbook.jks')
            keyAlias 'gharbook'
            def word = new File(folder, 'password.txt')
            storePassword word.exists() ? word.text.trim() : ''
            keyPassword word.exists() ? word.text.trim() : ''
        }`
  let s = c.modResults.contents
  if (s.includes('signingConfigs.gharbook')) return c
  const a = s.replace(/signingConfigs \{/, m => m + add), b = a.replace(/(release \{[\s\S]*?signingConfig signingConfigs\.)debug/, '$1gharbook')
  if (a === s || b === a) throw new Error('The place for the signing key was not found in build.gradle')
  c.modResults.contents = b
  return c
})
