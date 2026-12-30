// Small additions to the Android widgets that expo-widgets makes. Listed before it in app.config.js, because the last one listed runs first.
const { withDangerousMod } = require('expo/config-plugins')
const fs = require('node:fs'), path = require('node:path')
const ICONS = ['i_camera', 'i_indian_rupee', 'i_wrench', 'i_plus', 'i_check', 'i_phone']
module.exports = config => withDangerousMod(config, ['android', c => {
  const res = path.join(c.modRequest.platformProjectRoot, 'app/src/main/res'), put = (dir, name, text) => { fs.mkdirSync(path.join(res, dir), { recursive: true }); fs.writeFileSync(path.join(res, dir, name), text) }
  for (const i of ICONS) put('drawable', i + '.xml', fs.readFileSync(path.join(c.modRequest.projectRoot, '../android/res/drawable', i + '.xml')))
  // They are asked for by name only, so without this a release build would throw them away as unused.
  // Not called keep.xml: React Native writes a file of that name while building, and it would replace this one.
  put('raw', 'sandook_keep.xml', `<?xml version="1.0" encoding="utf-8"?>\n<resources xmlns:tools="http://schemas.android.com/tools" tools:keep="${ICONS.map(i => '@drawable/' + i).join(',')}" />\n`)
  // Pictures for the phone's list of widgets, made by scripts/previews.mjs. The night folder is used in dark mode.
  for (const [from, to] of [['light', 'drawable-nodpi'], ['dark', 'drawable-night-nodpi']]) for (const f of fs.readdirSync(path.join(c.modRequest.projectRoot, 'assets/widgets', from))) { fs.mkdirSync(path.join(res, to), { recursive: true }); fs.copyFileSync(path.join(c.modRequest.projectRoot, 'assets/widgets', from, f), path.join(res, to, f)) }
  // Draws again every three hours, so a passed midnight shows without the app being opened.
  let found = 0
  for (const f of fs.readdirSync(path.join(res, 'xml'))) { const p = path.join(res, 'xml', f), s = fs.readFileSync(p, 'utf8'); if (s.includes('android:updatePeriodMillis="0"')) { fs.writeFileSync(p, s.replace('android:updatePeriodMillis="0"', `android:updatePeriodMillis="10800000"\n  android:previewImage="@drawable/${f.replace('_info.xml', '_preview')}"`)); found++ } }
  if (!found) throw new Error('No widget description found to add the refresh time to')
  return c
}])
