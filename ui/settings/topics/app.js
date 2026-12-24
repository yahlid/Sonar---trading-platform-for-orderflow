/* Settings of the whole program. */

import { setMute } from '../../alerts/sound.js';
import { persist } from '../../app/saved.js';
import { $, button, make } from '../../common/dom.js';
import { check, pick } from '../../common/fields.js';
import { settings } from '../../state.js';
import { colorRows } from '../colors.js';
import { volumeRow, paint } from '../rows.js';

const news = {
  id: 'news',
  name: 'News events',
  icon: 'news',
  on: 'news',
  in: ['bars', 'flow'],
  rows: () => [
    check('newsText', 'Name beside the line'),
    paint(['newsHigh', 'High importance'], ['newsOther', 'Others']),
  ],
};

const sound = {
  id: 'sound',
  name: 'Sound',
  icon: 'sound',
  on: { get: () => !settings.alerts.mute, set: v => setMute(!v) },
  in: ['bars', 'flow', 'tpo'],
  rows: () => [
    pick(
      'Plays for',
      () => (settings.alerts.sound === 'all' ? 'all' : 'price'),
      v => {
        settings.alerts.sound = v;
      },
      [
        ['price', 'Price and data only'],
        ['all', 'Every alert'],
      ],
    ),
    volumeRow(),
    make(
      'label',
      { className: 'row' },
      make('input', {
        type: 'checkbox',
        checked: settings.alerts.show,
        onchange(e) {
          settings.alerts.show = e.target.checked;
          persist();
        },
      }),
      'Show messages on the screen',
    ),
    button('Choose the alerts…', () => $('alertButton').click()),
  ],
};

const colors = {
  id: 'colors',
  name: 'Colors',
  icon: 'colors',
  in: ['bars', 'flow', 'tpo'],
  rows: () => colorRows(),
};

export const appTopics = [news, sound, colors];
