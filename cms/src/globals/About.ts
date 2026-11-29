import type { GlobalConfig } from 'payload'
import { revalidateAboutAfterChange } from '../hooks/revalidateSite'

const About: GlobalConfig = {
  slug: 'about',
  label: 'About Page',
  access: {
    read: () => true,
  },
  hooks: {
    afterChange: [revalidateAboutAfterChange],
  },
  fields: [
    {
      name: 'body',
      type: 'richText',
      label: 'Body',
      required: true,
    },
  ],
}

export default About
