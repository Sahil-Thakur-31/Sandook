import { requireNativeModule } from 'expo'
/** Our own small part, in modules/cover. */
const native = requireNativeModule<{ cover(on: boolean): Promise<boolean> }>('Cover')
export const cover = async (on: boolean) => { await native.cover(on) }
