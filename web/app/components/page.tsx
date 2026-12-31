import type { Metadata } from 'next'
import { Geist, Geist_Mono, Google_Sans_Code } from 'next/font/google'
import ComponentKitPage from '@/components/component-kit/kit-page'

export const metadata: Metadata = {
  title: 'Component Kit — React Liquid Glass Component',
  description:
    'Live catalog of the homepage glass components: Liquid Glass, glass buttons, Switch, SegmentedControl, Navbar and TabBar with props and code.',
}

const geist = Geist({ variable: '--font-geist-sans', subsets: ['latin'], display: 'swap' })
const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
  display: 'swap',
})
const codeFont = Google_Sans_Code({
  variable: '--font-google-sans-code',
  subsets: ['latin'],
  display: 'swap',
})

export default function ComponentsPage() {
  return (
    <ComponentKitPage
      fontClassName={`${geist.variable} ${geistMono.variable} ${codeFont.variable}`}
    />
  )
}
