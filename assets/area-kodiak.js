/* Settings for the Kodiak pages. See area-seak.js for what each part means. */
const AREA = {
  name: 'Kodiak', key: 'kodiak-', data: 'data/kodiak/', pages: 'kodiak-', index: 'kodiak.html', start: 'Kodiak',
  coast: 'assets/coast-kodiak.json', outlines: 'assets/zones_none.json', bounds: [[56.4, -155], [58.8, -151.5]], limits: [[55.2, -157], [59.6, -148.8]],
  regions: {
    'Akhiok/Alitak': {at: [56.945, -154.17], r: 30, zones: ['PKZ732', 'PKZ738'], tide: '9457804', town: 'Akhiok', first: [2, 3]},
    'Kodiak': {at: [57.785, -152.4], r: 25, zones: ['PKZ736', 'PKZ737', 'PKZ732'], tide: '9457261', town: 'Kodiak', first: [0, 1]},
    'Larsen Bay/Karluk': {at: [57.54, -154.1], r: 30, zones: ['PKZ738'], tide: '9457724', town: 'Larsen Bay', first: [2]},
    'Old Harbor': {at: [57.203, -153.304], r: 30, zones: ['PKZ732'], tide: '9457527', town: 'Old Harbor', first: [3, 0]},
    'Port Lions/Ouzinkie': {at: [57.9, -152.7], r: 22, zones: ['PKZ737', 'PKZ736'], tide: '9457391', town: 'Port Lions', first: [1, 0]},
    'Shuyak/Afognak': {at: [58.4, -152.5], r: 28, zones: ['PKZ731', 'PKZ738', 'PKZ737'], tide: '9457313', town: 'Port Lions', first: [1, 3]},
  },
  towns: [['Kodiak', 57.79, -152.407, 0], ['Chiniak', 57.613, -152.2, 8], ['Ouzinkie', 57.924, -152.502, 8], ['Port Lions', 57.867, -152.882, 0], ['Old Harbor', 57.203, -153.304, 0], ['Larsen Bay', 57.537, -153.983, 0], ['Karluk', 57.57, -154.455, 8], ['Akhiok', 56.945, -154.17, 0]],
};
