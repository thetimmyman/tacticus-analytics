import { Metadata } from 'next'
import { NavigationServer } from '@/app/components/NavigationServer'
import { getAuthUser } from '@/app/lib/auth'
import { FAQSchema } from '@/app/components/SEO/FAQSchema'
import { BreadcrumbStructuredData } from '@/app/components/StructuredData'
import FAQDirectory from './FAQDirectory'

export const metadata: Metadata = {
  title: 'FAQ - Tacticus Analytics | Frequently Asked Questions',
  description:
    'Get answers to common questions about using Tacticus Analytics for Warhammer 40,000: Tacticus guild raids. Learn about token tracking, performance metrics, API keys, and more.',
  keywords:
    'tacticus analytics faq, tacticus help, guild raid questions, token tracking help, api key setup, performance metrics guide',
  alternates: {
    canonical: '/faq'
  },
  openGraph: {
    title: 'FAQ - Tacticus Analytics',
    description:
      'Get answers to common questions about using Tacticus Analytics for guild raid analytics',
    images: ['/faq/og']
  },
  twitter: {
    card: 'summary_large_image',
    title: 'FAQ - Tacticus Analytics',
    description:
      'Get answers to common questions about using Tacticus Analytics for guild raid analytics',
    images: ['/faq/og']
  }
}

export default async function FAQ() {
  const authData = await getAuthUser()

  return (
    <>
      <FAQSchema />
      <NavigationServer user={authData?.user} profile={authData?.profile} />
      <BreadcrumbStructuredData
        items={[
          { name: 'Home', url: 'https://www.tacticusanalytics.com/' },
          { name: 'FAQ', url: 'https://www.tacticusanalytics.com/faq' }
        ]}
      />
      <FAQDirectory />
    </>
  )
}
