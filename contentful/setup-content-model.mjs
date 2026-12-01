/**
 * Builds the Field Report v1 content model from field-report-contentful-plan.md.
 *
 * Placement (1.9.0): Functional areas, Publish to and Publication date are added
 * beside the old Community links and Show on, which stay until both sites read the
 * new fields. migrate-places.mjs fills the new fields on existing entries.
 *
 * - Creates the target environment (from master) if it doesn't exist. Never runs against master.
 * - Idempotent: safe to re-run; existing content types are updated in place.
 * - Creates the content types below: person, community, topicCategory, topic, mdTake,
 *   fieldReport, playbookCallout, playbook, siteFeature, summitLibrary, summitTalk,
 *   dispatchIssue.
 * - Configures the Field Report editor with 5 tabs: Basics, Standard Report,
 *   Newsletter Version, Variations, SEO.
 *
 * SEO (2.2.0): optional seoTitle, metaDescription and focusKeyword on fieldReport.
 *
 * Dispatch: personalReports on fieldReport, and the dispatchIssue type (one per Network
 * and cycle). Apply just these with --only fieldReport,dispatchIssue.
 *
 * Usage: node --env-file=../../.env.contentful setup-content-model.mjs [--only fieldReport]
 *   --only applies just the named content types (comma-separated) and leaves the rest alone.
 * Reads CONTENTFUL_SPACE_ID, CONTENTFUL_MANAGEMENT_TOKEN, CONTENTFUL_ENVIRONMENT from .env
 */
import 'dotenv/config'
import { createClient } from 'contentful-management'
import { AUDIENCES, BOARDS, NETWORKS, PLACES } from './places.mjs'

const spaceId = process.env.CONTENTFUL_SPACE_ID
const accessToken = process.env.CONTENTFUL_MANAGEMENT_TOKEN
const environmentId = process.env.CONTENTFUL_ENVIRONMENT

if (!spaceId || !accessToken || !environmentId) {
  console.error('Missing CONTENTFUL_SPACE_ID, CONTENTFUL_MANAGEMENT_TOKEN, or CONTENTFUL_ENVIRONMENT in .env')
  process.exit(1)
}
if (environmentId === 'master') {
  console.error('Refusing to run against the master environment. Set CONTENTFUL_ENVIRONMENT to a dev environment (e.g. field-report).')
  process.exit(1)
}

const client = createClient(
  { accessToken },
  { type: 'plain', defaults: { spaceId, environmentId } }
)

// ---------- field helpers ----------
const base = { localized: false, required: false, disabled: false, omitted: false, validations: [] }
const symbol = (id, name, extra = {}) => ({ ...base, id, name, type: 'Symbol', ...extra })
const longText = (id, name, extra = {}) => ({ ...base, id, name, type: 'Text', ...extra })
const richText = (id, name, extra = {}) => ({ ...base, id, name, type: 'RichText', ...extra })
const assetLink = (id, name, extra = {}) => ({ ...base, id, name, type: 'Link', linkType: 'Asset', ...extra })
const entryLink = (id, name, types, extra = {}) => ({
  ...base, id, name, type: 'Link', linkType: 'Entry',
  validations: [{ linkContentType: types }], ...extra,
})
const entryLinks = (id, name, types, extra = {}) => ({
  ...base, id, name, type: 'Array',
  items: { type: 'Link', linkType: 'Entry', validations: [{ linkContentType: types }] },
  ...extra,
})
const assetLinks = (id, name, extra = {}) => ({
  ...base, id, name, type: 'Array',
  items: { type: 'Link', linkType: 'Asset', validations: [] },
  ...extra,
})
const boolean = (id, name, extra = {}) => ({ ...base, id, name, type: 'Boolean', ...extra })
const integer = (id, name, extra = {}) => ({ ...base, id, name, type: 'Integer', ...extra })
const date = (id, name, extra = {}) => ({ ...base, id, name, type: 'Date', ...extra })
const checkboxes = (id, name, values, extra = {}) => ({
  ...base, id, name, type: 'Array',
  items: { type: 'Symbol', validations: [{ in: values }] },
  ...extra,
})
const url = (id, name, extra = {}) => ({
  ...base, id, name, type: 'Symbol',
  validations: [{ regexp: { pattern: '^(https?://|/).+', flags: 'i' } }],
  ...extra,
})

// The old "Show on" values. Superseded by Publish to; kept until both sites read it.
const CHANNELS = ['Member Center', 'Public website']

// Practice-area keys shared with the Member Center (Network practice_area) and the website (data-area).
const PRACTICE_AREAS = ['human-resources', 'marketing', 'manufacturing', 'technology', 'finance']

const TAKEAWAY_RT_VALIDATIONS = [
  { enabledMarks: ['bold', 'italic'], message: 'Only bold and italic are allowed in takeaways.' },
  { enabledNodeTypes: ['ordered-list', 'list-item'], message: 'Takeaways are a numbered list.' },
]

// Member resources: free text, bullets and links after the takeaways. Shown only to Board Members and above.
const MEMBER_RESOURCES_RT_VALIDATIONS = [
  { enabledMarks: ['bold', 'italic'], message: 'Only bold and italic are allowed in member resources.' },
  { enabledNodeTypes: ['unordered-list', 'ordered-list', 'list-item', 'hyperlink'], message: 'Use paragraphs, lists and links.' },
]

// A playbook body: chapters (H2), subsections (H3), lists, quotes, links, and
// Playbook Callout embeds. No H1 (the title is the H1), no tables or images inline.
// Kinds of box a writer can embed in a playbook body.
const CALLOUT_KINDS = ['Stat', 'Checklist', 'Checkpoint', 'Note', 'Table', 'Layers']

const PLAYBOOK_RT_VALIDATIONS = [
  {
    enabledNodeTypes: ['heading-2', 'heading-3', 'ordered-list', 'unordered-list', 'blockquote', 'hr', 'hyperlink', 'embedded-entry-block'],
    message: 'Use Heading 2 for chapters and Heading 3 for subsections; embed only Playbook Callouts.',
  },
  { nodes: { 'embedded-entry-block': [{ linkContentType: ['playbookCallout'], message: 'Only Playbook Callouts can be embedded.' }] } },
]

// ---------- content type definitions ----------
const contentTypes = [
  {
    id: 'person',
    data: {
      name: 'Person',
      description: 'Authors, Membership Directors, Council Directors, and other attributed contributors.',
      displayField: 'name',
      fields: [
        symbol('name', 'Name', { required: true }),
        symbol('role', 'Role'),
        symbol('organization', 'Organization'),
        longText('biography', 'Biography'),
        assetLink('headshot', 'Headshot'),
        assetLink('hedcut', 'Hedcut'),
        url('linkedin', 'LinkedIn URL'),
      ],
    },
  },
  {
    id: 'community',
    data: {
      name: 'Community',
      description: 'Board branding and boilerplate. Supplies the About the Board and Assemble section.',
      displayField: 'name',
      fields: [
        symbol('name', 'Name', { required: true }),
        symbol('shortName', 'Short name'),
        symbol('slug', 'Slug', { validations: [{ unique: true }] }),
        symbol('practiceArea', 'Practice area', { validations: [{ in: PRACTICE_AREAS }] }),
        {
          ...base, id: 'memberCenterGroups', name: 'Member Center groups', type: 'Array',
          items: { type: 'Symbol', validations: [{ regexp: { pattern: '^[a-z0-9-]+$' } }] },
        },
        assetLink('logo', 'Logo'),
        longText('boilerplate', 'Boilerplate'),
      ],
    },
    controls: [
      { fieldId: 'practiceArea', widgetId: 'dropdown', settings: { helpText: 'The Assemble practice this community belongs to. Same keys as the Member Center Network practice_area and the website’s data-area: human-resources (Human Resources), manufacturing (Supply Chain & Manufacturing), marketing (Marketing & Communications), technology (Data & Technology), finance (Finance & Legal).' } },
      { fieldId: 'memberCenterGroups', widgetId: 'tagEditor', settings: { helpText: 'The Member Center BuddyPress group slug(s) for this community, e.g. learning-development. ESG uses two (esg-csr, esg-csr-sustainability). Leave blank for councils that have no Member Center group.' } },
    ],
  },
  {
    id: 'topicCategory',
    data: {
      name: 'Topic Category',
      description: 'A row of a Board’s Terrain Map (the Assemble Content Tag Taxonomy workbook). Each belongs to one community and groups that community’s topics.',
      displayField: 'name',
      fields: [
        symbol('name', 'Name', { required: true }),
        symbol('slug', 'Slug', { required: true, validations: [{ unique: true }, { regexp: { pattern: '^[a-z0-9-]+$' } }] }),
        entryLink('community', 'Community', ['community'], { required: true }),
        integer('position', 'Position', { validations: [{ range: { min: 1, max: 99 } }] }),
      ],
    },
    controls: [
      { fieldId: 'slug', widgetId: 'singleLine', settings: { helpText: 'Community short name plus the category, e.g. ldb-l-and-d-strategy. Permanent once used.' } },
      { fieldId: 'position', widgetId: 'numberEditor', settings: { helpText: 'Order of this row in the Board’s Terrain Map, 1 first.' } },
    ],
  },
  {
    id: 'topic',
    data: {
      name: 'Topic',
      description: 'Closed topic vocabulary from the Assemble Content Tag Taxonomy workbook, the same list the Member Center content-topic taxonomy uses. Topics answer “what is this about”; communities answer “who is it for”.',
      displayField: 'name',
      fields: [
        symbol('name', 'Name', { required: true }),
        symbol('slug', 'Slug', { required: true, validations: [{ unique: true }, { regexp: { pattern: '^[a-z0-9-]+$' } }] }),
        longText('description', 'What it covers'),
        entryLinks('categories', 'Categories', ['topicCategory'], { validations: [{ size: { min: 1 } }] }),
      ],
    },
    controls: [
      { fieldId: 'slug', widgetId: 'singleLine', settings: { helpText: 'Must match the Member Center content-topic slug exactly. Slugs are permanent: never rename one that content uses. Retire it and add a new topic instead.' } },
      { fieldId: 'categories', widgetId: 'entryLinksEditor', settings: { helpText: 'The Terrain Map row(s) this topic sits in. A topic shared by several Boards has one category per Board; it is never duplicated.' } },
    ],
  },
  {
    id: 'mdTake',
    data: {
      name: 'MD Take',
      description: 'One attributed Story in Brief block. A Field Report can have more than one.',
      displayField: 'internalTitle',
      fields: [
        symbol('internalTitle', 'Internal title', { required: true }),
        entryLink('speaker', 'Speaker', ['person'], { required: true }),
        longText('fullTake', 'Full take', { required: true }),
        longText('newsletterTake', 'Newsletter take'),
      ],
    },
    controls: [
      { fieldId: 'fullTake', widgetId: 'multipleLine', settings: { helpText: 'Standard 2–4 sentence Story in Brief.' } },
      { fieldId: 'newsletterTake', widgetId: 'multipleLine', settings: { helpText: 'Optional compressed 1–3 sentence version, rendered at the end of the newsletter as “[First name]’s Notes.”' } },
    ],
  },
  {
    id: 'fieldReport',
    data: {
      name: 'Field Report',
      description: 'The canonical Field Report. Audience views (Public, Council glance, etc.) and social are derived — only the newsletter has its own compression fields.',
      displayField: 'internalTitle',
      fields: [
        // Basics
        symbol('internalTitle', 'Internal title', { required: true }),
        symbol('headline', 'Headline', { required: true }),
        symbol('slug', 'Slug', { validations: [{ unique: true }] }),
        symbol('sourceLine', 'Source line'),
        checkboxes('functionalAreas', 'Functional areas', BOARDS),
        entryLinks('topics', 'Topics', ['topic']),
        entryLink('author', 'Author', ['person']),
        assetLink('featuredImage', 'Featured image'),
        // Lives on the report, not the asset: one archive photo carries a different caption on each report.
        longText('featuredImageCaption', 'Featured image caption'),
        symbol('featuredImageCredit', 'Featured image credit'),
        checkboxes('publishTo', 'Publish to', PLACES),
        checkboxes('availableTo', 'Who can read it', AUDIENCES),
        date('publishDate', 'Publication date'),
        // Superseded by Functional areas and Publish to; removed once both sites read those.
        entryLink('primaryCommunity', 'Community (old: use Functional areas)', ['community']),
        entryLinks('additionalCommunities', 'Additional communities (old: use Functional areas)', ['community']),
        checkboxes('showOn', 'Show on (old: use Publish to)', CHANNELS),
        // Promotion. Drives the homepage stream and the Peer Intelligence
        // carousel on the website; nothing else reads these.
        boolean('featured', 'Featured'),
        integer('featuredRank', 'Featured rank', { validations: [{ range: { min: 1, max: 99 } }] }),
        // Read only by the Member Center's Dispatch builder.
        symbol('personalReports', 'In personal reports', { validations: [{ in: ['Include', 'Exclude'] }], defaultValue: { 'en-US': 'Include' } }),
        // Standard report
        // Optional since 2026-11-16 (Cale): benchmark Field Reports have no Story in Brief. An empty list renders nothing.
        entryLinks('mdTakes', 'MD Takes', ['mdTake']),
        symbol('pickingUpSubhead', 'Picking Up the Story subhead'),
        richText('pickingUpBody', 'Picking Up the Story body'),
        assetLinks('charts', 'Charts'),
        longText('pullquote', 'Pullquote'),
        symbol('focusSubhead', 'Focus of the Discussion subhead'),
        richText('focusBody', 'Focus of the Discussion body'),
        richText('takeawaysStandard', 'Key Takeaways (Standard)', { validations: TAKEAWAY_RT_VALIDATIONS }),
        richText('memberResources', 'Member resources (Board Members and above only)', { validations: MEMBER_RESOURCES_RT_VALIDATIONS }),
        // Newsletter version
        longText('newsletterSetup', 'Newsletter setup'),
        richText('newsletterFocus', 'Newsletter focus'),
        assetLink('newsletterImage', 'Newsletter image'),
        richText('takeawaysNewsletter', 'Key Takeaways (Newsletter)', { validations: TAKEAWAY_RT_VALIDATIONS }),
        symbol('recordingUrl', 'Recording URL', {
          validations: [{ regexp: { pattern: '^https?://.+', flags: 'i' } }],
        }),
        // Variations
        longText('takeawaysShort', 'Key Takeaways (Short)'),
        longText('socialCopyOverride', 'Social copy override'),
        // Search. Optional; blank falls back to the headline and the excerpt.
        symbol('seoTitle', 'SEO title', { validations: [{ size: { max: 60 } }] }),
        symbol('metaDescription', 'Meta description', { validations: [{ size: { max: 160 } }] }),
        symbol('focusKeyword', 'Focus keyword', { validations: [{ size: { max: 80 } }] }),
      ],
    },
    controls: [
      { fieldId: 'slug', widgetId: 'slugEditor', settings: { trackingFieldId: 'headline' } },
      { fieldId: 'sourceLine', widgetId: 'singleLine', settings: { helpText: 'Final formatted source line, e.g. “From the March 2026 AEO Board discussion.”' } },
      { fieldId: 'featuredImageCaption', widgetId: 'multipleLine', settings: { helpText: '“About this photo”: a short true story about the featured image (about 50 words) that ties it to the report. Leave blank for charts and design-team images.' } },
      { fieldId: 'featuredImageCredit', widgetId: 'singleLine', settings: { helpText: 'Source line for the featured image, e.g. “Lewis Hine, 1933. National Archives, NAID 532685”. Leave blank for our own charts and images.' } },
      { fieldId: 'functionalAreas', widgetId: 'checkbox', settings: { helpText: 'The Boards this report is about. Practice area, and so colour, comes from these. Who sees the report is set by Publish to, not here.' } },
      { fieldId: 'publishTo', widgetId: 'checkbox', settings: { helpText: 'Where this report appears: the Assemble Site and each Network, Board or Council. Untick a place to take the report off it. A Network only gets what is ticked for it.' } },
      { fieldId: 'availableTo', widgetId: 'checkbox', settings: { helpText: 'Who can read the full report in the places above. Board Chairs count as Board Members; Council Members count as Board Members but never see Board-Chair-only reports. On the Assemble Site, Public readers get the free-read version.' } },
      { fieldId: 'publishDate', widgetId: 'datePicker', settings: { format: 'dateonly', helpText: 'The date the report is filed under. Leave blank to use the discussion date in the source line, else the first publish date. Use Contentful scheduling to publish later.' } },
      { fieldId: 'primaryCommunity', widgetId: 'entryLinkEditor', settings: { helpText: 'Old field. Use Functional areas instead.' } },
      { fieldId: 'additionalCommunities', widgetId: 'entryLinksEditor', settings: { helpText: 'Old field. Use Functional areas instead.' } },
      { fieldId: 'showOn', widgetId: 'checkbox', settings: { helpText: 'Old field. Use Publish to instead; it wins when both are set.' } },
      { fieldId: 'topics', widgetId: 'entryLinksEditor', settings: { helpText: 'One to four topics, chosen from the topics offered in this report’s functional areas.' } },
      { fieldId: 'featured', widgetId: 'boolean', settings: { helpText: 'Promote this report to the front of the homepage stream and the Peer Intelligence carousel. Gating is unaffected — a featured report that a visitor cannot open still shows only its card.' } },
      { fieldId: 'featuredRank', widgetId: 'numberEditor', settings: { helpText: 'Order among featured reports, 1 first. Leave blank and it falls in by date behind the ranked ones.' } },
      { fieldId: 'personalReports', widgetId: 'dropdown', settings: { helpText: 'Whether this report can be picked for members’ personal Dispatch in the Networks it is published to. Exclude keeps it out; it still shows everywhere else.' } },
      { fieldId: 'mdTakes', widgetId: 'entryLinksEditor', settings: { helpText: 'Story in Brief blocks, in display order. Optional: leave empty for a report with no Story in Brief, such as a benchmark report.' } },
      { fieldId: 'charts', widgetId: 'assetLinksEditor', settings: { helpText: 'Static chart images in narrative order. Use the asset title for the chart name and the asset description for alt text or a source note.' } },
      { fieldId: 'pullquote', widgetId: 'multipleLine', settings: { helpText: 'Anonymous peer quote. Pullquotes from confidential member discussions must be anonymized — no attribution field.' } },
      { fieldId: 'takeawaysStandard', widgetId: 'richTextEditor', settings: { helpText: 'Numbered list of three to six takeaways. Bold each action-oriented lead, then the 3–5 sentence explanation.' } },
      { fieldId: 'memberResources', widgetId: 'richTextEditor', settings: { helpText: 'Optional. Links, decks, recordings and notes for members: paragraphs, bullets and links. Shown after the takeaways ONLY to Board Members, Board Chairs and Council Chairs. Never shown to Network Members, free accounts or the public, and never used in excerpts, social copy or the newsletter.' } },
      { fieldId: 'newsletterSetup', widgetId: 'multipleLine', settings: { helpText: 'Compressed Picking Up the Story for the newsletter.' } },
      { fieldId: 'newsletterImage', widgetId: 'assetLinkEditor', settings: { helpText: 'Single image for the newsletter — typically one of the charts already included in the standard Field Report.' } },
      { fieldId: 'takeawaysNewsletter', widgetId: 'richTextEditor', settings: { helpText: 'Numbered list of four compressed takeaways — bold lead, then no more than two sentences.' } },
      { fieldId: 'takeawaysShort', widgetId: 'multipleLine', settings: { helpText: 'Headline-only takeaways (one per line), used for the Council Chair at-a-glance view.' } },
      { fieldId: 'recordingUrl', widgetId: 'urlEditor', settings: { helpText: 'Newsletter-only recording link.' } },
      { fieldId: 'socialCopyOverride', widgetId: 'multipleLine', settings: { helpText: 'Leave blank to use Picking Up the Story as the source for social copy. Enter custom copy only when the report needs a more tailored social treatment.' } },
      { fieldId: 'seoTitle', widgetId: 'singleLine', settings: { helpText: 'The title search engines show, 60 characters at most (longer ones are cut off in results). Put the focus keyword near the front. Leave blank to use the headline.' } },
      { fieldId: 'metaDescription', widgetId: 'singleLine', settings: { helpText: 'The summary under the title in search results: about 150 characters, 160 at most. Say what peers found and why it matters, and use the focus keyword once. Leave blank to use the newsletter setup or the opening of Picking Up the Story.' } },
      { fieldId: 'focusKeyword', widgetId: 'singleLine', settings: { helpText: 'The one search phrase this report should rank for, lowercase, e.g. “employee experience strategy”. Pick from the Keyword Constitution where one fits. Not shown on the page.' } },
    ],
    tabs: [
      { groupId: 'basics', name: 'Basics', fields: ['internalTitle', 'headline', 'slug', 'sourceLine', 'functionalAreas', 'topics', 'author', 'featuredImage', 'featuredImageCaption', 'featuredImageCredit', 'publishTo', 'availableTo', 'publishDate', 'featured', 'featuredRank', 'personalReports', 'primaryCommunity', 'additionalCommunities', 'showOn'] },
      { groupId: 'standardReport', name: 'Standard Report', fields: ['mdTakes', 'pickingUpSubhead', 'pickingUpBody', 'charts', 'pullquote', 'focusSubhead', 'focusBody', 'takeawaysStandard', 'memberResources'] },
      { groupId: 'newsletterVersion', name: 'Newsletter Version', fields: ['newsletterSetup', 'newsletterFocus', 'newsletterImage', 'takeawaysNewsletter', 'recordingUrl'] },
      { groupId: 'variations', name: 'Variations', fields: ['takeawaysShort', 'socialCopyOverride'] },
      { groupId: 'seo', name: 'SEO', fields: ['seoTitle', 'metaDescription', 'focusKeyword'] },
    ],
  },
  {
    id: 'playbookCallout',
    data: {
      name: 'Playbook Callout',
      description: 'A box placed inside a playbook body (Insert → Embed entry): a pull-stat, a checklist, a “good looks like” checkpoint, a note to managers, a two-column table, or the “How the guidance layers” list. The site decides the look; the writer decides the position.',
      displayField: 'internalTitle',
      fields: [
        symbol('internalTitle', 'Internal title', { required: true }),
        symbol('kind', 'Kind', { required: true, validations: [{ in: CALLOUT_KINDS }] }),
        symbol('label', 'Label'),
        symbol('tag', 'Tag'),
        symbol('stat', 'Stat'),
        longText('text', 'Text'),
        { ...base, id: 'items', name: 'Items', type: 'Array', items: { type: 'Symbol', validations: [] } },
      ],
    },
    controls: [
      { fieldId: 'kind', widgetId: 'dropdown', settings: { helpText: 'Stat: a large figure and one line. Checklist: tick-box items. Checkpoint: “By day 30, good looks like” and a paragraph. Note: a bold lead and a sentence or two. Table: two columns. Layers: a short labelled list, e.g. Phase / Play / Principle.' } },
      { fieldId: 'label', widgetId: 'singleLine', settings: { helpText: 'The small heading. Checklist: e.g. Checklist. Checkpoint: e.g. By day 30, good looks like. Note: the bold lead, e.g. If the AEO lead reports to you: Table: the two column headings as First: Second. Layers: blank for “How the guidance layers”.' } },
      { fieldId: 'tag', widgetId: 'singleLine', settings: { helpText: 'Checklist only. A short tag beside the heading, e.g. Days 0–30.' } },
      { fieldId: 'stat', widgetId: 'singleLine', settings: { helpText: 'Stat only. The figure, e.g. 70%.' } },
      { fieldId: 'text', widgetId: 'multipleLine', settings: { helpText: 'Stat: the line under the figure. Checkpoint and Note: the paragraph.' } },
      { fieldId: 'items', widgetId: 'tagEditor', settings: { helpText: 'Checklist: one item each. Table and Layers: one row each, as Label: Value (split at the first colon).' } },
    ],
  },
  {
    id: 'playbook',
    data: {
      name: 'Playbook',
      description: 'A long-form guide built from peer intelligence. One body: each Heading 2 is a chapter (and a table of contents entry), each Heading 3 a subsection. A Heading 2 with a colon, e.g. “Days 0–30: Diagnose and Orient”, is a phase.',
      displayField: 'title',
      fields: [
        symbol('title', 'Title', { required: true }),
        symbol('slug', 'Slug', { required: true, validations: [{ unique: true }, { regexp: { pattern: '^[a-z0-9-]+$' } }] }),
        longText('dek', 'Dek'),
        symbol('edition', 'Edition'),
        checkboxes('functionalAreas', 'Functional areas', BOARDS),
        entryLinks('topics', 'Topics', ['topic']),
        entryLink('author', 'Author', ['person']),
        entryLink('editor', 'Editor', ['person']),
        assetLink('featuredImage', 'Featured image'),
        checkboxes('publishTo', 'Publish to', PLACES),
        checkboxes('availableTo', 'Who can read it', AUDIENCES),
        date('publishDate', 'Publication date'),
        // Superseded by Functional areas and Publish to; removed once both sites read those.
        entryLink('community', 'Community (old: use Functional areas)', ['community']),
        checkboxes('showOn', 'Show on (old: use Publish to)', CHANNELS),
        richText('body', 'Body', { validations: PLAYBOOK_RT_VALIDATIONS }),
      ],
    },
    controls: [
      { fieldId: 'slug', widgetId: 'slugEditor', settings: { trackingFieldId: 'title', helpText: 'The page address: /playbooks/<slug>/.' } },
      { fieldId: 'dek', widgetId: 'multipleLine', settings: { helpText: 'One or two sentences under the title. Also the description in search results and on cards.' } },
      { fieldId: 'edition', widgetId: 'singleLine', settings: { helpText: 'Shown under the dek, e.g. 2026 Edition.' } },
      { fieldId: 'functionalAreas', widgetId: 'checkbox', settings: { helpText: 'The Boards this playbook is about. They supply the breadcrumbs, the colour (by practice area), the About card and the featured Summit.' } },
      { fieldId: 'publishTo', widgetId: 'checkbox', settings: { helpText: 'Where this playbook appears: the Assemble Site and each Network, Board or Council.' } },
      { fieldId: 'publishDate', widgetId: 'datePicker', settings: { format: 'dateonly', helpText: 'The date the playbook is filed under. Leave blank to use the first publish date.' } },
      { fieldId: 'community', widgetId: 'entryLinkEditor', settings: { helpText: 'Old field. Use Functional areas instead.' } },
      { fieldId: 'topics', widgetId: 'entryLinksEditor', settings: { helpText: 'One to four topics from the functional areas’ categories.' } },
      { fieldId: 'author', widgetId: 'entryLinkEditor', settings: { helpText: 'Shown as “Written by”, with the bio at the foot of the playbook.' } },
      { fieldId: 'editor', widgetId: 'entryLinkEditor', settings: { helpText: 'Shown as “Edited by”. Optional.' } },
      { fieldId: 'showOn', widgetId: 'checkbox', settings: { helpText: 'Old field. Use Publish to instead; it wins when both are set.' } },
      { fieldId: 'availableTo', widgetId: 'checkbox', settings: { helpText: 'Who can read the complete playbook in the places above. On the Assemble Site, Public readers get the first chapter, then a prompt to join.' } },
      { fieldId: 'body', widgetId: 'richTextEditor', settings: { helpText: 'Heading 2 starts a chapter; Heading 3 a subsection. A line in italics straight after a Heading 3 is its subtitle. Pull-stats and the guidance list are Playbook Callout entries (Embed entry).' } },
    ],
    tabs: [
      { groupId: 'basics', name: 'Basics', fields: ['title', 'slug', 'dek', 'edition', 'functionalAreas', 'topics', 'author', 'editor', 'featuredImage', 'publishTo', 'availableTo', 'publishDate', 'community', 'showOn'] },
      { groupId: 'bodyTab', name: 'Body', fields: ['body'] },
    ],
  },
  {
    id: 'siteFeature',
    data: {
      name: 'Site Feature',
      description:
        'A promotional slot on the Assemble website that is not a Field Report — the Decision Intelligence Benchmark card on the homepage is the first one. Marketing owns these here rather than in wp-admin so the whole homepage is edited in one place.',
      displayField: 'internalTitle',
      fields: [
        symbol('internalTitle', 'Internal title', { required: true }),
        symbol('placement', 'Placement', {
          required: true,
          validations: [{ in: ['Homepage hero'] }],
        }),
        boolean('active', 'Active'),
        integer('rank', 'Rank', { validations: [{ range: { min: 1, max: 99 } }] }),
        // The lead card.
        symbol('kicker', 'Kicker'),
        symbol('badge', 'Badge'),
        symbol('headline', 'Headline', { required: true }),
        longText('blurb', 'Blurb'),
        symbol('ctaLabel', 'CTA label'),
        url('ctaUrl', 'CTA URL'),
        // The black tile beside it. Omit these and the card renders full width.
        symbol('asideLabel', 'Aside label'),
        longText('asideHeadline', 'Aside headline'),
        longText('asideBody', 'Aside body'),
        symbol('asideCtaLabel', 'Aside CTA label'),
        url('asideCtaUrl', 'Aside CTA URL'),
      ],
    },
    controls: [
      { fieldId: 'placement', widgetId: 'dropdown', settings: { helpText: 'Where on the site this feature appears. Only the homepage hero exists today.' } },
      { fieldId: 'active', widgetId: 'boolean', settings: { helpText: 'Unchecked hides the feature without unpublishing it.' } },
      { fieldId: 'rank', widgetId: 'numberEditor', settings: { helpText: 'Order when more than one feature is active in the same placement, 1 first.' } },
      { fieldId: 'kicker', widgetId: 'singleLine', settings: { helpText: 'Small label above the headline, e.g. “Featured · The Benchmark”.' } },
      { fieldId: 'badge', widgetId: 'singleLine', settings: { helpText: 'Second label on the opposite side of the card, e.g. “2026 edition”.' } },
      { fieldId: 'blurb', widgetId: 'multipleLine', settings: { helpText: 'Two or three sentences. This is the promise, not the summary.' } },
      { fieldId: 'ctaUrl', widgetId: 'singleLine', settings: { helpText: 'Absolute URL, or a site-relative path beginning with a slash.' } },
      { fieldId: 'asideLabel', widgetId: 'singleLine', settings: { helpText: 'Label on the black tile, e.g. “Why it exists”. Leave the whole aside blank to render the card full width.' } },
      { fieldId: 'asideHeadline', widgetId: 'multipleLine', settings: { helpText: 'The large line on the black tile.' } },
      { fieldId: 'asideCtaUrl', widgetId: 'singleLine', settings: { helpText: 'Absolute URL, or a site-relative path beginning with a slash.' } },
    ],
    tabs: [
      { groupId: 'placementTab', name: 'Placement', fields: ['internalTitle', 'placement', 'active', 'rank'] },
      { groupId: 'card', name: 'Card', fields: ['kicker', 'badge', 'headline', 'blurb', 'ctaLabel', 'ctaUrl'] },
      { groupId: 'aside', name: 'Aside', fields: ['asideLabel', 'asideHeadline', 'asideBody', 'asideCtaLabel', 'asideCtaUrl'] },
    ],
  },
  {
    id: 'summitLibrary',
    data: {
      name: 'Summit Library',
      description: 'One summit edition whose talks are kept for members: its card and page in the Summit talks hub. Talks link to it.',
      displayField: 'name',
      fields: [
        symbol('name', 'Name', { required: true }),
        symbol('slug', 'Slug', { required: true, validations: [{ unique: true }, { regexp: { pattern: '^[a-z0-9-]+$' } }] }),
        symbol('edition', 'Edition'),
        symbol('city', 'City'),
        date('startDate', 'Start date', { required: true }),
        date('endDate', 'End date'),
        longText('description', 'Description'),
        assetLink('image', 'Image'),
        symbol('epSummitCode', 'Executive Platforms summit code'),
      ],
    },
    controls: [
      { fieldId: 'name', widgetId: 'singleLine', settings: { helpText: 'The summit’s name without the edition, e.g. North American HR Executive Summit.' } },
      { fieldId: 'slug', widgetId: 'slugEditor', settings: { trackingFieldId: 'name', helpText: 'The library’s address: …/summit-talks/<slug>/. Include the edition and year, e.g. hr-spring-2026.' } },
      { fieldId: 'edition', widgetId: 'singleLine', settings: { helpText: 'Shown under the name, e.g. Spring Edition. Leave blank when there is one edition a year.' } },
      { fieldId: 'city', widgetId: 'singleLine', settings: { helpText: 'e.g. Palm Springs, CA.' } },
      { fieldId: 'startDate', widgetId: 'datePicker', settings: { format: 'dateonly', helpText: 'Newest libraries are listed first.' } },
      { fieldId: 'endDate', widgetId: 'datePicker', settings: { format: 'dateonly' } },
      { fieldId: 'description', widgetId: 'multipleLine', settings: { helpText: 'Two or three sentences on the card and at the top of the library page.' } },
      { fieldId: 'image', widgetId: 'assetLinkEditor', settings: { helpText: 'A 16:9 photo from the event. Its description is the alt text.' } },
      { fieldId: 'epSummitCode', widgetId: 'singleLine', settings: { helpText: 'Optional. The edition’s code in the Executive Platforms summit API, for linking to the event later.' } },
    ],
  },
  {
    id: 'summitTalk',
    data: {
      name: 'Summit Talk',
      description: 'One session from a summit, written up: the session in brief, key takeaways, the full story, the video and the transcript. Shown in the Summit talks hub where Publish to places it.',
      displayField: 'title',
      fields: [
        symbol('title', 'Headline', { required: true }),
        symbol('originalTitle', 'Original session title'),
        symbol('slug', 'Slug', { required: true, validations: [{ unique: true }, { regexp: { pattern: '^[a-z0-9-]+$' } }] }),
        entryLink('summit', 'Summit library', ['summitLibrary'], { required: true }),
        symbol('organization', 'Company'),
        longText('dek', 'Dek'),
        date('sessionStart', 'Session start', { required: true }),
        entryLinks('topics', 'Topics', ['topic']),
        entryLinks('speakers', 'Speakers', ['person']),
        longText('speakerNote', 'Speaker note'),
        entryLink('author', 'Report by', ['person']),
        checkboxes('publishTo', 'Publish to', PLACES),
        checkboxes('availableTo', 'Who can read it', AUDIENCES),
        url('videoUrl', 'Video URL'),
        longText('brief', 'The session in brief'),
        longText('keyTakeaways', 'Key takeaways'),
        longText('fullStory', 'The full story'),
        longText('transcript', 'Transcript'),
        assetLink('transcriptPdf', 'Transcript PDF'),
      ],
    },
    controls: [
      { fieldId: 'title', widgetId: 'singleLine', settings: { helpText: 'The write-up’s headline: what the company is doing, e.g. “How Volkswagen’s HR team is moving beyond carrying out finance’s restructuring decisions”.' } },
      { fieldId: 'originalTitle', widgetId: 'singleLine', settings: { helpText: 'The session’s title on the summit agenda.' } },
      { fieldId: 'slug', widgetId: 'slugEditor', settings: { trackingFieldId: 'title', helpText: 'The talk’s address: …/summit-talks/<library>/<slug>/.' } },
      { fieldId: 'summit', widgetId: 'entryLinkEditor', settings: { helpText: 'The summit edition this talk was given at.' } },
      { fieldId: 'organization', widgetId: 'singleLine', settings: { helpText: 'The speaker’s company, shown above the title, e.g. Patagonia. Use “A + B” for a joint session.' } },
      { fieldId: 'dek', widgetId: 'multipleLine', settings: { helpText: 'One sentence for lists and feeds. Leave blank to use the start of The session in brief.' } },
      { fieldId: 'sessionStart', widgetId: 'datePicker', settings: { format: 'timeZ', ampm: '12', helpText: 'When the session started. Talks are listed newest first.' } },
      { fieldId: 'topics', widgetId: 'entryLinksEditor', settings: { helpText: 'One to three topics. The first is shown as the tag; all of them rank the talk for members who follow them.' } },
      { fieldId: 'speakers', widgetId: 'entryLinksEditor', settings: { helpText: 'Person entries. Their role, organization, biography and LinkedIn URL fill the speaker cards.' } },
      { fieldId: 'speakerNote', widgetId: 'multipleLine', settings: { helpText: 'Optional. The speaker’s role at the time of the talk when it has changed, e.g. “Gerrit Spengler, then Executive Vice President … He is now …”.' } },
      { fieldId: 'author', widgetId: 'entryLinkEditor', settings: { helpText: 'Shown as “Report by”.' } },
      { fieldId: 'publishTo', widgetId: 'checkbox', settings: { helpText: 'Where this talk appears. Today only Networks show Summit talks.' } },
      { fieldId: 'availableTo', widgetId: 'checkbox', settings: { helpText: 'Who can watch and read the talk in the places above.' } },
      { fieldId: 'videoUrl', widgetId: 'singleLine', settings: { helpText: 'The YouTube link (watch, youtu.be or embed). Leave blank when there is no video.' } },
      { fieldId: 'brief', widgetId: 'multipleLine', settings: { helpText: 'One paragraph: what the session covered and why it matters, naming the speaker.' } },
      { fieldId: 'keyTakeaways', widgetId: 'multipleLine', settings: { helpText: 'Three or four things a reader should do. One per paragraph (blank line between). The first sentence is the takeaway and is shown in bold; the rest explains it.' } },
      { fieldId: 'fullStory', widgetId: 'multipleLine', settings: { helpText: 'The session as presented. Blank line between paragraphs; a paragraph starting “## ” is a section heading.' } },
      { fieldId: 'transcript', widgetId: 'multipleLine', settings: { helpText: 'The edited transcript. Blank line between paragraphs. “## Heading” starts a section; a paragraph that is only “Name — 00:04” starts a speaker’s turn. A note before the first heading (e.g. “edited for readability”) is shown in italics.' } },
      { fieldId: 'transcriptPdf', widgetId: 'assetLinkEditor', settings: { helpText: 'The transcript as a PDF, offered as a download.' } },
    ],
    tabs: [
      { groupId: 'basics', name: 'Basics', fields: ['title', 'originalTitle', 'slug', 'summit', 'organization', 'dek', 'sessionStart', 'topics', 'speakers', 'speakerNote', 'author', 'publishTo', 'availableTo'] },
      { groupId: 'writeup', name: 'Write-up', fields: ['brief', 'videoUrl', 'keyTakeaways', 'fullStory'] },
      { groupId: 'transcriptTab', name: 'Transcript', fields: ['transcript', 'transcriptPdf'] },
    ],
  },
  {
    id: 'dispatchIssue',
    data: {
      name: 'Dispatch Issue',
      description: 'One issue of a Network’s Dispatch: the note from Assemble, its author, the feature story every member gets and an optional promo. One per Network per send date; members’ own picks are added by the Member Center.',
      displayField: 'title',
      fields: [
        symbol('title', 'Title', { required: true }),
        symbol('network', 'Network', { required: true, validations: [{ in: NETWORKS }] }),
        date('cycle', 'Send date', { required: true }),
        entryLink('author', 'From', ['person'], { required: true }),
        longText('note', 'Note from Assemble', { required: true }),
        entryLink('feature', 'Feature story', ['fieldReport'], { required: true }),
        symbol('promoHeadline', 'Promo headline'),
        longText('promoText', 'Promo text'),
        url('promoLink', 'Promo link'),
      ],
    },
    controls: [
      { fieldId: 'title', widgetId: 'singleLine', settings: { helpText: 'For finding the issue in Contentful, e.g. “HR Network, December 15”. Members don’t see it.' } },
      { fieldId: 'network', widgetId: 'dropdown', settings: { helpText: 'The Network this issue goes to. Make one issue per Network per send date.' } },
      { fieldId: 'cycle', widgetId: 'datePicker', settings: { format: 'dateonly', helpText: 'The Tuesday it sends. Members’ editions are built the day before, so publish by then.' } },
      { fieldId: 'author', widgetId: 'entryLinkEditor', settings: { helpText: 'The person the note is from. Their name, role and headshot are shown with it, and the email is sent in their name.' } },
      { fieldId: 'note', widgetId: 'multipleLine', settings: { helpText: 'Two or three short paragraphs, blank line between. The first sentence also opens the email.' } },
      { fieldId: 'feature', widgetId: 'entryLinkEditor', settings: { helpText: 'The Field Report every member gets this issue. It must be published to this Network and readable by Network Members.' } },
      { fieldId: 'promoHeadline', widgetId: 'singleLine', settings: { helpText: 'Optional “From Assemble” slot, e.g. a benchmark or a virtual meeting. Leave the link blank for no promo.' } },
      { fieldId: 'promoText', widgetId: 'multipleLine', settings: { helpText: 'One or two sentences.' } },
      { fieldId: 'promoLink', widgetId: 'singleLine', settings: { helpText: 'Where the promo button goes.' } },
    ],
  },
]

// ---------- helpers ----------
const isNotFound = (e) => e?.name === 'NotFound' || /404|NotFound/.test(e?.message ?? '')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function ensureEnvironment() {
  try {
    const env = await client.environment.get({ environmentId })
    console.log(`Environment "${environmentId}" already exists (status: ${env.sys.status.sys.id}).`)
    return
  } catch (e) {
    if (!isNotFound(e)) throw e
  }
  console.log(`Creating environment "${environmentId}" from master...`)
  await client.environment.createWithId(
    { environmentId, sourceEnvironmentId: 'master' },
    { name: environmentId }
  )
  // wait until ready
  for (let i = 0; i < 30; i++) {
    const env = await client.environment.get({ environmentId })
    if (env.sys.status.sys.id === 'ready') {
      console.log(`Environment "${environmentId}" is ready.`)
      return
    }
    await sleep(2000)
  }
  throw new Error(`Environment "${environmentId}" did not become ready in time.`)
}

async function upsertContentType({ id, data }) {
  let ct
  try {
    const existing = await client.contentType.get({ contentTypeId: id })
    ct = await client.contentType.update({ contentTypeId: id }, { ...existing, ...data })
    console.log(`Updated content type ${id}`)
  } catch (e) {
    if (!isNotFound(e)) throw e
    ct = await client.contentType.createWithId({ contentTypeId: id }, data)
    console.log(`Created content type ${id}`)
  }
  await client.contentType.publish({ contentTypeId: id }, ct)
  console.log(`Published content type ${id}`)
}

async function configureEditorInterface({ id, controls, tabs }) {
  if (!controls && !tabs) return
  const ei = await client.editorInterface.get({ contentTypeId: id })

  if (controls) {
    const byField = new Map((ei.controls ?? []).map((c) => [c.fieldId, c]))
    for (const c of controls) {
      byField.set(c.fieldId, { fieldId: c.fieldId, widgetNamespace: 'builtin', widgetId: c.widgetId, settings: c.settings })
    }
    ei.controls = [...byField.values()]
  }

  if (tabs) {
    ei.editorLayout = tabs.map((t) => ({
      groupId: t.groupId,
      name: t.name,
      items: t.fields.map((fieldId) => ({ fieldId })),
    }))
    ei.groupControls = tabs.map((t) => ({
      groupId: t.groupId,
      widgetNamespace: 'builtin',
      widgetId: 'topLevelTab',
    }))
  }

  await client.editorInterface.update({ contentTypeId: id }, ei)
  console.log(`Configured editor interface for ${id}`)
}

// ---------- run ----------
console.log(`Space: ${spaceId}  Environment: ${environmentId}\n`)
await ensureEnvironment()

// `--only fieldReport,playbook` applies just those types (and leaves the rest of the model alone).
const onlyArg = process.argv.find((a) => a.startsWith('--only'))
const only = onlyArg ? (onlyArg.split('=')[1] ?? process.argv[process.argv.indexOf(onlyArg) + 1] ?? '').split(',').filter(Boolean) : null
const selected = only ? contentTypes.filter((ct) => only.includes(ct.id)) : contentTypes
if (only && selected.length !== only.length) {
  throw new Error(`--only names an unknown content type: ${only.filter((id) => !contentTypes.some((ct) => ct.id === id)).join(', ')}`)
}
if (only) console.log(`Only: ${only.join(', ')}\n`)

for (const ct of selected) {
  await upsertContentType(ct)
}
for (const ct of selected) {
  await configureEditorInterface(ct)
}

console.log('\nDone. Content model:')
const list = await client.contentType.getMany({})
for (const ct of list.items) {
  console.log(`  - ${ct.name} (${ct.sys.id}): ${ct.fields.length} fields`)
}
