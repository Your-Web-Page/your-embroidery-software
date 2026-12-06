import type { CollectionConfig } from 'payload'

/**
 * Yes accounts. The first account created on a new server is the
 * administrator; after that anyone can create their own account from the
 * editor's sign-up screen, and each account sees only its own saved designs.
 */
export const Users: CollectionConfig = {
  slug: 'users',
  auth: {
    tokenExpiration: 60 * 60 * 24 * 30,
  },
  admin: {
    useAsTitle: 'email',
    defaultColumns: ['email', 'name', 'role', 'updatedAt'],
    group: 'Yes',
  },
  access: {
    read: ({ req }) =>
      req.user?.role === 'admin' ? true : req.user ? { id: { equals: req.user.id } } : false,
    // The editor's sign-up screen creates accounts through this REST endpoint.
    // The beforeChange hook pins a new account's role, so a request cannot make
    // itself an administrator; only the first account on a server gets that.
    create: () => true,
    update: ({ req }) =>
      req.user?.role === 'admin' ? true : req.user ? { id: { equals: req.user.id } } : false,
    delete: ({ req }) => req.user?.role === 'admin',
  },
  fields: [
    {
      name: 'name',
      type: 'text',
      admin: { description: 'Shown in the admin panel; optional.' },
    },
    {
      name: 'role',
      type: 'select',
      required: true,
      defaultValue: 'user',
      saveToJWT: true,
      options: [
        { label: 'Administrator', value: 'admin' },
        { label: 'Designer', value: 'user' },
      ],
      admin: {
        description: 'Administrators can create accounts and see every saved design.',
        position: 'sidebar',
      },
    },
  ],
  hooks: {
    beforeChange: [
      async ({ data, operation, req }) => {
        // the account made on a fresh install owns the admin panel
        if (operation === 'create') {
          const { totalDocs } = await req.payload.count({ collection: 'users' })
          if (totalDocs === 0) data.role = 'admin'
          else if (req.user?.role !== 'admin') data.role = 'user'
        }
        // a designer can edit their own name and password, not promote
        // themselves: the role comes from an administrator's request only
        if (operation === 'update' && req.user && req.user.role !== 'admin') delete data.role
        return data
      },
    ],
    // Two first sign-ups can both see an empty users table before either
    // insert lands. Keep the oldest as the administrator and put any other
    // account created by the public endpoint back to designer. A CMS
    // administrator creating an account has req.user set and is left alone.
    afterChange: [
      async ({ doc, operation, req }) => {
        if (operation !== 'create' || req.user) return doc
        const { docs } = await req.payload.find({
          collection: 'users',
          where: { role: { equals: 'admin' } },
          sort: 'createdAt',
          limit: 100,
          depth: 0,
        })
        if (docs.length < 2) return doc
        const [keeper, ...extra] = docs
        let demoted = false
        for (const user of extra) {
          if (user.id === keeper.id) continue
          await req.payload.update({
            collection: 'users',
            id: user.id,
            data: { role: 'user' },
            overrideAccess: true,
          })
          if (user.id === doc.id) demoted = true
        }
        return demoted ? { ...doc, role: 'user' } : doc
      },
    ],
  },
}
