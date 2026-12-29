// Builds the Android app and installs it on a phone connected with USB debugging on.
// npm run phone                 build and install Gharbook, keeping the records already on the phone
// npm run phone -- --test       install a separate "Gharbook test" app that can be inspected
// npm run phone -- --no-install only build android/build/*.apk
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import { unzipSync, zipSync, type Zippable } from 'fflate'

const flag = (f: string) => process.argv.includes(f), test = flag('--test'), id = test ? 'app.gharbook.test' : 'app.gharbook'
process.chdir(resolve(import.meta.dirname, '..'))
const sdk = [process.env.ANDROID_HOME, join(homedir(), 'Android', 'Sdk'), join(homedir(), 'AppData', 'Local', 'Android', 'Sdk')].find(d => d && existsSync(join(d, 'build-tools')))
if (!sdk) throw new Error('Android SDK not found. Set ANDROID_HOME.')
const newest = (d: string) => join(sdk, d, readdirSync(join(sdk, d)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).at(-1)!)
const tools = newest('build-tools'), platform = join(newest('platforms'), 'android.jar'), java = process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin') + '/' : ''
const run = (cmd: string, ...args: string[]) => { try { return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) } catch (e: any) { throw new Error(`${cmd} failed\n${e.stdout}\n${e.stderr}`) } }
const jar = (name: string, ...args: string[]) => run(java + 'java', ...(name === 'd8.jar' ? ['-cp', join(tools, 'lib', name), 'com.android.tools.r8.D8'] : ['-jar', join(tools, 'lib', name)]), ...args)

const out = 'android/build', key = 'android/key/gharbook.jks', pass = 'android/key/password.txt'
for (const d of ['gen', 'classes', 'dex', 'assets']) { rmSync(join(out, d), { recursive: true, force: true }); mkdirSync(join(out, d), { recursive: true }) }
run(process.execPath, 'node_modules/vite/bin/vite.js', 'build', '--mode', 'phone', '--outDir', `${out}/assets/www`)

writeFileSync(`${out}/AndroidManifest.xml`, readFileSync('android/AndroidManifest.xml', 'utf8').replaceAll('@ID@', id).replace('@LABEL@', test ? 'Gharbook test' : 'Gharbook'))
run(join(tools, 'aapt2'), 'compile', '--dir', 'android/res', '-o', `${out}/res.zip`)
run(join(tools, 'aapt2'), 'link', '-o', `${out}/base.apk`, '-I', platform, '--manifest', `${out}/AndroidManifest.xml`, '--java', `${out}/gen`, '--custom-package', 'app.gharbook',
  '--min-sdk-version', '34', '--target-sdk-version', '34', '--version-code', String(Math.floor(Date.now() / 60000)), '--version-name', JSON.parse(readFileSync('package.json', 'utf8')).version, ...(test ? ['--debug-mode'] : []), `${out}/res.zip`)
// The test app can also check its own widgets: requests the real app does not know go to android/test/Checks.java.
if (test) { const b = readFileSync('android/java/app/gharbook/Bridge.java', 'utf8'), at = 'throw new IllegalArgumentException("Unknown request " + name);'; if (!b.includes(at)) throw new Error('Bridge.java has changed: Checks cannot be added'); writeFileSync(`${out}/gen/Bridge.java`, b.replace(at, 'return Checks.run(app, name, a);')) }
run(java + 'javac', '--release', '11', '-encoding', 'UTF-8', '-Xlint:-options', '-classpath', platform, '-d', `${out}/classes`, `${out}/gen/app/gharbook/R.java`, ...readdirSync('android/java/app/gharbook').map(f => test && f === 'Bridge.java' ? `${out}/gen/Bridge.java` : `android/java/app/gharbook/${f}`), ...(test ? ['android/test/Checks.java'] : []))
jar('d8.jar', '--release', '--lib', platform, '--min-api', '34', '--output', `${out}/dex`, ...readdirSync(`${out}/classes/app/gharbook`).map(f => `${out}/classes/app/gharbook/${f}`))
// Android needs resources.arsc stored uncompressed.
const zip: Zippable = {}; for (const [n, b] of Object.entries(unzipSync(readFileSync(`${out}/base.apk`)))) zip[n] = [b, { level: n === 'resources.arsc' ? 0 : 6 }]
// Added here because aapt2 on Windows names them with backslashes, which Android cannot find.
for (const f of readdirSync(`${out}/assets`, { recursive: true, withFileTypes: true })) if (f.isFile()) { const p = join(f.parentPath, f.name); zip[relative(out, p).replaceAll('\\', '/')] = readFileSync(p) }
zip['classes.dex'] = readFileSync(`${out}/dex/classes.dex`); writeFileSync(`${out}/unsigned.apk`, zipSync(zip))

// An update installs over the old app only when signed with the same key, so the key must be kept.
if (!existsSync(key)) { mkdirSync('android/key', { recursive: true }); writeFileSync(pass, randomBytes(18).toString('hex')); run(java + 'keytool', '-genkeypair', '-keystore', key, '-alias', 'gharbook', '-keyalg', 'RSA', '-keysize', '3072', '-validity', '18250', '-dname', 'CN=Gharbook', '-storepass:file', pass) }
const apk = `${out}/gharbook${test ? '-test' : ''}.apk`
run(join(tools, 'zipalign'), '-f', '4', `${out}/unsigned.apk`, `${out}/aligned.apk`)
jar('apksigner.jar', 'sign', '--ks', key, '--ks-pass', `file:${pass}`, '--out', apk, `${out}/aligned.apk`)
console.log(`Built ${apk}`)
if (!flag('--no-install')) {
  const adb = join(sdk, 'platform-tools', 'adb')
  console.log('Installing. If the phone asks, allow the installation.'); console.log(run(adb, 'install', '-r', apk).trim())
  run(adb, 'shell', 'am', 'start', '-n', `${id}/app.gharbook.MainActivity`)
}
