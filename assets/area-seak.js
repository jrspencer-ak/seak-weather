/* Settings for the Southeast Alaska pages.
   regions: at is the center used for distances, r the miles that count as near, zones, tide and town show first,
   first lists station groups to put before the others. */
const AREA = {
  name: 'Southeast Alaska', key: '', data: 'data/', pages: '', index: 'index.html', start: 'Juneau',
  coast: 'assets/coast.json', outlines: 'assets/zones_approx.json', bounds: [[54.7, -140.2], [59.9, -130.6]], limits: [[53, -145], [61.5, -127]],
  gauge: {name: 'downtown Juneau', tides: ['9452263', '9452210']},
  other: {name: 'Prince William Sound', page: 'pws'},
  regions: {
    'Craig': {at: [55.476, -133.15], r: 30, zones: ['PKZ641', 'PKZ036'], tide: '9450551', town: 'Craig'},
    'Haines/Skagway': {at: [59.3, -135.4], r: 30, zones: ['PKZ012', 'PKZ013'], tide: '9452435', town: 'Haines'},
    'Hoonah/Gustavus': {at: [58.25, -135.6], r: 30, zones: ['PKZ021', 'PKZ022', 'PKZ011'], tide: '9452438', town: 'Hoonah'},
    'Juneau': {at: [58.355, -134.576], r: 22, zones: ['PKZ013', 'PKZ031'], tide: '9452263', town: 'Auke Bay', first: [3, 1]},
    'Ketchikan': {at: [55.34, -131.65], r: 35, zones: ['PKZ036', 'PKZ641'], tide: '9450460', town: 'Ketchikan'},
    'Petersburg/Wrangell': {at: [56.64, -132.67], r: 35, zones: ['PKZ034', 'PKZ035', 'PKZ036'], tide: '9451439', town: 'Petersburg'},
    'Sitka': {at: [57.05, -135.34], r: 35, zones: ['PKZ643', 'PKZ642'], tide: '9451600', town: 'Sitka'},
    'Yakutat': {at: [59.55, -139.74], r: 40, zones: ['PKZ053', 'PKZ651'], tide: '9453220', town: 'Yakutat'},
  },
  towns: [['Juneau', 58.3, -134.42, 0], ['Haines', 59.236, -135.445, 0], ['Skagway', 59.458, -135.31, 0], ['Sitka', 57.053, -135.33, 0], ['Hoonah', 58.11, -135.44, 0], ['Angoon', 57.503, -134.58, 0], ['Gustavus', 58.413, -135.737, 8], ['Pelican', 57.96, -136.227, 8], ['Tenakee Springs', 57.78, -135.219, 8], ['Elfin Cove', 58.194, -136.343, 9], ['Kake', 56.976, -133.947, 0], ['Petersburg', 56.812, -132.956, 0], ['Wrangell', 56.471, -132.377, 0], ['Ketchikan', 55.342, -131.646, 0], ['Craig', 55.476, -133.148, 0], ['Yakutat', 59.547, -139.727, 0], ['Metlakatla', 55.129, -131.572, 8], ['Hydaburg', 55.205, -132.824, 8], ['Thorne Bay', 55.688, -132.522, 8], ['Port Alexander', 56.248, -134.647, 8]],
};
