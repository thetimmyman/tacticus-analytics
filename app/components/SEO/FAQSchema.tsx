import { topics } from '@/app/(public)/faq/questions'
export function FAQSchema() {
  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: topics.flatMap((topic) =>
      topic.items
        .filter((item) => item.featured)
        .map((item) => ({
          '@type': 'Question',
          name: item.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: [
              item.answer,
              ...(item.paragraphs ?? []),
              ...(item.bullets ?? []),
              ...(item.steps ?? [])
            ].join(' ')
          }
        }))
    )
  }
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(faqSchema).replace(/</g, '\\u003c')
      }}
    />
  )
}
