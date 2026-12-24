import type { Metadata } from 'next'
// Self-hosted fonts (no Google Fonts call). Both faces carry Thai and Latin.
// Chakra Petch: headings and big numbers. IBM Plex Sans Thai Looped: everything you read. Geist Mono: ticket keys only.
import '@fontsource/chakra-petch/600.css'
import '@fontsource/ibm-plex-sans-thai-looped/400.css'
import '@fontsource/ibm-plex-sans-thai-looped/500.css'
import '@fontsource/ibm-plex-sans-thai-looped/600.css'
import '@fontsource-variable/geist-mono'
import './globals.css'
import { ThemeProvider } from '@/components/theme/ThemeProvider'
import { AuthProvider } from '@/components/auth/AuthContext'
import { DialogProvider } from '@/components/ui/Dialog'
import { ToastProvider } from '@/components/ui/Toast'

export const metadata: Metadata = {
  title: 'CTS Support Console',
  description: 'อัปโหลด Jira/CTS export และดู dashboard ได้ทันที',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="th"
      suppressHydrationWarning
      style={{ ['--font-sans' as string]: "'IBM Plex Sans Thai Looped'", ['--font-display' as string]: "'Chakra Petch'", ['--font-mono' as string]: "'Geist Mono Variable'" }}
    >
      <body className="font-sans bg-paper text-ink">
        <ThemeProvider>
          <DialogProvider><ToastProvider><AuthProvider>{children}</AuthProvider></ToastProvider></DialogProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
