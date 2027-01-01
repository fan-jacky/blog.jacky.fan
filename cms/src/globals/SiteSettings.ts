import type { GlobalConfig } from 'payload'
import { revalidateSiteSettingsAfterChange } from '../hooks/revalidateSite'

const SiteSettings: GlobalConfig = {
  slug: 'site_settings',
  label: 'Site Settings',
  access: {
    read: () => true,
  },
  hooks: {
    // Nav/footer/home-about copy is rendered on every page.
    afterChange: [revalidateSiteSettingsAfterChange],
  },
  fields: [
    {
      name: 'navLinks',
      type: 'array',
      label: 'Navigation Links',
      labels: {
        singular: 'Link',
        plural: 'Links',
      },
      fields: [
        {
          name: 'label',
          type: 'text',
          label: 'Label',
          required: true,
        },
        {
          name: 'linkType',
          type: 'select',
          label: 'Link Type',
          options: [
            { label: 'Internal Page', value: 'internal' },
            { label: 'External URL', value: 'external' },
          ],
          defaultValue: 'internal',
          required: true,
        },
        {
          name: 'internalPath',
          type: 'text',
          label: 'Path',
          admin: {
            description: 'e.g. /about, /articles',
            condition: (_data, siblingData) => siblingData?.linkType === 'internal',
          },
        },
        {
          name: 'externalUrl',
          type: 'text',
          label: 'URL',
          admin: {
            description: 'e.g. https://github.com/redfrogsss',
            condition: (_data, siblingData) => siblingData?.linkType === 'external',
          },
        },
      ],
    },
    {
      name: 'footerCopyright',
      type: 'text',
      label: 'Footer Copyright Text',
      defaultValue: '© 2023–2026 Jacky FAN — Hong Kong',
    },
    {
      name: 'footerLinks',
      type: 'array',
      label: 'Footer Links',
      labels: {
        singular: 'Link',
        plural: 'Links',
      },
      fields: [
        {
          name: 'label',
          type: 'text',
          label: 'Label',
          required: true,
        },
        {
          name: 'linkType',
          type: 'select',
          label: 'Link Type',
          options: [
            { label: 'Internal Page', value: 'internal' },
            { label: 'External URL', value: 'external' },
          ],
          defaultValue: 'external',
          required: true,
        },
        {
          name: 'internalPath',
          type: 'text',
          label: 'Path',
          admin: {
            condition: (_data, siblingData) => siblingData?.linkType === 'internal',
          },
        },
        {
          name: 'externalUrl',
          type: 'text',
          label: 'URL',
          admin: {
            condition: (_data, siblingData) => siblingData?.linkType === 'external',
          },
        },
      ],
    },
    {
      name: 'homeAbout',
      type: 'group',
      label: 'Homepage About Section',
      fields: [
        {
          name: 'title',
          type: 'text',
          label: 'Title',
          defaultValue: "Hi, I'm Jacky",
        },
        {
          name: 'body',
          type: 'textarea',
          label: 'Body Text',
          defaultValue: 'A frontend developer based in Hong Kong. I write about web development, dev tooling, self-hosting, and the occasional hardware experiment.',
        },
        {
          name: 'linkText',
          type: 'text',
          label: 'Link Text',
          defaultValue: 'More about me →',
        },
        {
          name: 'linkUrl',
          type: 'text',
          label: 'Link URL',
          defaultValue: '/about',
        },
      ],
    },
    {
      name: 'rssPopover',
      type: 'group',
      label: 'RSS Subscribe Popover',
      fields: [
        {
          name: 'title',
          type: 'text',
          label: 'Heading',
          defaultValue: 'Subscribe via RSS',
        },
        {
          name: 'description',
          type: 'textarea',
          label: 'Description',
          defaultValue: 'Paste this feed URL into any RSS reader to follow new articles automatically.',
        },
        {
          name: 'feedUrl',
          type: 'text',
          label: 'Feed URL',
          defaultValue: 'https://blog.jacky.fan/rss.xml',
          admin: {
            description: 'Canonical RSS feed URL shown in the copy input.',
          },
        },
        {
          name: 'readerLinks',
          type: 'array',
          label: 'Quick-Open Links',
          labels: {
            singular: 'Link',
            plural: 'Links',
          },
          admin: {
            description: 'Leave empty to use the default Feedly, Inoreader, and Raw XML links.',
          },
          fields: [
            {
              name: 'label',
              type: 'text',
              label: 'Label',
              required: true,
            },
            {
              name: 'url',
              type: 'text',
              label: 'URL',
              required: true,
              admin: {
                description: 'Absolute https:// URL or site-relative path (e.g. /rss.xml).',
              },
            },
          ],
        },
        {
          name: 'footerText',
          type: 'text',
          label: 'Footer Helper Text',
          defaultValue: 'New to RSS?',
        },
        {
          name: 'learnMoreLabel',
          type: 'text',
          label: 'Learn More Link Label',
          defaultValue: 'Learn how feeds work →',
        },
        {
          name: 'learnMoreUrl',
          type: 'text',
          label: 'Learn More Link URL',
          defaultValue: 'https://aboutfeeds.com',
        },
      ],
    },
  ],
}

export default SiteSettings
