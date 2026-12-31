/* Settings for the Kachemak Bay pages. See area-seak.js for what each part means. */
const AREA = {
  name: 'Kachemak Bay', key: 'kachemak-', data: 'data/kachemak/', pages: 'kachemak-', index: 'kachemak.html', start: 'Homer',
  coast: 'assets/coast-kachemak.json', outlines: 'assets/zones_none.json', bounds: [[58.8, -153.6], [60.2, -150.8]], limits: [[58.4, -155], [60.9, -149.4]],
  regions: {
    'Anchor Point/Ninilchik': {at: [59.9, -151.8], r: 22, zones: ['PKZ742', 'PKZ741'], tide: '9455606', town: 'Anchor Point', first: [1, 0]},
    'Barren Islands': {at: [58.95, -152.1], r: 25, zones: ['PKZ731', 'PKZ730'], tide: '9455478', town: 'Nanwalek', first: [2, 1]},
    'Homer': {at: [59.6, -151.42], r: 20, zones: ['PKZ741', 'PKZ742'], tide: '9455558', town: 'Homer', first: [0, 1]},
    'Nanwalek/Port Graham': {at: [59.352, -151.88], r: 20, zones: ['PKZ742', 'PKZ731', 'PKZ730'], tide: '9455437', town: 'Nanwalek', first: [1, 0]},
    'Seldovia': {at: [59.44, -151.72], r: 20, zones: ['PKZ741', 'PKZ742'], tide: '9455500', town: 'Seldovia', first: [0, 1]},
  },
  towns: [['Homer', 59.643, -151.548, 0], ['Halibut Cove', 59.596, -151.235, 8], ['Seldovia', 59.438, -151.711, 0], ['Port Graham', 59.351, -151.83, 9], ['Nanwalek', 59.353, -151.92, 8], ['Anchor Point', 59.777, -151.831, 0], ['Ninilchik', 60.051, -151.669, 0]],
};
