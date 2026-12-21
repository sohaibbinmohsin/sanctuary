export type LegalSection = {
  heading: string
  paragraphs: string[]
  bullets?: string[]
}

export type LegalDocument = {
  title: string
  updated: string
  intro: string[]
  sections: LegalSection[]
}

export const LEGAL_CONTACT_EMAIL = 'hello@themohsinproject.org'
export const LEGAL_WHATSAPP_LABEL = '0339 000 8674'
export const LEGAL_WHATSAPP_HREF = 'https://wa.me/923390008674'
export const LEGAL_UPDATED = '21 December 2026'

export const PRIVACY_POLICY: LegalDocument = {
  title: 'Privacy policy',
  updated: LEGAL_UPDATED,
  intro: [
    'Sanctuary is the animal welfare network from The Mohsin Project. This page explains what Report a case and the loss form at /report/loss collect, who can see it, how long we keep it, and how to ask questions.',
  ],
  sections: [
    {
      heading: 'What Report a case collects',
      paragraphs: [
        'When you submit Report a case, we collect:',
      ],
      bullets: [
        'Your name',
        'Your phone number',
        'Your CNIC',
        'Photos of the animal or the scene',
        'Location, including city, area, landmark, and map coordinates when they are available',
        'Notes about what happened',
      ],
    },
    {
      heading: 'What the loss form collects',
      paragraphs: [
        'When you submit the loss form at /report/loss, titled We\'re sorry for your loss, we collect:',
      ],
      bullets: [
        'Photos and videos of the animal',
        'Audio, if you record a voice answer',
        'Place, including a typed or spoken description, city, area, landmark, and map coordinates when they are available',
        'Time, including when the animal was found, typed or spoken',
        'The four questions: what the animal ate; whether it recently had medicine, dewormer, or vaccine; whether there was any new food, treat, water, or litter; and whether other animals nearby are sick or have died',
        'Your name',
        'Your phone number',
        'Your CNIC',
      ],
    },
    {
      heading: 'Other details kept with the report',
      paragraphs: [
        'We also keep the case number, the animal details you enter, and the time of the report.',
        'If you choose to remember your contact details on Report a case, your name, phone number, CNIC, and city stay on this device for later reports. The form draft also stays on this device until you submit or clear it.',
      ],
    },
    {
      heading: 'Who can see it',
      paragraphs: [
        'Partner shelters, clinics, and rescue teams signed into Sanctuary can see the full Report a case record, including your name, phone number, and CNIC, so they can respond and contact you.',
        'Sanctuary may share case details with responding partners in the network.',
        'Anyone who has the tracking link can open the public case page. That page shows photos, location, notes, your name, and a partly hidden phone number and CNIC.',
        'Staff signed into Sanctuary can see a full loss form submission, including your name, phone number, and CNIC, so they can follow up.',
        'A loss form is not a public rescue case. We will not publish your name or phone number from the loss form. If someone looks up a loss report number, that page shows the report number, place, and time only.',
        'If a loss report may help stop an outbreak, Sanctuary may share outbreak details with vets and researchers. We will not publish your name or phone number when we do that.',
        'Photos, videos, audio, and other files sit in storage that can be opened by link. Anyone who has a file link can open that file.',
      ],
    },
    {
      heading: 'How long we keep it',
      paragraphs: [
        'We keep case records so partners can respond and so you can follow the case. We do not automatically delete reports after a set number of days.',
        'If a case is archived, it is hidden from public tracking. Write to us if you want us to review a report.',
      ],
    },
    {
      heading: 'Questions',
      paragraphs: [
        'For questions about this privacy policy or a report, email hello@themohsinproject.org or message WhatsApp 0339 000 8674.',
      ],
    },
  ],
}

export const TERMS_OF_USE: LegalDocument = {
  title: 'Terms of use',
  updated: LEGAL_UPDATED,
  intro: [
    'These terms cover Report a case, the loss form at /report/loss, and the public Sanctuary pages from The Mohsin Project. By submitting a report, you agree to these terms and to the privacy policy.',
  ],
  sections: [
    {
      heading: 'A report is a request for help',
      paragraphs: [
        'Submitting a report asks the Sanctuary network for help. It is not a guarantee of rescue. A team may not be available, and Sanctuary cannot promise that an animal will be found, treated, or saved.',
        'A loss form submission shares what happened after an animal has died. It is also a request for help, not a guarantee that Sanctuary or a partner will investigate, treat other animals, or stop an outbreak.',
      ],
    },
    {
      heading: 'Do not submit false reports',
      paragraphs: [
        'Only send a report for a real animal that needs help. Do not submit false reports. False reports take time away from animals who need it.',
        'Only send a loss form for a real animal that has died. Do not submit a false loss report, false photos, videos, or audio, or false answers.',
      ],
    },
    {
      heading: 'Sharing with responding partners',
      paragraphs: [
        'Sanctuary may share case details with responding partners, including your contact details, photos, location, and notes, so they can act on the report.',
      ],
    },
    {
      heading: 'Sharing outbreak details from the loss form',
      paragraphs: [
        'If a loss form may help stop an outbreak, Sanctuary may share outbreak details with vets and researchers. Those details can include photos, videos, audio, place, time, and the four questions. We will not publish your name or phone number.',
      ],
    },
    {
      heading: 'Using Sanctuary',
      paragraphs: [
        'Use the public pages to report and follow cases. Do not try to break the service or send spam.',
      ],
    },
    {
      heading: 'Questions',
      paragraphs: [
        'For questions about these terms, email hello@themohsinproject.org or message WhatsApp 0339 000 8674.',
      ],
    },
  ],
}
