// Run long scans off the map's UI thread. Preserve date order so the first
// qualifying future night can be shown before the calendar finishes.
importScripts('vendor/astronomy.browser.min.js','night.js');
self.onmessage = ({data:{days,settings}}) => {
  let batch=[];
  for (const date of days) {
    batch.push(Night.summary({...settings,date}));
    if (batch.length===7) {
      self.postMessage(batch);
      batch=[];
    }
  }
  if (batch.length) self.postMessage(batch);
};
