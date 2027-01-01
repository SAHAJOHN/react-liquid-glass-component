import type { ReactNode } from 'react'
import { Geist, Geist_Mono, Google_Sans_Code } from 'next/font/google'
import AppShell from '@/components/app-shell'

const geist = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
  display: 'swap',
  preload: false,
})
const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
  display: 'swap',
  preload: false,
})
const codeFont = Google_Sans_Code({
  variable: '--font-google-sans-code',
  subsets: ['latin'],
  display: 'swap',
  preload: false,
})

export default function ShellLayout({ children }: { children: ReactNode }) {
  return (
    <div
      className={`${geist.variable} ${geistMono.variable} ${codeFont.variable}`}
      style={{ display: 'contents' }}
    >
      <AppShell>{children}</AppShell>
    </div>
  )
}
