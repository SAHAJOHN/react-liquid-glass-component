import type { Metadata } from 'next'
import ComponentKitPage from '@/components/component-kit/kit-page'

export const metadata: Metadata = {
  title: 'Component Kit — React Liquid Glass Component',
  description:
    'Live catalog of the homepage glass components: Liquid Glass, glass buttons, Switch, SegmentedControl, Navbar and TabBar with props and code.',
}

export default function ComponentsPage() {
  return <ComponentKitPage />
}
