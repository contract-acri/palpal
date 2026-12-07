import { dayRange, localDate, timeLabel, addDays } from '../worker/src/tz.js';
for (const [tz, d] of [['Asia/Kolkata','2026-12-07'],['Pacific/Auckland','2026-12-07'],['America/New_York','2026-03-08'],['Europe/London','2026-10-25']]) {
  const [a,b] = dayRange(tz, d);
  console.log(tz, d, new Date(a).toISOString(), ((b-a)/3600000)+'h', localDate(tz,a), localDate(tz,b-1), localDate(tz,b), timeLabel(tz,a).hm+timeLabel(tz,a).ap);
}
console.log(addDays('2026-12-31',1), addDays('2026-03-01',-1));
