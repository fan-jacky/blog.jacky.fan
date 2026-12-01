import type { CollectionConfig } from 'payload'

const Users: CollectionConfig = {
  slug: 'users',
  auth: {
    useAPIKey: true,
    cookies: {
      sameSite: 'Lax',
      // Sent over HTTPS only. The public entry is HTTPS (Cloudflare terminates
      // TLS) and the plain-HTTP hop to the container is internal, so production
      // must set this. Local dev runs over http://localhost:4101, where a Secure
      // cookie would never be stored.
      secure: process.env.NODE_ENV === 'production',
    },
  },
  admin: {
    useAsTitle: 'email',
  },
  fields: [
    {
      name: 'name',
      type: 'text',
      label: 'Display Name',
    },
    {
      name: 'role',
      type: 'select',
      options: [
        { label: 'Admin', value: 'admin' },
        { label: 'Editor', value: 'editor' },
      ],
      defaultValue: 'editor',
      required: true,
      admin: {
        position: 'sidebar',
      },
    },
  ],
}

export default Users
