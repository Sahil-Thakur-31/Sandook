// The build looks for changes in this folder only. Without this, a change in ../shared alone would be left out of the app without a word.
// The same goes for the widget layouts that are built into the app: they were made once and then kept.
const { withAppBuildGradle } = require('expo/config-plugins')
module.exports = config => withAppBuildGradle(config, c => {
  if (!c.modResults.contents.includes('sandookShared')) c.modResults.contents += `
def sandookShared = file("../../../shared")
tasks.matching { it.name.startsWith("createBundle") && it.name.endsWith("JsAndAssets") }.configureEach { inputs.dir(sandookShared) }
project(":expo-widgets").tasks.matching { it.name == "generateExpoWidgetsLayoutRegistry" }.configureEach { inputs.file(file("../../src/layouts.android.tsx")) }
`
  return c
})
