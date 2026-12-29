// The rules and the storage code live one folder up and are shared with the computer version.
const { getDefaultConfig } = require('expo/metro-config')
const path = require('node:path')

const root = path.resolve(__dirname, '..'), config = getDefaultConfig(__dirname), shim = path.join(__dirname, 'src/node.ts')
config.watchFolders = [path.join(root, 'shared'), path.join(root, 'server')]
config.resolver.resolveRequest = (context, name, platform) => {
  // server/store.ts asks for a few parts of Node. src/node.ts answers with the phone's own database, files and encryption.
  if (/^node:(crypto|fs|path|sqlite)$/.test(name)) return { type: 'sourceFile', filePath: shim }
  // Packages used by the shared code come from this app, not from the computer version's folder.
  const outside = !context.originModulePath.startsWith(__dirname + path.sep) && !/^[./]/.test(name) && !path.isAbsolute(name)
  return context.resolveRequest(outside ? { ...context, originModulePath: path.join(__dirname, 'index.ts') } : context, name, platform)
}
// Only while developing on a computer: the browser preview uses made-up records from a real Gharbook store.
if (process.env.GHARBOOK_PREVIEW) config.server = { ...config.server, enhanceMiddleware: next => require('./preview.js')(next) }
module.exports = config
