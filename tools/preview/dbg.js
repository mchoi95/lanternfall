import { artURL, frameURL } from '../../src/art/assets.js';
const t = performance.now();
(async () => {
  await frameURL('concord', 'unit', 'common'); console.error('frame1 ' + (performance.now() - t));
  await frameURL('thornwood', 'unit', 'legendary'); console.error('frame2 ' + (performance.now() - t));
  await artURL('c_templar'); console.error('art ' + (performance.now() - t));
  window.__done = true;
})();
