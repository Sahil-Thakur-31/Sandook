import * as Screen from 'expo-screen-capture'
export const cover = (on: boolean) => on ? Screen.enableAppSwitcherProtectionAsync() : Screen.disableAppSwitcherProtectionAsync()
