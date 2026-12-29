import * as Print from 'expo-print'
export * from '../../shared/paper.ts'

/** Closing the print window without printing is not a fault. */
export const print = (html: string) => Print.printAsync({ html }).catch(e => { if (!/did not complete|cancel/i.test((e as Error).message)) throw e })
