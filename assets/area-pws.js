/* Settings for the Prince William Sound pages. See area-seak.js for what each part means. */
const AREA = {
  name: 'Prince William Sound', key: 'pws-', data: 'data/pws/', pages: 'pws-', index: 'pws.html', start: 'Whittier',
  coast: 'assets/coast-pws.json', outlines: 'assets/zones_approx-pws.json', bounds: [[59.4, -149], [61.25, -144.4]], limits: [[58.7, -151.2], [61.9, -142.2]],
  gauge: {name: 'Cordova', tides: ['9454050']},
  other: {name: 'Southeast Alaska', page: 'index'},
  regions: {
    'Chenega': {at: [60.066, -148.011], r: 25, zones: ['PKZ726', 'PKZ715'], tide: '9454764', town: 'Chenega', first: [3, 0]},
    'Cordova': {at: [60.543, -145.757], r: 25, zones: ['PKZ725', 'PKZ711'], tide: '9454050', town: 'Cordova', first: [2, 3]},
    'Hinchinbrook Entrance': {at: [60.3, -146.8], r: 25, zones: ['PKZ725', 'PKZ711'], tide: '9454329', town: 'Cordova', first: [3, 2]},
    'Tatitlek': {at: [60.865, -146.679], r: 22, zones: ['PKZ725', 'PKZ722'], tide: '9454374', town: 'Tatitlek', first: [2, 1]},
    'Valdez': {at: [61.125, -146.35], r: 22, zones: ['PKZ720', 'PKZ721', 'PKZ722'], tide: '9454240', town: 'Valdez', first: [1, 2]},
    'Whittier': {at: [60.777, -148.684], r: 25, zones: ['PKZ723', 'PKZ724'], tide: '9454949', town: 'Whittier', first: [0, 2]},
  },
  towns: [['Whittier', 60.773, -148.684, 0], ['Valdez', 61.131, -146.348, 0], ['Cordova', 60.543, -145.757, 0], ['Tatitlek', 60.865, -146.679, 0], ['Chenega', 60.066, -148.011, 0], ['Middleton Island', 59.43, -146.33, 8]],
};
