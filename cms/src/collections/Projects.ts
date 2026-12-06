import path from 'node:path'
import type { CollectionConfig } from 'payload'

const mediaDir = process.env.MEDIA_DIR || path.resolve(process.cwd(), 'media')

/**
 * A saved `.yes` project. The JSON file is the upload, kept in Payload's own
 * folder on the server (MEDIA_DIR) and moved there by Payload; the database
 * holds the owner and the searchable details. Payload's file route checks the
 * access rules before it serves the file, and the editor downloads it with the
 * signed-in user's token.
 */
export const Projects: CollectionConfig = {
  slug: 'projects',
  labels: { singular: 'Saved design', plural: 'Saved designs' },
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'designName', 'filesize', 'updatedAt'],
    group: 'Yes',
    description: 'Projects saved from Yes. The file is kept in the server’s media folder.',
  },
  upload: {
    staticDir: mediaDir,
    // .yes is JSON; Payload reads the type from the extension, which browsers
    // and servers report as text/plain, so all three are accepted.
    mimeTypes: ['application/json', 'application/octet-stream', 'text/plain', 'application/zip'],
    filesRequiredOnCreate: true,
  },
  access: {
    read: ({ req }) =>
      req.user?.role === 'admin' ? true : req.user ? { owner: { equals: req.user.id } } : false,
    create: ({ req }) => !!req.user,
    update: ({ req }) =>
      req.user?.role === 'admin' ? true : req.user ? { owner: { equals: req.user.id } } : false,
    delete: ({ req }) =>
      req.user?.role === 'admin' ? true : req.user ? { owner: { equals: req.user.id } } : false,
  },
  hooks: {
    beforeValidate: [
      ({ data, operation, req }) => {
        // the owner is the signed-in account, never a value a designer sends;
        // an administrator may create for, or move a record to, another owner
        if (data && req.user) {
          if (operation === 'create') {
            if (req.user.role !== 'admin' || !data.owner) data.owner = req.user.id
          } else if (req.user.role !== 'admin') data.owner = req.user.id
        }
        return data
      },
    ],
  },
  fields: [
    {
      name: 'title',
      type: 'text',
      required: true,
      index: true,
      admin: { description: 'What the design is called in Yes Cloud.' },
    },
    {
      name: 'owner',
      type: 'relationship',
      relationTo: 'users',
      // deleting an account should keep its designs rather than fail; the
      // database clears the owner, and an administrator can reassign them
      required: false,
      index: true,
      admin: { position: 'sidebar', description: 'The account that saved this design.' },
    },
    {
      name: 'designName',
      type: 'text',
      admin: { description: "The design's own name, kept for reference." },
    },
    {
      name: 'appVersion',
      type: 'text',
      admin: { position: 'sidebar' },
    },
    {
      name: 'notes',
      type: 'textarea',
      admin: { description: 'Optional notes for this saved design.' },
    },
  ],
}
