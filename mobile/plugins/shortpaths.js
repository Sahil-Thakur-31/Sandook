// Windows stops at paths of 260 letters, and the C++ parts of some libraries go past that. This lets CMake shorten the names of the files it builds.
const { withAppBuildGradle } = require('expo/config-plugins')
module.exports = config => withAppBuildGradle(config, c => {
  const s = c.modResults.contents; if (s.includes('CMAKE_OBJECT_PATH_MAX')) return c
  const n = s.replace(/defaultConfig \{/, m => m + `
        externalNativeBuild { cmake { arguments "-DCMAKE_OBJECT_PATH_MAX=230" } }`)
  if (n === s) throw new Error('defaultConfig was not found in build.gradle')
  c.modResults.contents = n; return c
})
