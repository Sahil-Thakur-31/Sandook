import { useState } from 'react'
import { useWindowDimensions } from 'react-native'
import PdfRendererView from 'react-native-pdf-renderer'
import { useTheme } from './theme.ts'
import { T } from './ui.tsx'

export function Pdf({ uri }: { uri: string }) {
  const { height } = useWindowDimensions(), t = useTheme(), [bad, setBad] = useState(false)
  return bad ? <T k="sub">This PDF cannot be shown here. It may have a password. Open it in another app.</T> : <PdfRendererView source={uri} distanceBetweenPages={10} maxZoom={5} onError={() => setBad(true)} style={{ height: height * .6, backgroundColor: t.sunk, borderRadius: 13, overflow: 'hidden' }} />
}
