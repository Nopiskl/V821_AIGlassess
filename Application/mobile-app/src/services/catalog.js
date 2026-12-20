import { tr } from './i18n.js'
export const catalog = [
  {
    id: 'travel',
    get name() {
      return tr('Travel light')
    },
    category: 'Templates',
    icon: 'compass',
    color: '#667eea',
    get description() {
      return tr('Keep your packing list on your glasses.')
    },
    get detail() {
      return tr('Edit this travel checklist, then send it to Notes on your glasses.')
    },
    action: 'compose',
    query: 'kind=note&preset=travel',
    get label() {
      return tr('Use template')
    },
    get tag() {
      return tr('Local template')
    },
  },
  {
    id: 'notes',
    get name() {
      return tr('Quick note')
    },
    category: 'Tools',
    icon: 'note',
    color: '#b58a59',
    get description() {
      return tr('Capture an idea on your phone.')
    },
    get detail() {
      return tr('Write a note and send it to the LVGL notes folder over the paired connection.')
    },
    action: 'compose',
    query: 'kind=note',
    get label() {
      return tr('Open tool')
    },
    get tag() {
      return tr('Built-in tool')
    },
  },
  {
    id: 'night',
    get name() {
      return tr('Night sky')
    },
    category: 'Themes',
    icon: 'moon',
    color: '#8771b7',
    get description() {
      return tr('Soft light and deep blue for evening use.')
    },
    get detail() {
      return tr('Switch to dark mode on this phone. The glasses display stays the same.')
    },
    theme: 'dark',
    get label() {
      return tr('Use dark theme')
    },
    get tag() {
      return tr('Phone theme')
    },
  },
  {
    id: 'day',
    get name() {
      return tr('Clear skies')
    },
    category: 'Themes',
    icon: 'spark',
    color: '#668fb7',
    get description() {
      return tr('A light theme for easy reading.')
    },
    get detail() {
      return tr('Use light mode on your phone. This browser remembers your choice.')
    },
    theme: 'light',
    get label() {
      return tr('Use light theme')
    },
    get tag() {
      return tr('Phone theme')
    },
  },
  {
    id: 'translate',
    get name() {
      return tr('Travel phrases')
    },
    category: 'Templates',
    icon: 'translate',
    color: '#5e9a8f',
    get description() {
      return tr('Prepare useful phrases for translation.')
    },
    get detail() {
      return tr(
        'Edit a draft and send it to Translate in LVGL. Confirm on the glasses to use your translation service.',
      )
    },
    action: 'compose',
    query: 'kind=translate&preset=travel',
    get label() {
      return tr('Edit phrase')
    },
    get tag() {
      return tr('Draft template')
    },
  },
  {
    id: 'transfer',
    get name() {
      return tr('Pocket folder')
    },
    category: 'Tools',
    icon: 'folder',
    color: '#7a8bb0',
    get description() {
      return tr('Organize files on your glasses and phone.')
    },
    get detail() {
      return tr(
        'Browse media, notes and inbox files. Transfer in either direction, pause, cancel or retry. Data stays local.',
      )
    },
    action: 'files',
    get label() {
      return tr('Open tool')
    },
    get tag() {
      return tr('Built-in tool')
    },
  },
]
